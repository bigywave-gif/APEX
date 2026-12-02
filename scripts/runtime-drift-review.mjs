#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalApexRoot } from './apex-paths.mjs';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { agentRuntimeStatus, completeAgentAdvisory, enqueueAgentJob, registerAgent, settleAgentJob } from './run-ledger.mjs';
import { RUNTIME_REVIEW_AGENT, RUNTIME_REVIEW_STAGE, runtimeDriftReviewContext, validateRuntimeDriftReview } from './runtime-drift-review-context.mjs';
import { controlledOutput } from './verification-policy.mjs';

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [command, runArg, bindingRef, input] = process.argv.slice(2), runDir = path.resolve(runArg || '.');
const digest = value => `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
try {
  if (!['select', 'record'].includes(command) || !runArg || !bindingRef || (command === 'record' && !input)) throw new Error('usage: select|record <run-dir> <observation-binding> [review.json]');
  if (fs.realpathSync(core) !== fs.realpathSync(canonicalApexRoot)) throw new Error('not the canonical Core');
  requireRouterAction(runDir, 'collect_existing_baseline');
  const root = fs.realpathSync(runDir), token = path.basename(path.dirname(bindingRef));
  if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error('invalid observation identity');
  const directory = path.join(root, 'advisories', RUNTIME_REVIEW_STAGE, token), selectionFile = path.join(directory, 'selection.json'), selectionRef = path.relative(root, selectionFile);
  const safeDirectory = create => {
    let current = root;
    for (const part of ['advisories', RUNTIME_REVIEW_STAGE, token]) {
      current = path.join(current, part);
      const existing = fs.lstatSync(current, { throwIfNoEntry: false });
      if (existing ? existing.isSymbolicLink() || !existing.isDirectory() : false) throw new Error('review directory contains an unsafe entry');
      if (!existing && !create) throw new Error('review directory is missing');
      if (!existing) fs.mkdirSync(current);
      if (!fs.realpathSync(current).startsWith(`${root}${path.sep}`)) throw new Error('review directory escapes the Run');
    }
  };
  if (command === 'select') {
    const result = withBaselineApprovalLock(root, () => {
      const context = runtimeDriftReviewContext(root, bindingRef);
      if (Buffer.byteLength(JSON.stringify(context)) > 64 * 1024) throw new Error('runtime review context exceeds 64 KiB');
      safeDirectory(true);
      const registryFile = path.join(core, 'registry', 'agency-role-registry.json'), registry = read(registryFile), registrySha256 = digest(fs.readFileSync(registryFile));
      if (!registry.roles?.some(role => role.id === 'codebase-onboarding-engineer' && role.stage === 'baseline') || typeof registry.upstream?.commit !== 'string') throw new Error('registered codebase engineering role is unavailable');
      const agentId = `${RUNTIME_REVIEW_AGENT}-${token}`, inputHash = digest(JSON.stringify(context));
      if (fs.lstatSync(selectionFile, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('runtime review selection must not be a symlink');
      if (fs.existsSync(selectionFile)) {
        const selection = read(selectionFile), job = agentRuntimeStatus(root, selection.jobId).jobs[0];
        const controlled = controlledOutput(root, selectionRef, ['runtime-drift-review.mjs'], [], ['collect_existing_baseline']);
        if (selection.stage !== RUNTIME_REVIEW_STAGE || selection.binding !== bindingRef || selection.registrySha256 !== registrySha256 || selection.inputHash !== inputHash || selection.agentId !== agentId || !job || job.agentId !== agentId || job.stage !== RUNTIME_REVIEW_STAGE || job.payload?.roleId !== agentId || job.payload?.registrySha256 !== registrySha256 || job.payload?.reviewPolicy !== 'judgment-only-no-continuation' || job.payload?.tokenBudget !== selection.tokenBudget || job.payload?.stageTokenBudget !== selection.stageTokenBudget || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context) || (!controlled && job.status !== 'queued')) throw new Error('existing runtime review selection is stale or lacks its durable job');
        return { selection: selectionFile, jobId: selection.jobId, status: job.status, idempotent: true };
      }
      const tokenBudget = Math.max(12000, Math.ceil(Buffer.byteLength(JSON.stringify(context)) / 4) + 4000), used = Number(agentRuntimeStatus(root).tokenUsage[RUNTIME_REVIEW_STAGE] || 0), stageTokenBudget = used + tokenBudget + 2500;
      const agent = registerAgent(root, { agentId, vocation: 'codebase-onboarding-engineer', stage: RUNTIME_REVIEW_STAGE, capabilityVersion: registry.upstream.commit, metadata: { standards: ['source-bound-runtime-impact-review', 'judgment-does-not-authorize-continuation'], inputs: ['approved-baseline', 'runtime-observation', 'visual-plan'], outputs: ['runtime-impact-review'], skillBindings: [] } });
      const reviewContract = { decision: ['material-impact', 'no-material-impact', 'unverified'], requiredAreas: ['source', 'visual', 'function', 'resources'], areaAssessments: ['changed', 'unchanged', 'unverified'], evidence: 'Each area must cite one or more paths from inputBindings or the two source snapshots.', rationale: 'Explain the overall decision and each area; missing historical responses or listener identity remain unverified.', output: '{roleId,stage,inputBindings,review:{decision,rationale,areas:[{area,assessment,rationale,evidence}]},execution:{sessionId,skillBindings,leaseToken,inputTokens,outputTokens,usageSource,model}}', continuation: 'A recorded judgment never grants permission to continue by itself.' };
      const payload = { roleId: agentId, stage: RUNTIME_REVIEW_STAGE, agentSessionId: agent.sessionId, skillBindings: [], reviewContext: context, reviewContract, reviewPolicy: 'judgment-only-no-continuation', inputBindings: context.inputBindings, registrySha256, tokenBudget, stageTokenBudget };
      const jobId = `agent-${digest(JSON.stringify({ agentId, inputHash, payload })).slice(7, 39)}`;
      enqueueAgentJob(root, { jobId, agentId, stage: RUNTIME_REVIEW_STAGE, inputHash: digest(JSON.stringify(context.inputBindings)), payload, maxAttempts: 3 });
      const selection = { schemaVersion: '1.0', agentId, stage: RUNTIME_REVIEW_STAGE, binding: bindingRef, registrySha256, inputHash, inputBindings: context.inputBindings, jobId, tokenBudget, stageTokenBudget };
      const temporary = `${selectionFile}.${crypto.randomUUID()}.tmp`; fs.writeFileSync(temporary, `${JSON.stringify(selection, null, 2)}\n`, { flag: 'wx' }); fs.renameSync(temporary, selectionFile);
      return { selection: selectionFile, jobId, status: 'queued' };
    });
    console.log(JSON.stringify(result));
  } else {
    safeDirectory(false);
    if (!controlledOutput(root, selectionRef, ['runtime-drift-review.mjs'], [], ['collect_existing_baseline'])) throw new Error('runtime review selection lacks a controlled receipt');
    const selection = read(selectionFile), job = agentRuntimeStatus(root, selection.jobId).jobs[0];
    const registrySha256 = digest(fs.readFileSync(path.join(core, 'registry', 'agency-role-registry.json')));
    if (selection.registrySha256 !== registrySha256 || job?.payload?.registrySha256 !== registrySha256) throw new Error('runtime review role registry changed');
    const inputFile = fs.realpathSync(path.resolve(input));
    if (!inputFile.startsWith(`${root}${path.sep}`) || !fs.statSync(inputFile).isFile() || fs.statSync(inputFile).size > 64 * 1024) throw new Error('runtime review input must be a bounded Run-local file');
    const advisory = read(inputFile), execution = advisory.execution || {};
    if (job?.status === 'succeeded') {
      const context = runtimeDriftReviewContext(root, bindingRef), output = path.join(root, 'advisories', RUNTIME_REVIEW_STAGE, `${selection.agentId}.json`), outputRef = path.relative(root, output);
      const outputStat = fs.lstatSync(output, { throwIfNoEntry: false });
      if (!outputStat?.isFile() || outputStat.isSymbolicLink() || job.result?.advisory !== outputRef || job.result.sha256 !== digest(fs.readFileSync(output)) || selection.binding !== bindingRef || selection.inputHash !== digest(JSON.stringify(context)) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context)) throw new Error('completed runtime review cannot be reconciled with its original job');
      const previous = read(output);
      if (previous.roleId !== selection.agentId || previous.stage !== RUNTIME_REVIEW_STAGE || previous.status !== 'professional-judgment-unverified' || previous.permitsContinuation !== false || JSON.stringify(previous.inputBindings) !== JSON.stringify(context.inputBindings)) throw new Error('completed runtime review evidence is inconsistent');
      validateRuntimeDriftReview(context, previous.review);
      console.log(JSON.stringify({ status: 'professional-judgment-unverified', permitsContinuation: false, review: output, idempotent: true }));
      process.exit(0);
    }
    try {
      const context = runtimeDriftReviewContext(root, bindingRef);
      if (!job || job.stage !== RUNTIME_REVIEW_STAGE || job.agentId !== selection.agentId || job.status !== 'running' || selection.binding !== bindingRef || selection.inputHash !== digest(JSON.stringify(context)) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context) || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || advisory.roleId !== selection.agentId || advisory.stage !== RUNTIME_REVIEW_STAGE || JSON.stringify(advisory.inputBindings) !== JSON.stringify(context.inputBindings) || execution.sessionId !== job.payload.agentSessionId || JSON.stringify(execution.skillBindings) !== JSON.stringify(job.payload.skillBindings)) throw new Error('runtime review job or evidence binding is stale');
      if (!['provider-reported', 'estimated', 'unknown'].includes(execution.usageSource) || ![execution.inputTokens, execution.outputTokens].every(value => Number.isSafeInteger(value) && value >= 0) || !Number.isSafeInteger(execution.inputTokens + execution.outputTokens) || (execution.usageSource === 'unknown' && (execution.inputTokens || execution.outputTokens)) || execution.inputTokens + execution.outputTokens > selection.tokenBudget) throw new Error('runtime review token usage is invalid or exceeds its reservation');
      validateRuntimeDriftReview(context, advisory.review);
      const output = path.join(root, 'advisories', RUNTIME_REVIEW_STAGE, `${selection.agentId}.json`);
      if (fs.lstatSync(output, { throwIfNoEntry: false })) throw new Error('runtime review output already exists; inspect the original attempt');
      const content = `${JSON.stringify({ schemaVersion: '1.0', roleId: advisory.roleId, stage: RUNTIME_REVIEW_STAGE, inputBindings: context.inputBindings, review: advisory.review, execution: { inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, usageSource: execution.usageSource, model: execution.model || 'unreported', sessionId: execution.sessionId, skillBindings: execution.skillBindings }, status: 'professional-judgment-unverified', permitsContinuation: false }, null, 2)}\n`;
      completeAgentAdvisory(root, selection.jobId, { leaseToken: execution.leaseToken, output, content, inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, limit: selection.stageTokenBudget, metadata: { usageSource: execution.usageSource, tokenAccounting: execution.usageSource === 'provider-reported' ? 'reported-by-host' : execution.usageSource === 'unknown' ? 'unmetered-soft-budget' : 'estimated-or-unverified' } });
      console.log(JSON.stringify({ status: 'professional-judgment-unverified', permitsContinuation: false, review: output }));
    } catch (error) {
      if (job?.status === 'running' && execution.sessionId === job.payload?.agentSessionId && typeof execution.leaseToken === 'string') {
        const valid = ['provider-reported', 'estimated', 'unknown'].includes(execution.usageSource) && [execution.inputTokens, execution.outputTokens].every(value => Number.isSafeInteger(value) && value >= 0) && Number.isSafeInteger(execution.inputTokens + execution.outputTokens) && (execution.usageSource !== 'unknown' || (!execution.inputTokens && !execution.outputTokens));
        settleAgentJob(root, selection.jobId, { status: 'failed', leaseToken: execution.leaseToken, error: error.message, usage: valid ? { inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, usageSource: execution.usageSource } : { inputTokens: 0, outputTokens: 0, usageSource: 'unknown' } });
      }
      throw error;
    }
  }
} catch (error) { console.error(`Runtime drift review failed: ${error.message}`); process.exitCode = 1; }
