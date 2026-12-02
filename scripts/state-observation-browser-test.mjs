#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/private/tmp' : os.tmpdir(), 'apex-state-observation-'));
const home = path.join(root, 'home'), core = path.join(home, 'apex/APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
try {
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const file = path.join(core, 'scripts/sitewide-plan-browser-test.mjs');
  let source = fs.readFileSync(file, 'utf8');
  const writeMarker = " for(const file of ['index.html','settings.html'])fs.writeFileSync(path.join(project,file),formalHtml);";
  assert.equal(source.split(writeMarker).length, 2);
  source = source.replace(writeMarker, ` formalHtml=formalHtml.replace('<body>','<body><div role="status">正在加载任务</div><div id="offscreen-state" style="position:fixed;left:-10000px;top:0">不可见状态</div><div style="opacity:0"><span id="transparent-state">透明状态</span></div>');\n${writeMarker}`);
  const spec = "id:'workbench',route:'/',width:1440,height:900";
  const specMarker = " const formalSpec=put('sitewide-formal-browser-spec.json'";
  assert.equal(source.split(specMarker).length, 2);
  const specIndex = source.indexOf(specMarker);
  assert.ok(source.slice(specIndex).includes(spec));
  source = source.slice(0, specIndex) + source.slice(specIndex).replace(spec, "id:'workbench',route:'/',width:1440,height:900,stateAssertion:{name:'loading',selector:'[role=status]',textIncludes:'正在加载'}");
  const marker = "assert.ok(formal.evidence.every(screen=>screen.sourceMainViewport?.version==='1.0'),'formal captures must carry the bound-main viewport observation');";
  assert.equal(source.split(marker).length, 2);
  source = source.replace(marker, `${marker}
  assert.deepEqual(formal.evidence[0].stateObservation,{name:'loading',selector:'[role=status]',textIncludes:'正在加载',count:1,visible:true,inViewport:true,opaque:true,matched:true});
  assert.equal(formal.evidence[0].stateObservationStatus,'matched');
  {
  const {responsiveEvidenceFailures}=await import('./responsive-evidence.mjs');
  const receipts=Object.values(JSON.parse(fs.readFileSync(path.join(dir,'operations-index.json'))).receipts||{});
  const matrix={rangeChecks:[],viewports:[],states:[{name:'loading',applicable:true,screenshot:formal.evidence[0].screenshot}]};
  const failures=responsiveEvidenceFailures(dir,formal,receipts,matrix,{viewports:[]});
  assert.ok(!failures.some(item=>item.includes('matching visible browser observation: loading')),JSON.stringify(failures));
  matrix.states[0].name='error';
  assert.ok(responsiveEvidenceFailures(dir,formal,receipts,matrix,{viewports:[]}).some(item=>item.includes('matching visible browser observation: error')));
  }
  {
  const badSpec=JSON.parse(fs.readFileSync(formalSpec));badSpec.screens[0].stateAssertion.textIncludes='绝不会出现的测试文字';
  const badInput=put('bad-state-browser-spec.json',badSpec),auth=route(['authorize',project,id,session,'verify']);
  const failed=run('apex-action.mjs',['run',project,id,session,auth.authorizationRef,'verify','browser-capture.mjs','capture',dir,'http://127.0.0.1:'+port+'/',badInput]);
  assert.notEqual(failed.status,0,'unmatched visible text must fail the controlled capture');
  const badCapture=JSON.parse(fs.readFileSync(path.join(dir,'evidence/runtime-browser-capture.json')));
  assert.equal(badCapture.status,'failed');assert.equal(badCapture.evidence[0].stateObservationStatus,'text-mismatch');
  assert.equal(badCapture.evidence[0].stateAssertion.textIncludes,'绝不会出现的测试文字');
  const stillFailed=route(['status',project,id,session]);
  assert.ok(stillFailed.executionDirective?.blockingOperation,'unchanged failed capture must remain blocked');
  badSpec.unrelatedFixture='changed';fs.writeFileSync(badInput,JSON.stringify(badSpec));
  assert.ok(route(['status',project,id,session]).executionDirective?.blockingOperation,'unrelated spec changes must not release the failure');
  badSpec.screens[0].stateAssertion.textIncludes='正在加载';fs.writeFileSync(badInput,JSON.stringify(badSpec));
  const captureFile=path.join(dir,'evidence/runtime-browser-capture.json'),captureBytes=fs.readFileSync(captureFile);
  try {fs.appendFileSync(captureFile,' ');assert.ok(route(['status',project,id,session]).executionDirective?.blockingOperation,'changed failure evidence must not authorize a retry');} finally {fs.writeFileSync(captureFile,captureBytes);}
  const corrected=route(['status',project,id,session]);
  assert.equal(corrected.executionDirective?.blockingOperation,null,'corrected capture input must allow a controlled retry');
  const retryAuth=route(['authorize',project,id,session,'verify']);
  const retried=run('apex-action.mjs',['run',project,id,session,retryAuth.authorizationRef,'verify','browser-capture.mjs','capture',dir,'http://127.0.0.1:'+port+'/',badInput]);
  assert.equal(retried.status,0,retried.stderr||retried.stdout);
  }
  {
  const offscreen=JSON.parse(fs.readFileSync(formalSpec));offscreen.screens[0].stateAssertion={name:'loading',selector:'#offscreen-state',textIncludes:'不可见状态'};
  const input=put('offscreen-state-browser-spec.json',offscreen),auth=route(['authorize',project,id,session,'verify']);
  const result=run('apex-action.mjs',['run',project,id,session,auth.authorizationRef,'verify','browser-capture.mjs','capture',dir,'http://127.0.0.1:'+port+'/',input]);
  assert.notEqual(result.status,0,'an offscreen state must not count as visible');
  const capture=JSON.parse(fs.readFileSync(path.join(dir,'evidence/runtime-browser-capture.json')));
  assert.equal(capture.evidence[0].stateObservationStatus,'element-offscreen');
  }
  {
  const transparent=JSON.parse(fs.readFileSync(formalSpec));transparent.screens[0].stateAssertion={name:'loading',selector:'#transparent-state',textIncludes:'透明状态'};
  const input=put('transparent-state-browser-spec.json',transparent),auth=route(['authorize',project,id,session,'verify']);
  const result=run('apex-action.mjs',['run',project,id,session,auth.authorizationRef,'verify','browser-capture.mjs','capture',dir,'http://127.0.0.1:'+port+'/',input]);
  assert.notEqual(result.status,0,'a transparent state must not count as visible');
  const capture=JSON.parse(fs.readFileSync(path.join(dir,'evidence/runtime-browser-capture.json')));
  assert.equal(capture.evidence[0].stateObservationStatus,'element-transparent');
  }
  throw Error('APEX_REAL_STATE_OBSERVATION_VERIFIED');`);
  fs.writeFileSync(file, source);
  const run = spawnSync(process.execPath, [file], { env: { ...process.env, CODEX_HOME: home }, encoding: 'utf8', timeout: 900000, maxBuffer: 8 * 1024 * 1024 });
  assert.notEqual(run.status, 0);
  assert.ok((run.stderr || '').includes('APEX_REAL_STATE_OBSERVATION_VERIFIED'), (run.stderr || run.stdout || run.error?.message || '').slice(-4000));
  console.log(JSON.stringify({ status: 'passed', scope: 'controlled real-browser loading observation and wrong-state rejection' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
