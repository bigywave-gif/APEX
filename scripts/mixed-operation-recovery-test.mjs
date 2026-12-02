#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') {
  console.log(JSON.stringify({ status: 'skipped', reason: 'local process-group verification is unavailable on Windows' }));
  process.exit(0);
}
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-mixed-operations-'));
const runId = 'mixed', session = 'session', dir = path.join(project, '.apex', 'runs', runId);
const env = { ...process.env, APEX_TEST_LEGACY_ROLE_CHAIN: '1' };
const execute = (script, args) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { env, encoding: 'utf8', timeout: 30000 });
const route = args => { const result = execute('apex-router.mjs', args); assert.equal(result.status, 0, result.stderr || result.stdout); return JSON.parse(result.stdout); };
const live = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { detached: true, stdio: 'ignore' });
const done = new Promise(resolve => live.once('close', resolve));
try {
  route(['intake', project, runId, 'greenfield', 'standard', 'interactive', session, '确认调用 APEX']);
  const old = route(['authorize', project, runId, session, 'analyze_requirement']);
  const dead = spawnSync(process.execPath, ['-e', ''], { detached: true });
  assert.equal(dead.status, 0);
  fs.mkdirSync(path.join(dir, 'operations'), { recursive: true });
  const unknownFile = path.join(dir, 'operations', 'unknown.json');
  fs.writeFileSync(unknownFile, JSON.stringify({ status: 'running', owner: { pid: live.pid, host: `${os.hostname()}-other` } }));
  const unknownOnly = route(['status', project, runId, session]);
  assert.equal(unknownOnly.nextRequiredAction, 'recover');
  assert.deepEqual(unknownOnly.allowedActions, ['inspect_run']);
  assert.equal(unknownOnly.executionDirective.blockingOperation.category, 'operation-owner-unverified');
  assert.equal(unknownOnly.terminalResponseContract.allowedKinds[0], 'blocking-report');
  assert.notEqual(execute('apex-router.mjs', ['authorize', project, runId, session, 'analyze_requirement']).status, 0);
  assert.notEqual(execute('apex-router.mjs', ['authorize', project, runId, session, 'recover']).status, 0);
  fs.writeFileSync(unknownFile, '{');
  const indexFile = path.join(dir, 'operations-index.json');
  fs.writeFileSync(indexFile, JSON.stringify({ receipts: { 'operations/unknown.json': { status: 'succeeded', action: 'analyze_requirement' } } }));
  const unreadable = route(['status', project, runId, session]);
  assert.deepEqual(unreadable.allowedActions, ['inspect_run']);
  assert.equal(unreadable.executionDirective.blockingOperation.observedError, 'unreadable-receipt');
  assert.equal(unreadable.terminalResponseContract.allowedKinds[0], 'blocking-report');
  assert.equal(fs.readFileSync(unknownFile, 'utf8'), '{');
  fs.unlinkSync(indexFile);
  fs.unlinkSync(unknownFile);
  for (const [name, pid] of [['live', live.pid], ['dead', dead.pid]]) {
    fs.writeFileSync(path.join(dir, 'operations', `${name}.json`), JSON.stringify({ status: 'running', owner: { pid, host: os.hostname() }, localProcess: { pid, processGroup: pid, platform: process.platform } }));
  }
  const waiting = route(['status', project, runId, session]);
  assert.equal(waiting.nextRequiredAction, 'recover');
  assert.deepEqual(waiting.allowedActions, ['inspect_run']);
  assert.equal(waiting.executionDirective.currentStep.id, 'operation-recovery-wait');
  assert.equal(waiting.executionDirective.actionAuthorization.runner, 'host-controlled-wait');
  assert.equal(waiting.executionDirective.blockingOperation, null);
  assert.equal(waiting.executionDirective.currentStep.pendingOperations.interruptedCount, 1);
  assert.equal(waiting.executionDirective.currentStep.pendingOperations.deferredCount, 1);
  assert.notEqual(execute('apex-router.mjs', ['authorize', project, runId, session, 'analyze_requirement']).status, 0);
  assert.notEqual(execute('apex-router.mjs', ['authorize', project, runId, session, 'recover']).status, 0);
  const liveFile = path.join(dir, 'operations', 'live.json'), liveBytes = fs.readFileSync(liveFile);
  fs.writeFileSync(liveFile, JSON.stringify({ status: 'running', owner: { pid: live.pid, host: `${os.hostname()}-other` } }));
  const unverified = route(['status', project, runId, session]);
  assert.equal(unverified.executionDirective.currentStep.id, 'operation-recovery-wait');
  assert.equal(unverified.executionDirective.currentStep.pendingOperations.deferred[0].reason, 'owner-unverified');
  assert.equal(unverified.executionDirective.blockingOperation.category, 'operation-owner-unverified');
  assert.equal(unverified.terminalResponseContract.allowedKinds[0], 'blocking-report');
  assert.notEqual(execute('apex-router.mjs', ['authorize', project, runId, session, 'recover']).status, 0);
  fs.writeFileSync(liveFile, liveBytes);
  const stale = execute('apex-action.mjs', ['run', project, runId, session, old.authorizationRef, 'analyze_requirement', 'contract-recorder.mjs', 'gate1-presentation', dir]);
  assert.notEqual(stale.status, 0);
  assert.equal(fs.existsSync(path.join(dir, 'operations', path.basename(old.authorizationRef))), false);
  process.kill(-live.pid, 'SIGTERM'); await done;
  const ready = route(['status', project, runId, session]);
  assert.equal(ready.nextRequiredAction, 'recover');
  assert.equal(ready.executionDirective.currentStep.id, 'reconcile-run-integrity');
  const authorization = route(['authorize', project, runId, session, 'recover']);
  const recovered = execute('apex-action.mjs', ['run', project, runId, session, authorization.authorizationRef, 'recover', 'apex-recover.mjs', dir]);
  assert.equal(recovered.status, 0, recovered.stderr || recovered.stdout);
  for (const name of ['live', 'dead']) assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'operations', `${name}.json`))).status, 'interrupted');
  console.log(JSON.stringify({ status: 'passed', scope: 'mixed live and interrupted operations wait, fence new work and recover after exit' }));
} finally {
  try { process.kill(-live.pid, 'SIGTERM'); } catch {}
  fs.rmSync(project, { recursive: true, force: true });
}
