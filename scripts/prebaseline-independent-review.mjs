#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalApexRoot } from './apex-paths.mjs';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { agentRuntimeStatus, completeAgentAdvisory, enqueueAgentJob, registerAgent, settleAgentJob, supersedeQueuedAgentJobs } from './run-ledger.mjs';
import { prebaselineIndependentReviewBatchContext, validatePrebaselineIndependentReview } from './prebaseline-independent-review-context.mjs';
import { controlledOutput } from './verification-policy.mjs';

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [command, runArg, indexArg, resultArg] = process.argv.slice(2), runDir = path.resolve(runArg || '.');
const hash = value => `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
try {
  if (!['select', 'record', 'repair'].includes(command) || !runArg || !/^[1-9][0-9]*$/.test(indexArg || '') || (command === 'record' && !resultArg)) throw new Error('usage: select|record|repair <run-dir> <batch-index> [result.json]');
  if (fs.realpathSync(core) !== fs.realpathSync(canonicalApexRoot)) throw new Error('not the canonical Core');
  const snapshot = requireRouterAction(runDir, 'collect_existing_baseline'), step = snapshot.executionDirective?.currentStep;
  const index = Number(indexArg), inputs = step?.independentReviewInputs;
  if (!['prebaseline-independent-select', 'prebaseline-independent-record', 'prebaseline-independent-repair'].includes(step?.id) || step.independentBatch !== index || !inputs || (command === 'repair') !== (step.id === 'prebaseline-independent-repair')) throw new Error('Router does not authorize this independent review batch');
  const root = fs.realpathSync(runDir), project = fs.realpathSync(process.env.APEX_ROUTER_PROJECT_ROOT || ''), stage = 'prebaseline-independent';
  const context = prebaselineIndependentReviewBatchContext(root, project, inputs, index), token = inputs.sha256.slice(7, 27), agentId = `independent-code-reviewer-${token}-${index}`;
  const directory = path.join(root, 'advisories', stage, token), selectionFile = path.join(directory, `${index}.json`), selectionRef = path.relative(root, selectionFile).split(path.sep).join('/');
  const registryFile = path.join(core, 'registry', 'agency-role-registry.json'), registry = read(registryFile), registrySha256 = hash(fs.readFileSync(registryFile));
  if (!registry.roles?.some(role => role.id === 'code-reviewer') || typeof registry.upstream?.commit !== 'string') throw new Error('independent code reviewer is unavailable');
  if (command === 'repair') {
    const repaired = withBaselineApprovalLock(root, () => {
      const jobs = agentRuntimeStatus(root).jobs, stale = jobs.filter(job => job.stage === stage && job.status === 'queued' && job.payload?.reviewContext?.inputsSha256 !== inputs.sha256);
      if (jobs.some(job => job.stage === stage && job.status === 'running' && job.payload?.reviewContext?.inputsSha256 !== inputs.sha256)) throw new Error('a stale independent review is still running');
      return supersedeQueuedAgentJobs(root, stage, stale.map(job => job.jobId));
    });
    console.log(JSON.stringify({ status: 'reconciled', superseded: repaired }));
  } else if (command === 'select') {
    const result = withBaselineApprovalLock(root, () => {
      let current = root;
      for (const part of ['advisories', stage, token]) {
        current = path.join(current, part); const stat = fs.lstatSync(current, { throwIfNoEntry: false });
        if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) throw new Error('independent review directory is unsafe');
        if (!stat) fs.mkdirSync(current);
        if (!fs.realpathSync(current).startsWith(`${root}${path.sep}`)) throw new Error('independent review directory escapes the Run');
      }
      const contextHash = hash(JSON.stringify(context));
      if (fs.lstatSync(selectionFile, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('independent review selection must not be a symlink');
      if (fs.existsSync(selectionFile)) {
        const selection = read(selectionFile), job = agentRuntimeStatus(root, selection.jobId).jobs[0];
        if (selection.stage !== stage || selection.batchIndex !== index || selection.inputsSha256 !== inputs.sha256 || selection.contextHash !== contextHash || selection.agentId !== agentId || selection.registrySha256 !== registrySha256 || !job || job.agentId !== agentId || job.stage !== stage || job.payload?.roleId !== agentId || job.payload?.registrySha256 !== registrySha256 || job.payload?.reviewPolicy !== 'independent-judgment-no-baseline-exception' || job.payload?.tokenBudget !== selection.tokenBudget || job.payload?.stageTokenBudget !== selection.stageTokenBudget || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context) || (!controlledOutput(root, selectionRef, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline']) && job.status !== 'queued')) throw new Error('independent review selection is stale');
        return { selection: selectionFile, jobId: selection.jobId, status: job.status, idempotent: true };
      }
      const sites = context.references.reduce((sum, item) => sum + item.occurrences, 0), tokenBudget = Math.max(12000, Math.ceil(Buffer.byteLength(JSON.stringify(context)) / 4) + 1000 + 250 * sites), used = Number(agentRuntimeStatus(root).tokenUsage[stage] || 0), stageTokenBudget = used + tokenBudget + 2500;
      const agent = registerAgent(root, { agentId, vocation: 'code-reviewer', stage, capabilityVersion: registry.upstream.commit, metadata: { standards: ['independent-import-evidence-review'], inputs: ['analyst-advisory', 'runtime-observation', 'build-observation'], outputs: ['independent-judgment'], skillBindings: [] } });
      const reviewContract = { decision: ['supports-candidate', 'requires-resolution', 'unverified'], rules: 'Independently inspect every source occurrence and cite the inspection, analyst advisory, runtime and build artifacts; never treat a passing build or page load as proof of all interactions. A judgment does not authorize the baseline.', output: '{roleId,stage,inputBindings,review:{inputsSha256,batchIndex,items:[{source,reference,sites:[{codeStart,decision,candidate,rationale,evidence}]}]},execution:{sessionId,skillBindings,leaseToken,inputTokens,outputTokens,usageSource,model}}' };
      const payload = { roleId: agentId, stage, agentSessionId: agent.sessionId, skillBindings: [], reviewContext: context, reviewContract, reviewPolicy: 'independent-judgment-no-baseline-exception', inputBindings: context.inputBindings, registrySha256, tokenBudget, stageTokenBudget };
      const jobId = `agent-${hash(JSON.stringify({ agentId, contextHash, payload })).slice(7, 39)}`;
      enqueueAgentJob(root, { jobId, agentId, stage, inputHash: hash(JSON.stringify(context.inputBindings)), payload, maxAttempts: 3 });
      const selection = { schemaVersion: '1.0', agentId, stage, batchIndex: index, inputsSha256: inputs.sha256, contextHash, inputBindings: context.inputBindings, registrySha256, jobId, tokenBudget, stageTokenBudget };
      const temp = `${selectionFile}.${crypto.randomUUID()}.tmp`; fs.writeFileSync(temp, `${JSON.stringify(selection, null, 2)}\n`, { flag: 'wx' }); fs.renameSync(temp, selectionFile);
      return { selection: selectionFile, jobId, status: 'queued' };
    });
    console.log(JSON.stringify(result));
  } else {
    let current = root;
    for (const part of ['advisories', stage, token]) {
      current = path.join(current, part); const stat = fs.lstatSync(current);
      if (!stat.isDirectory() || stat.isSymbolicLink() || !fs.realpathSync(current).startsWith(`${root}${path.sep}`)) throw new Error('independent review directory is unsafe');
    }
    if (!controlledOutput(root, selectionRef, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline'])) throw new Error('independent selection lacks a controlled receipt');
    const selection = read(selectionFile), job = agentRuntimeStatus(root, selection.jobId).jobs[0], file = fs.realpathSync(path.resolve(resultArg));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile() || fs.statSync(file).size > 4 * 1024 * 1024) throw new Error('independent review result is unsafe or too large');
    const advisory = read(file), execution = advisory.execution || {};
    if (job?.status === 'succeeded') {
      const output = path.join(root, 'advisories', stage, `${agentId}.json`), outputRef = path.relative(root, output).split(path.sep).join('/');
      if (!fs.lstatSync(output, { throwIfNoEntry: false })?.isFile() || fs.lstatSync(output).isSymbolicLink() || job.result?.advisory !== outputRef || job.result.sha256 !== hash(fs.readFileSync(output)) || selection.contextHash !== hash(JSON.stringify(context)) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context)) throw new Error('completed independent review cannot be reconciled');
      const previous = read(output), verdict = validatePrebaselineIndependentReview(root, project, inputs, index, previous.review, context);
      if (previous.roleId !== agentId || previous.stage !== stage || previous.status !== verdict.status || previous.inputsSha256 !== verdict.inputsSha256 || previous.supportedSites !== verdict.supportedSites || previous.unresolvedSites !== verdict.unresolvedSites || previous.permitsBaseline !== false || JSON.stringify(previous.inputBindings) !== JSON.stringify(context.inputBindings)) throw new Error('completed independent review evidence is inconsistent');
      console.log(JSON.stringify({ ...verdict, review: output, idempotent: true })); process.exit(0);
    }
    try {
      if (selection.agentId !== agentId || selection.contextHash !== hash(JSON.stringify(context)) || selection.registrySha256 !== registrySha256 || !job || job.status !== 'running' || job.agentId !== agentId || job.stage !== stage || job.payload?.reviewPolicy !== 'independent-judgment-no-baseline-exception' || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context) || advisory.roleId !== agentId || advisory.stage !== stage || JSON.stringify(advisory.inputBindings) !== JSON.stringify(context.inputBindings) || execution.sessionId !== job.payload.agentSessionId || JSON.stringify(execution.skillBindings) !== JSON.stringify(job.payload.skillBindings)) throw new Error('independent review job or binding is stale');
      if (!['provider-reported', 'estimated', 'unknown'].includes(execution.usageSource) || ![execution.inputTokens, execution.outputTokens].every(value => Number.isSafeInteger(value) && value >= 0) || !Number.isSafeInteger(execution.inputTokens + execution.outputTokens) || (execution.usageSource === 'unknown' && (execution.inputTokens || execution.outputTokens)) || execution.inputTokens + execution.outputTokens > selection.tokenBudget) throw new Error('independent review token usage is invalid');
      const verdict = validatePrebaselineIndependentReview(root, project, inputs, index, advisory.review, context);
      const output = path.join(root, 'advisories', stage, `${agentId}.json`);
      if (fs.lstatSync(output, { throwIfNoEntry: false })) throw new Error('independent review output already exists; reconcile the existing job');
      const stageDir = path.join(root, 'advisories', stage);
      if (fs.lstatSync(stageDir).isSymbolicLink() || fs.realpathSync(stageDir) !== stageDir) throw new Error('independent review output directory changed');
      const content = `${JSON.stringify({ schemaVersion: '1.0', roleId: agentId, stage, inputBindings: context.inputBindings, review: advisory.review, execution: { sessionId: execution.sessionId, skillBindings: execution.skillBindings, inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, usageSource: execution.usageSource, model: execution.model || 'unreported' }, ...verdict }, null, 2)}\n`;
      completeAgentAdvisory(root, selection.jobId, { leaseToken: execution.leaseToken, output, content, inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, limit: selection.stageTokenBudget, metadata: { usageSource: execution.usageSource } });
      console.log(JSON.stringify({ ...verdict, review: output }));
    } catch (error) {
      if (job?.status === 'running' && execution.sessionId === job.payload?.agentSessionId && typeof execution.leaseToken === 'string') {
        const valid = ['provider-reported', 'estimated', 'unknown'].includes(execution.usageSource) && [execution.inputTokens, execution.outputTokens].every(value => Number.isSafeInteger(value) && value >= 0) && Number.isSafeInteger(execution.inputTokens + execution.outputTokens) && (execution.usageSource !== 'unknown' || (!execution.inputTokens && !execution.outputTokens));
        settleAgentJob(root, selection.jobId, { status: 'failed', leaseToken: execution.leaseToken, error: error.message, usage: valid ? { inputTokens: execution.inputTokens, outputTokens: execution.outputTokens, usageSource: execution.usageSource } : { inputTokens: 0, outputTokens: 0, usageSource: 'unknown' } });
      }
      throw error;
    }
  }
} catch (error) { console.error(`Independent import review failed: ${error.message}`); process.exitCode = 1; }
