import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { agentRuntimeStatus } from './run-ledger.mjs';
import { continuationProgress } from './continuation-progress.mjs';
import { PREBASELINE_REVIEWER_ID, prebaselineObservationBinding } from './prebaseline-import-review.mjs';
import { prebaselineIndependentReviewBatchContext, validatePrebaselineIndependentReview } from './prebaseline-independent-review-context.mjs';
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-prebaseline-route-'));
const run = 'route', session = 'route-session', dir = path.join(project, '.apex/runs', run);
function call(script, args, succeeds = true) {
  const result = spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { encoding: 'utf8', timeout: 30000 });
  if (!succeeds) { assert.notEqual(result.status, 0, result.stdout); return result; }
  assert.equal(result.status, 0, `${script}: ${result.stderr || result.stdout}`); return JSON.parse(result.stdout);
}
function action(script, args, succeeds = true) {
  const auth = call('apex-router.mjs', ['authorize', project, run, session, 'collect_existing_baseline']);
  return call('apex-action.mjs', ['run', project, run, session, auth.authorizationRef, 'collect_existing_baseline', script, ...args], succeeds);
}
const status = () => call('apex-router.mjs', ['status', project, run, session]).executionDirective;
try {
  if (process.env.APEX_TEST_PREBASELINE_BUILD === '1') fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ scripts: { build: 'node main.js' } }));
  fs.writeFileSync(path.join(project, 'index.html'), '<script src="/main.js"></script>');
  const source = path.join(project, 'main.js'), original = "try { require('./optional-module'); } catch (error) {}\n" + (process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_RECOVERY === '1' ? "if(typeof process !== 'undefined' && process.env.CI) require('apex-fixture-dependency');\n" : '') + (process.env.APEX_TEST_PREBASELINE_BUILD_FAIL === '1' ? "if(typeof process !== 'undefined' && process.env.CI) { console.error('fixture-build-diagnostic'); process.exit(7); }\n" : '') + (process.env.APEX_TEST_PREBASELINE_BUILD_ISOLATION === '1' ? `if(typeof process !== 'undefined' && process.env.CI){try{require('fs').writeFileSync(${JSON.stringify(path.join(project, 'forbidden.txt'))},'x');process.exitCode=9}catch(e){if(!['EPERM','EACCES'].includes(e.code))process.exitCode=8}}\n` : '') + (process.env.APEX_TEST_PREBASELINE_BUILD_SERVICE_CHANGE === '1' || process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_CHANGE === '1' ? "if(typeof process !== 'undefined' && process.env.CI) { require('fs').writeFileSync('build-started','yes'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,6000); }\n" : '') + (process.env.APEX_TEST_PREBASELINE_POST === '1' ? "fetch('/write',{method:'POST'}).catch(()=>{});\n" : '') + (process.env.APEX_TEST_PREBASELINE_JSERROR === '1' ? "throw new Error('fixture failure');\n" : '') + (process.env.APEX_TEST_PREBASELINE_BIG === '1' ? `/*${'x'.repeat(4 * 1024 * 1024)}*/` : '');
  fs.writeFileSync(source, original);
  if (process.env.APEX_TEST_PREBASELINE_DOCUMENT_MATCH === '1') fs.writeFileSync(path.join(project, 'index.html'), original);
  if (process.env.APEX_TEST_PREBASELINE_IDENTICAL_SOURCES === '1') fs.writeFileSync(path.join(project, 'other.js'), original);
  call('apex-router.mjs', ['intake', project, run, 'existing', 'standard', 'interactive', session, '确认调用 APEX']);
  action('project-intake.mjs', ['scan', dir, project]);
  const scope = path.join(dir, 'scope.json'); fs.writeFileSync(scope, JSON.stringify({ routes: process.env.APEX_TEST_PREBASELINE_DUPLICATE === '1' ? ['/', '/'] : ['/'], codeEntrypoints: process.env.APEX_TEST_PREBASELINE_IDENTICAL_SOURCES === '1' ? ['index.html', 'other.js'] : process.env.APEX_TEST_PREBASELINE_DOCUMENT_MATCH === '1' ? ['index.html', 'main.js'] : ['index.html'] }));
  assert.match(action('existing-code-reference.mjs', ['capture', dir, project, scope], false).stderr, /APEX_UNRESOLVED_LOCAL_IMPORTS/);
  assert.equal(status().currentStep.id, 'inspect-unresolved-imports');
  assert.equal(status().remediatingFailure.category, 'unresolved-local-import');
  action('existing-code-reference.mjs', ['inspect-imports', dir, project, scope]);
  assert.equal(status().currentStep.id, 'prebaseline-role-select');
  action('role-advisory.mjs', ['select', dir, 'prebaseline']);
  const selection = JSON.parse(fs.readFileSync(path.join(dir, 'advisories/prebaseline/selection.json')));
  const job = selection.agentJobs[PREBASELINE_REVIEWER_ID]; assert.ok(job);
  assert.equal(status().currentStep.id, 'prebaseline-role-record');
  fs.appendFileSync(source, '// changed\n');
  assert.equal(status().currentStep.id, 'prebaseline-role-repair', 'stale queued work must be reconciled before recapture');
  fs.writeFileSync(source, original);
  const claim = action('agent-runtime.mjs', ['claim', dir, job, 'prebaseline', 'route_fixture_claim_01']);
  fs.appendFileSync(source, '// changed while running\n');
  assert.equal(status().currentStep.id, 'prebaseline-role-wait', 'a live stale job must not be duplicated');
  assert.equal(status().actionAuthorization.runner, 'host-controlled-wait', 'a live role must be awaited rather than dispatched again');
  assert.equal(status().actionAuthorization.required, false, 'waiting for a role must not request a new controlled action');
  assert.equal(status().actionAuthorization.mode, 'wait-for-existing-role-and-recheck-router');
  assert.equal(status().currentStep.execution.executor.kind, 'host-controlled-implementation', 'the workflow contract must also describe waiting rather than a guarded dispatch');
  const stop = spawnSync(process.execPath, [path.join(core, 'scripts/codex-stop-continuation.mjs')], { input: JSON.stringify({ cwd: project, session_id: session }), encoding: 'utf8', timeout: 30000 });
  assert.equal(stop.status, 0);
  assert.match(JSON.parse(stop.stdout).reason, /等待既有任务状态变化/);
  const stallPath = path.join(dir, 'hook-continuation-stall.json');
  for (let i = 0; i < 3; i++) {
    const record = JSON.parse(fs.readFileSync(stallPath)); record.updatedAt = new Date(Date.now() - 20000).toISOString(); fs.writeFileSync(stallPath, JSON.stringify(record));
    const next = spawnSync(process.execPath, [path.join(core, 'scripts/codex-stop-continuation.mjs')], { input: JSON.stringify({ cwd: project, session_id: session }), encoding: 'utf8', timeout: 30000 });
    assert.equal(JSON.parse(next.stdout).decision, 'block', 'a bounded wait on a valid lease must remain eligible to continue');
    assert.equal(status().blockingOperation, null, 'an unchanged but valid in-flight role must not be declared stalled merely for waiting');
  }
  assert.ok(Date.parse(status().actionAuthorization.waitLeaseExpiresAt) > Date.now(), 'the wait must bind the current role lease');
  for (let i = 0; i < 2; i++) spawnSync(process.execPath, [path.join(core, 'scripts/codex-stop-continuation.mjs')], { input: JSON.stringify({ cwd: project, session_id: session }), encoding: 'utf8', timeout: 30000 });
  assert.equal(status().blockingOperation?.category, 'executor-no-progress', 'rapid repeated stops without waiting remain bounded');
  fs.rmSync(stallPath, { force: true });
  spawnSync(process.execPath, [path.join(core, 'scripts/codex-stop-continuation.mjs')], { input: JSON.stringify({ cwd: project, session_id: session }), encoding: 'utf8', timeout: 30000 });
  for (let i = 0; i < 2; i++) {
    const record = JSON.parse(fs.readFileSync(stallPath)); record.waitStartedAt = new Date(Date.now() - 31 * 60000).toISOString(); record.updatedAt = new Date(Date.now() - 20000).toISOString(); fs.writeFileSync(stallPath, JSON.stringify(record));
    spawnSync(process.execPath, [path.join(core, 'scripts/codex-stop-continuation.mjs')], { input: JSON.stringify({ cwd: project, session_id: session }), encoding: 'utf8', timeout: 30000 });
  }
  assert.equal(status().blockingOperation?.category, 'executor-no-progress', 'an unchanged role cannot wait forever beyond the bounded observation period');
  fs.rmSync(stallPath, { force: true });
  fs.writeFileSync(source, original);
  const inspection = selection.inputBindings.find(item => item.artifact === 'unresolvedImportInspection').path;
  const input = path.join(dir, 'review-input.json');
  const advisory = { schemaVersion: '1.0', roleId: PREBASELINE_REVIEWER_ID, stage: 'prebaseline', adapterVersion: '1.0.0', inputBindings: selection.inputBindings, findings: [{ id: 'fixture', classification: 'unverified', statement: '实际运行条件仍需要验证。', evidence: [inspection] }], recommendations: [], importReviews: claim.payload.reviewContext.unresolvedImports.map(item => ({ source: item.source, reference: item.reference, decision: 'optional-candidate', rationale: '代码存在捕获异常的逻辑，但仍需要运行时证据确认实际影响。', sourceExcerpt: 'not present in source' })), execution: { inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture', sessionId: claim.payload.agentSessionId, skillBindings: claim.payload.skillBindings, leaseToken: claim.leaseToken }, status: 'ready' };
  fs.writeFileSync(input, JSON.stringify(advisory));
  assert.match(action('role-advisory.mjs', ['record', dir, 'prebaseline', input], false).stderr, /excerpt is not present/);
  action('agent-runtime.mjs', ['status', dir]);
  assert.equal(status().blockingOperation.category, 'prebaseline-review-failed', 'a later status must not hide a failed role attempt');
  for (const [index, review] of advisory.importReviews.entries()) {
    review.sourceExcerpt = "require('./optional-module')";
    review.reviewedSites = claim.payload.reviewContext.unresolvedImports[index].occurrences.sites.map(site => ({ codeStart: site.codeStart, decision: 'optional-candidate', rationale: '这处引用位于异常捕获逻辑中，仍需要独立运行证据。', sourceExcerpt: "require('./optional-module')" }));
  }
  fs.writeFileSync(input, JSON.stringify(advisory));
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100);
  assert.equal(status().blockingOperation, null, 'changed input permits an authorized retry');
  const retry = action('agent-runtime.mjs', ['claim', dir, job, 'prebaseline', 'route_fixture_claim_02']);
  advisory.execution.leaseToken = retry.leaseToken; fs.writeFileSync(input, JSON.stringify(advisory));
  action('role-advisory.mjs', ['record', dir, 'prebaseline', input]);
  prebaselineObservationBinding(dir, project, inspection);
  assert.equal(status().currentStep.id, 'prebaseline-runtime-observe', 'candidate judgments require independent observations');
  assert.equal(status().blockingOperation, null);
  const initialBinding = prebaselineObservationBinding(dir, project, inspection);
  const database = new DatabaseSync(path.join(dir, 'run-ledger.sqlite'));
  const priorPayload = database.prepare('SELECT payload_json FROM agent_jobs WHERE job_id = ?').get(job).payload_json;
  try {
    const originalPayload = JSON.parse(priorPayload);
    for (const change of [{ reviewPolicy: 'unbound-policy' }, { roleId: 'wrong-role' }, { inputBindings: [] }, { reviewContext: { ...originalPayload.reviewContext, siteReviewPolicy: 'changed' } }]) {
      database.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(JSON.stringify({ ...originalPayload, ...change }), job);
      assert.throws(() => prebaselineObservationBinding(dir, project, inspection), /prebaseline.*(binding|policy|context)/i, 'observation must reject changed role identity, policy or frozen inputs');
    }
  } finally { database.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(priorPayload, job); database.close(); }
  assert.deepEqual(prebaselineObservationBinding(dir, project, inspection), initialBinding);
  if (process.env.APEX_TEST_PREBASELINE_BROWSER === '1') {
    const serverCode = `const http=require('http'),fs=require('fs'),path=require('path');const root=process.argv[1],broken=process.argv[2]==='1',different=process.argv[3]==='1';http.createServer((req,res)=>{if(req.method==='POST'){fs.writeFileSync(path.join(root,'unexpected-post.txt'),'write');res.end('written');return}if(req.url==='/main.js'&&broken&&process.argv[4]!=='2'&&!(fs.existsSync(path.join(root,'resource-restored'))&&(req.method==='HEAD'||process.env.APEX_TEST_PREBASELINE_HEAD_ONLY!=='1'))){res.writeHead(404);res.end('missing');return}if(req.url==='/main.js'&&different){res.setHeader('content-type','text/javascript');res.end('console.log("different source")');return}if(req.url==='/main.js'&&['1','2'].includes(process.argv[4])){fs.writeFileSync(path.join(root,'request-started'),'yes');setTimeout(()=>{if(broken){res.writeHead(404);res.end('missing')}else res.end(fs.readFileSync(path.join(root,'main.js')))},process.argv[4]==='2'?3500:15000);return}const file=req.url==='/main.js'?'main.js':'index.html';res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(path.join(root,file)))}).listen(Number(process.argv[5]) || 0,'127.0.0.1',function(){console.log('http://127.0.0.1:'+this.address().port+'/')});`;
    let server = spawn(process.execPath, ['-e', serverCode, project, process.env.APEX_TEST_PREBASELINE_BROKEN || '0', process.env.APEX_TEST_PREBASELINE_WRONG_SOURCE || '0', process.env.APEX_TEST_PREBASELINE_CANCEL || '0'], { cwd: process.env.APEX_TEST_PREBASELINE_OWNERSHIP === '1' ? project : core, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      const url = await new Promise((resolve, reject) => { let value = ''; server.stdout.on('data', chunk => { value += chunk; if (value.includes('\n')) resolve(value.trim()); }); server.on('error', reject); server.on('exit', code => reject(new Error(`fixture server exited: ${code}`))); });
      if (process.env.APEX_TEST_PREBASELINE_POLICY_RACE === '1') {
        const auth = call('apex-router.mjs', ['authorize', project, run, session, 'collect_existing_baseline']);
        const child = spawn(process.execPath, [path.join(core, 'scripts/apex-action.mjs'), 'run', project, run, session, auth.authorizationRef, 'collect_existing_baseline', 'prebaseline-import-runtime.mjs', 'observe', dir, url], { stdio: ['ignore', 'pipe', 'pipe'] });
        let errors = ''; child.stderr.on('data', value => { errors += value; });
        const done = new Promise(resolve => child.on('close', code => resolve(code))), deadline = Date.now() + 30000;
        while (!fs.existsSync(path.join(project, 'request-started')) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        assert.ok(fs.existsSync(path.join(project, 'request-started')), 'browser observation must begin before the role policy changes');
        const db = new DatabaseSync(path.join(dir, 'run-ledger.sqlite')), originalPayload = db.prepare('SELECT payload_json FROM agent_jobs WHERE job_id = ?').get(job).payload_json;
        try {
          db.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(JSON.stringify({ ...JSON.parse(originalPayload), reviewPolicy: 'unbound-policy' }), job);
          assert.notEqual(await done, 0); assert.match(errors, /prebaseline job policy or context binding changed/);
          const evidence = path.join(dir, 'evidence/prebaseline-runtime');
          assert.ok(!fs.existsSync(evidence) || !fs.readdirSync(evidence).length, 'changed role policy must not publish observation evidence');
        } finally { db.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(originalPayload, job); db.close(); }
        console.log(JSON.stringify({ status: 'passed', test: 'prebaseline-policy-change-during-observation' }));
      } else if (process.env.APEX_TEST_PREBASELINE_CANCEL === '1') {
        const auth = call('apex-router.mjs', ['authorize', project, run, session, 'collect_existing_baseline']);
        const child = spawn(process.execPath, [path.join(core, 'scripts/apex-action.mjs'), 'run', project, run, session, auth.authorizationRef, 'collect_existing_baseline', 'prebaseline-import-runtime.mjs', 'observe', dir, url], { stdio: ['ignore', 'pipe', 'pipe'] });
        const done = new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal })));
        const deadline = Date.now() + 30000;
        while (!fs.existsSync(path.join(project, 'request-started')) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        assert.ok(fs.existsSync(path.join(project, 'request-started')), 'browser must reach the delayed response before cancellation');
        call('apex-router.mjs', ['cancel', project, run, session, '取消当前执行']);
        const result = await Promise.race([done, new Promise((_, reject) => setTimeout(() => reject(new Error('cancelled browser observation did not stop')), 15000))]);
        assert.notEqual(result.code, 0);
        if (process.platform === 'darwin') {
          const browserSession = `apex-prebaseline-${crypto.createHash('sha1').update(fs.realpathSync(dir)).digest('hex').slice(0, 12)}`;
          const daemonPids = () => spawnSync('/bin/ps', ['-A', '-o', 'pid=,command='], { encoding: 'utf8' }).stdout.split('\n').filter(line => line.includes('cliDaemon.js') && line.includes(browserSession)).map(line => Number(line.trim().split(/\s+/)[0]));
          const stopDeadline = Date.now() + 35000;
          while (daemonPids().length && Date.now() < stopDeadline) await new Promise(resolve => setTimeout(resolve, 200));
          const remaining = daemonPids();
          for (const pid of remaining) { try { process.kill(pid, 'SIGTERM'); } catch {} }
          assert.deepEqual(remaining, [], 'cancelled observation must close its browser daemon');
        }
        const evidenceDir = path.join(dir, 'evidence/prebaseline-runtime');
        assert.ok(!fs.existsSync(evidenceDir) || !fs.readdirSync(evidenceDir).some(name => name.endsWith('.json')), 'cancelled observation must not produce evidence');
      } else {
      const observed = action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
      assert.equal(observed.status, 'observed'); assert.equal(observed.permitsBaseline, false);
      const evidence = JSON.parse(fs.readFileSync(observed.observation)), sourceResult = evidence.sources.find(item => item.source === 'main.js');
      assert.equal(evidence.routes.length, 1, 'duplicate target routes must be observed once');
      assert.equal(evidence.serviceOwnership, process.env.APEX_TEST_PREBASELINE_OWNERSHIP === '1' && process.platform === 'darwin' ? 'project-cwd-observed' : 'unverified'); assert.ok(evidence.limitations.includes('not-a-build-result-or-an-import-exception'));
      const expectedLoaded = process.env.APEX_TEST_PREBASELINE_BROKEN !== '1' && process.env.APEX_TEST_PREBASELINE_BIG !== '1' && process.env.APEX_TEST_PREBASELINE_WRONG_SOURCE !== '1' && process.env.APEX_TEST_PREBASELINE_IDENTICAL_SOURCES !== '1' && process.env.APEX_TEST_PREBASELINE_DOCUMENT_MATCH !== '1';
      assert.ok(sourceResult); assert.equal(Boolean(sourceResult.loadedAt.length), expectedLoaded);
      if (process.env.APEX_TEST_PREBASELINE_DOCUMENT_MATCH === '1') assert.ok(evidence.routes[0].matchedResponses.some(item => item.path === '/' && item.resourceType === 'document'), 'matching bytes must actually be served as a document');
      if (process.env.APEX_TEST_PREBASELINE_IDENTICAL_SOURCES === '1') {
        const other = evidence.sources.find(item => item.source === 'other.js');
        assert.ok(other); assert.equal(sourceResult.matchStatus, 'ambiguous-identical-source'); assert.equal(other.matchStatus, 'ambiguous-identical-source');
        assert.deepEqual(other.loadedAt, []); assert.ok(evidence.routes[0].matchedResponses.some(item => item.path === '/main.js'), 'the shared hash must actually be observed in the browser');
      }
      if (process.env.APEX_TEST_PREBASELINE_BROKEN === '1') assert.ok(evidence.routes[0].failedResources.some(item => item.status === 404));
      if (process.env.APEX_TEST_PREBASELINE_POST === '1') { assert.ok(evidence.routes[0].blockedRequests.some(item => item.method === 'POST')); assert.equal(fs.existsSync(path.join(project, 'unexpected-post.txt')), false); }
      if (process.env.APEX_TEST_PREBASELINE_JSERROR === '1') assert.ok(evidence.routes[0].pageErrors > 0, 'uncaught page errors must be observed');
      if (process.env.APEX_TEST_PREBASELINE_BIG === '1') { assert.equal(evidence.routes[0].overflow, true); assert.equal(evidence.routes[0].status, 'incomplete'); }
      if (process.env.APEX_TEST_PREBASELINE_SAME_PROCESS_RECOVERY === '1') {
        assert.equal(process.env.APEX_TEST_PREBASELINE_BROKEN, '1');
        assert.equal(evidence.serviceOwnership, 'project-cwd-observed');
        assert.notEqual(status().currentStep.id, 'prebaseline-runtime-observe', 'unchanged failure must not repeat');
        fs.writeFileSync(path.join(project, 'resource-restored'), 'ready');
        assert.equal(status().currentStep.id, 'prebaseline-runtime-observe', 'a changed failed resource on the same service permits one observation');
        const retried = action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
        assert.notEqual(retried.observation, observed.observation);
        const retriedEvidence = JSON.parse(fs.readFileSync(retried.observation));
        assert.equal(Boolean(retriedEvidence.sources.find(item => item.source === 'main.js').loadedAt.length), process.env.APEX_TEST_PREBASELINE_HEAD_ONLY !== '1');
        assert.notEqual(status().currentStep.id, 'prebaseline-runtime-observe', 'unchanged resource state must not trigger another observation');
        assert.equal(status().blockingOperation.category, 'unresolved-local-import', 're-observation does not authorize an exception');
        if (process.env.APEX_TEST_PREBASELINE_RESOURCE_FLAP === '1') {
          fs.unlinkSync(path.join(project, 'resource-restored'));
          assert.equal(status().currentStep.id, 'prebaseline-runtime-observe');
          action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
          fs.writeFileSync(path.join(project, 'resource-restored'), 'ready');
          const capped = status();
          assert.notEqual(capped.currentStep.id, 'prebaseline-runtime-observe', 'flapping resource signals must not produce unlimited retries');
          assert.equal(capped.blockingOperation.professionalReview.runtimeObservation.resourceRetryLimitReached, true);
        }
      } else if (process.env.APEX_TEST_PREBASELINE_SERVICE_RECOVERY === '1') {
        assert.equal(process.env.APEX_TEST_PREBASELINE_BROKEN, '1');
        assert.equal(status().blockingOperation.category, 'unresolved-local-import');
        assert.notEqual(status().currentStep.id, 'prebaseline-runtime-observe', 'unchanged failed input must not repeat');
        const stopped = new Promise(resolve => server.once('exit', resolve)); server.kill('SIGTERM'); await stopped;
        server = spawn(process.execPath, ['-e', serverCode, project, process.env.APEX_TEST_PREBASELINE_RECOVERY_STILL_BROKEN === '1' ? '1' : '0', '0', '2', new URL(url).port], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
        await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', code => reject(new Error(`replacement server exited: ${code}`))); });
        assert.equal(status().currentStep.id, 'prebaseline-runtime-observe', 'a proven replacement service permits one new observation');
        const auth = call('apex-router.mjs', ['authorize', project, run, session, 'collect_existing_baseline']);
        const active = spawn(process.execPath, [path.join(core, 'scripts/apex-action.mjs'), 'run', project, run, session, auth.authorizationRef, 'collect_existing_baseline', 'prebaseline-import-runtime.mjs', 'observe', dir, url], { stdio: ['ignore', 'pipe', 'pipe'] });
        let output = '', errors = ''; active.stdout.on('data', value => { output += value; }); active.stderr.on('data', value => { errors += value; });
        const finished = new Promise(resolve => active.on('close', code => resolve(code)));
        const deadline = Date.now() + 30000;
        while (!fs.existsSync(path.join(project, 'request-started')) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        assert.ok(fs.existsSync(path.join(project, 'request-started')), 'replacement observation must be running');
        assert.equal(status().currentStep.id, 'prebaseline-operation-wait', 'a live observation must not be dispatched twice');
        assert.equal(await finished, 0, errors || output);
        const repeated = JSON.parse(output);
        assert.notEqual(repeated.observation, observed.observation);
        const latest = JSON.parse(fs.readFileSync(repeated.observation));
        assert.equal(latest.serviceOwnership, 'project-cwd-observed');
        assert.equal(Boolean(latest.sources.find(item => item.source === 'main.js').loadedAt.length), process.env.APEX_TEST_PREBASELINE_RECOVERY_STILL_BROKEN !== '1');
        if (process.env.APEX_TEST_PREBASELINE_RECOVERY_STILL_BROKEN === '1') assert.notEqual(status().currentStep.id, 'prebaseline-runtime-observe', 'the same replacement service failure must not be retried repeatedly');
        assert.equal(status().blockingOperation.category, 'unresolved-local-import', 'new observation does not authorize an exception');
        assert.equal(status().blockingOperation.professionalReview.runtimeObservation.reference, path.relative(fs.realpathSync(dir), fs.realpathSync(repeated.observation)));
      } else if (process.env.APEX_TEST_PREBASELINE_CLEAN_RESTART === '1') {
        assert.equal(evidence.serviceOwnership, 'project-cwd-observed'); assert.equal(sourceResult.loadedAt.length > 0, true);
        const stopped = new Promise(resolve => server.once('exit', resolve)); server.kill('SIGTERM'); await stopped;
        server = spawn(process.execPath, ['-e', serverCode, project, '0', '1', '0', new URL(url).port], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
        await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', code => reject(new Error(`replacement server exited: ${code}`))); });
        assert.equal(status().currentStep.id, 'prebaseline-runtime-observe', 'a clean observation must be refreshed after a proven service replacement');
        const replacement = action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
        assert.notEqual(replacement.observation, observed.observation);
        assert.equal(JSON.parse(fs.readFileSync(replacement.observation)).sources.find(item => item.source === 'main.js').loadedAt.length, 0, 'replacement content must be observed instead of the old source');
        assert.notEqual(status().currentStep.id, 'prebaseline-runtime-observe', 'unchanged replacement failure must not be observed repeatedly');
      } else if (process.env.APEX_TEST_PREBASELINE_BUILD_SERVICE_CHANGE === '1' || process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_CHANGE === '1') {
        assert.equal(status().currentStep.id, 'prebaseline-build-observe');
        const auth = call('apex-router.mjs', ['authorize', project, run, session, 'collect_existing_baseline']);
        const active = spawn(process.execPath, [path.join(core, 'scripts/apex-action.mjs'), 'run', project, run, session, auth.authorizationRef, 'collect_existing_baseline', 'prebaseline-import-build.mjs', 'observe', dir], { stdio: ['ignore', 'pipe', 'pipe'] });
        let output = '', errors = ''; active.stdout.on('data', value => { output += value; }); active.stderr.on('data', value => { errors += value; });
        const finished = new Promise(resolve => active.on('close', code => resolve(code)));
        const cache = path.join(dir, 'cache/prebaseline-build'), deadline = Date.now() + 30000;
        const started = () => fs.existsSync(cache) && fs.readdirSync(cache).some(name => fs.existsSync(path.join(cache, name, 'workspace/build-started')));
        while (!started() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        assert.ok(started(), 'the isolated build must start before the service is replaced');
        if (process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_CHANGE === '1') fs.mkdirSync(path.join(project, 'node_modules'));
        else {
          const stopped = new Promise(resolve => server.once('exit', resolve)); server.kill('SIGTERM'); await stopped;
          server = spawn(process.execPath, ['-e', serverCode, project, '0', '1', '0', new URL(url).port], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
          await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); server.once('exit', code => reject(new Error(`replacement server exited: ${code}`))); });
        }
        const exit = await finished;
        const buildEvidence = path.join(dir, 'evidence/prebaseline-build');
        if (process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_CHANGE === '1') {
          assert.equal(exit, 0, errors || output);
          const invalidated = JSON.parse(fs.readFileSync(JSON.parse(output).observation));
          assert.equal(invalidated.buildStatus, 'failed-or-incomplete'); assert.equal(invalidated.reason, 'dependency-root-changed-during-build');
          assert.equal(status().currentStep.id, 'prebaseline-build-observe');
          const retried = action('prebaseline-import-build.mjs', ['observe', dir]);
          assert.equal(retried.buildStatus, 'passed'); assert.equal(retried.permitsBaseline, false);
          assert.notEqual(status().currentStep.id, 'prebaseline-build-observe');
        } else {
          assert.notEqual(exit, 0, errors || output); assert.match(errors, /changed during build/);
          assert.ok(!fs.existsSync(buildEvidence) || fs.readdirSync(buildEvidence).length === 0, 'a changed service must not produce build evidence');
        }
        if (process.env.APEX_TEST_PREBASELINE_BUILD_SERVICE_CHANGE === '1') {
          assert.equal(status().currentStep.id, 'prebaseline-runtime-observe', 'after the failed build the new service must be observed rather than reusing old evidence');
          const replacement = action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
          assert.equal(JSON.parse(fs.readFileSync(replacement.observation)).sources.find(item => item.source === 'main.js').loadedAt.length, 0);
        }
      } else if (process.env.APEX_TEST_PREBASELINE_UNVERIFIED_SERVICE === '1') {
        assert.equal(evidence.serviceOwnership, 'unverified');
        const unverified = status();
        assert.notEqual(unverified.currentStep.id, 'prebaseline-build-observe', 'an unverified listener must not authorize a build');
        assert.equal(unverified.blockingOperation.professionalReview.runtimeObservation.serviceCurrent, 'unverified');
      } else if (process.env.APEX_TEST_PREBASELINE_CLEAN_STOP === '1') {
        assert.equal(evidence.serviceOwnership, 'project-cwd-observed');
        const stopped = new Promise(resolve => server.once('exit', resolve)); server.kill('SIGTERM'); await stopped;
        const stoppedStatus = status();
        assert.notEqual(stoppedStatus.currentStep.id, 'prebaseline-build-observe', 'an unavailable listener cannot authorize a build based on stale observation');
        assert.equal(stoppedStatus.blockingOperation.professionalReview.runtimeObservation.serviceCurrent, 'unverified');
      } else {
      if (process.env.APEX_TEST_PREBASELINE_BUILD === '1') {
        assert.equal(status().currentStep.id, 'prebaseline-build-observe');
        const built = action('prebaseline-import-build.mjs', ['observe', dir]);
        let currentBuilt = built;
        assert.equal(built.permitsBaseline, false);
        assert.equal(built.buildStatus, process.platform === 'darwin' ? (process.env.APEX_TEST_PREBASELINE_BUILD_FAIL === '1' || process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_RECOVERY === '1' ? 'failed-or-incomplete' : 'passed') : 'unavailable');
        if (process.env.APEX_TEST_PREBASELINE_BUILD_AFTER_SUCCESS === '1' && process.platform === 'darwin') {
          assert.notEqual(status().currentStep.id, 'prebaseline-build-observe', 'a current successful build must not be repeated');
          assert.equal(status().currentStep.independentReviewInputs.status, 'ready-for-independent-review');
          fs.mkdirSync(path.join(project, 'node_modules'));
          const changed = status();
          assert.equal(changed.currentStep.id, 'prebaseline-build-observe', 'dependency changes must invalidate a previously successful build observation');
          assert.equal(changed.currentStep.professionalReview?.independentReviewInputs, undefined, 'stale build must not expose the old review handoff');
          currentBuilt = action('prebaseline-import-build.mjs', ['observe', dir]);
          assert.equal(currentBuilt.buildStatus, 'passed'); assert.equal(currentBuilt.permitsBaseline, false);
          assert.notEqual(status().currentStep.id, 'prebaseline-build-observe', 'unchanged successful observation must not be repeated');
          if (process.env.APEX_TEST_PREBASELINE_BUILD_SUCCESS_FLAP === '1') {
            fs.mkdirSync(path.join(project, 'node_modules/change-1'));
            assert.equal(status().currentStep.id, 'prebaseline-build-observe');
            currentBuilt = action('prebaseline-import-build.mjs', ['observe', dir]);
            assert.equal(currentBuilt.buildStatus, 'passed');
            fs.mkdirSync(path.join(project, 'node_modules/change-2'));
            const limited = status(); assert.notEqual(limited.currentStep.id, 'prebaseline-build-observe');
            assert.equal(limited.blockingOperation.professionalReview.buildObservation.status, 'stale-dependency-state');
            assert.equal(limited.blockingOperation.professionalReview.buildObservation.dependencyStatus, 'changed');
            assert.equal(limited.blockingOperation.professionalReview.buildObservation.retryLimitReached, true);
          }
        }
        if (process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_RECOVERY === '1' && process.platform === 'darwin') {
          assert.notEqual(status().currentStep.id, 'prebaseline-build-observe', 'an unchanged failed build must not be repeated');
          const dependency = path.join(project, 'node_modules/apex-fixture-dependency'); fs.mkdirSync(dependency, { recursive: true }); fs.writeFileSync(path.join(dependency, 'index.js'), process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_FLAP === '1' ? "throw Error('still broken');\n" : 'module.exports = true;\n');
          assert.equal(status().currentStep.id, 'prebaseline-build-observe', 'an installed dependency must permit a bounded new observation');
          const retried = action('prebaseline-import-build.mjs', ['observe', dir]);
          assert.equal(retried.buildStatus, process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_FLAP === '1' ? 'failed-or-incomplete' : 'passed'); assert.equal(retried.permitsBaseline, false);
          currentBuilt = retried;
          assert.notEqual(status().currentStep.id, 'prebaseline-build-observe', 'an unchanged observation must not be repeated');
          if (process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_FLAP === '1') {
            fs.mkdirSync(path.join(project, 'node_modules/new-entry-1'));
            assert.equal(status().currentStep.id, 'prebaseline-build-observe');
            currentBuilt = action('prebaseline-import-build.mjs', ['observe', dir]);
            assert.equal(currentBuilt.buildStatus, 'failed-or-incomplete');
            fs.mkdirSync(path.join(project, 'node_modules/new-entry-2'));
            const limited = status(); assert.notEqual(limited.currentStep.id, 'prebaseline-build-observe', 'repeated dependency changes must hit the retry limit');
            assert.equal(limited.blockingOperation.professionalReview.buildObservation.retryLimitReached, true);
          }
        }
        if (process.env.APEX_TEST_PREBASELINE_BUILD_FAIL === '1' && process.platform === 'darwin') {
          assert.equal(built.exitCode, 7);
          assert.ok(built.diagnostics, 'failed build must retain its bounded diagnostic output');
          const diagnostics = JSON.parse(fs.readFileSync(built.diagnostics, 'utf8'));
          assert.match(diagnostics.stderr, /fixture-build-diagnostic/);
          assert.equal(fs.statSync(built.diagnostics).mode & 0o777, 0o600);
          const originalDiagnostics = fs.readFileSync(built.diagnostics);
          assert.equal(status().blockingOperation.professionalReview.buildObservation.diagnostics.status, 'verified');
          try { fs.appendFileSync(built.diagnostics, 'tampered'); assert.equal(status().currentStep.id, 'reconcile-run-integrity', 'changed diagnostic evidence must fence the delivery chain'); }
          finally { fs.writeFileSync(built.diagnostics, originalDiagnostics); }
          assert.equal(status().blockingOperation.professionalReview.buildObservation.diagnostics.status, 'verified');
        }
        if (process.env.APEX_TEST_PREBASELINE_BUILD_FAIL !== '1' && process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_RECOVERY !== '1') assert.equal(built.diagnostics, undefined, 'successful builds do not persist unnecessary output');
        assert.equal(fs.existsSync(path.join(project, 'forbidden.txt')), false);
        const expectInputs = currentBuilt.buildStatus === 'passed' && process.env.APEX_TEST_PREBASELINE_BUILD_SUCCESS_FLAP !== '1';
        if (expectInputs) {
          const readyStep = status().currentStep; let inputs = readyStep.independentReviewInputs;
          assert.equal(readyStep.id, 'prebaseline-independent-select'); assert.equal(inputs.status, 'ready-for-independent-review');
          assert.equal(inputs.permitsBaseline, false);
          assert.equal(inputs.evidence.build.reference, path.relative(fs.realpathSync(dir), fs.realpathSync(currentBuilt.observation)));
          let independent = prebaselineIndependentReviewBatchContext(dir, project, inputs, 1);
          assert.equal(independent.permitsBaseline, false); assert.equal(independent.batch.index, 1);
          assert.equal(independent.references.length, 1); assert.equal(independent.references[0].reference, './optional-module');
          assert.ok(independent.inputBindings.some(item => item.artifact === 'analystAdvisory'));
          const analystPath = path.join(dir, independent.inputBindings.find(item => item.artifact === 'analystAdvisory').path), analystBytes = fs.readFileSync(analystPath);
          const analyst = JSON.parse(analystBytes), cited = independent.inputBindings.filter(item => ['unresolvedImportInspection', 'analystAdvisory', 'runtimeObservation', 'buildObservation'].includes(item.artifact)).map(item => item.path);
          const independentResult = { inputsSha256: independent.inputsSha256, batchIndex: 1, items: analyst.importReviews.map(item => ({ source: item.source, reference: item.reference, sites: item.reviewedSites.map(site => ({ codeStart: site.codeStart, decision: 'supports-candidate', candidate: site.decision, rationale: '独立核查当前范围、源码位置和受控运行及构建证据，现记录专业判断。', evidence: cited })) })) };
          if (process.env.APEX_TEST_INDEPENDENT_DISAGREE === '1') independentResult.items[0].sites[0].decision = 'requires-resolution';
          const checked = validatePrebaselineIndependentReview(dir, project, inputs, 1, independentResult);
          assert.equal(checked.supportedSites, process.env.APEX_TEST_INDEPENDENT_DISAGREE === '1' ? 0 : 1); assert.equal(checked.permitsBaseline, false);
          assert.throws(() => validatePrebaselineIndependentReview(dir, project, inputs, 1, independentResult, structuredClone(independent)), /context does not match/, 'unverified cached context cannot replace fresh evidence');
          const missingSite = structuredClone(independentResult); missingSite.items[0].sites = [];
          assert.throws(() => validatePrebaselineIndependentReview(dir, project, inputs, 1, missingSite), /incomplete/);
          const falseCitation = structuredClone(independentResult); falseCitation.items[0].sites[0].evidence = ['invented.json'];
          assert.throws(() => validatePrebaselineIndependentReview(dir, project, inputs, 1, falseCitation), /bound evidence/);
          const disagreement = structuredClone(independentResult); disagreement.items[0].sites[0].decision = 'requires-resolution';
          assert.equal(validatePrebaselineIndependentReview(dir, project, inputs, 1, disagreement).unresolvedSites, 1);
          const wrongCandidate = structuredClone(independentResult); wrongCandidate.items[0].sites[0].decision = 'supports-candidate'; wrongCandidate.items[0].sites[0].candidate = 'shadowed-candidate';
          assert.throws(() => validatePrebaselineIndependentReview(dir, project, inputs, 1, wrongCandidate), /differs/);
          try { fs.appendFileSync(source, '\n// drift during independent review\n'); assert.throws(() => prebaselineIndependentReviewBatchContext(dir, project, inputs, 1)); }
          finally { fs.writeFileSync(source, original); }
          try { fs.appendFileSync(analystPath, 'tamper'); assert.throws(() => prebaselineIndependentReviewBatchContext(dir, project, inputs, 1)); }
          finally { fs.writeFileSync(analystPath, analystBytes); }
          let selectedIndependent = action('prebaseline-independent-review.mjs', ['select', dir, '1']);
          if (process.env.APEX_TEST_INDEPENDENT_STALE_QUEUED === '1') {
            const staleJob = selectedIndependent.jobId; fs.mkdirSync(path.join(project, 'node_modules'));
            assert.equal(status().currentStep.id, 'prebaseline-build-observe');
            currentBuilt = action('prebaseline-import-build.mjs', ['observe', dir]);
            assert.equal(status().currentStep.id, 'prebaseline-independent-repair');
            action('prebaseline-independent-review.mjs', ['repair', dir, '1']);
            assert.equal(agentRuntimeStatus(dir, staleJob).jobs[0].status, 'cancelled');
            const next = status().currentStep; assert.equal(next.id, 'prebaseline-independent-select'); inputs = next.independentReviewInputs;
            independent = prebaselineIndependentReviewBatchContext(dir, project, inputs, 1);
            independentResult.inputsSha256 = inputs.sha256;
            const updatedCitations = independent.inputBindings.filter(item => ['unresolvedImportInspection', 'analystAdvisory', 'runtimeObservation', 'buildObservation'].includes(item.artifact)).map(item => item.path);
            for (const item of independentResult.items) for (const site of item.sites) site.evidence = updatedCitations;
            selectedIndependent = action('prebaseline-independent-review.mjs', ['select', dir, '1']);
            assert.notEqual(selectedIndependent.jobId, staleJob);
          }
          assert.equal(status().currentStep.id, 'prebaseline-independent-record');
          const selectionReplay = action('prebaseline-independent-review.mjs', ['select', dir, '1']);
          assert.equal(selectionReplay.idempotent, true); assert.equal(selectionReplay.jobId, selectedIndependent.jobId);
          const beforeIndependentClaim = continuationProgress(dir, 'collect_existing_baseline');
          let claimedIndependent = action('agent-runtime.mjs', ['claim', dir, selectedIndependent.jobId, 'prebaseline-independent', 'independent_fixture_claim_01']);
          assert.equal(claimedIndependent.status, 'running');
          assert.notEqual(continuationProgress(dir, 'collect_existing_baseline'), beforeIndependentClaim, 'independent role progress must advance Stop Hook state');
          const replayIndependent = action('agent-runtime.mjs', ['claim', dir, selectedIndependent.jobId, 'prebaseline-independent', 'independent_fixture_claim_01']);
          assert.equal(replayIndependent.idempotent, true); assert.equal(replayIndependent.payload.reviewContext, undefined);
          const publicIndependent = action('agent-runtime.mjs', ['status', dir, selectedIndependent.jobId]).jobs[0];
          assert.equal(publicIndependent.payload.reviewContext, undefined); assert.match(publicIndependent.reviewContextBinding.sha256, /^sha256:[a-f0-9]{64}$/);
          try {
            fs.appendFileSync(source, '\n// drift while independent role is running\n');
            assert.equal(status().currentStep.id, 'prebaseline-independent-wait', 'a stale running independent role must not be replaced');
            assert.equal(agentRuntimeStatus(dir).jobs.filter(item => item.stage === 'prebaseline-independent' && item.status !== 'cancelled').length, 1);
            if (process.env.APEX_TEST_INDEPENDENT_STALE_RUNNING === '1') action('agent-runtime.mjs', ['fail', dir, selectedIndependent.jobId, 'prebaseline-independent', 'source changed during review', claimedIndependent.leaseToken, JSON.stringify({ inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported' })]);
          } finally { fs.writeFileSync(source, original); }
          if (process.env.APEX_TEST_INDEPENDENT_STALE_RUNNING === '1') {
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100);
            const previousLease = claimedIndependent.leaseToken;
            claimedIndependent = action('agent-runtime.mjs', ['claim', dir, selectedIndependent.jobId, 'prebaseline-independent', 'independent_fixture_claim_stale_retry']);
            assert.notEqual(claimedIndependent.leaseToken, previousLease);
          }
          const resultFile = path.join(dir, 'independent-review-input.json');
          const independentAdvisory = { roleId: claimedIndependent.payload.roleId, stage: 'prebaseline-independent', inputBindings: independent.inputBindings, review: independentResult, execution: { sessionId: claimedIndependent.payload.agentSessionId, skillBindings: claimedIndependent.payload.skillBindings, leaseToken: claimedIndependent.leaseToken, inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture' } };
          if (process.env.APEX_TEST_INDEPENDENT_FAILURE === '1') {
            const bad = structuredClone(independentAdvisory); bad.review.items[0].sites[0].evidence = ['invented.json']; fs.writeFileSync(resultFile, JSON.stringify(bad));
            const failure = action('prebaseline-independent-review.mjs', ['record', dir, '1', resultFile], false);
            assert.match(failure.stderr, /bound evidence/);
            const failureStatus = status();
            assert.equal((failureStatus.blockingOperation || failureStatus.priorReviewFailure)?.category, 'prebaseline-review-failed', 'a failed independent attempt must remain visible during backoff');
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100);
            assert.equal(status().blockingOperation?.category, 'prebaseline-review-failed', 'the same failed input cannot be retried silently');
            fs.writeFileSync(resultFile, JSON.stringify(independentAdvisory));
            claimedIndependent = action('agent-runtime.mjs', ['claim', dir, selectedIndependent.jobId, 'prebaseline-independent', 'independent_fixture_claim_02']);
            independentAdvisory.execution.leaseToken = claimedIndependent.leaseToken;
          }
          fs.writeFileSync(resultFile, JSON.stringify(independentAdvisory));
          let recordInput = resultFile;
          if (process.env.APEX_TEST_INDEPENDENT_CRASH_AFTER_COMMIT === '1') {
            const coreReal = fs.realpathSync(core), tempRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(item => fs.realpathSync(item));
            assert.ok(tempRoots.some(item => coreReal.startsWith(`${item}${path.sep}`)), 'crash injection requires a temporary Core');
            const script = path.join(coreReal, 'scripts/prebaseline-independent-review.mjs'), originalScript = fs.readFileSync(script, 'utf8');
            const marker = "      console.log(JSON.stringify({ ...verdict, review: output }));";
            assert.equal(originalScript.split(marker).length, 2);
            try {
              fs.writeFileSync(script, originalScript.replace(marker, "      process.kill(process.pid, 'SIGKILL');\n" + marker));
              action('prebaseline-independent-review.mjs', ['record', dir, '1', resultFile], false);
            } finally { fs.writeFileSync(script, originalScript); }
            const pending = status(); assert.equal(pending.currentStep.id, 'prebaseline-independent-record');
            assert.equal(pending.currentStep.independentJob.reconcile, true); assert.equal(pending.blockingOperation, null);
            assert.equal(pending.priorReviewFailure.signal, 'SIGKILL');
            assert.match(pending.currentStep.independentJob.review, /^advisories\/prebaseline-independent\/.+\.json$/);
            recordInput = path.join(dir, pending.currentStep.independentJob.review);
          }
          const recordedIndependent = action('prebaseline-independent-review.mjs', ['record', dir, '1', recordInput]);
          assert.equal(recordedIndependent.permitsBaseline, false);
          if (process.env.APEX_TEST_INDEPENDENT_CRASH_AFTER_COMMIT === '1') assert.equal(recordedIndependent.idempotent, true, 'committed result must be reconciled without rerunning the role');
          if (process.env.APEX_TEST_INDEPENDENT_DISAGREE === '1') assert.equal(status().blockingOperation.professionalReview.independentReview.unresolvedSites, 1);
          else assert.equal(status().currentStep.id, 'prebaseline-reviewed-capture');
          assert.equal(agentRuntimeStatus(dir).jobs.filter(item => item.stage === 'prebaseline-independent' && item.status !== 'cancelled').length, 1, 'retry must not dispatch a second active job');
          assert.equal(agentRuntimeStatus(dir).tokenUsage['prebaseline-independent'], process.env.APEX_TEST_INDEPENDENT_FAILURE === '1' || process.env.APEX_TEST_INDEPENDENT_STALE_RUNNING === '1' ? 300 : 150, 'every reported attempt must be settled exactly once');
        } else assert.equal(status().blockingOperation.professionalReview.independentReviewInputs, undefined);
        const reviewAccepted = expectInputs && process.env.APEX_TEST_INDEPENDENT_DISAGREE !== '1';
        if (!reviewAccepted) assert.equal(status().blockingOperation.professionalReview.buildObservation.permitsBaseline, false);
        const buildBytes = fs.readFileSync(currentBuilt.observation);
        try { fs.appendFileSync(currentBuilt.observation, 'tamper'); const changed = status(); assert.notEqual(changed.currentStep.id, 'prebaseline-reviewed-capture'); assert.notEqual(changed.blockingOperation?.professionalReview?.buildObservation?.reference, path.relative(fs.realpathSync(dir), fs.realpathSync(currentBuilt.observation))); }
        finally { fs.writeFileSync(currentBuilt.observation, buildBytes); }
        if (reviewAccepted) assert.equal(status().currentStep.id, 'prebaseline-reviewed-capture');
        else assert.equal(status().blockingOperation.professionalReview.buildObservation.status, process.env.APEX_TEST_PREBASELINE_BUILD_DEPENDENCY_FLAP === '1' || process.env.APEX_TEST_PREBASELINE_BUILD_SUCCESS_FLAP === '1' ? 'stale-dependency-state' : 'observed-not-authorized');
      }
      const blocked = status().blockingOperation;
      if (!blocked && status().currentStep.id === 'prebaseline-reviewed-capture') {
        const bytes = fs.readFileSync(observed.observation);
        try { fs.appendFileSync(observed.observation, 'tamper'); assert.notEqual(status().currentStep.id, 'prebaseline-reviewed-capture'); }
        finally { fs.writeFileSync(observed.observation, bytes); }
        assert.equal(status().currentStep.id, 'prebaseline-reviewed-capture');
        try { fs.appendFileSync(source, '\n// source changed\n'); assert.notEqual(status().currentStep.id, 'prebaseline-reviewed-capture'); }
        finally { fs.writeFileSync(source, original); }
      } else {
      assert.equal(blocked.category, 'unresolved-local-import'); assert.equal(blocked.professionalReview.runtimeObservation.status, 'observed-not-authorized');
      assert.equal(blocked.professionalReview.runtimeObservation.permitsBaseline, false);
      assert.equal(blocked.professionalReview.runtimeObservation.unobservedSources, expectedLoaded ? 0 : process.env.APEX_TEST_PREBASELINE_IDENTICAL_SOURCES === '1' ? 2 : 1);
      const bytes = fs.readFileSync(observed.observation);
      try { fs.appendFileSync(observed.observation, 'tamper'); assert.equal(status()?.blockingOperation?.professionalReview?.runtimeObservation, undefined); }
      finally { fs.writeFileSync(observed.observation, bytes); }
      assert.equal(status().blockingOperation.professionalReview.runtimeObservation.status, 'observed-not-authorized');
      try { fs.appendFileSync(source, '\n// source changed\n'); assert.equal(status()?.blockingOperation?.professionalReview?.runtimeObservation, undefined); }
      finally { fs.writeFileSync(source, original); }
      }
      }
      }
    } finally { server.kill('SIGTERM'); }
  }
  assert.equal(fs.existsSync(path.join(dir, 'code-reference.json')), false);
  console.log(JSON.stringify({ status: 'passed', test: 'prebaseline-import-routing' }));
} finally { fs.rmSync(project, { recursive: true, force: true }); }
