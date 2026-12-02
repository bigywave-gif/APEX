#!/usr/bin/env node
// Exercise a real observed non-default state through the full synthetic delivery.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/private/tmp' : os.tmpdir(), 'apex-state-delivery-'));
const home = path.join(root, 'home'), core = path.join(home, 'apex/APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
try {
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const file = path.join(core, 'scripts/product-to-demo-browser-test.mjs');
  let source = fs.readFileSync(file, 'utf8');
  const htmlMarker = ' const formalHtml=sandboxHtml.replace(';
  assert.equal(source.split(htmlMarker).length, 2);
  source = source.replace(htmlMarker, ' let formalHtml=sandboxHtml.replace(');
  const writeMarker = " fs.writeFileSync(path.join(project,'index.html'),formalHtml);";
  assert.equal(source.split(writeMarker).length, 2);
  source = source.replace(writeMarker, ` formalHtml=formalHtml.replace('</body>', '<script>if(location.search.includes("fixture=loading")){const d=document.createElement("div");d.id="fixture-loading";d.textContent="正在加载任务";document.body.appendChild(d)}</script></body>');\n${writeMarker}`);
  const rangeMarker = "screens:[{id:'desktop',route:'/',width:1440,height:900},{id:'mobile',route:'/?view=reports',width:390,height:844},...ranges]";
  assert.equal(source.split(rangeMarker).length, 2);
  source = source.replace(rangeMarker, "screens:[{id:'desktop',route:'/',width:1440,height:900},{id:'mobile',route:'/?view=reports',width:390,height:844},{id:'loading',route:'/?fixture=loading',width:1440,height:900,stateAssertion:{name:'loading',selector:'#fixture-loading',textIncludes:'正在加载任务'}},...ranges]");
  const stateMarker = "...['loading','empty','error','permission-denied'].map(name=>({name,applicable:false,result:'not-applicable',reason:'合成的静态测试页面没有对应业务状态。'}))";
  assert.equal(source.split(stateMarker).length, 2);
  source = source.replace(stateMarker, "{name:'loading',applicable:true,result:'passed',screenshot:screenshots.get('loading')},...['empty','error','permission-denied'].map(name=>({name,applicable:false,result:'not-applicable',reason:'合成的静态测试页面没有对应业务状态。'}))");
  const verifyMarker = " invoke('verify','stability-evidence.mjs',['verify',dir,put('greenfield-matrix-input.json',matrix)]);";
  assert.equal(source.split(verifyMarker).length, 2);
  source = source.replace(verifyMarker, ` const wrongState=structuredClone(matrix);wrongState.states.find(x=>x.name==='loading').screenshot=screenshots.get('desktop');
 const wrongAuth=route(['authorize',project,id,session,'verify']);
 const wrongResult=run(action,['run',project,id,session,wrongAuth.authorizationRef,'verify','stability-evidence.mjs','verify',dir,put('wrong-state-matrix.json',wrongState)]);
 assert.notEqual(wrongResult.status,0);assert.match(wrongResult.stderr,/matching visible browser observation: loading/);
${verifyMarker}`);
  const gateMarker = "const gate3Auth=route(['authorize',project,id,session,'open_gate3']);";
  assert.equal(source.split(gateMarker).length, 2);
  source = source.replace(gateMarker, `const stateImage=path.join(dir,screenshots.get('loading')),imageBytes=fs.readFileSync(stateImage);
 try {
   fs.appendFileSync(stateImage,'changed');
   const stale=run(router,['authorize',project,id,session,'open_gate3']);
   assert.notEqual(stale.status,0,'changed state screenshot must block Gate 3');
   assert.notEqual(JSON.parse(fs.readFileSync(path.join(dir,'state.json'))).gates.gate3.status,'passed');
 } finally { fs.writeFileSync(stateImage,imageBytes); }
 ${gateMarker}`);
  fs.writeFileSync(file, source);
  const run = spawnSync(process.execPath, [file], { env: { ...process.env, CODEX_HOME: home }, encoding: 'utf8', timeout: 1200000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(run.status, 0, (run.stderr || run.stdout || run.error?.message || '').slice(-4000));
  const result = JSON.parse(run.stdout.trim().split('\n').at(-1));
  assert.equal(result.status, 'passed');
  for (const role of ['product-manager', 'ui-designer', 'frontend-engineer']) assert.ok(result.reviewRoles.includes(role));
  console.log(JSON.stringify({ status: 'passed', scope: 'observed loading state, wrong-state and stale screenshot rejection, three professional reviews and simulated Gate 3' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
