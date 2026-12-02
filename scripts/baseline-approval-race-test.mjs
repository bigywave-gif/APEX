#!/usr/bin/env node
// Real browser and cross-process scheduling; user decisions and roles are fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-baseline-approval-race-'));
const home = path.join(temp, 'home'), core = path.join(home, 'apex', 'APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
try {
  const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const intake = path.join(core, 'scripts', 'project-intake.mjs');
  const intakeSource = fs.readFileSync(intake, 'utf8');
  const writeMarker = "if (!verificationScan && state.locks?.visualPlanApproved) die('approved Existing project inventory cannot be overwritten; use the separate verification inventory'); if (!verificationScan && fs.existsSync(output)";
  assert.equal(intakeSource.split(writeMarker).length, 2, 'inventory publication injection point must be unique');
  fs.writeFileSync(intake, intakeSource.replace(writeMarker, writeMarker.replace(' if (!verificationScan && fs.existsSync(output)', " if(process.env.APEX_TEST_RACE_MARKER){fs.writeFileSync(process.env.APEX_TEST_RACE_MARKER,'ready');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,4000)} if (!verificationScan && fs.existsSync(output)")));
  const fixture = path.join(core, 'scripts', 'sitewide-plan-browser-test.mjs'), source = fs.readFileSync(fixture, 'utf8');
  const approval = " const approved=route(['approve',project,id,session,'visual-plan','sitewide-visual-confirmed','visual-execution-plan.json','visual-plan-presentation.md']);assert.equal(approved.nextRequiredAction,'generate_visual');";
  assert.equal(source.split(approval).length, 2, 'approval injection point must be unique');
  const scenario = `
 const inventoryBefore=fs.readFileSync(path.join(dir,'project-inventory.json')), auth=route(['authorize',project,id,session,'collect_existing_baseline']),marker=path.join(dir,'baseline-race-marker');
 const child=spawn(process.execPath,[path.join(core,'scripts','apex-action.mjs'),'run',project,id,session,auth.authorizationRef,'collect_existing_baseline','project-intake.mjs','scan',dir,project],{env:{...process.env,APEX_TEST_RACE_MARKER:marker},stdio:['ignore','pipe','pipe']});
 let error='';child.stderr.on('data',chunk=>error+=chunk);const exited=new Promise(resolve=>child.once('exit',resolve));
 for(let n=0;n<200&&!fs.existsSync(marker);n++)await new Promise(resolve=>setTimeout(resolve,50));assert.ok(fs.existsSync(marker),'scan did not enter its critical section');
 const decision=route(['approve',project,id,session,'visual-plan','concurrent-confirmation','visual-execution-plan.json','visual-plan-presentation.md']);
 assert.equal(decision.nextRequiredAction,'generate_visual');assert.equal(await exited,0,error);assert.deepEqual(fs.readFileSync(path.join(dir,'project-inventory.json')),inventoryBefore,'unchanged scan must preserve approved evidence');
 assert.ok(fs.readdirSync(path.join(dir,'approvals')).some(name=>name.includes('concurrent-confirmation')),'the user decision must be durable');
 console.log(JSON.stringify({status:'passed',coverage:'concurrent baseline scan and visual confirmation, unchanged evidence and durable decision'}));
`;
  const finalizer = "\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n";
  fs.writeFileSync(fixture, source.slice(0, source.indexOf(approval)) + scenario + finalizer);
  const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home, APEX_TEST_RUNTIME_DRIFT: '0', APEX_TEST_RUNTIME_RESTART: '0' }, encoding: 'utf8', timeout: 900000, maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`approval race failed: ${(result.stderr || result.stdout || result.error?.message || '').slice(-3000)}`);
  const lines = result.stdout.trim().split(/\r?\n/), value = JSON.parse(lines.at(-1));
  assert.equal(value.status, 'passed'); console.log(JSON.stringify(value));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
