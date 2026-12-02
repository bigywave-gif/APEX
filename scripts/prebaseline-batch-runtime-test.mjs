import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { agentRuntimeStatus } from './run-ledger.mjs';
import { prebaselineObservationBinding } from './prebaseline-import-review.mjs';
import { prebaselineIndependentReviewBatchContext } from './prebaseline-independent-review-context.mjs';
import { controlledOutput } from './verification-policy.mjs';
import { DatabaseSync } from 'node:sqlite';
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-batch-runtime-'));
const run = 'batch', session = 'batch-session', dir = path.join(project, '.apex/runs', run);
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
  fs.writeFileSync(path.join(project, 'index.html'), '<script src="/main.js"></script>');
  if (process.env.APEX_TEST_INDEPENDENT_BATCHES === '1') fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ scripts: { build: 'node main.js' } }));
  fs.writeFileSync(path.join(project, 'main.js'), Array.from({ length: 51 }, (_, i) => process.env.APEX_TEST_INDEPENDENT_BATCHES === '1' ? `try { require('./missing-module-${i}'); } catch (error) {}` : `import './missing-module-${i}';`).join('\n'));
  call('apex-router.mjs', ['intake', project, run, 'existing', 'standard', 'interactive', session, '确认调用 APEX']);
  action('project-intake.mjs', ['scan', dir, project]);
  const scope = path.join(dir, 'scope.json'); fs.writeFileSync(scope, JSON.stringify({ routes: ['/'], codeEntrypoints: ['index.html'] }));
  action('existing-code-reference.mjs', ['capture', dir, project, scope], false);
  assert.equal(status().currentStep.id, 'inspect-unresolved-imports');
  action('existing-code-reference.mjs', ['inspect-imports', dir, project, scope]);
  assert.equal(status().currentStep.id, 'prebaseline-role-select');
  action('role-advisory.mjs', ['select', dir, 'prebaseline']);
  let selection = JSON.parse(fs.readFileSync(path.join(dir, 'advisories/prebaseline/selection.json')));
  assert.equal(selection.selectedRoles.length, 2);
  const routerStatus = call('apex-router.mjs', ['status', project, run, session]);
  for (const job of routerStatus.agentRuntime.jobs.filter(item => item.stage === 'prebaseline')) {
    assert.equal(job.payload.reviewContext, undefined, 'Router status must not repeat bounded Agent contexts');
    assert.match(job.reviewContextBinding.sha256, /^sha256:[a-f0-9]{64}$/);
    const context = agentRuntimeStatus(dir, job.jobId).jobs[0].payload.reviewContext;
    assert.equal(job.reviewContextBinding.sha256, `sha256:${crypto.createHash('sha256').update(JSON.stringify(context)).digest('hex')}`);
    assert.ok(job.reviewContextBinding.referenceCount > 0);
  }
  const runtimeStatus = action('agent-runtime.mjs', ['status', dir]);
  for (const job of runtimeStatus.jobs.filter(item => item.stage === 'prebaseline')) assert.equal(job.payload.reviewContext, undefined, 'runtime status must not repeat Agent contexts');
  const targetJob = selection.agentJobs[selection.selectedRoles[1]], targetedStatus = action('agent-runtime.mjs', ['status', dir, targetJob]);
  assert.deepEqual(targetedStatus.jobs.map(job => job.jobId), [targetJob]);
  assert.equal(targetedStatus.sessions.filter(item => item.registrationStage === 'prebaseline').length, 1);
  assert.equal(action('role-advisory.mjs', ['select', dir, 'prebaseline']).idempotent, true);
  assert.equal(agentRuntimeStatus(dir).jobs.filter(job => job.stage === 'prebaseline').length, 2);
  const staleJobs = Object.values(selection.agentJobs), sourcePath = path.join(project, 'main.js'), originalSource = fs.readFileSync(sourcePath);
  fs.appendFileSync(sourcePath, '\n// changed while jobs are queued\n');
  assert.equal(status().currentStep.id, 'prebaseline-role-repair', 'changed source must fence the old queued batches');
  action('role-advisory.mjs', ['repair', dir, 'prebaseline']);
  for (const jobId of staleJobs) assert.equal(agentRuntimeStatus(dir, jobId).jobs[0].status, 'cancelled');
  fs.writeFileSync(sourcePath, originalSource);
  assert.equal(status().currentStep.id, 'prebaseline-role-select');
  action('role-advisory.mjs', ['select', dir, 'prebaseline']);
  selection = JSON.parse(fs.readFileSync(path.join(dir, 'advisories/prebaseline/selection.json')));
  assert.ok(Object.values(selection.agentJobs).every(jobId => !staleJobs.includes(jobId)), 'replacement batches must use fresh durable job identities');
  for (const [i, roleId] of selection.selectedRoles.entries()) {
    const route = status(); assert.equal(route.currentStep.id, 'prebaseline-batch-record'); assert.match(route.currentStep.details, new RegExp(roleId));
    const jobId = selection.agentJobs[roleId];
    let claim = action('agent-runtime.mjs', ['claim', dir, jobId, 'prebaseline', `batch_fixture_claim_0${i + 1}`]);
    assert.equal(claim.payload.reviewContext.batch.index, i + 1);
    const replay = action('agent-runtime.mjs', ['claim', dir, jobId, 'prebaseline', `batch_fixture_claim_0${i + 1}`]);
    assert.equal(replay.idempotent, true); assert.equal(replay.leaseToken, claim.leaseToken); assert.equal(replay.payload.reviewContext, undefined);
    const inspection = selection.inputBindings.find(item => item.artifact === 'unresolvedImportInspection').path;
    const advisory = { schemaVersion: '1.0', roleId, stage: 'prebaseline', adapterVersion: '1.0.0', inputBindings: selection.inputBindings, findings: [{ id: 'fixture', classification: 'unverified', statement: '依赖的实际运行条件仍待验证。', evidence: [inspection] }], recommendations: [], importReviews: claim.payload.reviewContext.unresolvedImports.map((item, index) => ({ source: item.source, reference: item.reference, decision: process.env.APEX_TEST_INDEPENDENT_BATCHES === '1' ? 'optional-candidate' : i === 0 && index < 3 ? ['optional-candidate', 'shadowed-candidate', 'requires-resolution'][index] : 'unverified', rationale: '当前证据仅显示源码引用，实际运行条件和影响仍需独立核验。', sourceExcerpt: item.reference, ...(process.env.APEX_TEST_INDEPENDENT_BATCHES === '1' || (i === 0 && index < 2) ? { reviewedSites: item.occurrences.sites.map(site => ({ codeStart: site.codeStart, decision: process.env.APEX_TEST_INDEPENDENT_BATCHES === '1' || index === 0 ? 'optional-candidate' : 'shadowed-candidate', rationale: '当前源码位置可能属于候选情况，仍需要独立证据核实。', sourceExcerpt: item.reference })) } : {}) })), execution: { inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture', sessionId: claim.payload.agentSessionId, skillBindings: claim.payload.skillBindings, leaseToken: claim.leaseToken }, status: 'ready' };
    const input = path.join(dir, `batch-input-${i + 1}.json`); fs.writeFileSync(input, JSON.stringify(advisory));
    if (i === 0) {
      const source = path.join(project, 'main.js'), original = fs.readFileSync(source);
      fs.appendFileSync(source, '\n// changed while running\n');
      assert.equal(status().currentStep.id, 'prebaseline-role-wait', 'source drift must not duplicate a running batch');
      fs.writeFileSync(source, original);
      const invalid = structuredClone(advisory); invalid.importReviews[0].sourceExcerpt = 'not present in source'; fs.writeFileSync(input, JSON.stringify(invalid));
      assert.match(action('role-advisory.mjs', ['record', dir, 'prebaseline', input], false).stderr, /excerpt is not present/);
      action('agent-runtime.mjs', ['status', dir]);
      assert.equal(status().blockingOperation.category, 'prebaseline-review-failed', 'status cannot hide a failed batch');
      fs.writeFileSync(input, JSON.stringify(advisory));
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100);
      assert.equal(status().blockingOperation, null);
      const oldLease = claim.leaseToken;
      claim = action('agent-runtime.mjs', ['claim', dir, jobId, 'prebaseline', 'batch_fixture_claim_retry']);
      assert.notEqual(claim.leaseToken, oldLease);
      const stale = structuredClone(advisory); stale.execution.leaseToken = oldLease; fs.writeFileSync(input, JSON.stringify(stale));
      assert.notEqual(action('role-advisory.mjs', ['record', dir, 'prebaseline', input], false).status, 0);
      assert.equal(agentRuntimeStatus(dir).tokenUsage.prebaseline, 150, 'stale leases must not be charged again');
      advisory.execution.leaseToken = claim.leaseToken; fs.writeFileSync(input, JSON.stringify(advisory));
    }
    action('role-advisory.mjs', ['record', dir, 'prebaseline', input]);
    assert.equal(agentRuntimeStatus(dir, jobId).jobs[0].status, 'succeeded');
  }
  assert.equal(agentRuntimeStatus(dir).tokenUsage.prebaseline, 450);
  assert.equal(prebaselineObservationBinding(dir, project, selection.inputBindings.find(item => item.artifact === 'unresolvedImportInspection').path).roleCount, 2, 'a valid multi-batch review must remain bindable');
  if (process.env.APEX_TEST_INDEPENDENT_BATCHES === '1') {
    const independentStartedAt = performance.now();
    assert.equal(status().currentStep.id, 'prebaseline-runtime-observe');
    const serverCode = `const http=require('http'),fs=require('fs'),path=require('path');const root=process.argv[1];http.createServer((req,res)=>{const file=req.url==='/main.js'?'main.js':'index.html';res.setHeader('content-type',file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(path.join(root,file)))}).listen(0,'127.0.0.1',function(){console.log('http://127.0.0.1:'+this.address().port+'/')});`;
    const server = spawn(process.execPath, ['-e', serverCode, project], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      const url = await new Promise((resolve, reject) => { let value = ''; server.stdout.on('data', chunk => { value += chunk; if (value.includes('\n')) resolve(value.trim()); }); server.on('error', reject); server.on('exit', code => reject(new Error(`fixture server exited: ${code}`))); });
      action('prebaseline-import-runtime.mjs', ['observe', dir, url]);
      assert.equal(status().currentStep.id, 'prebaseline-build-observe');
      assert.equal(action('prebaseline-import-build.mjs', ['observe', dir]).buildStatus, 'passed');
      for (let index = 1; index <= 2; index++) {
        const step = status().currentStep; assert.equal(step.id, 'prebaseline-independent-select'); assert.equal(step.independentBatch, index);
        const inputs = step.independentReviewInputs, context = prebaselineIndependentReviewBatchContext(dir, project, inputs, index);
        const selected = action('prebaseline-independent-review.mjs', ['select', dir, String(index)]);
        const claim = action('agent-runtime.mjs', ['claim', dir, selected.jobId, 'prebaseline-independent', `independent_batch_claim_0${index}`]);
        const original = JSON.parse(fs.readFileSync(path.join(dir, context.inputBindings.find(item => item.artifact === 'analystAdvisory').path)));
        const cited = context.inputBindings.filter(item => ['unresolvedImportInspection', 'analystAdvisory', 'runtimeObservation', 'buildObservation'].includes(item.artifact)).map(item => item.path);
        const review = { inputsSha256: inputs.sha256, batchIndex: index, items: original.importReviews.map(item => ({ source: item.source, reference: item.reference, sites: item.reviewedSites.map(site => ({ codeStart: site.codeStart, decision: 'supports-candidate', candidate: site.decision, rationale: '独立核查当前范围、源码位置和受控运行及构建证据，现记录专业判断。', evidence: cited })) })) };
        const resultFile = path.join(dir, `independent-batch-result-${index}.json`);
        fs.writeFileSync(resultFile, JSON.stringify({ roleId: claim.payload.roleId, stage: 'prebaseline-independent', inputBindings: context.inputBindings, review, execution: { sessionId: claim.payload.agentSessionId, skillBindings: claim.payload.skillBindings, leaseToken: claim.leaseToken, inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture' } }));
        assert.equal(action('prebaseline-independent-review.mjs', ['record', dir, String(index), resultFile]).permitsBaseline, false);
      }
      const statusStartedAt = performance.now(), ready = status(), statusElapsedMs = performance.now() - statusStartedAt;
      assert.equal(ready.currentStep.id, 'prebaseline-reviewed-capture'); assert.equal(ready.blockingOperation, null);
      assert.equal(agentRuntimeStatus(dir).jobs.filter(job => job.stage === 'prebaseline-independent').length, 2);
      assert.equal(agentRuntimeStatus(dir).tokenUsage['prebaseline-independent'], 300);
      const wrongScope = path.join(dir, 'wrong-reviewed-scope.json'); fs.writeFileSync(wrongScope, JSON.stringify({ routes: ['/wrong'], codeEntrypoints: ['index.html'] }));
      action('existing-code-reference.mjs', ['capture', dir, project, wrongScope], false);
      assert.equal(status().blockingOperation?.category, 'prebaseline-review-failed', 'an unchanged failed reviewed capture must not loop');
      fs.writeFileSync(wrongScope, JSON.stringify({ routes: ['/fixed'], codeEntrypoints: ['index.html'] }));
      assert.equal(status().blockingOperation, null, 'changed failed input can be reconciled');
      action('existing-code-reference.mjs', ['capture', dir, project, scope]);
      const reference = JSON.parse(fs.readFileSync(path.join(dir, 'code-reference.json')));
      assert.equal(reference.reviewedImportExceptions.imports.length, 51);
      assert.equal(reference.reviewedImportExceptions.supportedSites, 51);
      assert.equal(status().currentStep.id, 'capture-existing-browser-baseline');
      const referenceFile = path.join(dir, 'code-reference.json'), referenceBytes = fs.readFileSync(referenceFile), withoutException = structuredClone(reference);
      delete withoutException.reviewedImportExceptions; fs.writeFileSync(referenceFile, JSON.stringify(withoutException));
      assert.notEqual(status().currentStep.id, 'capture-existing-browser-baseline', 'removing the recorded exception must invalidate the reference');
      fs.writeFileSync(referenceFile, referenceBytes);
      assert.equal(status().currentStep.id, 'capture-existing-browser-baseline');
      const dependencies = path.join(project, 'node_modules'); fs.mkdirSync(dependencies);
      assert.notEqual(status().currentStep.id, 'capture-existing-browser-baseline', 'changed build dependencies must invalidate the reviewed exception');
      fs.rmdirSync(dependencies);
      assert.equal(status().currentStep.id, 'capture-existing-browser-baseline');
      const appeared = path.join(project, 'missing-module-0.js'); fs.writeFileSync(appeared, 'module.exports = {};');
      assert.notEqual(status().currentStep.id, 'capture-existing-browser-baseline', 'a new candidate must invalidate the reviewed exception');
      fs.unlinkSync(appeared);
      assert.equal(status().currentStep.id, 'capture-existing-browser-baseline');
      const evidence = path.join(dir, reference.reviewedImportExceptions.evidence.find(item => item.reference.includes('prebaseline-independent/independent-code-reviewer-')).reference), bytes = fs.readFileSync(evidence);
      fs.appendFileSync(evidence, 'tampered');
      assert.notEqual(status().currentStep.id, 'capture-existing-browser-baseline', 'changed review evidence must invalidate the exception');
      fs.writeFileSync(evidence, bytes);
      assert.equal(status().currentStep.id, 'capture-existing-browser-baseline');
      const browserSpec = path.join(dir, 'reviewed-browser-spec.json');
      fs.writeFileSync(browserSpec, JSON.stringify({ screens: [{ id: 'desktop', route: '/', width: 1440, height: 900 }] }));
      action('browser-capture.mjs', ['capture', dir, url, browserSpec]);
      assert.equal(status().currentStep.id, 'freeze-existing-baseline', 'the reviewed reference must be consumed by the existing browser-baseline flow');
      console.log(JSON.stringify({ status: 'passed', test: 'independent-import-review-batches', elapsedMs: Math.round(performance.now() - independentStartedAt), finalStatusMs: Math.round(statusElapsedMs), fixtureRoleTokens: 300 }));
    } finally { server.kill('SIGTERM'); }
  } else {
  const blocked = status().blockingOperation;
  assert.equal(blocked.category, 'unresolved-local-import');
  assert.equal(blocked.professionalReview.status, 'reviewed-not-authorized');
  assert.deepEqual(blocked.professionalReview.counts, { 'optional-candidate': 1, 'shadowed-candidate': 1, 'requires-resolution': 1, unverified: 48 });
  assert.equal(blocked.professionalReview.candidatesRequiringIndependentProof, 2);
  assert.equal(blocked.professionalReview.mustResolveOrInvestigate, 49);
  assert.equal(blocked.professionalReview.samples.length, 10);
  assert.equal(blocked.professionalReview.omittedCount, 41);
  assert.equal(blocked.professionalReview.permitsBaseline, false);
  const roleFile = path.join(dir, 'advisories', 'prebaseline', `${selection.selectedRoles[0]}.json`), roleBytes = fs.readFileSync(roleFile);
  try {
    fs.appendFileSync(roleFile, 'tampered');
    assert.equal(status()?.blockingOperation?.professionalReview, undefined, 'changed role evidence cannot support the summary');
  } finally { fs.writeFileSync(roleFile, roleBytes); }
  assert.equal(status().blockingOperation.professionalReview.reviewedCount, 51, 'restored controlled role evidence remains usable');
  assert.equal(fs.existsSync(path.join(dir, 'code-reference.json')), false);
  console.log(JSON.stringify({ status: 'passed', test: 'prebaseline-batch-runtime' }));
  }
} catch (error) {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'))), projectionSha256 = `sha256:${crypto.createHash('sha256').update(JSON.stringify(state)).digest('hex')}`;
    const db = new DatabaseSync(path.join(dir, 'run-ledger.sqlite'), { readOnly: true });
    let ledgerSha256; try { ledgerSha256 = db.prepare('SELECT state_hash FROM state_snapshots ORDER BY id DESC LIMIT 1').get()?.state_hash; } finally { db.close(); }
    const roles = agentRuntimeStatus(dir).jobs.filter(job => job.stage === 'prebaseline').map(job => ({ jobId: job.jobId, status: job.status, result: job.result, controlled: job.result?.advisory ? controlledOutput(dir, job.result.advisory, ['role-advisory.mjs'], [], ['collect_existing_baseline']) : false }));
    console.error(JSON.stringify({ fixtureFailureDiagnostics: { projectionSha256, ledgerSha256, roles } }));
  } catch (diagnosticError) { console.error(JSON.stringify({ fixtureFailureDiagnostics: { unavailable: diagnosticError.message } })); }
  throw error;
} finally { fs.rmSync(project, { recursive: true, force: true }); }
