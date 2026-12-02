import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-runtime-watch-browser-'));
const id = 'watch', session = 'watch-session', runDir = path.join(project, '.apex', 'runs', id);
const run = (script, args) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { encoding: 'utf8', timeout: 150000, maxBuffer: 4 * 1024 * 1024 });
const ok = (result, label) => { if (result.status !== 0) throw new Error(`${label}: ${(result.stderr || result.stdout).slice(0, 2000)}`); return JSON.parse(result.stdout); };
const route = args => ok(run('apex-router.mjs', args), args[0]);
const put = (name, value) => { const file = path.join(runDir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); return file; };
const action = (script, args) => { const authorization = route(['authorize', project, id, session, 'collect_existing_baseline']); return run('apex-action.mjs', ['run', project, id, session, authorization.authorizationRef, 'collect_existing_baseline', script, ...args]); };
let server;
try {
  fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ scripts: { start: 'node server.js' } }));
  const entry = path.join(project, 'server.js');
  fs.writeFileSync(entry, 'const resourceRoute = "enabled";\n');
  fs.writeFileSync(path.join(project, 'index.html'), '<!doctype html><html><head><link rel="stylesheet" href="/dynamic.css"></head><body><main><h1>Workspace</h1></main></body></html>');
  // This synthetic service reads the declared file to emulate a mutable resource
  // route. It intentionally does not claim the declared file is the listener.
  server = spawn(process.execPath, ['-e', `const http=require('http'),fs=require('fs'),path=require('path');const root=process.argv[1];http.createServer((req,res)=>{if(req.url==='/dynamic.css'){if(!fs.readFileSync(path.join(root,'server.js'),'utf8').includes('"enabled"')){res.writeHead(404).end();return}res.setHeader('Content-Type','text/css');res.end('body{color:#222}');return}res.setHeader('Content-Type','text/html');res.end(fs.readFileSync(path.join(root,'index.html')))}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})`, project], { stdio: ['ignore', 'pipe', 'pipe'] });
  const port = await new Promise((resolve, reject) => { server.stdout.once('data', chunk => resolve(Number(String(chunk).trim()))); server.once('error', reject); server.once('exit', code => reject(new Error(`fixture server exited: ${code}`))); });
  const url = `http://127.0.0.1:${port}/`;
  route(['intake', project, id, 'existing', 'standard', 'interactive', session, '确认调用 APEX']);
  ok(action('project-intake.mjs', ['scan', runDir, project]), 'inventory');
  const inventoryFile = path.join(runDir, 'project-inventory.json'), inventoryBefore = fs.readFileSync(inventoryFile);
  const unchangedInventory = ok(action('project-intake.mjs', ['scan', runDir, project]), 'unchanged inventory');
  assert.equal(unchangedInventory.reused, true); assert.deepEqual(fs.readFileSync(inventoryFile), inventoryBefore);
  const alteredInventory = JSON.parse(inventoryBefore); alteredInventory.capturedAt = '2001-01-01T00:00:00.000Z'; fs.writeFileSync(inventoryFile, JSON.stringify(alteredInventory));
  assert.throws(() => route(['authorize', project, id, session, 'collect_existing_baseline']), /registered-artifact-hash-mismatch/, 'tampered inventory must be stopped before reuse');
  fs.writeFileSync(inventoryFile, inventoryBefore);
  fs.writeFileSync(path.join(project, 'settings.html'), '<!doctype html><main>settings</main>');
  const changedInventory = ok(action('project-intake.mjs', ['scan', runDir, project]), 'changed inventory');
  assert.notEqual(changedInventory.reused, true); assert.notDeepEqual(fs.readFileSync(inventoryFile), inventoryBefore);
  const publications = path.join(runDir, 'cache', 'inventory-publications');
  for (const name of fs.readdirSync(publications)) { const folder = path.join(publications, name); assert.equal(fs.existsSync(path.join(folder, 'prepared.json')), false, 'successful inventory writes must finalize their journal'); assert.equal(fs.existsSync(path.join(folder, 'prior.bin')), false, 'successful writes must release temporary backups'); }
  assert.deepEqual(fs.readdirSync(publications), ['archive'], 'completed journals must not accumulate in the active scan directory');
  fs.unlinkSync(path.join(project, 'settings.html')); ok(action('project-intake.mjs', ['scan', runDir, project]), 'restored inventory');
  const scope = put('baseline-code-scope-input.json', { routes: ['/'], codeEntrypoints: ['index.html'] });
  ok(action('existing-code-reference.mjs', ['capture', runDir, project, scope]), 'reference');
  const reference = JSON.parse(fs.readFileSync(path.join(runDir, 'code-reference.json')));
  assert.ok(reference.unresolvedResources.some(item => item.reference === '/dynamic.css'));
  const spec = put('browser-spec.json', { screens: [{ id: 'desktop', route: '/', width: 1440, height: 900 }] });
  assert.equal((await fetch(new URL('dynamic.css', url))).status, 200);
  ok(action('browser-capture.mjs', ['capture', runDir, url, spec]), 'first capture');
  const first = JSON.parse(fs.readFileSync(path.join(runDir, 'evidence/existing-browser-capture.json')));
  assert.equal(first.sourceSnapshot.runtimeWatch.status, 'observed-declaration');
  assert.equal(first.sourceSnapshot.runtimeWatch.entry, 'server.js');
  const snapshotFile = path.join(runDir, first.sourceSnapshot.runtimeSourceSnapshot.path);
  const originalSnapshot = fs.readFileSync(snapshotFile);
  assert.deepEqual(originalSnapshot, fs.readFileSync(entry));
  assert.equal(route(['status', project, id, session]).executionDirective.currentStep.id, 'freeze-existing-baseline');
  fs.writeFileSync(entry, 'const resourceRoute = "disabled";\n');
  assert.equal((await fetch(new URL('dynamic.css', url))).status, 404);
  assert.equal(route(['status', project, id, session]).executionDirective.currentStep.id, 'capture-existing-browser-baseline');
  const stale = action('baseline-collector.mjs', ['capture', runDir, put('unused-baseline.json', {}), project]);
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr + stale.stdout, /declared runtime entry observation changed/);
  ok(action('browser-capture.mjs', ['capture', runDir, url, spec]), 'recapture with changed declared entry');
  const second = JSON.parse(fs.readFileSync(path.join(runDir, 'evidence/existing-browser-capture.json')));
  assert.notEqual(second.sourceSnapshot.runtimeWatch.sha256, first.sourceSnapshot.runtimeWatch.sha256);
  assert.deepEqual(fs.readFileSync(snapshotFile), originalSnapshot, 'recapture must retain the original source snapshot');
  assert.deepEqual(fs.readFileSync(path.join(runDir, second.sourceSnapshot.runtimeSourceSnapshot.path)), fs.readFileSync(entry));
  assert.equal(route(['status', project, id, session]).executionDirective.currentStep.id, 'freeze-existing-baseline');
  fs.appendFileSync(path.join(runDir, second.sourceSnapshot.runtimeSourceSnapshot.path), 'tampered');
  assert.equal(route(['status', project, id, session]).executionDirective.currentStep.id, 'existing-runtime-watch-blocked', 'tampered source snapshot must not trigger an endless recapture');
  console.log(JSON.stringify({ status: 'passed', coverage: 'pre-approval declared-entry drift, stale freeze rejection and changed-input recapture; synthetic service' }));
} finally {
  if (server) server.kill('SIGTERM');
  fs.rmSync(project, { recursive: true, force: true });
}
