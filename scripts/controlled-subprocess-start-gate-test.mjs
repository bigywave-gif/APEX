import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { initializeLedger } from './run-ledger.mjs';
if (process.platform === 'win32') { console.log(JSON.stringify({ status: 'skipped', reason: 'POSIX SIGKILL required' })); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-start-gate-'));
let childPid, ownerProcess;
try {
  const state = { runId: 'start-gate', revision: 1, lifecycle: 'active', artifacts: {} };
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state)); initializeLedger(dir, state, 'fixture');
  const marker = path.join(dir, 'target-executed'), identity = path.join(dir, 'child-pid'), target = path.join(dir, 'target.mjs');
  fs.writeFileSync(target, `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(marker)}, 'executed');`);
  const module = new URL('./controlled-subprocess.mjs', import.meta.url).href;
  const worker = `import fs from 'node:fs';import {runControlledSubprocess} from ${JSON.stringify(module)}; await runControlledSubprocess(process.execPath, [${JSON.stringify(target)}], {env:process.env,runDir:${JSON.stringify(dir)},timeoutMs:5000,startGate:true,onSpawn:child=>{fs.writeFileSync(${JSON.stringify(identity)},String(child.pid));Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);process.kill(process.pid,'SIGKILL')}});`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', worker], { timeout: 8000 });
  assert.equal(result.signal, 'SIGKILL');
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(fs.existsSync(marker), false, 'target must not execute before its subprocess identity is persisted');
  childPid = Number(fs.readFileSync(identity, 'utf8')); let stopped = false;
  for (let i = 0; i < 50; i++) { try { process.kill(-childPid, 0); } catch (error) { if (error.code === 'ESRCH') { stopped = true; break; } throw error; } await new Promise(resolve => setTimeout(resolve, 100)); }
  assert.equal(stopped, true, 'the waiting subprocess must exit when the Gateway dies');
  childPid = null;
  const started = path.join(dir, 'started'), late = path.join(dir, 'late-effect'), grandStarted = path.join(dir, 'grand-started'), grandLate = path.join(dir, 'grand-late'), runningTarget = path.join(dir, 'running-target.mjs');
  const grandchild = `const fs=require('fs');process.on('SIGTERM',()=>{});fs.writeFileSync(${JSON.stringify(grandStarted)},'started');setTimeout(()=>fs.writeFileSync(${JSON.stringify(grandLate)},'late'),1500);`;
  fs.writeFileSync(runningTarget, `import fs from 'node:fs';import {spawn} from 'node:child_process';spawn(process.execPath,['-e',${JSON.stringify(grandchild)}],{stdio:'ignore'});while(!fs.existsSync(${JSON.stringify(grandStarted)}))await new Promise(r=>setTimeout(r,20));fs.writeFileSync(${JSON.stringify(started)}, 'started'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1500); fs.writeFileSync(${JSON.stringify(late)}, 'late');`);
  const runningWorker = `import fs from 'node:fs';import {runControlledSubprocess} from ${JSON.stringify(module)}; await runControlledSubprocess(process.execPath, [${JSON.stringify(runningTarget)}], {env:process.env,runDir:${JSON.stringify(dir)},timeoutMs:5000,startGate:true,onSpawn:child=>fs.writeFileSync(${JSON.stringify(identity)},String(child.pid))});`;
  fs.rmSync(identity, { force: true });
  const parent = spawn(process.execPath, ['--input-type=module', '-e', runningWorker], { stdio: 'ignore' });
  const finished = new Promise(resolve => parent.once('exit', (code, signal) => resolve({ code, signal })));
  const deadline = Date.now() + 5000;
  while (!fs.existsSync(started) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(fs.existsSync(started), 'the target must start before the gateway is killed');
  childPid = Number(fs.readFileSync(identity, 'utf8')); parent.kill('SIGKILL');
  assert.equal((await finished).signal, 'SIGKILL');
  await new Promise(resolve => setTimeout(resolve, 1800));
  assert.equal(fs.existsSync(late), false, 'a started target must not continue after its gateway is killed');
  assert.equal(fs.existsSync(grandLate), false, 'a child in the target process group must also stop after gateway death');
  try { process.kill(-childPid, 0); assert.fail('the target process group must exit after gateway death'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  childPid = null;
  fs.rmSync(started, { force: true }); fs.rmSync(late, { force: true }); fs.rmSync(identity, { force: true });
  const guardedTarget = path.join(dir, 'guarded-target.mjs');
  fs.writeFileSync(guardedTarget, `import fs from 'node:fs';fs.writeFileSync(${JSON.stringify(started)},'started');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10000);fs.writeFileSync(${JSON.stringify(late)},'late');`);
  const guardedWorker = `import fs from 'node:fs';import {runControlledSubprocess} from ${JSON.stringify(module)};const r=await runControlledSubprocess(process.execPath,[${JSON.stringify(guardedTarget)}],{env:process.env,runDir:${JSON.stringify(dir)},timeoutMs:15000,startGate:true,onSpawn:c=>fs.writeFileSync(${JSON.stringify(identity)},String(c.pid))});console.log(JSON.stringify({status:r.status,error:r.error?.code}));`;
  const owner = spawn(process.execPath, ['--input-type=module', '-e', guardedWorker], { stdio: ['ignore', 'pipe', 'pipe'] });
  ownerProcess = owner;
  let output = '', errors = ''; owner.stdout.on('data', data => { output += data; }); owner.stderr.on('data', data => { errors += data; });
  const ownerDone = new Promise(resolve => owner.once('close', code => resolve(code)));
  const guardDeadline = Date.now() + 5000;
  while (!fs.existsSync(started) && Date.now() < guardDeadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(fs.existsSync(started), 'the guarded target must be running before watchdog failure');
  childPid = Number(fs.readFileSync(identity, 'utf8'));
  const listing = spawnSync('/bin/ps', ['-A', '-o', 'pid=', '-o', 'pgid=', '-o', 'comm='], { encoding: 'utf8', timeout: 5000 });
  assert.equal(listing.status, 0, listing.stderr);
  const guards = listing.stdout.split('\n').map(line => line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)).filter(match => match && Number(match[2]) === childPid && path.basename(match[3]) === 'sh');
  assert.equal(guards.length, 1, 'the target group must have exactly one watchdog');
  process.kill(Number(guards[0][1]), 'SIGKILL');
  assert.equal(await ownerDone, 0, errors || output); ownerProcess = null; assert.equal(JSON.parse(output).error, 'APEX_WATCHDOG_UNAVAILABLE');
  assert.equal(fs.existsSync(late), false, 'a target must stop if its watchdog dies');
  try { process.kill(-childPid, 0); assert.fail('the target group remained alive after watchdog failure'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  childPid = null;
  console.log(JSON.stringify({ status: 'passed', scope: 'Gateway killed before identity persistence cannot start target' }));
} finally { if (ownerProcess) ownerProcess.kill('SIGKILL'); if (childPid) { try { process.kill(-childPid, 'SIGKILL'); } catch {} } fs.rmSync(dir, { recursive: true, force: true }); }
