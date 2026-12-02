import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Test-only: drive actual Router, ledger and browser/build actions using simulated role judgments.
export function establishReviewedImport({ dir, project, scope, url, action, route, put, id, session }) {
  const invoke = (script, args) => {
    const result = action(script, args);
    assert.equal(result.status, 0, `${script}: ${result.stderr || result.stdout}`);
    return JSON.parse(result.stdout);
  };
  const failed = action('existing-code-reference.mjs', ['capture', dir, project, scope]);
  assert.notEqual(failed.status, 0); assert.match(failed.stderr, /APEX_UNRESOLVED_LOCAL_IMPORTS/);
  invoke('existing-code-reference.mjs', ['inspect-imports', dir, project, scope]);
  invoke('role-advisory.mjs', ['select', dir, 'prebaseline']);
  const selection = JSON.parse(fs.readFileSync(path.join(dir, 'advisories/prebaseline/selection.json'))), roleId = selection.selectedRoles[0];
  const claim = invoke('agent-runtime.mjs', ['claim', dir, selection.agentJobs[roleId], 'prebaseline', 'gate3_prebaseline_claim']);
  const inspection = selection.inputBindings.find(item => item.artifact === 'unresolvedImportInspection').path;
  const advisory = { schemaVersion: '1.0', roleId, stage: 'prebaseline', adapterVersion: '1.0.0', inputBindings: selection.inputBindings, findings: [{ id: 'fixture', classification: 'unverified', statement: '当前引用仍需实际运行和独立复核。', evidence: [inspection] }], recommendations: [], importReviews: claim.payload.reviewContext.unresolvedImports.map(item => ({ source: item.source, reference: item.reference, decision: 'optional-candidate', rationale: '异常捕获表明该引用可能是可选路径，仍需独立运行和构建证据。', sourceExcerpt: "require('./optional-module')", reviewedSites: item.occurrences.sites.map(site => ({ codeStart: site.codeStart, decision: 'optional-candidate', rationale: '当前引用位于捕获逻辑中，仍须独立核对运行与构建结果。', sourceExcerpt: "require('./optional-module')" })) })), execution: { inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture', sessionId: claim.payload.agentSessionId, skillBindings: claim.payload.skillBindings, leaseToken: claim.leaseToken }, status: 'ready' };
  invoke('role-advisory.mjs', ['record', dir, 'prebaseline', put('reviewed-gate3-analyst.json', advisory)]);
  invoke('prebaseline-import-runtime.mjs', ['observe', dir, url]);
  const build = invoke('prebaseline-import-build.mjs', ['observe', dir]);
  assert.equal(build.buildStatus, 'passed', JSON.stringify(build));
  const step = route(['status', project, id, session]).executionDirective.currentStep;
  assert.equal(step.id, 'prebaseline-independent-select');
  const selected = invoke('prebaseline-independent-review.mjs', ['select', dir, '1']);
  const reviewClaim = invoke('agent-runtime.mjs', ['claim', dir, selected.jobId, 'prebaseline-independent', 'gate3_independent_claim']);
  const context = reviewClaim.payload.reviewContext, analystRef = context.inputBindings.find(item => item.artifact === 'analystAdvisory').path;
  const analyst = JSON.parse(fs.readFileSync(path.join(dir, analystRef))), cited = context.inputBindings.filter(item => ['unresolvedImportInspection', 'analystAdvisory', 'runtimeObservation', 'buildObservation'].includes(item.artifact)).map(item => item.path);
  const review = { inputsSha256: context.inputsSha256, batchIndex: 1, items: analyst.importReviews.map(item => ({ source: item.source, reference: item.reference, sites: item.reviewedSites.map(site => ({ codeStart: site.codeStart, decision: 'supports-candidate', candidate: site.decision, rationale: '独立核对当前源码位置、浏览器和隔离构建证据后支持当前候选。', evidence: cited })) })) };
  const result = { roleId: reviewClaim.payload.roleId, stage: 'prebaseline-independent', inputBindings: context.inputBindings, review, execution: { sessionId: reviewClaim.payload.agentSessionId, skillBindings: reviewClaim.payload.skillBindings, leaseToken: reviewClaim.leaseToken, inputTokens: 100, outputTokens: 50, usageSource: 'provider-reported', model: 'test-fixture' } };
  invoke('prebaseline-independent-review.mjs', ['record', dir, '1', put('reviewed-gate3-independent.json', result)]);
  assert.equal(route(['status', project, id, session]).executionDirective.currentStep.id, 'prebaseline-reviewed-capture');
  invoke('existing-code-reference.mjs', ['capture', dir, project, scope]);
}
