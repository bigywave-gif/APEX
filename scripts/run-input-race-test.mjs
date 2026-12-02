import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-run-input-race-'));
const runId = 'race', session = 'session', dir = path.join(project, '.apex', 'runs', runId);
const env = { ...process.env, APEX_TEST_LEGACY_ROLE_CHAIN: '1' };
const execute = (script, args, extra = {}) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { env: { ...env, ...extra }, encoding: 'utf8', timeout: 30000 });
const route = args => { const result = execute('apex-router.mjs', args); assert.equal(result.status, 0, result.stderr || result.stdout); return JSON.parse(result.stdout); };
try {
  route(['intake', project, runId, 'greenfield', 'standard', 'interactive', session, '确认调用 APEX']);
  const input = path.join(dir, 'input.json'), disappearing = path.join(dir, 'disappearing.json'), hook = path.join(project, 'race-hook.cjs');
  fs.writeFileSync(input, 'invalid fixture'); fs.writeFileSync(disappearing, 'temporary input');
  fs.writeFileSync(hook, "const fs=require('fs');const read=fs.readFileSync;let count=0;fs.readFileSync=function(p,...a){if(typeof p==='string'&&p===process.env.APEX_RACE_DISAPPEARING&&fs.existsSync(p)&&++count>=Number(process.env.APEX_RACE_TRIGGER||1)){if(process.env.APEX_RACE_MODE==='denied')throw Object.assign(new Error('fixture access denied'),{code:'EACCES'});fs.unlinkSync(p)}return read.call(this,p,...a)};");
  const authorization = route(['authorize', project, runId, session, 'record_context']);
  const args = ['run', project, runId, session, authorization.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, input];
  const raced = execute('apex-action.mjs', args, { NODE_OPTIONS: `--require=${hook}`, APEX_RACE_DISAPPEARING: disappearing });
  assert.notEqual(raced.status, 0); assert.match(raced.stderr, /run input files changed before admission/);
  assert.equal(fs.existsSync(disappearing), false); assert.equal(fs.existsSync(path.join(dir, 'operations', path.basename(authorization.authorizationRef))), false);
  fs.writeFileSync(disappearing, 'temporary input');
  const lockedAuth = route(['authorize', project, runId, session, 'record_context']);
  const locked = execute('apex-action.mjs', ['run', project, runId, session, lockedAuth.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, input], { NODE_OPTIONS: `--require=${hook}`, APEX_RACE_DISAPPEARING: disappearing, APEX_RACE_TRIGGER: '2' });
  assert.notEqual(locked.status, 0); assert.match(locked.stderr, /run input files changed before admission/);
  assert.equal(fs.existsSync(disappearing), false); assert.equal(fs.existsSync(path.join(dir, 'operations', path.basename(lockedAuth.authorizationRef))), false);
  fs.writeFileSync(disappearing, 'temporary input');
  const deniedAuth = route(['authorize', project, runId, session, 'record_context']);
  const denied = execute('apex-action.mjs', ['run', project, runId, session, deniedAuth.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, input], { NODE_OPTIONS: `--require=${hook}`, APEX_RACE_DISAPPEARING: disappearing, APEX_RACE_MODE: 'denied' });
  assert.notEqual(denied.status, 0); assert.match(denied.stderr, /EACCES/); assert.doesNotMatch(denied.stderr, /run input files changed before admission/);
  assert.equal(fs.existsSync(path.join(dir, 'operations', path.basename(deniedAuth.authorizationRef))), false); fs.unlinkSync(disappearing);
  const fresh = route(['authorize', project, runId, session, 'record_context']);
  const retried = execute('apex-action.mjs', ['run', project, runId, session, fresh.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, input]);
  assert.notEqual(retried.status, 0); assert.match(retried.stderr, /Contract record failed/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'operations', path.basename(fresh.authorizationRef)))).status, 'failed');
  // State projection files are atomically renamed by another Gateway; their
  // brief presence must not be mistaken for a disappearing business input.
  const stateTemp = path.join(dir, 'state.json.123.12345678-1234-4123-8123-123456789abc.tmp');
  fs.writeFileSync(stateTemp, 'transient projection'); fs.writeFileSync(input, 'another invalid fixture');
  const projectionAuth = route(['authorize', project, runId, session, 'record_context']);
  const projection = execute('apex-action.mjs', ['run', project, runId, session, projectionAuth.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, input], { NODE_OPTIONS: `--require=${hook}`, APEX_RACE_DISAPPEARING: stateTemp });
  assert.notEqual(projection.status, 0); assert.match(projection.stderr, /Contract record failed/);
  assert.equal(fs.existsSync(stateTemp), true, 'input scanning must not read a ledger projection temporary file');
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'operations', path.basename(projectionAuth.authorizationRef)))).status, 'failed');
  console.log(JSON.stringify({ status: 'passed', scope: 'business input races reject before admission; ledger projection temporary files do not interrupt scheduling' }));
} finally { fs.rmSync(project, { recursive: true, force: true }); }
