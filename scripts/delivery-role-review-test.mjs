import assert from 'node:assert/strict';
import { validateDeliveryRoleReview } from './delivery-role-review.mjs';
import { deliveryReviewFixture } from './delivery-role-review-test-fixture.mjs';

const bindings = ['visualSandboxFiles', 'implementationMap', 'runtimeStateMatrix'].map(artifact => ({ artifact, path: `${artifact}.json` }));
for (const role of ['ui-designer', 'frontend-engineer']) {
  const review = deliveryReviewFixture(role, bindings);
  validateDeliveryRoleReview(role, review, bindings);
  assert.throws(() => validateDeliveryRoleReview(role, review.slice(1), bindings), /every required dimension/);
  assert.throws(() => validateDeliveryRoleReview(role, [review[0], review[0], review[2]], bindings), /duplicate or unknown/);
  assert.throws(() => validateDeliveryRoleReview(role, review.map(item => ({ ...item, verdict: 'unverified' })), bindings), /passed judgment/);
  assert.throws(() => validateDeliveryRoleReview(role, review.map(item => ({ ...item, evidence: ['unbound.json'] })), bindings), /cite current/);
}
console.log(JSON.stringify({ status: 'passed', coverage: 'required designer and frontend delivery dimensions and current evidence bindings' }));
