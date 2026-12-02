import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { initializeLedger, recordArtifact } from './run-ledger.mjs';
import { controlledOutput } from './verification-policy.mjs';

const run = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-projection-race-'));
const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
let child;
try {
  const state = { runId: 'fixture', revision: 1, roleChain: { confirmationModel: 'two-confirmations' } };
  fs.mkdirSync(path.join(run, 'operations'));
  fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify(state));
  fs.writeFileSync(path.join(run, 'artifact.json'), JSON.stringify({ result: 'valid' }));
  initializeLedger(run, state, 'fixture');
  const receipt = { status: 'succeeded', action: 'verify', script: 'fixture.mjs', authorizationRef: 'authorizations/fixture.json', operationKey: 'fixture-key', outputFileHashes: { 'artifact.json': hash(fs.readFileSync(path.join(run, 'artifact.json'))) } };
  fs.writeFileSync(path.join(run, 'operations/fixture.json'), JSON.stringify(receipt));
  recordArtifact(run, { artifactId: 'fixture', reference: 'artifact.json', sha256: receipt.outputFileHashes['artifact.json'], metadata: { action: receipt.action, script: receipt.script, authorizationRef: receipt.authorizationRef, operationKey: receipt.operationKey } });
  assert.equal(controlledOutput(run, 'artifact.json', ['fixture.mjs']), true);
  const next = { ...state, revision: 2 }, marker = path.join(run, 'snapshot-committed'), payload = JSON.stringify(next);
  const code = `const fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');const [root,state,marker]=process.argv.slice(1),db=new DatabaseSync(root+'/run-ledger.sqlite');db.exec('BEGIN IMMEDIATE');db.prepare('INSERT INTO state_snapshots(revision,state_hash,reason,created_at,state_json) VALUES(?,?,?,?,?)').run(2,'sha256:'+crypto.createHash('sha256').update(state).digest('hex'),'fixture-gap',new Date().toISOString(),state);db.exec('COMMIT');db.close();fs.writeFileSync(marker,'ready');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,200);fs.writeFileSync(root+'/state-next.json',state);fs.renameSync(root+'/state-next.json',root+'/state.json');`;
  child = spawn(process.execPath, ['-e', code, run, payload, marker], { stdio: ['ignore', 'pipe', 'pipe'] });
  const done = new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', code => code === 0 ? resolve() : reject(new Error(`fixture writer exited ${code}`))); });
  const deadline = Date.now() + 10000;
  while (!fs.existsSync(marker) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(fs.existsSync(marker), 'fixture must reach the committed snapshot before checking');
  assert.equal(controlledOutput(run, 'artifact.json', ['fixture.mjs']), true, 'a transient committed-to-projection gap must not falsely invalidate a controlled result');
  await done; child = null;
  fs.writeFileSync(path.join(run, 'state.json'), JSON.stringify({ ...next, revision: 999 }));
  assert.equal(controlledOutput(run, 'artifact.json', ['fixture.mjs']), false, 'persistent divergence must remain unverified');
  console.log(JSON.stringify({ status: 'passed', scope: 'committed projection gap and persistent divergence' }));
} finally { if (child) child.kill('SIGTERM'); fs.rmSync(run, { recursive: true, force: true }); }
