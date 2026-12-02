import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') { console.log(JSON.stringify({ status: 'skipped', reason: 'POSIX process-group verification required' })); process.exit(0); }
const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-owner-death-'));
const home = path.join(root, 'home'), core = path.join(home, 'apex/APEX'), project = path.join(root, 'project');
const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
let gateway, group;
try {
  fs.mkdirSync(path.dirname(core), { recursive: true }); fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'skills'), path.join(home, 'skills'), { recursive: true, filter }); fs.mkdirSync(project);
  const target = path.join(core, 'scripts/contract-recorder.mjs'), source = fs.readFileSync(target, 'utf8'), marker = 'const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), \'..\');';
  assert.equal(source.split(marker).length, 2);
  fs.writeFileSync(target, source.replace(marker, `if (process.env.APEX_TEST_OWNER_HOLD) { fs.writeFileSync(process.env.APEX_TEST_OWNER_HOLD, 'started'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500); fs.writeFileSync(process.env.APEX_TEST_OWNER_LATE, 'late'); }\n${marker}`));
  const env = { ...process.env, CODEX_HOME: home, APEX_TEST_LEGACY_ROLE_CHAIN: '1' };
  const invoke = (script, args) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { env, encoding: 'utf8', timeout: 30000 });
  const route = args => { const result = invoke('apex-router.mjs', args); assert.equal(result.status, 0, result.stderr || result.stdout); return JSON.parse(result.stdout); };
  const runId = 'run', session = 'session', runDir = path.join(project, '.apex/runs', runId), started = path.join(root, 'started'), late = path.join(root, 'late');
  route(['intake', project, runId, 'greenfield', 'standard', 'interactive', session, '确认调用 APEX']);
  const authorization = route(['authorize', project, runId, session, 'analyze_requirement']);
  gateway = spawn(process.execPath, [path.join(core, 'scripts/apex-action.mjs'), 'run', project, runId, session, authorization.authorizationRef, 'analyze_requirement', 'contract-recorder.mjs', 'gate1-presentation', runDir], { env: { ...env, APEX_TEST_OWNER_HOLD: started, APEX_TEST_OWNER_LATE: late }, stdio: 'ignore' });
  const done = new Promise(resolve => gateway.once('exit', (code, signal) => resolve({ code, signal })));
  const deadline = Date.now() + 20000;
  while (!fs.existsSync(started) && Date.now() < deadline && gateway.exitCode === null) await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(fs.existsSync(started), 'controlled target did not start');
  const receiptFile = path.join(runDir, 'operations', path.basename(authorization.authorizationRef)), receipt = JSON.parse(fs.readFileSync(receiptFile));
  assert.equal(receipt.status, 'running'); group = receipt.localProcess.processGroup;
  gateway.kill('SIGKILL'); assert.equal((await done).signal, 'SIGKILL'); gateway = null;
  await new Promise(resolve => setTimeout(resolve, 2800));
  assert.equal(fs.existsSync(late), false, 'synchronously blocked target must not publish after its Gateway dies');
  try { process.kill(-group, 0); assert.fail('controlled process group remained alive'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  group = null;
  assert.equal(route(['status', project, runId, session]).nextRequiredAction, 'recover');
  const recoveryAuth = route(['authorize', project, runId, session, 'recover']);
  const recovery = invoke('apex-action.mjs', ['run', project, runId, session, recoveryAuth.authorizationRef, 'recover', 'apex-recover.mjs', runDir]);
  assert.equal(recovery.status, 0, recovery.stderr || recovery.stdout);
  assert.equal(JSON.parse(fs.readFileSync(receiptFile)).status, 'interrupted');
  console.log(JSON.stringify({ status: 'passed', scope: 'actual Gateway death stops a synchronously blocked local process group and leaves a recoverable interrupted receipt' }));
} finally { if (gateway) gateway.kill('SIGKILL'); if (group) { try { process.kill(-group, 'SIGKILL'); } catch {} } fs.rmSync(root, { recursive: true, force: true }); }
