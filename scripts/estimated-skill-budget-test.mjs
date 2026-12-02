import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { initializeLedger, configureRunTokenBudget, registerAgent, enqueueAgentJob, claimAgentJob, settleAgentJob, completeAgentAdvisory, reserveOptionalSkillLoad, appendLedgerEvent, reconcileAgentAttemptUsage, agentRuntimeStatus } from './run-ledger.mjs';
import { readRunMetrics } from './run-metrics.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-skill-budget-'));
try {
  const state = { runId: 'estimated-skill', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
  fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify(state)); initializeLedger(root, state, 'fixture');
  configureRunTokenBudget(root, { limit: 100, verificationReserve: 0 });
  const skill = path.join(root, 'taste.md'); fs.writeFileSync(skill, 'x'.repeat(200));
  const digest = `sha256:${crypto.createHash('sha256').update(fs.readFileSync(skill)).digest('hex')}`;
  registerAgent(root, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
  const job = enqueueAgentJob(root, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 100, tasteSkill: { path: skill, sha256: digest } } });
  const claim = claimAgentJob(root, job.jobId); assert.equal(claim.status, 'running');
  appendLedgerEvent(root, { type: 'agent-required-skill-loaded', jobId: job.jobId, attempt: claim.attempt, name: 'taste-skill', path: skill, sha256: digest });
  settleAgentJob(root, job.jobId, { status: 'failed', retryDelayMs: 0, error: 'fixture failure', leaseToken: claim.leaseToken, usage: { inputTokens: 5, outputTokens: 5, usageSource: 'estimated' } });
  const budget = agentRuntimeStatus(root).runBudget;
  assert.equal(budget.used, 10, 'the reported estimate must be preserved');
  assert.equal(budget.unknownAttempts.held, 45, 'reserve the heuristic difference, without treating it as actual usage');
  assert.equal(budget.incompleteUsage, true);
  assert.deepEqual(readRunMetrics(root).tokens.runBudget.unknownAttempts, budget.unknownAttempts, 'metrics and admission must agree');
  assert.deepEqual(readRunMetrics(root).tokens.attemptUsage[0].estimatedSkillGuard, { threshold: 50, held: 45, unbounded: false, basis: 'bytes-divided-by-four-all-loaded-skills-v2' });
  registerAgent(root, { agentId: 'next', vocation: 'review', stage: 'visual' });
  const next = enqueueAgentJob(root, { agentId: 'next', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 50, stageTokenBudget: 100 } });
  assert.equal(claimAgentJob(root, next.jobId).reason, 'run-budget-unknown-usage');
  assert.throws(() => reconcileAgentAttemptUsage(root, { jobId: job.jobId, attempt: 1, inputTokens: 49, outputTokens: 5, usageSource: 'estimated', evidence: 'fixture estimate' }), /below the recorded skill heuristic/);
  const corrected = reconcileAgentAttemptUsage(root, { jobId: job.jobId, attempt: 1, inputTokens: 15, outputTokens: 5, usageSource: 'provider-reported', evidence: 'fixture provider receipt' });
  assert.equal(corrected.runBudget.unknownAttempts.held, 0, 'provider-reported counts are not constrained by the byte heuristic');
  assert.equal(claimAgentJob(root, next.jobId).status, 'running');
  const second = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-completion-'));
  try {
    const secondState = { runId: 'estimated-completion', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(second, 'state.json'), JSON.stringify(secondState)); initializeLedger(second, secondState, 'fixture');
    configureRunTokenBudget(second, { limit: 100, verificationReserve: 0 });
    registerAgent(second, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const secondJob = enqueueAgentJob(second, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 100, tasteSkill: { path: skill, sha256: digest } } });
    const secondClaim = claimAgentJob(second, secondJob.jobId);
    appendLedgerEvent(second, { type: 'agent-required-skill-loaded', jobId: secondJob.jobId, attempt: secondClaim.attempt, name: 'taste-skill', path: skill, sha256: digest });
    const output = path.join(second, 'advisories/visual/designer.json');
    completeAgentAdvisory(second, secondJob.jobId, { leaseToken: secondClaim.leaseToken, output, content: '{}', inputTokens: 5, outputTokens: 5, limit: 100, metadata: { usageSource: 'estimated' } });
    assert.equal(agentRuntimeStatus(second).runBudget.unknownAttempts.held, 45, 'successful advisory completion retains the same estimate guard');
    const correction = { jobId: secondJob.jobId, attempt: 1, inputTokens: 50, outputTokens: 5, usageSource: 'estimated', evidence: 'documented fixture estimate' };
    assert.equal(reconcileAgentAttemptUsage(second, correction).runBudget.unknownAttempts.held, 0);
    assert.equal(reconcileAgentAttemptUsage(second, correction).status, 'already-reconciled');
  } finally { fs.rmSync(second, { recursive: true, force: true }); }
  const third = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-reconcile-'));
  try {
    const thirdState = { runId: 'estimated-reconcile', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(third, 'state.json'), JSON.stringify(thirdState)); initializeLedger(third, thirdState, 'fixture');
    configureRunTokenBudget(third, { limit: 100, verificationReserve: 0 });
    registerAgent(third, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const thirdJob = enqueueAgentJob(third, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 100, tasteSkill: { path: skill, sha256: digest } } });
    const thirdClaim = claimAgentJob(third, thirdJob.jobId);
    appendLedgerEvent(third, { type: 'agent-required-skill-loaded', jobId: thirdJob.jobId, attempt: thirdClaim.attempt, name: 'taste-skill', path: skill, sha256: digest });
    settleAgentJob(third, thirdJob.jobId, { status: 'failed', retryDelayMs: 0, error: 'fixture', leaseToken: thirdClaim.leaseToken, usage: { inputTokens: 0, outputTokens: 0, usageSource: 'unknown' } });
    const estimate = { jobId: thirdJob.jobId, attempt: 1, inputTokens: 5, outputTokens: 5, usageSource: 'estimated', evidence: 'fixture estimate' };
    assert.equal(reconcileAgentAttemptUsage(third, estimate).runBudget.unknownAttempts.held, 45, 'an unknown attempt cannot shed its guard by supplying a low estimate');
    assert.equal(reconcileAgentAttemptUsage(third, estimate).status, 'already-reconciled');
    assert.equal(agentRuntimeStatus(third).runBudget.unknownAttempts.held, 45);
  } finally { fs.rmSync(third, { recursive: true, force: true }); }
  const fourth = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-unbounded-'));
  try {
    const fourthState = { runId: 'estimated-unbounded', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(fourth, 'state.json'), JSON.stringify(fourthState)); initializeLedger(fourth, fourthState, 'fixture');
    registerAgent(fourth, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const fourthJob = enqueueAgentJob(fourth, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tasteSkill: { path: skill, sha256: digest } } });
    const fourthClaim = claimAgentJob(fourth, fourthJob.jobId);
    appendLedgerEvent(fourth, { type: 'agent-required-skill-loaded', jobId: fourthJob.jobId, attempt: fourthClaim.attempt, name: 'taste-skill', path: skill, sha256: digest });
    settleAgentJob(fourth, fourthJob.jobId, { status: 'succeeded', leaseToken: fourthClaim.leaseToken, usage: { inputTokens: 5, outputTokens: 5, usageSource: 'estimated' } });
    configureRunTokenBudget(fourth, { limit: 100, verificationReserve: 0 });
    assert.equal(agentRuntimeStatus(fourth).runBudget.unknownAttempts.unbounded, 1, 'a low estimate without a reservation is unbounded');
    assert.equal(readRunMetrics(fourth).tokens.runBudget.unknownAttempts.unbounded, 1);
  } finally { fs.rmSync(fourth, { recursive: true, force: true }); }
  const fifth = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-overrun-'));
  try {
    const fifthState = { runId: 'estimated-overrun', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(fifth, 'state.json'), JSON.stringify(fifthState)); initializeLedger(fifth, fifthState, 'fixture');
    configureRunTokenBudget(fifth, { limit: 200, verificationReserve: 0 });
    registerAgent(fifth, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const fifthJob = enqueueAgentJob(fifth, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 200, tasteSkill: { path: skill, sha256: digest } } });
    const fifthClaim = claimAgentJob(fifth, fifthJob.jobId);
    appendLedgerEvent(fifth, { type: 'agent-required-skill-loaded', jobId: fifthJob.jobId, attempt: fifthClaim.attempt, name: 'taste-skill', path: skill, sha256: digest });
    settleAgentJob(fifth, fifthJob.jobId, { status: 'succeeded', leaseToken: fifthClaim.leaseToken, usage: { inputTokens: 5, outputTokens: 5, usageSource: 'estimated' } });
    const corrected = reconcileAgentAttemptUsage(fifth, { jobId: fifthJob.jobId, attempt: 1, inputTokens: 90, outputTokens: 5, usageSource: 'provider-reported', evidence: 'fixture late provider receipt' });
    assert.equal(corrected.overReservation, true); assert.equal(corrected.fenced, true);
    assert.equal(agentRuntimeStatus(fifth, fifthJob.jobId).jobs[0].status, 'dead-letter', 'a late provider overrun must fence the completed job');
    assert.equal(readRunMetrics(fifth).tokens.runBudget.used, 95, 'a late overrun must not be erased');
  } finally { fs.rmSync(fifth, { recursive: true, force: true }); }
  const historical = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-historical-'));
  const skillOriginal = fs.readFileSync(skill);
  try {
    const historicalState = { runId: 'estimated-historical', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(historical, 'state.json'), JSON.stringify(historicalState)); initializeLedger(historical, historicalState, 'fixture');
    configureRunTokenBudget(historical, { limit: 100, verificationReserve: 0 });
    registerAgent(historical, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const oldJob = enqueueAgentJob(historical, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 100, tasteSkill: { path: skill, sha256: digest } } });
    const oldClaim = claimAgentJob(historical, oldJob.jobId);
    fs.mkdirSync(path.join(historical, 'operations'));
    const receiptFile = path.join(historical, 'operations/claim.json');
    const receipt = { status: 'succeeded', action: 'plan_visual', script: 'agent-runtime.mjs', stdout: JSON.stringify({ job_id: oldJob.jobId, attempt: oldClaim.attempt, requiredSkill: { path: skill, sha256: digest, content: skillOriginal.toString('utf8') } }) };
    fs.writeFileSync(receiptFile, JSON.stringify(receipt));
    appendLedgerEvent(historical, { type: 'agent-required-skill-loaded', jobId: oldJob.jobId, attempt: oldClaim.attempt, name: 'taste-skill', path: skill, sha256: digest, operationReceipt: 'operations/claim.json' });
    settleAgentJob(historical, oldJob.jobId, { status: 'succeeded', leaseToken: oldClaim.leaseToken, usage: { inputTokens: 5, outputTokens: 5, usageSource: 'estimated' } });
    const db = new DatabaseSync(path.join(historical, 'run-ledger.sqlite'));
    const row = db.prepare('SELECT id, metadata_json FROM token_usage').get(); const meta = JSON.parse(row.metadata_json);
    delete meta.estimatedSkillPolicy; delete meta.estimatedSkillHold; delete meta.estimatedSkillThreshold;
    db.prepare('UPDATE token_usage SET metadata_json = ? WHERE id = ?').run(JSON.stringify(meta), row.id); db.close();
    fs.writeFileSync(skill, 'changed current skill');
    const before = new DatabaseSync(path.join(historical, 'run-ledger.sqlite'), { readOnly: true }); const original = before.prepare('SELECT metadata_json FROM token_usage').get().metadata_json; before.close();
    assert.equal(agentRuntimeStatus(historical).runBudget.unknownAttempts.held, 45, 'historical original receipt survives current skill changes');
    assert.equal(readRunMetrics(historical).tokens.runBudget.unknownAttempts.held, 45);
    const after = new DatabaseSync(path.join(historical, 'run-ledger.sqlite'), { readOnly: true }); assert.equal(after.prepare('SELECT metadata_json FROM token_usage').get().metadata_json, original, 'inspection must not rewrite history'); after.close();
    fs.writeFileSync(receiptFile, JSON.stringify({ ...receipt, stdout: '{}' }));
    assert.equal(agentRuntimeStatus(historical).runBudget.unknownAttempts.held, 70, 'unverifiable evidence retains the full remaining reservation');
    assert.equal(agentRuntimeStatus(historical).runBudget.unknownAttempts.unbounded, 1, 'unverifiable skill content cannot be bounded by the old reservation');
    assert.equal(readRunMetrics(historical).tokens.runBudget.unknownAttempts.unbounded, 1);
    fs.writeFileSync(receiptFile, JSON.stringify(receipt));
    const corrected = reconcileAgentAttemptUsage(historical, { jobId: oldJob.jobId, attempt: 1, inputTokens: 12, outputTokens: 3, usageSource: 'provider-reported', evidence: 'fixture provider receipt' });
    assert.equal(corrected.runBudget.unknownAttempts.held, 0, 'a historical estimate can be reconciled');
  } finally { fs.writeFileSync(skill, skillOriginal); fs.rmSync(historical, { recursive: true, force: true }); }
  const multiple = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-multiple-skills-'));
  try {
    const multipleState = { runId: 'estimated-multiple', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(multiple, 'state.json'), JSON.stringify(multipleState)); initializeLedger(multiple, multipleState, 'fixture');
    configureRunTokenBudget(multiple, { limit: 300, verificationReserve: 0 });
    registerAgent(multiple, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
    const multiJob = enqueueAgentJob(multiple, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 80, stageTokenBudget: 100, tasteSkill: { path: skill, sha256: digest } } });
    const multiClaim = claimAgentJob(multiple, multiJob.jobId);
    appendLedgerEvent(multiple, { type: 'agent-required-skill-loaded', jobId: multiJob.jobId, attempt: multiClaim.attempt, name: 'taste-skill', path: skill, sha256: digest });
    const add = (name, text, receipt) => { const file = path.join(multiple, name); fs.writeFileSync(file, text); const item = { name, path: file, content: text, sha256: `sha256:${crypto.createHash('sha256').update(text).digest('hex')}` }; return reserveOptionalSkillLoad(multiple, { jobId: multiJob.jobId, stage: 'visual', leaseToken: multiClaim.leaseToken, skill: item, operationReceipt: `operations/${receipt}.json` }); };
    assert.equal(add('extra-a', 'a'.repeat(80), 'load-a').estimatedTokens, 20);
    assert.equal(add('extra-b', 'b'.repeat(120), 'load-b').estimatedTokens, 30);
    const extraContent = 'a'.repeat(80), extraFile = path.join(multiple, 'extra-a'), extraHash = `sha256:${crypto.createHash('sha256').update(extraContent).digest('hex')}`;
    fs.mkdirSync(path.join(multiple, 'operations')); fs.writeFileSync(path.join(multiple, 'operations/load-a.json'), JSON.stringify({ status: 'succeeded', action: 'plan_visual', script: 'agent-runtime.mjs', stdout: JSON.stringify({ status: 'loaded', jobId: multiJob.jobId, skill: { name: 'extra-a', path: extraFile, sha256: extraHash, content: extraContent } }) }));
    assert.equal(add('extra-a', 'a'.repeat(80), 'load-c').estimatedTokens, 20);
    settleAgentJob(multiple, multiJob.jobId, { status: 'succeeded', leaseToken: multiClaim.leaseToken, usage: { inputTokens: 10, outputTokens: 5, usageSource: 'estimated' } });
    assert.equal(agentRuntimeStatus(multiple).runBudget.unknownAttempts.held, 110, 'separately returned optional loads must be included, including a repeated load');
    const db = new DatabaseSync(path.join(multiple, 'run-ledger.sqlite')); const row = db.prepare('SELECT id,metadata_json FROM token_usage').get(); const meta = JSON.parse(row.metadata_json);
    Object.assign(meta, { estimatedSkillPolicy: 'bytes-divided-by-four-heuristic-not-tokenizer', estimatedSkillThreshold: 50, estimatedSkillHold: 40 });
    db.prepare('UPDATE token_usage SET metadata_json=? WHERE id=?').run(JSON.stringify(meta), row.id); db.close();
    assert.equal(agentRuntimeStatus(multiple).runBudget.unknownAttempts.held, 110, 'v1 metadata must be upgraded read-only to include optional loads');
    assert.equal(readRunMetrics(multiple).tokens.runBudget.unknownAttempts.held, 110);
  } finally { fs.rmSync(multiple, { recursive: true, force: true }); }
  const optionalOnly = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-estimated-optional-only-'));
  try {
    const optionalState = { runId: 'estimated-optional-only', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(optionalOnly, 'state.json'), JSON.stringify(optionalState)); initializeLedger(optionalOnly, optionalState, 'fixture');
    configureRunTokenBudget(optionalOnly, { limit: 200, verificationReserve: 0 });
    registerAgent(optionalOnly, { agentId: 'product', vocation: 'product', stage: 'gate1' });
    const optionalJob = enqueueAgentJob(optionalOnly, { agentId: 'product', stage: 'gate1', inputHash: 'fixture', payload: { tokenBudget: 50, stageTokenBudget: 100 } });
    const lease = claimAgentJob(optionalOnly, optionalJob.jobId), text = 'r'.repeat(160), file = path.join(optionalOnly, 'research.md'); fs.writeFileSync(file, text);
    const item = { name: 'research-intake', path: file, content: text, sha256: `sha256:${crypto.createHash('sha256').update(text).digest('hex')}` };
    reserveOptionalSkillLoad(optionalOnly, { jobId: optionalJob.jobId, stage: 'gate1', leaseToken: lease.leaseToken, skill: item, operationReceipt: 'operations/research.json' });
    settleAgentJob(optionalOnly, optionalJob.jobId, { status: 'succeeded', leaseToken: lease.leaseToken, usage: { inputTokens: 5, outputTokens: 5, usageSource: 'estimated' } });
    assert.equal(agentRuntimeStatus(optionalOnly).runBudget.unknownAttempts.held, 35, 'optional-only product roles must retain their skill estimate difference');
  } finally { fs.rmSync(optionalOnly, { recursive: true, force: true }); }
  console.log(JSON.stringify({ status: 'passed', scope: 'estimated skill use retains budget until reconciled; provider counts remain authoritative' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
