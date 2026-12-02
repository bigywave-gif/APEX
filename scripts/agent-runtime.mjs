#!/usr/bin/env node
/** Persistent, evidence-first runtime for dedicated professional agents. */
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { agentRuntimeStatus, publicAgentRuntimeStatus, readRunState, appendLedgerEvent, claimAgentJob, configureRunTokenBudget, enqueueAgentJob, endTraceSpan, reconcileAgentAttemptUsage, reconcileObservedTokenUsage, recordTokenUsage, recordObservedTokenUsage, registerAgent, renewAgentJobLease, reserveOptionalSkillLoad, settleAgentJob, startTraceSpan } from './run-ledger.mjs';
import { availableAgentSkills, loadTasteSkill, loadAgentSkill, requiredTasteLoadCurrent } from './required-visual-skill.mjs';
import { PREBASELINE_REVIEWER_ID, prebaselineReviewContext, prebaselineReviewBatchPlan } from './prebaseline-import-review.mjs';
import { controlledOutput } from './verification-policy.mjs';
import { existingRoleContext } from './existing-role-context.mjs';
import { RUNTIME_REVIEW_STAGE, runtimeDriftReviewContext } from './runtime-drift-review-context.mjs';
import { prebaselineIndependentReviewBatchContext } from './prebaseline-independent-review-context.mjs';
import { loadDesignCatalogResult } from './design-catalog.mjs';

const fail = message => { console.error(`APEX agent runtime failed: ${message}`); process.exit(1); };
const [command, runArg, ...args] = process.argv.slice(2);
const runDir = path.resolve(runArg || '.');
if (!command || !runArg) fail('usage: register|enqueue|claim|skill|renew|succeed|fail|tokens-observed|reconcile-attempt-usage|reconcile-observed-usage|run-budget|trace-start|trace-end|status <run-dir> ... (tokens is for legacy Runs only)');
const stageAction = { prebaseline: 'collect_existing_baseline', 'prebaseline-independent': 'collect_existing_baseline', [RUNTIME_REVIEW_STAGE]: 'collect_existing_baseline', baseline: 'collect_existing_baseline', gate1: 'analyze_requirement', visual: 'plan_visual', implementation: 'compile_visual_bundle', verify: 'verify' };
const readJson = value => { try { return JSON.parse(value); } catch { fail('JSON argument is invalid'); } };
const tokenInteger = (value, name) => { if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(`${name} must be a non-negative safe integer`); return Number(value); };
try {
  if (command === 'status') { requireRouterAction(runDir, Object.values(stageAction)); if (args.length > 1 || (args.length && !args[0])) fail('status accepts at most one job ID'); const jobId = args[0] || null; console.log(JSON.stringify(publicAgentRuntimeStatus(agentRuntimeStatus(runDir, jobId), { jobId }), null, 2)); }
  else if (command === 'register') {
    const [agentId, vocation, stage, capabilityVersion = '1.0', metadata = '{}'] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); registerAgent(runDir, { agentId, vocation, stage, capabilityVersion, metadata: readJson(metadata) }); console.log(JSON.stringify({ status: 'registered', agentId, vocation, stage }));
  } else if (command === 'enqueue') {
    const [agentId, stage, inputHash, payload = '{}', maxAttempts = '3'] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); console.log(JSON.stringify(enqueueAgentJob(runDir, { agentId, stage, inputHash, payload: readJson(payload), maxAttempts: Number(maxAttempts) })));
  } else if (command === 'claim') {
    const [jobId, stage, claimKey = null] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    const snapshot = requireRouterAction(runDir, action);
    const pending = agentRuntimeStatus(runDir, jobId).jobs[0];
    if (!pending || pending.stage !== stage) throw new Error(`agent job does not belong to the authorized stage: ${jobId}/${stage}`);
    if (stage === 'visual' && pending.agentId === 'ui-designer' && !pending.payload?.tasteSkill) throw new Error('visual UI designer job is missing required taste-skill binding');
    // A replay reconciles a potentially live executor; it must not redispatch
    // or reload its instructions. New claims still validate the Skill first.
    const replaying = pending.status === 'running';
    if (stage === 'prebaseline-independent' && !replaying) {
      const step = snapshot.executionDirective?.currentStep, inputs = step?.independentReviewInputs, index = step?.independentBatch;
      if (step?.id !== 'prebaseline-independent-record' || !inputs || !Number.isSafeInteger(index)) throw new Error('Router does not authorize this independent review claim');
      const context = prebaselineIndependentReviewBatchContext(runDir, path.resolve(runDir, '..', '..', '..'), inputs, index);
      const token = inputs.sha256.slice(7, 27), selectionRef = `advisories/${stage}/${token}/${index}.json`;
      if (!controlledOutput(runDir, selectionRef, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline'])) throw new Error('independent review selection lacks a controlled receipt');
      const selection = JSON.parse(fs.readFileSync(path.join(runDir, selectionRef), 'utf8'));
      const registry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'registry', 'agency-role-registry.json');
      const registrySha256 = `sha256:${crypto.createHash('sha256').update(fs.readFileSync(registry)).digest('hex')}`;
      if (selection.jobId !== jobId || selection.agentId !== pending.agentId || selection.registrySha256 !== registrySha256 || pending.payload?.registrySha256 !== registrySha256 || pending.payload?.roleId !== pending.agentId || pending.payload?.reviewPolicy !== 'independent-judgment-no-baseline-exception' || JSON.stringify(pending.payload?.reviewContext) !== JSON.stringify(context) || JSON.stringify(pending.payload?.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings)) throw new Error('independent review job is not bound to current evidence');
    }
    if (stage === RUNTIME_REVIEW_STAGE && !replaying) {
      const context = runtimeDriftReviewContext(runDir, pending.payload?.reviewContext?.binding);
      const token = path.basename(path.dirname(context.binding)), selectionRef = `advisories/${stage}/${token}/selection.json`;
      if (!controlledOutput(runDir, selectionRef, ['runtime-drift-review.mjs'], [], ['collect_existing_baseline'])) throw new Error('runtime review selection lacks a controlled ledger-bound receipt');
      const selection = JSON.parse(fs.readFileSync(path.join(runDir, selectionRef), 'utf8'));
      const registry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'registry', 'agency-role-registry.json');
      const registrySha256 = `sha256:${crypto.createHash('sha256').update(fs.readFileSync(registry)).digest('hex')}`;
      if (selection.jobId !== jobId || selection.agentId !== pending.agentId || selection.registrySha256 !== registrySha256 || pending.payload?.registrySha256 !== registrySha256 || pending.payload?.roleId !== pending.agentId || pending.payload?.reviewPolicy !== 'judgment-only-no-continuation' || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(pending.payload?.reviewContext) !== JSON.stringify(context)) throw new Error('runtime review job is not bound to current evidence');
    }
    if (stage === 'prebaseline' && !replaying) {
      const reference = pending.payload?.inputBindings?.find(item => item.artifact === 'unresolvedImportInspection')?.path;
      const batchIndex = pending.payload?.reviewContext?.batch?.index;
      const currentContext = batchIndex === undefined ? prebaselineReviewContext(runDir, path.resolve(runDir, '..', '..', '..'), reference).context : prebaselineReviewBatchPlan(runDir, path.resolve(runDir, '..', '..', '..'), reference).batches[batchIndex - 1];
      const selectionRef = 'advisories/prebaseline/selection.json';
      if (!controlledOutput(runDir, selectionRef, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) throw new Error('prebaseline review selection lacks a controlled ledger-bound receipt');
      const selection = JSON.parse(fs.readFileSync(path.join(runDir, selectionRef), 'utf8'));
      const expectedAgent = batchIndex === undefined ? PREBASELINE_REVIEWER_ID : `${PREBASELINE_REVIEWER_ID}-batch-${batchIndex}`;
      if (!currentContext || pending.agentId !== expectedAgent || pending.payload?.roleId !== pending.agentId || selection.agentJobs?.[pending.agentId] !== jobId || JSON.stringify(selection.inputBindings) !== JSON.stringify(pending.payload?.inputBindings) || pending.payload?.reviewPolicy !== 'judgment-only-no-baseline-exception' || JSON.stringify(pending.payload?.reviewContext) !== JSON.stringify(currentContext)) throw new Error('prebaseline review job is not bound to the current inspection');
    }
    if (!replaying && pending.payload?.existingContext) {
      const selection = JSON.parse(fs.readFileSync(path.join(runDir, 'advisories', stage, 'selection.json'), 'utf8'));
      if (selection.agentJobs?.[pending.agentId] !== jobId || JSON.stringify(selection.existingContext) !== JSON.stringify(pending.payload.existingContext) || JSON.stringify(existingRoleContext(runDir, readRunState(runDir))) !== JSON.stringify(pending.payload.existingContext)) throw new Error('Existing role job is not bound to current baseline screens');
    }
    const skillInstructions = !replaying && pending?.payload?.tasteSkill ? loadTasteSkill(pending.payload.tasteSkill) : null;
    const optionalSkills = replaying ? [] : availableAgentSkills(stage, pending.payload?.roleId);
    const claimed = claimAgentJob(runDir, jobId, { claimKey, replayOnly: replaying });
    if (claimed.status === 'budget-exhausted') fail(`${claimed.reason?.startsWith('run-budget-') ? 'run' : 'stage'}-token-budget-exhausted: ${JSON.stringify(claimed)}`);
    if (claimed.status === 'running' && !claimed.idempotent && skillInstructions) appendLedgerEvent(runDir, { type: 'agent-required-skill-loaded', jobId, agentId: pending.agentId, stage, attempt: claimed.attempt, name: skillInstructions.name, sha256: skillInstructions.sha256, path: skillInstructions.path, operationReceipt: process.env.APEX_ROUTER_OPERATION_RECEIPT || null });
    const replaySkill = claimed.idempotent && claimed.payload?.tasteSkill;
    const requiredSkillLoad = replaySkill ? { status: requiredTasteLoadCurrent(runDir, jobId, claimed.attempt, claimed.leaseToken, replaySkill) ? 'verified' : 'unverified', note: 'A replay does not load or dispatch the Skill; reconcile the original executor and receipt before proceeding.' } : undefined;
    const replayReview = ['prebaseline', 'prebaseline-independent', RUNTIME_REVIEW_STAGE].includes(stage) && claimed.idempotent && claimed.payload?.reviewContext;
    const replayExisting = claimed.idempotent && claimed.payload?.existingContext;
    const response = replayReview || replayExisting ? { ...claimed, payload: { ...claimed.payload, ...(replayReview ? { reviewContext: undefined, reviewContract: undefined } : {}), ...(replayExisting ? { existingContext: undefined } : {}) }, ...(replayReview ? { reviewContextBinding: { sha256: `sha256:${crypto.createHash('sha256').update(JSON.stringify(replayReview)).digest('hex')}`, note: 'Reconcile the existing execution; replay does not resend or redispatch the review context.' } } : {}), ...(replayExisting ? { existingContextBinding: { sha256: `sha256:${crypto.createHash('sha256').update(JSON.stringify(replayExisting)).digest('hex')}`, screenCount: replayExisting.screens.length, note: 'Reconcile the existing execution; replay does not resend or redispatch the screen context.' } } : {}) } : claimed;
    console.log(JSON.stringify({ ...response, ...(claimed.status === 'running' && !claimed.idempotent && skillInstructions ? { requiredSkill: skillInstructions } : {}), ...(replaySkill ? { requiredSkillBinding: replaySkill, requiredSkillLoad } : {}), ...(claimed.status === 'running' && !claimed.idempotent && optionalSkills.length ? { optionalSkills } : {}) }));
  } else if (command === 'skill') {
    const [jobId, stage, leaseToken, name, expectedSha256] = args;
    if (!stageAction[stage] || !jobId || !leaseToken || !name || !expectedSha256) fail('skill requires a valid agent job, stage, lease token, skill name and expected hash');
    requireRouterAction(runDir, stageAction[stage]);
    const job = agentRuntimeStatus(runDir, jobId).jobs[0];
    if (!job || job.stage !== stage) fail('optional skills require a job belonging to the current stage');
    // Renewal validates the current fenced lease before any skill is provided.
    renewAgentJobLease(runDir, jobId, leaseToken);
    const catalog = name === 'ui-ux-pro-max-catalog' && stage === 'visual' && job.agentId === 'ui-designer' ? availableAgentSkills(stage, job.payload?.roleId).find(item => item.name === name) : null;
    if (catalog && expectedSha256 !== catalog.sha256 && job.payload?.existingContext && JSON.stringify(existingRoleContext(runDir, readRunState(runDir))) !== JSON.stringify(job.payload.existingContext)) throw new Error('design catalog Existing context changed');
    let skill;
    try { skill = catalog && expectedSha256 !== catalog.sha256 ? loadDesignCatalogResult(runDir, job, leaseToken, expectedSha256) : loadAgentSkill(stage, job.payload?.roleId, name, expectedSha256); }
    catch (error) { if (catalog && expectedSha256 !== catalog.sha256) throw new Error(`optional agent skill is missing or changed: ${error.message}`); throw error; }
    const budget = reserveOptionalSkillLoad(runDir, { jobId, stage, leaseToken, skill, operationReceipt: process.env.APEX_ROUTER_OPERATION_RECEIPT || '' });
    console.log(JSON.stringify({ status: 'loaded', jobId, skill, budget }));
  } else if (command === 'renew') {
    const [jobId, stage, leaseToken] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action);
    const job = agentRuntimeStatus(runDir, jobId).jobs[0];
    if (!job || job.stage !== stage) fail(`agent job does not belong to the authorized stage: ${jobId}/${stage}`);
    console.log(JSON.stringify(renewAgentJobLease(runDir, jobId, leaseToken)));
  } else if (command === 'succeed' || command === 'fail') {
    const [jobId, stage, detail = '{}', leaseToken = null, usageJson = null] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); const usage = usageJson ? readJson(usageJson) : null; const value = command === 'succeed' ? { status: 'succeeded', result: readJson(detail), leaseToken, usage } : { status: 'failed', error: detail, leaseToken, usage }; const outcome = settleAgentJob(runDir, jobId, { ...value, expectedStage: stage, directCompletion: command === 'succeed' }); console.log(JSON.stringify(publicAgentRuntimeStatus(outcome, { jobId }))); if (command === 'succeed' && outcome.jobs[0]?.status !== 'succeeded') fail(`agent job was not accepted as succeeded: ${outcome.jobs[0]?.status || 'unknown'}`);
  } else if (command === 'tokens') {
    const [stage, input = '0', output = '0', limit = 'null', agentId = ''] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); console.log(JSON.stringify(recordTokenUsage(runDir, { stage, agentId: agentId || null, inputTokens: Number(input), outputTokens: Number(output), limit: limit === 'null' ? null : Number(limit), legacyOnly: true })));
  } else if (command === 'tokens-observed') {
    const [stage, observationKey, input, output, usageSource, limit = 'null'] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    if (input === undefined || output === undefined) fail('tokens-observed requires input and output counts');
    requireRouterAction(runDir, action); console.log(JSON.stringify(recordObservedTokenUsage(runDir, { stage, observationKey, inputTokens: tokenInteger(input, 'input tokens'), outputTokens: tokenInteger(output, 'output tokens'), usageSource, limit: limit === 'null' ? null : tokenInteger(limit, 'token limit') })));
  } else if (command === 'reconcile-attempt-usage') {
    const [stage, jobId, attempt, usageJson] = args, action = stageAction[stage];
    if (!action || !jobId || !attempt || !usageJson) fail('reconcile-attempt-usage requires current stage, job ID, attempt and usage JSON');
    requireRouterAction(runDir, action); console.log(JSON.stringify(reconcileAgentAttemptUsage(runDir, { ...readJson(usageJson), jobId, attempt: Number(attempt) })));
  } else if (command === 'reconcile-observed-usage') {
    const [currentStage, observationKey, usageJson] = args, action = stageAction[currentStage];
    if (!action || !observationKey || !usageJson) fail('reconcile-observed-usage requires current stage, observation key and usage JSON');
    requireRouterAction(runDir, action); console.log(JSON.stringify(reconcileObservedTokenUsage(runDir, { ...readJson(usageJson), observationKey })));
  } else if (command === 'run-budget') {
    const [stage, limit, verificationReserve, recoveryReserve = '0'] = args, action = stageAction[stage];
    if (!action || limit === undefined || verificationReserve === undefined) fail('run-budget requires stage, total limit, verification reserve and optional recovery reserve');
    requireRouterAction(runDir, action); console.log(JSON.stringify(configureRunTokenBudget(runDir, { limit: tokenInteger(limit, 'run budget'), verificationReserve: tokenInteger(verificationReserve, 'verification reserve'), recoveryReserve: tokenInteger(recoveryReserve, 'recovery reserve') })));
  } else if (command === 'trace-start') {
    const [stage, name, kind = 'agent', attributes = '{}'] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); console.log(JSON.stringify(startTraceSpan(runDir, { name, kind, attributes: readJson(attributes) })));
  } else if (command === 'trace-end') {
    const [stage, spanId, status = 'passed', error = ''] = args; const action = stageAction[stage]; if (!action) fail(`unsupported stage: ${stage}`);
    requireRouterAction(runDir, action); endTraceSpan(runDir, spanId, { status, error: error || null }); console.log(JSON.stringify({ status: 'ended', spanId }));
  } else fail(`unsupported command: ${command}`);
} catch (error) { fail(error.message); }
