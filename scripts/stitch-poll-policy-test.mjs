#!/usr/bin/env node
import assert from 'node:assert/strict';
import { stitchObservationWait, nextStitchObservation } from './stitch-poll-policy.mjs';
const now = Date.parse('2026-01-01T00:00:00.000Z');
assert.equal(nextStitchObservation(1, now), '2026-01-01T00:00:02.000Z');
assert.equal(nextStitchObservation(2, now), '2026-01-01T00:00:04.000Z');
assert.equal(nextStitchObservation(99, now), '2026-01-01T00:00:30.000Z');
assert.equal(stitchObservationWait({ nextObservationAt: nextStitchObservation(1, now) }, now), '2026-01-01T00:00:02.000Z');
assert.equal(stitchObservationWait({ nextObservationAt: nextStitchObservation(1, now) }, now + 2000), null);
assert.equal(stitchObservationWait({}, now), null);
assert.throws(() => stitchObservationWait({ nextObservationAt: 'invalid' }, now), /backoff is invalid/);
assert.throws(() => stitchObservationWait({ nextObservationAt: 0 }, now), /backoff is invalid/);
for (const invalid of [0, -1, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => nextStitchObservation(invalid, now), /attempt count is invalid/);
console.log(JSON.stringify({ status: 'passed', scope: 'bounded exponential polling delay and invalid state rejection' }));
