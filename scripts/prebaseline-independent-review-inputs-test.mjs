import assert from 'node:assert/strict';
import { prebaselineIndependentReviewInputs } from './prebaseline-import-review.mjs';

const digest = `sha256:${'a'.repeat(64)}`, id = '12345678-1234-1234-1234-123456789abc';
const binding = { inspection: `inspections/imports-${'a'.repeat(64)}.json`, inspectionSha256: digest, selectionSha256: digest, roleOutputsSha256: digest, roleCount: 1 };
const runtime = { status: 'observed-not-authorized', reference: `evidence/prebaseline-runtime/${id}.json`, sha256: digest, serviceOwnership: 'project-cwd-observed', serviceCurrent: 'verified', routeCount: 1, sourceCount: 1, incompleteRoutes: 0, unobservedSources: 0, ambiguousSources: 0, failedResources: 0, pageErrors: 0, consoleErrors: 0, blockedRequests: 0 };
const build = { status: 'observed-not-authorized', reference: `evidence/prebaseline-build/${id}.json`, sha256: digest, buildStatus: 'passed', dependencyStatus: 'unchanged-root-only' };
const review = { status: 'reviewed-not-authorized', permitsBaseline: false, reviewedCount: 1, candidatesRequiringIndependentProof: 1, mustResolveOrInvestigate: 0 };
const ready = prebaselineIndependentReviewInputs(binding, runtime, build, review);
assert.equal(ready.status, 'ready-for-independent-review'); assert.equal(ready.permitsBaseline, false);
assert.match(ready.sha256, /^sha256:[a-f0-9]{64}$/);
for (const changed of [{ ...runtime, ambiguousSources: 1 }, { ...runtime, unobservedSources: 1 }, { ...runtime, serviceCurrent: 'unverified' }, { ...runtime, needsReobservation: true }, { ...runtime, reference: '../escape' }]) assert.equal(prebaselineIndependentReviewInputs(binding, changed, build, review), null);
for (const changed of [{ ...build, buildStatus: 'failed-or-incomplete' }, { ...build, dependencyStatus: 'unverified' }, { ...build, status: 'stale-dependency-state' }, { ...build, needsReobservation: true }]) assert.equal(prebaselineIndependentReviewInputs(binding, runtime, changed, review), null);
assert.equal(prebaselineIndependentReviewInputs({ ...binding, roleCount: 0 }, runtime, build, review), null);
assert.equal(prebaselineIndependentReviewInputs(binding, runtime, build, { ...review, mustResolveOrInvestigate: 1 }), null);
assert.notEqual(prebaselineIndependentReviewInputs(binding, runtime, { ...build, sha256: `sha256:${'b'.repeat(64)}` }, review).sha256, ready.sha256);
const large = prebaselineIndependentReviewInputs({ ...binding, roleCount: 200 }, runtime, build, { ...review, reviewedCount: 10000, candidatesRequiringIndependentProof: 10000 });
assert.ok(Buffer.byteLength(JSON.stringify(large)) < 4096, 'large batched reviews must use a bounded evidence projection');
console.log(JSON.stringify({ status: 'passed', scope: 'bounded independent-review inputs do not authorize baseline and reject stale or incomplete evidence' }));
