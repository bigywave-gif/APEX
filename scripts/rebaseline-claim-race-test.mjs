#!/usr/bin/env node
// A real SQLite transaction race: a rebaseline and a new Agent claim must not
// both start. No browser, model or project files are needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { agentRuntimeStatus, commitRunState, enqueueAgentJob, pendingRevisionTransactions, registerAgent } from './run-ledger.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-rebaseline-race-'));
const moduleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-ledger.mjs')).href;
const childCode = `import fs from 'node:fs'; import {beginRevisionTransaction,claimAgentJob} from ${JSON.stringify(moduleUrl)};
const [root,job,barrier,kind]=process.argv.slice(1);const until=Date.now()+15000;
while(!fs.existsSync(barrier)){if(Date.now()>until)throw Error('barrier timeout');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5)}
try { if(kind==='revision') beginRevisionTransaction(root,{transactionId:'racing-revision',stateRevision:1,fenceAgentClaims:true}); else claimAgentJob(root,job); console.log(JSON.stringify({kind,ok:true})); }
catch(error){console.log(JSON.stringify({kind,ok:false,error:error.message}))}`;
const start = (dir, job, barrier, kind) => {
  const child = spawn(process.execPath, ['--input-type=module', '-e', childCode, dir, job, barrier, kind], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '', error = ''; child.stdout.on('data', chunk => output += chunk); child.stderr.on('data', chunk => error += chunk);
  return new Promise((resolve, reject) => { child.on('error', reject); child.on('close', code => { if (code !== 0) reject(new Error(`${kind}: ${error}`)); else { try { resolve(JSON.parse(output)); } catch { reject(new Error(`${kind}: invalid output ${output} ${error}`)); } } }); });
};
try {
  for (let index = 0; index < 8; index += 1) {
    const dir = path.join(root, String(index));
    commitRunState(dir, { runId: `race-${index}`, revision: 1, artifacts: {} }, { reason: 'race-fixture' });
    registerAgent(dir, { agentId: 'engineer', vocation: 'engineering', stage: 'baseline' });
    const job = enqueueAgentJob(dir, { agentId: 'engineer', stage: 'baseline', inputHash: 'fixture' });
    const barrier = path.join(root, `start-${index}`), results = [start(dir, job.jobId, barrier, 'revision'), start(dir, job.jobId, barrier, 'claim')];
    fs.writeFileSync(barrier, 'start');
    const outcome = await Promise.all(results), revision = outcome.find(item => item.kind === 'revision'), claim = outcome.find(item => item.kind === 'claim');
    assert.notEqual(revision.ok, claim.ok, `exactly one operation must win: ${JSON.stringify(outcome)}`);
    const pending = pendingRevisionTransactions(dir), status = agentRuntimeStatus(dir, job.jobId).jobs[0];
    if (revision.ok) { assert.match(claim.error, /dispatch is fenced/); assert.equal(pending.length, 1); assert.equal(status.status, 'queued'); }
    else { assert.match(revision.error, /wait for active agent jobs/); assert.equal(pending.length, 0); assert.equal(status.status, 'running'); }
  }
  console.log(JSON.stringify({ status: 'passed', races: 8, scope: 'cross-process revision transaction and Agent dispatch exclusion' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
