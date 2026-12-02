#!/usr/bin/env node
// Real browser and cross-process scheduling; user decisions and roles are fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-role-approval-race-'));
const home = path.join(temp, 'home'), core = path.join(home, 'apex', 'APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
try {
  const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
  fs.mkdirSync(path.dirname(core), { recursive: true }); fs.cpSync(candidate, core, { recursive: true, filter }); fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const compiler = path.join(core, 'scripts', 'role-advisory.mjs'), compilerSource = fs.readFileSync(compiler, 'utf8');
  const marker = "const currentState = stateFor(runDir);\n  if (['baseline', 'gate1', 'visual'].includes(stage) && currentState.locks?.visualPlanApproved) die('approved role evidence cannot be overwritten; revise through Router');";
  assert.equal(compilerSource.split(marker).length, 2, 'visual publication injection point must be unique');
  fs.writeFileSync(compiler, compilerSource.replace(marker, marker + "\n  if(process.env.APEX_TEST_PLAN_RACE_MARKER){fs.writeFileSync(process.env.APEX_TEST_PLAN_RACE_MARKER,'ready');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,4000)}"));
  const fixture = path.join(core, 'scripts', 'sitewide-plan-browser-test.mjs'), source = fs.readFileSync(fixture, 'utf8');
  const approval = " const approved=route(['approve',project,id,session,'visual-plan','sitewide-visual-confirmed','visual-execution-plan.json','visual-plan-presentation.md']);assert.equal(approved.nextRequiredAction,'generate_visual');";
  assert.equal(source.split(approval).length, 2, 'approval injection point must be unique');
  const scenario = `
 const oldRoleSummary=fs.readFileSync(path.join(dir,'advisories/visual/role-decision-summary.md')),oldManifest=fs.readFileSync(path.join(dir,'role-advisory-manifest.json'));
 const oldPlan=fs.readFileSync(path.join(dir,'visual-execution-plan.json')),oldPresentation=fs.readFileSync(path.join(dir,'visual-plan-presentation.md')),auth=route(['authorize',project,id,session,'plan_visual']),marker=path.join(dir,'plan-race-marker');
 const child=spawn(process.execPath,[path.join(core,'scripts','apex-action.mjs'),'run',project,id,session,auth.authorizationRef,'plan_visual','role-advisory.mjs','summarize',dir,'visual'],{env:{...process.env,APEX_TEST_PLAN_RACE_MARKER:marker},stdio:['ignore','pipe','pipe']});let error='';child.stderr.on('data',chunk=>error+=chunk);const exited=new Promise(resolve=>child.once('exit',resolve));
 for(let i=0;i<200&&!fs.existsSync(marker);i++)await new Promise(resolve=>setTimeout(resolve,50));assert.ok(fs.existsSync(marker),'plan writer did not enter its critical section');
 const decision=route(['approve',project,id,session,'visual-plan','concurrent-plan-confirmation','visual-execution-plan.json','visual-plan-presentation.md']);assert.equal(decision.nextRequiredAction,'generate_visual');assert.equal(await exited,0,error);
 assert.deepEqual(fs.readFileSync(path.join(dir,'advisories/visual/role-decision-summary.md')),oldRoleSummary);assert.deepEqual(fs.readFileSync(path.join(dir,'role-advisory-manifest.json')),oldManifest);
 assert.deepEqual(fs.readFileSync(path.join(dir,'visual-execution-plan.json')),oldPlan);assert.deepEqual(fs.readFileSync(path.join(dir,'visual-plan-presentation.md')),oldPresentation);assert.ok(fs.readdirSync(path.join(dir,'approvals')).some(name=>name.includes('concurrent-plan-confirmation')));
 console.log(JSON.stringify({status:'passed',coverage:'concurrent identical visual role summary and durable user confirmation'}));
`;
  const finalizer = "\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n";
  fs.writeFileSync(fixture, source.slice(0, source.indexOf(approval)) + scenario + finalizer);
  const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home, APEX_TEST_RUNTIME_DRIFT: '0', APEX_TEST_RUNTIME_RESTART: '0' }, encoding: 'utf8', timeout: 900000, maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`role approval race failed: ${(result.stderr || result.stdout || result.error?.message || '').slice(-3000)}`);
  const value = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1)); assert.equal(value.status, 'passed'); console.log(JSON.stringify(value));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
