import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { configureRunTokenBudget, registerAgent, enqueueAgentJob, agentRuntimeStatus } from './run-ledger.mjs';
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-gateway-budget-'));
const runId = 'budget', session = 'session', dir = path.join(project, '.apex', 'runs', runId);
const env = { ...process.env, APEX_TEST_LEGACY_ROLE_CHAIN: '1' };
const execute = (script, args) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { env, encoding: 'utf8', timeout: 30000 });
const route = args => { const result = execute('apex-router.mjs', args); assert.equal(result.status, 0, result.stderr || result.stdout); return JSON.parse(result.stdout); };
try {
  route(['intake', project, runId, 'greenfield', 'standard', 'interactive', session, '确认调用 APEX']);
  configureRunTokenBudget(dir, { limit: 100, verificationReserve: 0 });
  const jobs = ['one', 'two'].map(id => { registerAgent(dir, { agentId: `agent-${id}`, vocation: 'review', stage: 'gate1' }); return enqueueAgentJob(dir, { agentId: `agent-${id}`, stage: 'gate1', inputHash: id, payload: { tokenBudget: 60, stageTokenBudget: 100 } }).jobId; });
  const authorizations = jobs.map(() => route(['authorize', project, runId, session, 'analyze_requirement']).authorizationRef);
  const results = await Promise.all(jobs.map((job, i) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(core, 'scripts', 'apex-action.mjs'), 'run', project, runId, session, authorizations[i], 'analyze_requirement', 'agent-runtime.mjs', 'claim', dir, job, 'gate1', `stable_claim_key_${i}_12345`], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; }); child.on('error', reject); child.on('close', status => resolve({ status, stdout, stderr }));
  })));
  const claims = results.map((result, i) => {
    if (result.status === 0) return JSON.parse(result.stdout);
    assert.match(result.stderr, /action analyze_requirement is no longer allowed|Run state changed after authorization|input files changed before admission/);
    assert.equal(fs.existsSync(path.join(dir, 'operations', path.basename(authorizations[i]))), false, 'pre-admission refusal must not create an operation');
    const status = route(['status', project, runId, session]);
    assert.ok(status.allowedActions.includes('analyze_requirement'), 'retry requires the Router to permit the same action');
    const authorization = route(['authorize', project, runId, session, 'analyze_requirement']);
    const retry = execute('apex-action.mjs', ['run', project, runId, session, authorization.authorizationRef, 'analyze_requirement', 'agent-runtime.mjs', 'claim', dir, jobs[i], 'gate1', `stable_claim_key_${i}_12345`]);
    assert.equal(retry.status, 0, retry.stderr || retry.stdout);
    return JSON.parse(retry.stdout);
  });
  assert.equal(claims.filter(item => item.status === 'running').length, 1);
  assert.equal(claims.filter(item => item.status === 'waiting' && item.reason === 'run-budget-reserved').length, 1);
  const status = agentRuntimeStatus(dir); assert.equal(status.counts.running, 1); assert.equal(status.runBudget.reserved, 60);
  const invoke = args => {
    const authorization = route(['authorize', project, runId, session, 'analyze_requirement']);
    return execute('apex-action.mjs', ['run', project, runId, session, authorization.authorizationRef, 'analyze_requirement', 'agent-runtime.mjs', ...args]);
  };
  const running = claims.find(item => item.status === 'running'), waiting = claims.find(item => item.status === 'waiting');
  const observed = invoke(['tokens-observed', dir, 'gate1', 'unknown_gateway_0001', '0', '0', 'unknown']);
  assert.equal(observed.status, 0, observed.stderr || observed.stdout);
  const failAuthorization = route(['authorize', project, runId, session, 'analyze_requirement']).authorizationRef;
  const failArgs = ['run', project, runId, session, failAuthorization, 'analyze_requirement', 'agent-runtime.mjs', 'fail', dir, running.job_id, 'gate1', 'fixture failure', running.leaseToken, JSON.stringify({ inputTokens: 20, outputTokens: 10, usageSource: 'provider-reported' })];
  const failed = execute('apex-action.mjs', failArgs);
  assert.equal(failed.status, 0, failed.stderr || failed.stdout);
  const failedReplay = execute('apex-action.mjs', failArgs); assert.equal(failedReplay.status, 0, failedReplay.stderr || failedReplay.stdout); assert.equal(failedReplay.stdout, failed.stdout);
  const settled = agentRuntimeStatus(dir); assert.equal(settled.tokenUsage.gate1, 30); assert.equal(settled.runBudget.unboundedOtherUsage, 1);
  const blocked = invoke(['claim', dir, waiting.jobId, 'gate1', 'stable_retry_key_00001']);
  assert.notEqual(blocked.status, 0); assert.match(blocked.stderr, /run-token-budget-exhausted/); assert.match(blocked.stderr, /run-budget-unknown-usage/);
  const reconciled = invoke(['reconcile-observed-usage', dir, 'gate1', 'unknown_gateway_0001', JSON.stringify({ stage: 'gate1', inputTokens: 6, outputTokens: 4, usageSource: 'provider-reported', evidence: 'fixture provider usage' })]);
  assert.equal(reconciled.status, 0, reconciled.stderr || reconciled.stdout);
  const retry = invoke(['claim', dir, waiting.jobId, 'gate1', 'stable_retry_key_00001']);
  assert.equal(retry.status, 0, retry.stderr || retry.stdout); assert.equal(JSON.parse(retry.stdout).status, 'running');
  const final = agentRuntimeStatus(dir); assert.equal(final.tokenUsage.gate1, 40); assert.equal(final.runBudget.reserved, 60);
  console.log(JSON.stringify({ status: 'passed', scope: 'Gateway concurrency, failed-attempt usage, unknown usage blocking and reconciled retry' }));
} finally { fs.rmSync(project, { recursive: true, force: true }); }
