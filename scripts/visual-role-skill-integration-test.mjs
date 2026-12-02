#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readRunState, commitRunState, agentRuntimeStatus, archiveArtifacts, recoverAgentJobs, reconcileAgentAttemptUsage, recordTokenUsage, runLedgerPaths } from './run-ledger.mjs';
import { assertVisualCapabilityEvidence, assertVisualSkillDecisions } from './design-capability-contract.mjs';
import { validateMotionSkills } from './motion-skill-policy.mjs';
import { requiredTasteLoadCurrent, optionalSkillLoadCurrent } from './required-visual-skill.mjs';
import { loadDesignCatalogResult } from './design-catalog.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const router = path.join(apexRoot, 'scripts', 'apex-router.mjs');
const action = path.join(apexRoot, 'scripts', 'apex-action.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-visual-role-skill-'));
const run = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 30000 });
function expect(result, context) { assert.equal(result.status, 0, `${context}: ${result.stderr || result.stdout}`); return JSON.parse(result.stdout); }
try {
  expect(run(router, ['intake', root, 'visual-skill-run', 'greenfield', 'full', 'interactive', 'visual-skill-session', '确认调用 APEX']), 'intake');
  const runDir = path.join(root, '.apex', 'runs', 'visual-skill-run');
  // The test seeds the already-passed product gate so it isolates the visual-role handoff.
  const state = readRunState(runDir);
  state.gates.gate1 = { status: 'passed', at: new Date().toISOString(), evidence: ['test-fixture'] };
  state.locks.requirementsApproved = true;
  state.revision += 1;
  commitRunState(runDir, state, { reason: 'visual-skill-integration-fixture' });
  const authorize = () => expect(run(router, ['authorize', root, 'visual-skill-run', 'visual-skill-session', 'plan_visual']), 'authorize visual').authorizationRef;
  const invoke = (ref, script, args) => run(action, ['run', root, 'visual-skill-run', 'visual-skill-session', ref, 'plan_visual', script, ...args]);
  const missingProduct = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
  assert.notEqual(missingProduct.status, 0); assert.match(missingProduct.stderr, /visual role requires the current Run-local product input/); assert.equal(agentRuntimeStatus(runDir).jobs.length, 0);
  const preparedState = readRunState(runDir); preparedState.artifacts.deliveryContract = 'delivery-contract.json'; preparedState.artifacts.experienceStrategy = 'experience-strategy.json';
  fs.writeFileSync(path.join(runDir, 'delivery-contract.json'), JSON.stringify({ capabilities: ['frontend'] }));
  const productOutside = path.join(root, 'outside-product.json'), strategyFile = path.join(runDir, 'experience-strategy.json');
  fs.writeFileSync(strategyFile, JSON.stringify({ functionalPlan: [] }));
  commitRunState(runDir, preparedState, { reason: 'state-authority-test-fixture' });
  const emptyProduct = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
  assert.notEqual(emptyProduct.status, 0); assert.match(emptyProduct.stderr, /visual role requires a complete product task plan/); assert.equal(agentRuntimeStatus(runDir).jobs.length, 0);
  fs.unlinkSync(strategyFile); fs.writeFileSync(productOutside, JSON.stringify({ functionalPlan: [{ task: 'fixture task' }] })); fs.symlinkSync(productOutside, strategyFile);
  const escapedProduct = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
  assert.notEqual(escapedProduct.status, 0); assert.match(escapedProduct.stderr, /visual role requires the current Run-local product input: experienceStrategy/); assert.equal(agentRuntimeStatus(runDir).jobs.length, 0);
  fs.unlinkSync(strategyFile); fs.writeFileSync(strategyFile, JSON.stringify({ functionalPlan: [{ task: 'fixture task' }] }));
  const selection = expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'select visual roles');
  assert.ok(selection.selectedRoles.includes('ui-designer'));
  const selectionPath = path.join(runDir, 'advisories', 'visual', 'selection.json');
  const firstSelection = JSON.parse(fs.readFileSync(selectionPath, 'utf8'));
  // A damaged selection must not let the visual stage skip its designer.
  const withoutDesigner = structuredClone(firstSelection);
  withoutDesigner.selectedRoles = withoutDesigner.selectedRoles.filter(role => role !== 'ui-designer');
  fs.writeFileSync(selectionPath, JSON.stringify(withoutDesigner));
  const missingDesigner = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect missing visual designer');
  assert.equal(missingDesigner.executionDirective?.currentStep?.id, 'reconcile-run-integrity');
  fs.writeFileSync(selectionPath, JSON.stringify(firstSelection));
  const countBeforeReplay = agentRuntimeStatus(runDir).jobs.length;
  // Simulate a crash after Job enqueue but before selection was registered.
  archiveArtifacts(runDir, ['advisories/visual/selection.json'], 'simulate-uncommitted-selection');
  fs.rmSync(selectionPath);
  expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'replay interrupted visual selection');
  const savedSelection = JSON.parse(fs.readFileSync(selectionPath, 'utf8'));
  assert.deepEqual(savedSelection.agentJobs, firstSelection.agentJobs);
  assert.equal(agentRuntimeStatus(runDir).jobs.length, countBeforeReplay);
  const jobId = savedSelection.agentJobs['ui-designer'];
  const queued = agentRuntimeStatus(runDir, jobId).jobs[0];
  const rejectedLegacyUsage = invoke(authorize(), 'agent-runtime.mjs', ['tokens', runDir, 'visual', '1500', '0', '10']);
  assert.notEqual(rejectedLegacyUsage.status, 0); assert.match(rejectedLegacyUsage.stderr, /use tokens-observed/);
  assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual || 0, 0, 'a rejected legacy report must not create an ambiguous usage record');
  const blankUsage = invoke(authorize(), 'agent-runtime.mjs', ['tokens-observed', runDir, 'visual', 'blank_host_usage_0001', ' ', '0', 'provider-reported']);
  assert.notEqual(blankUsage.status, 0); assert.match(blankUsage.stderr, /input tokens must be a non-negative safe integer/);
  const blankReserve = invoke(authorize(), 'agent-runtime.mjs', ['run-budget', runDir, 'visual', '100', ' ']);
  assert.notEqual(blankReserve.status, 0); assert.match(blankReserve.stderr, /verification reserve must be a non-negative safe integer/);
  assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual || 0, 0, 'invalid numeric input must not be recorded as zero');
  const hostUsage = expect(invoke(authorize(), 'agent-runtime.mjs', ['tokens-observed', runDir, 'visual', 'independent_host_0001', '0', '0', 'unknown']), 'record independent host usage');
  assert.equal(hostUsage.budgetScope, 'reported-usage-only');
  assert.equal(hostUsage.idempotent, false);
  const hostCorrection = { stage: 'visual', inputTokens: 0, outputTokens: 0, usageSource: 'estimated', evidence: 'isolated integration fixture' };
  assert.equal(expect(invoke(authorize(), 'agent-runtime.mjs', ['reconcile-observed-usage', runDir, 'visual', 'independent_host_0001', JSON.stringify(hostCorrection)]), 'reconcile independent host usage').status, 'reconciled');
  if (process.env.APEX_TEST_SKILL_DRIFT === '1') {
    // This destructive fixture may only change a disposable copied skill.
    const skillFile = fs.realpathSync(queued.payload.tasteSkill.path);
    const allowedRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(base => fs.realpathSync(base));
    assert.ok(allowedRoots.some(base => skillFile.startsWith(base + path.sep)), 'skill drift test requires an isolated temporary CODEX_HOME');
    const originalSkill = fs.readFileSync(skillFile);
    try {
      fs.unlinkSync(skillFile);
      const missingSkill = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect missing required skill');
      assert.equal(missingSkill.executionDirective?.currentStep?.id, 'visual-role-select', 'missing required skill must fail before role work is scheduled');
      const unavailable = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
      assert.notEqual(unavailable.status, 0); assert.match(unavailable.stderr, /required taste-skill is not installed/);
      const blocked = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect missing skill failure');
      assert.equal(blocked.userInteraction?.mode, 'blocking-report');
      fs.writeFileSync(skillFile, originalSkill);
      const restored = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect restored required skill');
      assert.equal(restored.executionDirective?.blockingOperation, null, 'restored skill must unblock the prior missing dependency');
      expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'retry selection after skill restoration');
      fs.appendFileSync(skillFile, '\n# Isolated drift fixture\n');
      const drift = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect changed required skill');
      assert.equal(drift.executionDirective?.currentStep?.id, 'visual-role-repair');
      const rejected = invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', 'skill_drift_claim']);
      assert.notEqual(rejected.status, 0); assert.match(rejected.stderr, /required taste-skill changed after role selection/);
      const recovery = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'recover changed required skill');
      assert.equal(recovery.executionDirective?.currentStep?.id, 'visual-role-repair');
      assert.equal(recovery.executionDirective?.blockingOperation, null, 'the observed changed input permits a deterministic repair');
      expect(invoke(authorize(), 'role-advisory.mjs', ['repair', runDir, 'visual']), 'repair changed required skill');
      expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'select roles against updated skill');
      const refreshed = JSON.parse(fs.readFileSync(selectionPath, 'utf8'));
      assert.notEqual(refreshed.tasteSkill.sha256, savedSelection.tasteSkill.sha256);
      assert.notEqual(refreshed.agentJobs['ui-designer'], jobId);
      const replacementId = refreshed.agentJobs['ui-designer'];
      const runningClaim = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, replacementId, 'visual', 'running_skill_drift']), 'claim updated designer');
      fs.appendFileSync(skillFile, '\n# Changed while running\n');
      const runningDrift = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect running designer after skill drift');
      assert.equal(runningDrift.executionDirective?.currentStep?.id, 'visual-role-wait', 'a running attempt must not be archived or duplicated');
      const currentJob = agentRuntimeStatus(runDir, replacementId).jobs[0];
      const inputFile = path.join(runDir, 'running-drift-advisory.json');
      fs.writeFileSync(inputFile, JSON.stringify({ schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: refreshed.inputBindings, findings: [{ id: 'visual-fact', classification: 'fact', statement: 'The contract is bound to the current role.', evidence: refreshed.inputBindings.map(item => item.path) }], recommendations: [{ id: 'visual-choice', choice: 'Use a task-oriented hierarchy.', rationale: 'The choice follows the product task.', acceptance: ['The hierarchy is readable.'] }], execution: { inputTokens: 3, outputTokens: 2, usageSource: 'provider-reported', model: 'test-fixture', sessionId: currentJob.payload.agentSessionId, skillBindings: currentJob.payload.skillBindings, leaseToken: runningClaim.leaseToken, tasteSkillUsage: { sha256: refreshed.tasteSkill.sha256, appliedRules: ['Use appropriate hierarchy.'], notApplicableRules: [] } }, status: 'ready' }));
      const failed = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', inputFile]);
      assert.notEqual(failed.status, 0); assert.match(failed.stderr, /required taste-skill changed after role selection/);
      const afterFailure = agentRuntimeStatus(runDir);
      assert.equal(afterFailure.tokenUsage.visual, 5, 'reported tokens must settle once');
      assert.notEqual(afterFailure.jobs.find(job => job.jobId === replacementId).status, 'running');
      const resumed = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect settled skill drift');
      assert.equal(resumed.executionDirective?.currentStep?.id, 'visual-role-repair');
      assert.equal(resumed.executionDirective?.blockingOperation, null);
      assert.notEqual(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', inputFile]).status, 0);
      assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual, 5, 'replaying the settled attempt must not charge it twice');
      console.log(JSON.stringify({ status: 'passed', scope: 'changed taste-skill causes fenced repair and selection with updated hash' }));
    } finally { fs.writeFileSync(skillFile, originalSkill); fs.rmSync(root, { recursive: true, force: true }); }
    process.exit(0);
  }

  const inconsistentDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  const originalPayload = inconsistentDb.prepare('SELECT payload_json FROM agent_jobs WHERE job_id = ?').get(jobId).payload_json;
  inconsistentDb.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(JSON.stringify({ ...queued.payload, roleId: 'wrong-role' }), jobId); inconsistentDb.close();
  const inconsistentSelection = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
  assert.notEqual(inconsistentSelection.status, 0);
  assert.match(inconsistentSelection.stderr, /missing or inconsistent durable job/);
  const restoreDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  restoreDb.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(originalPayload, jobId); restoreDb.close();
  assert.equal(agentRuntimeStatus(runDir).jobs.length, countBeforeReplay);
  const missingTaste = { ...queued.payload }; delete missingTaste.tasteSkill;
  const missingTasteDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  missingTasteDb.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(JSON.stringify(missingTaste), jobId); missingTasteDb.close();
  const claimWithoutTaste = invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual']);
  assert.notEqual(claimWithoutTaste.status, 0); assert.match(claimWithoutTaste.stderr, /missing required taste-skill binding/);
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'queued');
  const tasteRestoreDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  tasteRestoreDb.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(originalPayload, jobId); tasteRestoreDb.close();
  assert.ok(queued.payload.skillBindings.includes('taste-skill'));
  assert.ok(savedSelection.tokenBudget.requiredSkillFloor > 0);
  assert.ok(savedSelection.tokenBudget.perRole['ui-designer'] >= savedSelection.tokenBudget.inputFloor + savedSelection.tokenBudget.requiredSkillFloor + 1000, 'designer budget must include the mandatory taste instructions');
  assert.equal(queued.payload.tokenBudget, savedSelection.tokenBudget.perRole['ui-designer']);
  assert.equal(savedSelection.tokenBudget.perRole['ux-architect'], savedSelection.tokenBudget.perAgent, 'unrelated roles must not inherit the full taste budget');


  // Simulate an older persisted job with a stale stage cap. Router must
  // direct the host to rebudget rather than verify or repeat a claim.
  const staleBudgetDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  const stalePayload = { ...queued.payload, stageTokenBudget: queued.payload.stageTokenBudget - 1 };
  staleBudgetDb.prepare('UPDATE agent_jobs SET payload_json = ? WHERE job_id = ?').run(JSON.stringify(stalePayload), jobId); staleBudgetDb.close();
  const budgetStatus = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect stale stage budget');
  assert.equal(budgetStatus.executionDirective?.currentStep?.id, 'visual-role-rebudget');
  assert.match(budgetStatus.executionDirective.currentStep.details, /role-advisory\.mjs rebudget/);
  expect(invoke(authorize(), 'role-advisory.mjs', ['rebudget', runDir, 'visual']), 'repair stage budget');
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].payload.stageTokenBudget, savedSelection.tokenBudget.stage);
  assert.equal(expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect repaired budget').integrity.status, 'consistent');

  const claimKey = 'designer_claim_key_2026';
  const missingKeyClaim = invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual']);
  assert.notEqual(missingKeyClaim.status, 0); assert.match(missingKeyClaim.stderr, /durable claim key is required/);
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'queued');
  expect(invoke(authorize(), 'agent-runtime.mjs', ['tokens-observed', runDir, 'visual', 'late_unknown_host_001', '0', '0', 'unknown']), 'record another unmeasured host call');
  const unknownClaim = invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]);
  assert.notEqual(unknownClaim.status, 0); assert.match(unknownClaim.stderr, /stage-budget-unknown-usage/);
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'queued');
  const correction = { stage: 'visual', inputTokens: 0, outputTokens: 0, usageSource: 'estimated', evidence: 'isolated retry fixture' };
  expect(invoke(authorize(), 'agent-runtime.mjs', ['reconcile-observed-usage', runDir, 'visual', 'late_unknown_host_001', JSON.stringify(correction)]), 'reconcile blocked host usage');
  const claimAuth = authorize();
  const claimed = expect(invoke(claimAuth, 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]), 'claim design role');
  assert.equal(claimed.dispatchDirective, 'start-once'); assert.equal(claimed.idempotent, false);
  if (process.env.APEX_TEST_DESIGN_CATALOG_INSTRUCTIONS_ONLY === '1') {
    const catalog = claimed.optionalSkills.find(item => item.name === 'ui-ux-pro-max-catalog'); assert.ok(catalog);
    expect(invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', claimed.leaseToken, catalog.name, catalog.sha256]), 'load catalog instructions');
    const advisory = { schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: savedSelection.inputBindings, findings: [{ id: 'fixture', classification: 'fact', statement: 'The product task is an analytics dashboard.', evidence: savedSelection.inputBindings.map(item => item.path) }], recommendations: [{ id: 'choice', choice: 'Use a data hierarchy.', rationale: 'The product requires clear information.', acceptance: ['Information remains readable.'] }], execution: { inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture', sessionId: queued.payload.agentSessionId, skillBindings: queued.payload.skillBindings, leaseToken: claimed.leaseToken, tasteSkillUsage: { sha256: queued.payload.tasteSkill.sha256, appliedRules: ['Use task-appropriate visual hierarchy.'], notApplicableRules: [] }, optionalSkillUsage: [{ name: catalog.name, sha256: catalog.sha256, decision: 'applied', rationale: 'Claiming a catalog choice without a query is invalid.', appliedRules: ['Use a clear hierarchy for dense data.'] }] }, status: 'ready' };
    const input = path.join(runDir, 'catalog-instructions-only.json'); fs.writeFileSync(input, JSON.stringify(advisory));
    const rejected = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]);
    assert.notEqual(rejected.status, 0); assert.match(rejected.stderr, /loading its instructions alone is insufficient/);
    assert.equal(fs.existsSync(path.join(runDir, 'advisories/visual/ui-designer.json')), false);
    console.log(JSON.stringify({ status: 'passed', scope: 'catalog instructions alone cannot be claimed as applied source' }));
    fs.rmSync(root, { recursive: true, force: true }); process.exit(0);
  }
  if (process.env.APEX_TEST_DESIGN_CATALOG === '1' || process.env.APEX_TEST_DESIGN_CATALOG_BUDGET === '1' || process.env.APEX_TEST_DESIGN_CATALOG_RESTORE === '1') {
    assert.ok(claimed.requiredSkill?.content, 'taste-skill remains mandatory');
    assert.ok(claimed.optionalSkills.some(item => item.name === 'ui-ux-pro-max-catalog'));
    const corpusFile = path.join(apexRoot, 'skills/ui-ux-pro-max-catalog/data/styles.csv'), originalCorpus = fs.readFileSync(corpusFile);
    const temporaryRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(base => fs.realpathSync(base));
    assert.ok(temporaryRoots.some(base => fs.realpathSync(corpusFile).startsWith(`${base}${path.sep}`)), 'catalog tamper test requires an isolated Core');
    try {
      fs.appendFileSync(corpusFile, '\ntampered');
      const unavailable = expect(invoke(authorize(), 'design-catalog-query.mjs', ['query', runDir, jobId, claimed.leaseToken, 'style', 'unavailable fixture']), 'report the optional catalog as unavailable');
      assert.equal(unavailable.status, 'unavailable'); assert.equal(unavailable.reference, undefined);
      assert.equal(expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'continue after unavailable catalog').executionDirective.blockingOperation, null);
    } finally { fs.writeFileSync(corpusFile, originalCorpus); }
    const empty = expect(invoke(authorize(), 'design-catalog-query.mjs', ['query', runDir, jobId, claimed.leaseToken, 'style', '企业数据分析后台']), 'report an empty Chinese search');
    assert.equal(empty.status, 'no-results'); assert.equal(empty.count, 0); assert.equal(empty.reference, undefined);
    assert.equal(expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'continue after empty search').executionDirective.blockingOperation, null);
    const queryStarted = performance.now(), queried = expect(invoke(authorize(), 'design-catalog-query.mjs', ['query', runDir, jobId, claimed.leaseToken, 'style', 'enterprise analytics dashboard', '企业数据分析后台']), 'query the pinned catalog'), queryElapsedMs = Math.round(performance.now() - queryStarted);
    assert.equal(queried.status, 'ready-to-load'); assert.ok(queried.count > 0 && queried.count <= 3);
    assert.equal(queried.catalog, undefined, 'query metadata must not send the unreserved result to the role');
    const file = path.join(runDir, queried.reference), bytes = fs.readFileSync(file), data = JSON.parse(bytes);
    assert.equal(data.catalog.originalIntent, '企业数据分析后台'); assert.equal(data.catalog.query, 'enterprise analytics dashboard');
    assert.equal(data.catalog.source.commit, '8dcc92c1970fa40d204dcdcce42bda9862371501');
    assert.equal(data.catalog.results[0]['Style ID'], 'data-dense-dashboard');
    const liveJob = agentRuntimeStatus(runDir, jobId).jobs[0]; assert.equal(liveJob.status, 'running');
    assert.throws(() => loadDesignCatalogResult(runDir, liveJob, 'wrong-lease', queried.sha256), /stale or uncontrolled/);
    assert.throws(() => loadDesignCatalogResult(runDir, { ...liveJob, jobId: 'wrong-job' }, claimed.leaseToken, queried.sha256), /designer selection changed/);
    const boundFile = path.join(runDir, savedSelection.inputBindings[0].path), boundBytes = fs.readFileSync(boundFile);
    try { fs.appendFileSync(boundFile, ' '); assert.throws(() => loadDesignCatalogResult(runDir, liveJob, claimed.leaseToken, queried.sha256), /job input changed/); }
    finally { fs.writeFileSync(boundFile, boundBytes); }
    const skillArgs = ['skill', runDir, jobId, 'visual', claimed.leaseToken, 'ui-ux-pro-max-catalog', queried.sha256];
    if (process.env.APEX_TEST_DESIGN_CATALOG_RESTORE === '1') {
      const reservedBefore = agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens;
      try {
        fs.appendFileSync(corpusFile, '\ntampered');
        const denied = invoke(authorize(), 'agent-runtime.mjs', skillArgs);
        assert.notEqual(denied.status, 0); assert.match(denied.stderr, /optional agent skill is missing or changed/);
        assert.ok(!denied.stdout.includes(data.catalog.query), 'stale catalog must not be sent');
        assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, reservedBefore, 'a rejected load must not reserve tokens');
        assert.equal(expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'continue after stale catalog').executionDirective.blockingOperation, null);
      } finally { fs.writeFileSync(corpusFile, originalCorpus); }
    }
    if (process.env.APEX_TEST_DESIGN_CATALOG_BUDGET === '1') {
      const before = agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, extra = Math.ceil(bytes.length / 4);
      expect(invoke(authorize(), 'agent-runtime.mjs', ['run-budget', runDir, 'visual', String(before + 100), '100', '0']), 'configure catalog budget');
      const denied = invoke(authorize(), 'agent-runtime.mjs', skillArgs);
      assert.notEqual(denied.status, 0); assert.match(denied.stderr, /optional-skill-budget-insufficient/);
      assert.ok(!denied.stdout.includes(data.catalog.query), 'budget denial must not send catalog content');
      assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, before);
      assert.equal(expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'continue after catalog budget denial').executionDirective.blockingOperation, null);
      expect(invoke(authorize(), 'agent-runtime.mjs', ['run-budget', runDir, 'visual', String(before + 100 + extra), '100', '0']), 'increase catalog budget');
    }
    const loaded = expect(invoke(authorize(), 'agent-runtime.mjs', skillArgs), 'load and reserve catalog results');
    assert.equal(loaded.status, 'loaded'); assert.equal(loaded.skill.content, bytes.toString('utf8'));
    assert.equal(loaded.budget.estimatedTokens, Math.ceil(bytes.length / 4));
    const current = agentRuntimeStatus(runDir, jobId).jobs[0];
    try { fs.appendFileSync(file, 'tamper'); assert.throws(() => loadDesignCatalogResult(runDir, current, claimed.leaseToken, queried.sha256), /stale or uncontrolled/); }
    finally { fs.writeFileSync(file, bytes); }
    const advisory = { schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: savedSelection.inputBindings, findings: [{ id: 'catalog-fact', classification: 'fact', statement: 'The product task is an analytics dashboard.', evidence: savedSelection.inputBindings.map(item => item.path) }], recommendations: [{ id: 'catalog-choice', choice: 'Use a task-oriented data hierarchy.', rationale: 'The designer selected appropriate dashboard guidance.', acceptance: ['Information remains readable.'] }], execution: { inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture', sessionId: queued.payload.agentSessionId, skillBindings: queued.payload.skillBindings, leaseToken: claimed.leaseToken, tasteSkillUsage: { sha256: queued.payload.tasteSkill.sha256, appliedRules: ['Use task-appropriate visual hierarchy.'], notApplicableRules: [] }, optionalSkillUsage: [{ name: 'ui-ux-pro-max-catalog', sha256: queried.sha256, decision: 'applied', rationale: 'The reviewed catalog candidate matches the dashboard task.', appliedRules: ['Use a clear hierarchy for dense data.'] }] }, status: 'ready' };
    const fileInput = path.join(runDir, 'catalog-advisory.json'); fs.writeFileSync(fileInput, JSON.stringify(advisory));
    expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', fileInput]), 'record designer catalog judgment');
    assert.throws(() => loadDesignCatalogResult(runDir, agentRuntimeStatus(runDir, jobId).jobs[0], claimed.leaseToken, queried.sha256), /current designer job/);
    assert.ok(assertVisualCapabilityEvidence(runDir, ['taste-skill', 'ui-ux-pro-max-catalog']).applied.includes('ui-ux-pro-max-catalog'));
    const decisionPlan = { sourceSelections: [{ id: 'layout' }], selectionAnalysis: { skillRuleDecisions: [{ skill: 'taste-skill', rule: 'Use task-appropriate visual hierarchy.', decision: 'Use a clear task hierarchy.', rationale: 'The dashboard must support the task.', sourceSelectionIds: ['layout'] }, { skill: 'ui-ux-pro-max-catalog', rule: 'Use a clear hierarchy for dense data.', decision: 'Apply the selected data hierarchy.', rationale: 'The reviewed candidate fits the task.', sourceSelectionIds: ['layout'] }] } };
    assert.equal(assertVisualSkillDecisions(runDir, decisionPlan).status, 'mapped');
    decisionPlan.selectionAnalysis.skillRuleDecisions.pop(); assert.throws(() => assertVisualSkillDecisions(runDir, decisionPlan), /missing a decision/);
    console.log(JSON.stringify({ status: 'passed', scope: 'real designer job, bounded catalog query, budget reservation, controlled load and designer decision; model output simulated', queryElapsedMs, resultBytes: bytes.length, estimatedTokens: loaded.budget.estimatedTokens }));
    fs.rmSync(root, { recursive: true, force: true });
    process.exit(0);
  }
  // Recover a lost selection projection while an already-claimed designer is running.
  archiveArtifacts(runDir, ['advisories/visual/selection.json'], 'simulate-selection-projection-loss');
  fs.rmSync(selectionPath);
  expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'recover selection with running designer');
  assert.deepEqual(JSON.parse(fs.readFileSync(selectionPath, 'utf8')).agentJobs, savedSelection.agentJobs);
  assert.equal(agentRuntimeStatus(runDir).jobs.length, countBeforeReplay);
  assert.equal(agentRuntimeStatus(runDir).sessions.find(session => session.agentId === 'ui-designer').status, 'working');
  const cachedClaim = invoke(claimAuth, 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]);
  assert.notEqual(cachedClaim.status, 0); assert.match(cachedClaim.stderr, /fresh Router authorization/);
  const loadsBeforeReplay = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
  const loadCount = loadsBeforeReplay.prepare("SELECT COUNT(*) AS n FROM events WHERE event_type = 'agent-required-skill-loaded'").get().n; loadsBeforeReplay.close();
  const replaySkill = fs.realpathSync(queued.payload.tasteSkill.path), safeRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(base => fs.realpathSync(base));
  let replayedClaim;
  if (safeRoots.some(base => replaySkill.startsWith(`${base}${path.sep}`))) {
    const original = fs.readFileSync(replaySkill);
    try { fs.appendFileSync(replaySkill, '\nfixture drift\n'); replayedClaim = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]), 'reconcile a live claim despite Skill drift'); }
    finally { fs.writeFileSync(replaySkill, original); }
  } else replayedClaim = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]), 'recover a lost claim response with a current authorization');
  assert.equal(replayedClaim.leaseToken, claimed.leaseToken); assert.equal(replayedClaim.attempt, claimed.attempt); assert.equal(replayedClaim.idempotent, true);
  assert.equal(replayedClaim.dispatchDirective, 'reconcile-existing-execution-before-start');
  assert.equal(replayedClaim.requiredSkill, undefined); assert.deepEqual(replayedClaim.requiredSkillBinding, queued.payload.tasteSkill); assert.equal(replayedClaim.optionalSkills, undefined);
  assert.equal(replayedClaim.requiredSkillLoad.status, 'verified');
  const originalReceipt = path.join(runDir, 'operations', `${path.basename(claimAuth, '.json')}.json`), originalReceiptBytes = fs.readFileSync(originalReceipt), incompleteReceipt = JSON.parse(originalReceiptBytes);
  try {
    incompleteReceipt.status = 'running'; incompleteReceipt.owner = { pid: process.pid, host: os.hostname() }; fs.writeFileSync(originalReceipt, JSON.stringify(incompleteReceipt));
    const uncertainReplay = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', claimKey]), 'reconcile a claim with unfinished load receipt');
    assert.equal(uncertainReplay.requiredSkillLoad.status, 'unverified'); assert.equal(uncertainReplay.requiredSkill, undefined); assert.equal(uncertainReplay.leaseToken, claimed.leaseToken);
  } finally { fs.writeFileSync(originalReceipt, originalReceiptBytes); }
  const loadsAfterReplay = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
  assert.equal(loadsAfterReplay.prepare("SELECT COUNT(*) AS n FROM events WHERE event_type = 'agent-required-skill-loaded'").get().n, loadCount); loadsAfterReplay.close();
  assert.equal(claimed.requiredSkill.sha256, queued.payload.tasteSkill.sha256);
  assert.match(claimed.requiredSkill.content, /tasteskill/i);
  const optionalName = process.env.APEX_TEST_EXTRA_VISUAL_SKILL === '1' ? 'brandkit' : 'impeccable';
  const optional = claimed.optionalSkills.find(item => item.name === optionalName);
  assert.ok(optional && optional.sha256, 'designer must discover installed optional visual skills without loading all instructions');
  if (process.env.APEX_TEST_OPTIONAL_SKILL_BUDGET_BLOCK === '1') {
    const before = agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, extra = Math.ceil(fs.statSync(optional.path).size / 4);
    expect(invoke(authorize(), 'agent-runtime.mjs', ['run-budget', runDir, 'visual', String(before + 100), '100', '0']), 'configure bounded optional skill budget');
    const args = ['skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, optional.sha256];
    const denied = invoke(authorize(), 'agent-runtime.mjs', args);
    assert.notEqual(denied.status, 0); assert.match(denied.stderr, /optional-skill-budget-insufficient/);
    assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, before, 'denial must not reserve or publish the skill');
    const status = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect optional skill budget denial');
    assert.equal(status.executionDirective?.blockingOperation, null); assert.match(status.executionDirective?.currentStep?.details || '', /预算不足/);
    const repeated = invoke(authorize(), 'agent-runtime.mjs', args); assert.notEqual(repeated.status, 0); assert.match(repeated.stderr, /identical controlled operation already failed/);
    expect(invoke(authorize(), 'agent-runtime.mjs', ['run-budget', runDir, 'visual', String(before + 100 + extra), '100', '0']), 'increase bounded optional skill budget');
    const loaded = expect(invoke(authorize(), 'agent-runtime.mjs', args), 'load after budget change');
    assert.equal(loaded.budget.estimatedTokens, extra); assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, before + extra);
    console.log(JSON.stringify({ status: 'passed', scope: 'bounded optional skill denial, no duplicate retry and controlled recovery' }));
    process.exit(0);
  }
  let loaded;
  if (process.env.APEX_TEST_OPTIONAL_SKILL_RESTORE === '1' || process.env.APEX_TEST_OPTIONAL_SKIP === '1') {
    const skillFile = fs.realpathSync(optional.path), temporaryRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(base => fs.realpathSync(base));
    assert.ok(temporaryRoots.some(base => skillFile.startsWith(base + path.sep)), 'optional skill restoration test requires an isolated temporary CODEX_HOME');
    const skillBytes = fs.readFileSync(skillFile), args = ['skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, optional.sha256];
    try {
      fs.unlinkSync(skillFile);
      const missing = invoke(authorize(), 'agent-runtime.mjs', args);
      assert.notEqual(missing.status, 0); assert.match(missing.stderr, /optional agent skill is missing or changed/);
      const blocked = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect missing optional skill');
      assert.equal(blocked.executionDirective?.blockingOperation, null);
      assert.match(blocked.executionDirective?.currentStep?.details || '', /当前不可用/);
      if (process.env.APEX_TEST_OPTIONAL_SKIP === '1') {
        const advisory = { schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: savedSelection.inputBindings, findings: [{ id: 'fixture', classification: 'fact', statement: 'The optional skill was unavailable.', evidence: savedSelection.inputBindings.map(item => item.path) }], recommendations: [{ id: 'choice', choice: 'Continue without the optional skill.', rationale: 'The product task remains supported.', acceptance: ['Task hierarchy is clear.'] }], execution: { inputTokens: 1, outputTokens: 1, usageSource: 'provider-reported', model: 'fixture', sessionId: queued.payload.agentSessionId, skillBindings: queued.payload.skillBindings, leaseToken: claimed.leaseToken, tasteSkillUsage: { sha256: queued.payload.tasteSkill.sha256, appliedRules: ['Use task-oriented hierarchy.'], notApplicableRules: [] }, optionalSkillUsage: [] }, status: 'ready' };
        const input = path.join(runDir, 'skip-optional-skill.json'); fs.writeFileSync(input, JSON.stringify(advisory));
        expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]), 'complete designer without unavailable optional skill');
        assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'succeeded');
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(runDir, 'advisories/visual/ui-designer.json'))).execution.optionalSkillUsage, []);
        console.log(JSON.stringify({ status: 'passed', scope: 'optional skill failure can be recorded and safely skipped' }));
        fs.writeFileSync(skillFile, skillBytes); fs.rmSync(root, { recursive: true, force: true }); process.exit(0);
      }
      const repeated = invoke(authorize(), 'agent-runtime.mjs', args);
      assert.notEqual(repeated.status, 0); assert.match(repeated.stderr, /identical controlled operation already failed/);
      fs.writeFileSync(skillFile, skillBytes);
      const leaseDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
      const leaseExpiry = leaseDb.prepare('SELECT lease_expires_at FROM agent_jobs WHERE job_id = ?').get(jobId).lease_expires_at;
      leaseDb.prepare("UPDATE agent_jobs SET lease_expires_at = '2000-01-01T00:00:00.000Z' WHERE job_id = ?").run(jobId); leaseDb.close();
      const expired = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect expired optional skill lease');
      assert.equal(expired.nextRequiredAction, 'recover', 'restored skill must not bypass an expired lease');
      const leaseRestore = new DatabaseSync(runLedgerPaths(runDir).ledger);
      leaseRestore.prepare('UPDATE agent_jobs SET lease_expires_at = ? WHERE job_id = ?').run(leaseExpiry, jobId); leaseRestore.close();
      const restored = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect restored optional skill');
      assert.equal(restored.executionDirective?.blockingOperation, null);
      assert.match(restored.executionDirective?.currentStep?.details || '', /原租约重试加载/);
      loaded = expect(invoke(authorize(), 'agent-runtime.mjs', args), 'load optional skill after restoration');
    } finally { fs.writeFileSync(skillFile, skillBytes); }
  } else {
    const skillAuthorization = authorize(), skillArgs = ['skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, optional.sha256];
    loaded = expect(invoke(skillAuthorization, 'agent-runtime.mjs', skillArgs), 'load applicable visual skill');
    const replay = invoke(skillAuthorization, 'agent-runtime.mjs', skillArgs);
    assert.notEqual(replay.status, 0); assert.match(replay.stderr, /agent skill replay requires a fresh Router authorization/);
    assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens, loaded.budget.reservedTokens, 'receipt replay must not reserve or return the skill twice');
  }
  assert.equal(loaded.skill.sha256, optional.sha256);
  assert.match(loaded.skill.content, new RegExp(optionalName, 'i'));
  const ledger = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
  const loadedEvents = ledger.prepare("SELECT payload_json FROM events WHERE event_type = 'agent-visual-skill-loaded'").all().map(row => JSON.parse(row.payload_json)); ledger.close();
  assert.ok(loadedEvents.some(event => event.jobId === jobId && event.name === optional.name && event.sha256 === optional.sha256), 'actual optional skill loading must be auditable');
  const optionalEvent = loadedEvents.find(event => event.jobId === jobId && event.name === optional.name && event.sha256 === optional.sha256);
  assert.equal(optionalSkillLoadCurrent(runDir, optionalEvent, claimed.leaseToken), true);
  assert.equal(optionalSkillLoadCurrent(runDir, optionalEvent, 'wrong-lease'), false);
  const optionalReceiptPath = path.join(runDir, optionalEvent.operationReceipt), optionalReceiptBytes = fs.readFileSync(optionalReceiptPath);
  const changedOptionalReceipt = JSON.parse(optionalReceiptBytes), changedOptional = JSON.parse(changedOptionalReceipt.stdout); changedOptional.skill.content += ' tampered'; changedOptionalReceipt.stdout = JSON.stringify(changedOptional); fs.writeFileSync(optionalReceiptPath, JSON.stringify(changedOptionalReceipt));
  assert.equal(optionalSkillLoadCurrent(runDir, optionalEvent, claimed.leaseToken), false, 'changed optional Skill content must invalidate the receipt'); fs.writeFileSync(optionalReceiptPath, optionalReceiptBytes);

  const deniedSkill = invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, 'sha256:changed']);
  assert.notEqual(deniedSkill.status, 0);
  assert.match(deniedSkill.stderr, /missing or changed/);
  const advisory = {
    schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: savedSelection.inputBindings,
    findings: [{ id: 'visual-fact', classification: 'fact', statement: 'The delivery contract is bound to this role.', evidence: savedSelection.inputBindings.map(item => item.path) }],
    recommendations: [{ id: 'visual-choice', choice: 'Choose a context-appropriate hierarchy.', rationale: 'The hierarchy follows the product task.', acceptance: ['The selected direction reflects the task.'] }],
    execution: { inputTokens: 1, outputTokens: 1, usageSource: 'provider-reported', model: 'integration-fixture', sessionId: queued.payload.agentSessionId, skillBindings: queued.payload.skillBindings, leaseToken: claimed.leaseToken }, status: 'ready'
  };
  // This fixture exercises several independent rejected submissions.
  const attemptsDb = new DatabaseSync(runLedgerPaths(runDir).ledger);
  attemptsDb.prepare('UPDATE agent_jobs SET max_attempts = 8 WHERE job_id = ?').run(jobId); attemptsDb.close();
  const retryDesigner = () => {
    const usageDb = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
    const rows = usageDb.prepare('SELECT input_tokens, output_tokens, metadata_json FROM token_usage WHERE agent_id IS NOT NULL').all(); usageDb.close();
    for (const row of rows) { const meta = JSON.parse(row.metadata_json); if (meta.jobId && ['unknown', 'legacy-unverified'].includes(meta.usageSource)) reconcileAgentAttemptUsage(runDir, { jobId: meta.jobId, attempt: meta.attempt, inputTokens: Number(row.input_tokens), outputTokens: Number(row.output_tokens), usageSource: 'provider-reported', evidence: 'simulated provider receipt in isolated visual fixture' }); }
    const db = new DatabaseSync(runLedgerPaths(runDir).ledger);
    db.prepare("UPDATE agent_jobs SET available_at = '2000-01-01T00:00:00.000Z' WHERE job_id = ? AND status = 'queued'").run(jobId); db.close();
    const authorization = authorize();
    return { claim: expect(invoke(authorization, 'agent-runtime.mjs', ['claim', runDir, jobId, 'visual', crypto.randomUUID()]), 'claim replacement designer'), authorization };
  };
  const input = path.join(runDir, 'designer-advisory.json');
  fs.writeFileSync(input, JSON.stringify(advisory));
  const missing = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /must report the loaded taste-skill hash/);
  advisory.execution.tasteSkillUsage = { sha256: queued.payload.tasteSkill.sha256, appliedRules: ['Use task-appropriate visual hierarchy.'], notApplicableRules: ['Do not impose landing-page motion on a dashboard.'] };
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'queued');
  assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual, 2);
  const duplicateInput = path.join(runDir, 'duplicate-designer-advisory.json'); fs.writeFileSync(duplicateInput, JSON.stringify(advisory));
  assert.notEqual(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', duplicateInput]).status, 0);
  assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual, 2, 'replaying a settled attempt must not charge twice');
  let { authorization: replacementAuthorization, claim: replacement } = retryDesigner();
  assert.notEqual(replacement.leaseToken, claimed.leaseToken);
  assert.equal(requiredTasteLoadCurrent(runDir, jobId, replacement.attempt, replacement.leaseToken, queued.payload.tasteSkill), true);
  assert.equal(requiredTasteLoadCurrent(runDir, jobId, replacement.attempt + 1, replacement.leaseToken, queued.payload.tasteSkill), false);
  assert.equal(requiredTasteLoadCurrent(runDir, jobId, replacement.attempt, claimed.leaseToken, queued.payload.tasteSkill), false);
  let requiredReceiptPath = path.join(runDir, 'operations', `${path.basename(replacementAuthorization, '.json')}.json`), requiredReceiptBytes = fs.readFileSync(requiredReceiptPath);
  const alteredReceipt = JSON.parse(requiredReceiptBytes); const alteredClaim = JSON.parse(alteredReceipt.stdout); alteredClaim.requiredSkill.content += ' tampered'; alteredReceipt.stdout = JSON.stringify(alteredClaim); fs.writeFileSync(requiredReceiptPath, JSON.stringify(alteredReceipt));
  assert.equal(requiredTasteLoadCurrent(runDir, jobId, replacement.attempt, replacement.leaseToken, queued.payload.tasteSkill), false, 'changed Skill content must invalidate the receipt');
  fs.writeFileSync(requiredReceiptPath, requiredReceiptBytes);

  fs.writeFileSync(input, JSON.stringify(advisory));
  const stale = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]);
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /lease token is stale or missing/);
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'running');
  assert.equal(agentRuntimeStatus(runDir).tokenUsage.visual, 2, 'a stale lease must not settle a new attempt');
  assert.equal(fs.existsSync(path.join(runDir, 'advisories', 'visual', 'ui-designer.json')), false);
  advisory.execution.leaseToken = replacement.leaseToken;
  const failedRequiredReceipt = JSON.parse(requiredReceiptBytes); failedRequiredReceipt.status = 'failed'; fs.writeFileSync(requiredReceiptPath, JSON.stringify(failedRequiredReceipt));
  advisory.execution.inputTokens = -1; fs.writeFileSync(input, JSON.stringify(advisory));
  const missingControlledReceipt = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]); assert.notEqual(missingControlledReceipt.status, 0); assert.match(missingControlledReceipt.stderr, /successful current-attempt controlled taste-skill load receipt/);
  fs.writeFileSync(requiredReceiptPath, requiredReceiptBytes);
  assert.equal(agentRuntimeStatus(runDir).tokenUsageCoverage.visual.unknown, 1, 'invalid usage must be recorded as unknown');
  advisory.execution.inputTokens = 1;
  ({ authorization: replacementAuthorization, claim: replacement } = retryDesigner());
  advisory.execution.leaseToken = replacement.leaseToken;
  requiredReceiptPath = path.join(runDir, 'operations', `${path.basename(replacementAuthorization, '.json')}.json`); requiredReceiptBytes = fs.readFileSync(requiredReceiptPath);
  expect(invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', replacement.leaseToken, optional.name, optional.sha256]), 'reload applicable skill for the new attempt');
  fs.writeFileSync(input, JSON.stringify(advisory));
  const unreported = invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]);
  assert.notEqual(unreported.status, 0);
  assert.match(unreported.stderr, /report each optional skill actually loaded/);
  ({ authorization: replacementAuthorization, claim: replacement } = retryDesigner());
  advisory.execution.leaseToken = replacement.leaseToken;
  requiredReceiptPath = path.join(runDir, 'operations', `${path.basename(replacementAuthorization, '.json')}.json`); requiredReceiptBytes = fs.readFileSync(requiredReceiptPath);
  expect(invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', replacement.leaseToken, optional.name, optional.sha256]), 'reload optional skill after rejected advisory');
  const designMd = replacement.optionalSkills.find(item => item.name === 'google-design-md'); assert.ok(designMd);
  expect(invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', replacement.leaseToken, designMd.name, designMd.sha256]), 'load design contract skill');
  advisory.execution.optionalSkillUsage = [{ name: optional.name, sha256: optional.sha256, decision: 'applied', rationale: 'The task needs clear interaction hierarchy.', appliedRules: ['Check hierarchy and task feedback.'] }, { name: designMd.name, sha256: designMd.sha256, decision: 'applied', rationale: 'The design needs a stable implementation contract.', appliedRules: ['Bind design decisions to the design contract.'] }];
  if (process.env.APEX_TEST_OPTIONAL_SKILL_BUDGET === '1') {
    const initial = savedSelection.tokenBudget.perRole['ui-designer'];
    advisory.execution.inputTokens = initial + 1; advisory.execution.outputTokens = 1;
    advisory.execution.usageSource = 'provider-reported';
  }
  if (process.env.APEX_TEST_ESTIMATED_SKILL_BUDGET === '1') advisory.execution.usageSource = 'estimated';
  fs.writeFileSync(input, JSON.stringify(advisory));
  expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]), 'record designer advisory');
  assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'succeeded');
  if (process.env.APEX_TEST_OPTIONAL_SKILL_BUDGET === '1') {
    console.log(JSON.stringify({ status: 'passed', scope: 'optional skill budget accommodates reported use above the original reservation' }));
    process.exit(0);
  }
  if (process.env.APEX_TEST_ESTIMATED_SKILL_BUDGET === '1') {
    const db = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
    const entries = db.prepare("SELECT input_tokens, output_tokens, metadata_json FROM token_usage WHERE stage='visual' AND agent_id='ui-designer'").all(); db.close();
    const entry = entries.find(item => { const meta = JSON.parse(item.metadata_json); return meta.jobId === jobId && meta.attempt === replacement.attempt; });
    const meta = JSON.parse(entry.metadata_json);
    assert.equal(meta.usageSource, 'estimated'); assert.equal(entry.input_tokens, 1); assert.equal(entry.output_tokens, 1);
    assert.ok(meta.estimatedSkillHold > 0); assert.equal(meta.estimatedSkillThreshold, Math.ceil((Buffer.byteLength(replacement.requiredSkill.content) + fs.statSync(optional.path).size + fs.statSync(designMd.path).size) / 4));
    const reconciled = reconcileAgentAttemptUsage(runDir, { jobId, attempt: replacement.attempt, inputTokens: 1, outputTokens: 1, usageSource: 'provider-reported', evidence: 'isolated provider receipt fixture' });
    assert.equal(reconciled.status, 'reconciled');
    console.log(JSON.stringify({ status: 'passed', scope: 'real role claim, skill load, bounded estimate hold and provider reconciliation' }));
    process.exit(0);
  }
  assert.deepEqual(assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md']).applied, ['google-design-md', optionalName, 'taste-skill'].sort());
  const motionApplied = assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md']).applied;
  assert.equal(validateMotionSkills('two-confirmations', motionApplied, ['taste-skill']), true, 'motion must not require an unrelated optional Skill');
  assert.equal(validateMotionSkills('two-confirmations', motionApplied, [optionalName]), true, 'motion may use an actually applied optional Skill');
  assert.throws(() => validateMotionSkills('two-confirmations', motionApplied, ['ui-ux-pro-max-skill']), /current designer/, 'unapplied optional Skills must not be claimed');
  assert.throws(() => validateMotionSkills('two-confirmations', motionApplied.filter(name => name !== 'taste-skill'), [optionalName]), /taste-skill/);
  assert.throws(() => validateMotionSkills('two-confirmations', motionApplied, ['taste-skill', 'taste-skill']), /duplicates/);
  assert.equal(validateMotionSkills('gate-summary-only', [], ['ui-ux-pro-max-skill']), true, 'legacy motion policy remains compatible');
  fs.writeFileSync(requiredReceiptPath, JSON.stringify(failedRequiredReceipt)); assert.throws(() => assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md']), /current successful taste-skill load receipt/); fs.writeFileSync(requiredReceiptPath, requiredReceiptBytes);
  const currentSkillDb = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true }); const currentSkillEvents = currentSkillDb.prepare("SELECT payload_json FROM events WHERE event_type='agent-visual-skill-loaded' ORDER BY id DESC").all().map(row => JSON.parse(row.payload_json)); currentSkillDb.close();
  const currentOptional = currentSkillEvents.find(event => event.jobId === jobId && event.attempt === replacement.attempt && event.name === optional.name), currentOptionalPath = path.join(runDir, currentOptional.operationReceipt), currentOptionalBytes = fs.readFileSync(currentOptionalPath), failedOptional = JSON.parse(currentOptionalBytes); failedOptional.status = 'failed'; fs.writeFileSync(currentOptionalPath, JSON.stringify(failedOptional));
  assert.throws(() => assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md']), /current successful receipts for cited optional Skills/); fs.writeFileSync(currentOptionalPath, currentOptionalBytes);

  assert.throws(() => assertVisualCapabilityEvidence(runDir, [optionalName, 'google-design-md']), /mandatory taste-skill/);
  assert.throws(() => assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md', 'minimalist-ui']), /unproven=minimalist-ui/);
  assert.throws(() => assertVisualCapabilityEvidence(runDir, ['taste-skill', 'google-design-md']), new RegExp('missing=' + optionalName));
  const designerFile = path.join(runDir, 'advisories', 'visual', 'ui-designer.json'), designerBytes = fs.readFileSync(designerFile);
  fs.appendFileSync(designerFile, ' '); assert.throws(() => assertVisualCapabilityEvidence(runDir, ['taste-skill', optionalName, 'google-design-md']), /current completed designer job/); fs.writeFileSync(designerFile, designerBytes);

  assert.equal(agentRuntimeStatus(runDir).tokenUsageCoverage.visual.providerReported, 4); // includes the simulated receipt used to reconcile an unknown attempt
  const uxId = savedSelection.agentJobs['ux-architect'];
  const uxJob = agentRuntimeStatus(runDir, uxId).jobs[0];
  let uxClaim = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, uxId, 'visual', crypto.randomUUID()]), 'claim UX role');
  // Over-budget stopping and controlled recovery are covered in budget-recovery-router-test.
  const ux = { ...advisory, roleId: 'ux-architect', execution: { inputTokens: 0, outputTokens: 0, usageSource: 'unknown', model: 'unmetered-fixture', sessionId: uxJob.payload.agentSessionId, skillBindings: uxJob.payload.skillBindings, leaseToken: uxClaim.leaseToken } };
  const uxInput = path.join(runDir, 'ux-advisory.json'); fs.writeFileSync(uxInput, JSON.stringify(ux));
  expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', uxInput]), 'record explicitly unmetered UX advisory');
  assert.equal(agentRuntimeStatus(runDir).tokenUsageCoverage.visual.unknown, 1); // unmetered UX; independent host was reconciled
  const uxUsageDb = new DatabaseSync(runLedgerPaths(runDir).ledger, { readOnly: true });
  const uxUsage = JSON.parse(uxUsageDb.prepare('SELECT metadata_json FROM token_usage WHERE agent_id = ? ORDER BY id DESC LIMIT 1').get(uxJob.agentId).metadata_json); uxUsageDb.close();
  assert.equal(uxUsage.reservedTokens, uxClaim.reservedTokens, 'unmetered role advisory must retain its actual reservation');
  reconcileAgentAttemptUsage(runDir, { jobId: uxId, attempt: uxClaim.attempt, inputTokens: 0, outputTokens: 0, usageSource: 'estimated', evidence: 'isolated UX fixture' });
  for (const roleId of savedSelection.selectedRoles.filter(id => !['ui-designer', 'ux-architect'].includes(id))) {
    const selectedJob = agentRuntimeStatus(runDir, savedSelection.agentJobs[roleId]).jobs[0];
    const claim = expect(invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, selectedJob.jobId, 'visual', crypto.randomUUID()]), `claim ${roleId}`);
    const review = { ...ux, roleId, execution: { ...ux.execution, usageSource: 'estimated', sessionId: selectedJob.payload.agentSessionId, skillBindings: selectedJob.payload.skillBindings, leaseToken: claim.leaseToken } };
    const file = path.join(runDir, `fixture-${roleId}.json`); fs.writeFileSync(file, JSON.stringify(review));
    expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', file]), `record ${roleId}`);
  }
  expect(invoke(authorize(), 'role-advisory.mjs', ['summarize', runDir, 'visual']), 'summarize completed visual roles');
  const designText = '# Design contract\nPrioritize task hierarchy and clear feedback.\n';
  fs.writeFileSync(path.join(runDir, 'DESIGN.md'), designText);
  const designHash = `sha256:${(await import('node:crypto')).createHash('sha256').update(designText).digest('hex')}`;
  const kinds = ['layout', 'component', 'style', 'font', 'content'];
  const selections = kinds.map(kind => ({ id: kind, visualNodes: ['main'], kind, sourceType: 'native-web', sourceId: 'web', resourceId: kind, version: 'current', materialization: 'native-web', parameters: ['layout', 'style'].includes(kind) ? { pattern: kind, tokens: ['base'] } : kind === 'content' ? { origin: 'product', fields: ['task'], implementation: 'render task' } : {} }));
  const candidate = (kind, decision) => ({ sourceId: decision === 'selected' ? 'web' : 'alternative', resourceId: kind, version: 'current', platformFit: 'native', visualFit: 'clear', deliveryFit: 'compatible', decision });
  const responsive = { contractId: 'responsive', viewports: [{ class: 'mobile', minWidth: 320, maxWidth: 767, layoutMode: 'single' }, { class: 'tablet', minWidth: 768, maxWidth: 1023, layoutMode: 'two' }, { class: 'desktop', minWidth: 1024, maxWidth: 1920, layoutMode: 'wide' }], reflowRules: ['mobile', 'tablet', 'desktop'], overflowPolicy: { noUnintendedHorizontalOverflow: true, exceptions: [] }, typographyScale: 'readable', mediaBehavior: 'scale', acceptance: ['mobile', 'tablet', 'desktop'] };
  const benchmark = JSON.parse(fs.readFileSync(path.join(apexRoot, 'registry/industry-design-benchmarks.json'))).benchmarks[0];
  const plan = { schemaVersion: '3.0', deliveryNarrative: { mode: 'greenfield-selection', selections: [{ category: 'layout', sourceSelectionIds: ['layout'], selectionBasis: 'task hierarchy' }] }, layout: { informationArchitecture: ['task'], grid: 'single', responsive }, visualSystem: { styleDirection: 'clear', colors: ['white'], typography: 'system', effects: 'none' }, content: { hierarchy: ['task'], dataExpression: ['count'], states: ['default'] }, components: [{ visualNode: 'main' }], motion: [], dependencies: [], selectionAnalysis: { designCapabilities: ['taste-skill', optionalName, 'google-design-md'], designContract: { path: 'DESIGN.md', sha256: designHash, rules: ['hierarchy', 'spacing', 'color', 'responsive'] }, aestheticAssessment: { qualityRationale: 'Clear hierarchy supports the task.', coherenceChecks: ['layout', 'color', 'type', 'space', 'state'], rejectedPatterns: ['noise', 'clutter'] }, libraryComparisons: ['layout', 'style', 'component', 'font'].map(kind => ({ category: kind, candidates: [candidate(kind, 'selected'), candidate(kind, 'rejected')], decisionRationale: 'native source supports the task' })), userNeedFit: [{ need: 'complete task', selectedSourceIds: ['layout'], rationale: 'clear layout' }], alternatives: [{ candidate: 'complex layout', decision: 'unnecessary' }], industryBenchmark: { id: benchmark.id, scores: benchmark.criteria.map(criterion => ({ criterion, score: 4, sourceSelectionIds: ['layout'], rationale: 'task aligned' })) } }, sourceSelections: selections, risks: [], status: 'ready-for-user-confirmation' };
  if (process.env.APEX_TEST_MOTION_SKILL === '1') {
    plan.sourceSelections.push({ id: 'native-motion', visualNodes: ['main'], kind: 'motion', sourceType: 'native-web', sourceId: 'css', resourceId: 'transition', version: 'current', materialization: 'native-web', parameters: { implementation: 'CSS transition' } });
    plan.motion.push({ id: 'transition', purpose: 'show feedback', engine: 'css', sourceId: 'css', sourceSelectionId: 'native-motion', api: 'transition', reducedMotion: 'disable transition' });
    plan.selectionAnalysis.libraryComparisons.push({ category: 'motion', candidates: [{ ...candidate('transition', 'selected'), sourceId: 'css' }, candidate('transition', 'rejected')], decisionRationale: 'native transition fits the interaction' });
  }
  { const designer = JSON.parse(fs.readFileSync(path.join(runDir, 'advisories/visual/ui-designer.json'))); const rules = [{ skill: 'taste-skill', rules: designer.execution.tasteSkillUsage.appliedRules }, ...(designer.execution.optionalSkillUsage || []).filter(item => item.decision === 'applied').map(item => ({ skill: item.name, rules: item.appliedRules }))]; plan.selectionAnalysis.skillRuleDecisions = rules.flatMap(item => item.rules.map(rule => ({ skill: item.skill, rule, decision: 'Use task-oriented hierarchy in the selected layout.', rationale: 'The product task must remain clear and usable.', sourceSelectionIds: ['layout'] }))); }
  const planInput = path.join(runDir, 'visual-plan-input.json'); fs.writeFileSync(planInput, JSON.stringify(plan));
  const jobLedger = new DatabaseSync(path.join(runDir, 'run-ledger.sqlite'));
  jobLedger.prepare("UPDATE agent_jobs SET status = 'queued' WHERE job_id = ?").run(savedSelection.agentJobs['ui-designer']);
  jobLedger.close();
  const staleJob = run(path.join(apexRoot, 'scripts', 'apex-validate.mjs'), ['visual-role-stage', runDir]);
  assert.notEqual(staleJob.status, 0);
  assert.match(staleJob.stderr, /controlled role jobs are incomplete or stale/);
  const repairedLedger = new DatabaseSync(path.join(runDir, 'run-ledger.sqlite'));
  repairedLedger.prepare("UPDATE agent_jobs SET status = 'succeeded' WHERE job_id = ?").run(savedSelection.agentJobs['ui-designer']);
  repairedLedger.close();
  const summaryState = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json')));
  const summaryFile = path.join(runDir, summaryState.artifacts.roleDecisionSummaries.visual);
  const summaryText = fs.readFileSync(summaryFile, 'utf8');
  const staleAuthorization = authorize();
  fs.writeFileSync(summaryFile, `${summaryText}tampered\n`);
  const staleSummary = invoke(staleAuthorization, 'visual-execution-plan.mjs', ['compile', runDir, planInput]);
  assert.notEqual(staleSummary.status, 0, 'compiler must reject a changed role decision summary');
  const staleStage = run(path.join(apexRoot, 'scripts', 'apex-validate.mjs'), ['visual-role-stage', runDir]);
  assert.notEqual(staleStage.status, 0);
  assert.match(staleStage.stderr, /controlled role decision summary is missing or stale/);
  fs.writeFileSync(summaryFile, summaryText);
  let compiled;
  if (process.env.APEX_TEST_EXTRA_VISUAL_SKILL === '1') {
    const skillFile = fs.realpathSync(optional.path), temporaryRoots = [os.tmpdir(), '/private/tmp'].filter(fs.existsSync).map(base => fs.realpathSync(base));
    assert.ok(temporaryRoots.some(base => skillFile.startsWith(base + path.sep)), 'optional skill removal test requires an isolated temporary CODEX_HOME');
    const skillBytes = fs.readFileSync(skillFile);
    try {
      fs.unlinkSync(skillFile);
      compiled = expect(invoke(authorize(), 'visual-execution-plan.mjs', ['compile', runDir, planInput]), 'compile using the previously loaded optional skill receipt');
    } finally { fs.writeFileSync(skillFile, skillBytes); }
  } else compiled = expect(invoke(authorize(), 'visual-execution-plan.mjs', ['compile', runDir, planInput]), 'compile visual plan with completed designer evidence');
  assert.ok(fs.existsSync(compiled.visualExecutionPlan));
  const compiledPlan = JSON.parse(fs.readFileSync(compiled.visualExecutionPlan));
  assert.deepEqual(compiledPlan.selectionAnalysis.designCapabilities, plan.selectionAnalysis.designCapabilities);
  if (process.env.APEX_TEST_MOTION_SKILL === '1') {
    const motionInput = path.join(runDir, 'motion-selection-input.json');
    const selectedMotionSkill = process.env.APEX_TEST_MOTION_OPTIONAL === '1' ? optionalName : 'taste-skill';
    fs.writeFileSync(motionInput, JSON.stringify({ schemaVersion: '3.0', designSkills: [selectedMotionSkill], componentSources: ['native-web'], bindings: [{ motionId: 'transition', sourceSelectionId: 'native-motion', sourceType: 'native-web', engine: 'css', capabilityId: 'css', implementationPath: 'src/main.css', api: 'transition', previewTimestampsMs: [0, 250] }] }));
    const compiledMotion = expect(invoke(authorize(), 'motion-capability.mjs', ['compile', runDir, root, motionInput]), 'compile motion with an actually applied design Skill');
    const inventory = JSON.parse(fs.readFileSync(compiledMotion.inventory)), motionSelection = JSON.parse(fs.readFileSync(compiledMotion.selection));
    assert.deepEqual(inventory.hostCapabilities, motionApplied, 'motion inventory must contain applied designer Skills, not an assumed catalog');
    assert.deepEqual(motionSelection.designSkills, [selectedMotionSkill]);
    assert.equal(motionSelection.inventoryHash, `sha256:${crypto.createHash('sha256').update(fs.readFileSync(compiledMotion.inventory)).digest('hex')}`);
    const inventoryBytes = fs.readFileSync(compiledMotion.inventory), selectionBytes = fs.readFileSync(compiledMotion.selection);
    const unprovenInput = path.join(runDir, 'motion-selection-unproven.json');
    fs.writeFileSync(unprovenInput, JSON.stringify({ schemaVersion: '3.0', designSkills: ['ui-ux-pro-max-skill'], componentSources: ['native-web'], bindings: motionSelection.bindings }));
    const unproven = invoke(authorize(), 'motion-capability.mjs', ['compile', runDir, root, unprovenInput]);
    assert.notEqual(unproven.status, 0); assert.match(unproven.stderr, /current designer/);
    assert.deepEqual(fs.readFileSync(compiledMotion.inventory), inventoryBytes, 'rejected motion Skills must not replace the prior inventory');
    assert.deepEqual(fs.readFileSync(compiledMotion.selection), selectionBytes, 'rejected motion Skills must not replace the prior selection');
    console.log(JSON.stringify({ status: 'passed', scope: 'motion compilation consumes actual designer Skill evidence' })); process.exit(0);
  }

  // A material revision archives the previous role stage. It must allocate
  // one replacement epoch, not one for the revision plus one for the archive.
  const archiveVisual = name => {
    const source = path.join(runDir, 'advisories', 'visual');
    const files = fs.readdirSync(source).filter(file => fs.statSync(path.join(source, file)).isFile());
    const target = path.join(runDir, 'invalidated', name, 'advisories', 'visual');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(source, target);
    archiveArtifacts(runDir, files.map(file => `advisories/visual/${file}`), 'budget-epoch-fixture');
  };
  archiveVisual('1-role-prompt-revision-visual');
  fs.writeFileSync(path.join(runDir, 'prompt-revisions.ndjson'), `${JSON.stringify({ checkpoint: 'visual', impact: 'visible' })}\n`);
  expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'select revised visual roles');
  const revised = JSON.parse(fs.readFileSync(selectionPath, 'utf8'));
  const revisedBase = Math.max(24000, Object.values(revised.tokenBudget.perRole).reduce((sum, value) => sum + value, 0) + 2500);
  assert.equal(revised.tokenBudget.repairEpoch, 1);
  assert.equal(revised.tokenBudget.stage, revisedBase * 2, 'one revision gets one replacement allowance');
  archiveVisual('2-role-input-repair');
  expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'select repaired visual roles');
  const repaired = JSON.parse(fs.readFileSync(selectionPath, 'utf8'));
  const repairedBase = Math.max(24000, Object.values(repaired.tokenBudget.perRole).reduce((sum, value) => sum + value, 0) + 2500);
  assert.equal(repaired.tokenBudget.repairEpoch, 2);
  assert.equal(repaired.tokenBudget.stage, repairedBase * 3, 'independent repair gets its own allowance');
  const spent = agentRuntimeStatus(runDir).tokenUsage.visual || 0;
  recordTokenUsage(runDir, { stage: 'visual', inputTokens: repaired.tokenBudget.stage - spent, metadata: { usageSource: 'provider-reported', fixture: true } });
  const blockedId = repaired.agentJobs['ui-designer'];
  const exhausted = invoke(authorize(), 'agent-runtime.mjs', ['claim', runDir, blockedId, 'visual', crypto.randomUUID()]);
  assert.notEqual(exhausted.status, 0); assert.match(exhausted.stderr, /stage-token-budget-exhausted/);
  const blocked = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect exhausted budget');
  assert.equal(blocked.executionDirective?.blockingOperation?.category, 'token-budget-exhausted');
  assert.equal(blocked.terminalResponseContract?.allowed, true);

  console.log(JSON.stringify({ status: 'passed', checks: 54 }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
