import assert from 'node:assert/strict';
import { validateRuntimeDriftReview } from './runtime-drift-review-context.mjs';

const context = { inputBindings: [{ path: 'binding.json' }, { path: 'comparison.json' }], originalSource: { path: 'old.source' }, currentSource: { path: 'new.source' } };
const areas = ['source', 'visual', 'function', 'resources'].map(area => ({ area, assessment: 'unverified', rationale: '现有证据不足以确认该方面没有变化。', evidence: ['comparison.json'] }));
const review = { decision: 'unverified', rationale: '还缺少历史响应与实际监听进程证据，暂不能判断影响。', areas };
assert.equal(validateRuntimeDriftReview(context, review).permitsContinuation, false);
assert.throws(() => validateRuntimeDriftReview(context, { ...review, decision: 'no-material-impact' }), /conflicts/);
assert.throws(() => validateRuntimeDriftReview(context, { ...review, areas: [...areas.slice(0, 3), areas[0]] }), /unique/);
assert.throws(() => validateRuntimeDriftReview(context, { ...review, areas: areas.map((item, index) => index ? item : { ...item, evidence: ['unbound.json'] }) }), /bound evidence/);
console.log(JSON.stringify({ status: 'passed', coverage: 'complete source, visual, functional and resource judgments stay evidence-bound and cannot authorize continuation' }));
