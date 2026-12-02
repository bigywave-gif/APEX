import assert from 'node:assert/strict';
import { compareExistingRuntimeCaptures } from './existing-runtime-comparison.mjs';

const screen = { id: 'desktop', route: '/', viewport: '1440x900', screenshotSha256: 'shot', domSha256: 'dom' };
const original = { evidence: [screen], sourceSnapshot: { runtimeWatch: { sha256: 'old' } } };
const current = { evidence: [{ ...screen, domSha256: 'new', runtimeResourceObservationStatus: 'observed', runtimeResourceObservations: [{ status: 'failed' }, { status: 'not-observed' }] }], sourceSnapshot: { runtimeWatch: { sha256: 'new' } } };
const comparison = compareExistingRuntimeCaptures(original, current);
assert.equal(comparison.status, 'observed-not-equivalence');
assert.deepEqual(comparison.totals, { screens: 1, screenshotChanged: 0, domChanged: 1, resourceFailures: 1, resourceUnverified: 1 });
assert.throws(() => compareExistingRuntimeCaptures(original, { ...current, evidence: [{ ...screen, route: '/different' }] }), /identity/);
assert.throws(() => compareExistingRuntimeCaptures({ evidence: [screen, screen] }, { evidence: [screen, screen] }), /duplicate/);
const many = Array.from({ length: 21 }, (_, index) => ({ ...screen, id: `screen-${index}` }));
const truncated = compareExistingRuntimeCaptures({ evidence: many }, { evidence: many.map(item => ({ ...item, domSha256: 'changed' })) });
assert.equal(truncated.differences.length, 20); assert.equal(truncated.differencesTruncated, true); assert.equal(truncated.totals.domChanged, 21);
assert.equal(compareExistingRuntimeCaptures({ evidence: many }, { evidence: many.map((item, index) => index < 20 ? { ...item, domSha256: 'changed' } : item) }).differencesTruncated, false);
console.log(JSON.stringify({ status: 'passed', coverage: 'bounded screen and resource observations without inferring equivalence' }));
