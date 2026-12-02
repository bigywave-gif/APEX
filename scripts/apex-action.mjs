#!/usr/bin/env node
import { canonicalApexRoot, isCanonicalApexRoot } from './apex-paths.mjs';
/** Executes only registered APEX runtime scripts after Router authorization. */
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readRunState, recordArtifact, agentRuntimeStatus, pendingRevisionTransactions, visualSkillLoads } from './run-ledger.mjs';
import { requiredTasteLoadCurrent, optionalSkillLoadCurrent, resolveTasteSkill, availableAgentSkills } from './required-visual-skill.mjs';
import { recoveredOptionalSkillReceipts } from './optional-skill-recovery.mjs';
import { recordLateCancelledOperation } from './cancelled-operation-finalizer.mjs';
import { runControlledSubprocess } from './controlled-subprocess.mjs';
import { runtimeStartLockAvailable } from './runtime-start-lock.mjs';
import { recoveredRuntimeReady } from './runtime-launch-intent.mjs';
import { unresolvedCauseChanged, currentImportInspection } from './existing-import-inspection.mjs';
import { inspectionBoundaryState } from './prebaseline-import-review.mjs';
import { declaredRuntimeWatch } from './existing-runtime-watch.mjs';
import { observeLocalListener } from './local-listener-observation.mjs';
import { completeInventoryPublication, inventoryPublicationRecoveryInputs } from './inventory-publication-recovery.mjs';
import { completeReferencePublication, referencePublicationInputs } from './reference-publication-recovery.mjs';
import { completeStitchJobPublication, stitchJobPublicationInputs } from './stitch-job-publication.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { inspectRunningOperations, publishOperationReceipt } from './operation-recovery.mjs';
import { verifyDesignCatalog } from './design-catalog.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const router = path.join(apexRoot, 'scripts', 'apex-router.mjs');
const permitted = {
  // Gate 1 is one controlled chain: the evaluator produces the evidence and
  // the recorder materializes the human-readable eight-section proposal.
  // Keeping the recorder on record_context only made the Router advertise an
  // automatic Gate 1 action that had no executor capable of finishing it.
  analyze_requirement: new Set(['experience-evaluator.mjs', 'contract-recorder.mjs', 'role-advisory.mjs', 'agent-runtime.mjs']),
  plan_visual: new Set(['visual-execution-plan.mjs', 'motion-capability.mjs', 'asset-resolver.mjs', 'role-advisory.mjs', 'agent-runtime.mjs', 'design-catalog-query.mjs']),
  generate_visual: new Set(['demo-source-compiler.mjs', 'visual-sandbox-writer.mjs', 'visual-sandbox-runtime.mjs', 'browser-capture.mjs', 'runtime-visual-baseline.mjs', 'visual-reference-compiler.mjs', 'visual-sandbox-dependency.mjs', 'experience-evaluator.mjs']),
  collect_existing_baseline: new Set(['project-intake.mjs', 'existing-code-reference.mjs', 'baseline-collector.mjs', 'functional-freeze-compiler.mjs', 'browser-capture.mjs', 'existing-runtime-observe.mjs', 'runtime-drift-review.mjs', 'prebaseline-import-runtime.mjs', 'prebaseline-import-build.mjs', 'prebaseline-independent-review.mjs', 'role-advisory.mjs', 'agent-runtime.mjs']),
  sync_stitch: new Set(['stitch-sync.mjs', 'stitch-ui-importer.mjs', 'strict-replica.mjs', 'visual-reference-compiler.mjs', 'confirmation-presentation.mjs']),
  observe_stitch: new Set(['stitch-sync.mjs']),
  validate_stitch: new Set(['strict-replica.mjs', 'structure-contract.mjs', 'visual-parity.mjs']),
  prepare_workspace: new Set(['apex-workspace.mjs']),
  compile_visual_bundle: new Set(['visual-reference-compiler.mjs', 'structure-contract.mjs', 'visual-parity.mjs', 'bundle-compiler.mjs', 'asset-resolver.mjs', 'asset-materializer.mjs', 'experience-evaluator.mjs', 'motion-contract.mjs', 'motion-capability.mjs', 'visual-source.mjs', 'role-advisory.mjs', 'contract-recorder.mjs', 'confirmation-presentation.mjs', 'agent-runtime.mjs']),
  implement: new Set(['asset-materializer.mjs', 'runtime-materializer.mjs']),
  verify: new Set(['existing-code-reference.mjs', 'project-intake.mjs', 'browser-capture.mjs', 'visual-reference-compiler.mjs', 'strict-replica.mjs', 'structure-contract.mjs', 'visual-parity.mjs', 'implementation-audit.mjs', 'asset-materializer.mjs', 'runtime-materializer.mjs', 'verification-planner.mjs', 'verification-orchestrator.mjs', 'contract-verifier.mjs', 'api-contract-capture.mjs', 'quality-measurement.mjs', 'quality-evidence.mjs', 'trajectory-evaluator.mjs', 'stability-evidence.mjs', 'motion-contract.mjs', 'three-d-evidence.mjs', 'industry-benchmark.mjs', 'role-advisory.mjs', 'agent-runtime.mjs']),
  record_context: new Set(['contract-recorder.mjs', 'context-compiler.mjs', 'evidence-provenance.mjs']),
  recover: new Set(['apex-recover.mjs', 'run-migrate.mjs', 'role-advisory.mjs']),
  recapture_legacy_demo: new Set(['legacy-demo-recapture-run.mjs'])
};
function fail(message) { console.error(`APEX action failed: ${message}`); process.exit(1); }
if (!isCanonicalApexRoot(apexRoot)) fail(`APEX must run from canonical root: ${canonicalApexRoot}`);
const [command, projectRoot, runId, sessionId, authorizationRef, action, script, ...scriptArgs] = process.argv.slice(2);
if (command !== 'run' || !projectRoot || !runId || !sessionId || !authorizationRef || !action || !script) fail('usage: run <project-root> <run-id> <session-id> <authorization-ref> <action> <apex-script> [args...]');
if (!permitted[action]?.has(script)) fail(`script ${script || '<none>'} is not registered for action ${action}`);
const target = path.join(apexRoot, 'scripts', script);
const runDirectory = path.resolve(projectRoot, '.apex', 'runs', runId);
if (action !== 'recover' && fs.existsSync(path.join(runDirectory, 'state.json')) && readRunState(runDirectory).lifecycle === 'cancelled') fail('cancelled run cannot execute or replay this action');
const operationDirectory = path.join(runDirectory, 'operations');
const operationIndexFile = path.join(runDirectory, 'operations-index.json');
const DEFAULT_EXECUTION_TIMEOUT_MS = 15 * 60 * 1000;
function boundedTimeout(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 10_000 && parsed <= 30 * 60 * 1000 ? parsed : fallback;
}
// A runaway child used to leave an operation receipt permanently `running`.
// Keep the limit local to the controlled runner, bounded, and recorded in the
// receipt so recovery can distinguish a timeout from a script failure.
const executionTimeoutMs = boundedTimeout(process.env.APEX_ACTION_TIMEOUT_MS, DEFAULT_EXECUTION_TIMEOUT_MS);
function containsTemplatePlaceholder(value) {
  if (typeof value === 'string') return /(?:^|:)TO_REPLACE(?:$|[^A-Za-z0-9_-])/.test(value);
  if (Array.isArray(value)) return value.some(containsTemplatePlaceholder);
  return Boolean(value && typeof value === 'object' && Object.values(value).some(containsTemplatePlaceholder));
}
function validatePlanVisualInput() {
  if (action !== 'plan_visual' || script !== 'visual-execution-plan.mjs' || scriptArgs[0] !== 'compile' || !scriptArgs[2]) return;
  const input = path.resolve(scriptArgs[2]);
  if (!input.startsWith(`${runDirectory}${path.sep}`) || !fs.existsSync(input)) fail('plan_visual input must be a current run-local JSON file');
  let value;
  try { value = JSON.parse(fs.readFileSync(input, 'utf8')); }
  catch (error) { fail(`plan_visual input is invalid JSON: ${path.relative(runDirectory, input)}: ${error.message}. Regenerate the input internally and retry; do not expose this as a user confirmation or manual repair task.`); }
  if (containsTemplatePlaceholder(value)) fail(`plan_visual input contains unresolved template placeholders: ${path.relative(runDirectory, input)}. Bind current change-scope and DESIGN hashes, then regenerate internally before retrying.`);
}
validatePlanVisualInput();
function fileHash(file) { return `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`; }
function fileFingerprint(file) { const stat = fs.statSync(file); return { dev: String(stat.dev), ino: String(stat.ino), size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs }; }
const productionIgnored = new Set(['.git', '.apex', 'node_modules', 'dist', 'build', 'coverage', '.next', '.nuxt', 'vendor', 'target']);
const formalSourceExtensions = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.vue', '.svelte', '.html', '.htm', '.ejs', '.hbs', '.pug', '.php', '.py', '.java', '.go', '.rb', '.cs', '.css', '.scss', '.sass', '.less']);
const formalRootFiles = new Set(['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'tsconfig.json', 'jsconfig.json', 'vite.config.js', 'vite.config.mjs', 'vite.config.ts', 'next.config.js', 'next.config.mjs', 'next.config.ts']);
function safeProjectFile(relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) return null;
  const root = path.resolve(projectRoot), absolute = path.resolve(root, relative);
  return absolute.startsWith(`${root}${path.sep}`) ? absolute : null;
}
function frozenReferencePaths() {
  const referenceFile = path.join(runDirectory, 'code-reference.json');
  if (!fs.existsSync(referenceFile)) return null;
  try {
    const reference = JSON.parse(fs.readFileSync(referenceFile, 'utf8'));
    if (reference.complete !== true || !Array.isArray(reference.files) || !reference.files.length) return null;
    const paths = [...new Set(reference.files.map(item => item?.path).filter(Boolean))].sort();
    if (!paths.every(item => safeProjectFile(item))) return null;
    return paths;
  } catch { return null; }
}
function fallbackFormalPaths() {
  const root = path.resolve(projectRoot), files = [], pending = [root];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (productionIgnored.has(entry.name)) continue;
      const absolute = path.join(current, entry.name), relative = path.relative(root, absolute).split(path.sep).join('/');
      if (entry.isDirectory()) pending.push(absolute);
      else if (entry.isFile() && (formalSourceExtensions.has(path.extname(entry.name).toLowerCase()) || (path.dirname(relative) === '.' && formalRootFiles.has(entry.name)))) files.push(relative);
    }
  }
  return files.sort();
}
function productionSnapshot() {
  const referencePaths = frozenReferencePaths();
  const paths = referencePaths || fallbackFormalPaths();
  const files = Object.fromEntries(paths.map(relative => {
    const absolute = safeProjectFile(relative);
    if (!absolute || !fs.existsSync(absolute)) return [relative, 'missing'];
    const stat = fs.lstatSync(absolute);
    return [relative, stat.isSymbolicLink() ? `symlink:${fs.readlinkSync(absolute)}` : fileHash(absolute)];
  }));
  return { mode: referencePaths ? 'frozen-code-reference' : 'formal-source-discovery', files };
}
function productionChanges(before, after) {
  const paths = [...new Set([...Object.keys(before.files || {}), ...Object.keys(after.files || {})])].sort();
  return paths.filter(relative => before.files?.[relative] !== after.files?.[relative]).map(relative => ({ path: relative, before: before.files?.[relative] || 'absent', after: after.files?.[relative] || 'absent' }));
}
function updateOperationIndex(receiptPath, receipt) {
  const previous = fs.existsSync(operationIndexFile) ? JSON.parse(fs.readFileSync(operationIndexFile, 'utf8')) : { schemaVersion: '3.0', receipts: {} };
  const relative = path.relative(runDirectory, receiptPath);
  previous.receipts[relative] = {
    action: receipt.action,
    script: receipt.script,
    status: receipt.status,
    operationKey: receipt.operationKey || null,
    stateHash: receipt.stateHash || null,
    inputDigest: receipt.inputDigest || null,
    finishedAt: receipt.finishedAt || null,
    outputFileHashes: receipt.outputFileHashes || {},
    outputFileFingerprints: receipt.outputFileFingerprints || {}
  };
  const temporary = `${operationIndexFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(previous, null, 2)}\n`);
  fs.renameSync(temporary, operationIndexFile);
}
function inputFileHashes() {
  const hashes = {}, root = fs.realpathSync(runDirectory);
  for (const argument of scriptArgs) {
    const candidate = path.resolve(argument), logicalInside = candidate.startsWith(`${runDirectory}${path.sep}`);
    const inspectionScope = script === 'existing-code-reference.mjs' && ['inspect-imports', 'inspect-legacy-snapshot'].includes(scriptArgs[0]) && argument === scriptArgs[3];
    if (!logicalInside && !inspectionScope) continue;
    let actual;
    try { actual = fs.realpathSync(candidate); } catch { continue; }
    if (!actual.startsWith(`${root}${path.sep}`) || !fs.statSync(actual).isFile()) continue;
    const relative = logicalInside ? path.relative(runDirectory, candidate) : path.relative(root, actual);
    hashes[relative] = fileHash(actual);
    if (inspectionScope) hashes[path.relative(root, actual)] = hashes[relative];
  }
  return hashes;
}
function runInputHashes() {
  // Many guarded scripts intentionally read current run evidence by convention
  // (for example evidence/runtime-browser-capture.json) rather than receiving
  // every dependency on argv.  Include the run-local input closure so a real
  // remediation can retry, while excluding receipts/cache so bookkeeping alone
  // cannot manufacture a different operation.
  const ignored = new Set(['operations', 'cache', 'authorizations']);
  // Ledger files are control-plane durability data, not business/action
  // inputs. Including WAL churn here makes an identical failed operation look
  // different merely because authorization or recovery appended an event.
  const ignoredFiles = new Set(['events.ndjson', 'operations-index.json', 'run-ledger.sqlite', 'run-ledger.sqlite-shm', 'run-ledger.sqlite-wal', 'runtime-start-lock.sqlite', 'runtime-start-lock.sqlite-journal', 'runtime-start-lock.sqlite-wal', 'runtime-start-lock.sqlite-shm', 'baseline-approval-lock.sqlite', 'baseline-approval-lock.sqlite-journal', 'baseline-approval-lock.sqlite-wal', 'baseline-approval-lock.sqlite-shm', 'ledger-established.json']);
  const hashes = {}, runRoot = fs.realpathSync(runDirectory);
  const linkHash = file => {
    const link = fs.readlinkSync(file); let target = 'outside-or-unresolved';
    try {
      const real = fs.realpathSync(file);
      if (real.startsWith(`${runRoot}${path.sep}`)) target = `${path.relative(runRoot, real)}:${fs.statSync(real).isFile() ? `file:${fileHash(real)}` : 'internal-non-file'}`;
    } catch {}
    return `sha256:${crypto.createHash('sha256').update('apex-symlink-v1\0').update(link).update('\0').update(target).digest('hex')}`;
  };
  const visit = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if ((entry.isDirectory() || entry.isSymbolicLink()) && ignored.has(entry.name)) continue;
      // The ledger atomically replaces its state projection using this exact
      // root-local temporary name. It is control-plane churn, not Run input.
      if (directory === runDirectory && /^state\.json\.\d+\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.tmp$/i.test(entry.name)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(absolute);
      else if (entry.isFile() && !ignoredFiles.has(entry.name)) hashes[path.relative(runDirectory, absolute)] = fileHash(absolute);
      else if (entry.isSymbolicLink() && !ignoredFiles.has(entry.name)) hashes[path.relative(runDirectory, absolute)] = linkHash(absolute);
    }
  };
  visit(runDirectory);
  return hashes;
}
function checkedInputHashes(read, label) {
  try { return read(); }
  catch (error) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ESTALE', 'EISDIR'].includes(error.code)) fail(`${label} changed before admission (${error.code}); request a fresh Router authorization`);
    throw error;
  }
}
function roleEvidenceInputs() {
  if (script !== 'role-advisory.mjs' || scriptArgs[0] !== 'record' || !['baseline', 'gate1', 'visual', 'implementation', 'verify'].includes(scriptArgs[2])) return undefined;
  try {
    const stage = scriptArgs[2], input = path.resolve(scriptArgs[3] || ''), root = fs.realpathSync(runDirectory);
    if (!fs.realpathSync(input).startsWith(`${root}${path.sep}`)) return undefined;
    const advisory = JSON.parse(fs.readFileSync(input, 'utf8'));
    const selection = JSON.parse(fs.readFileSync(path.join(root, 'advisories', stage, 'selection.json'), 'utf8'));
    const jobId = selection.agentJobs?.[advisory.roleId], job = jobId && agentRuntimeStatus(root, jobId).jobs[0];
    if (!job) return { status: 'job-unavailable' };
    const required = job.payload?.tasteSkill ? requiredTasteLoadCurrent(root, jobId, job.attempt, advisory.execution?.leaseToken, job.payload.tasteSkill) : null;
    const events = visualSkillLoads(root, jobId, job.attempt);
    const loads = readRunState(root).roleChain?.confirmationModel === 'two-confirmations' ? events.filter(event => optionalSkillLoadCurrent(root, event, advisory.execution?.leaseToken)) : events;
    const optional = [...new Set(loads.map(event => `${event.name}:${event.sha256}`))].sort();
    return { jobId, attempt: job.attempt, status: job.status, required, optional };
  } catch { return { status: 'evidence-unavailable' }; }
}
function agentClaimBudgetInputs() {
  if (script !== 'agent-runtime.mjs' || !['claim', 'skill'].includes(scriptArgs[0])) return undefined;
  try {
    const runtime = agentRuntimeStatus(runDirectory), jobId = scriptArgs[2], stage = scriptArgs[3];
    const job = runtime.jobs.find(item => item.jobId === jobId);
    return { job: job ? { jobId, stage: job.stage, status: job.status, attempt: job.attempt, tokenBudget: job.payload?.tokenBudget, stageTokenBudget: job.payload?.stageTokenBudget, budgetRecovery: job.payload?.budgetRecovery } : null, stageUsage: runtime.tokenUsage?.[stage] ?? 0, stageCoverage: runtime.tokenUsageCoverage?.[stage] || null, runBudget: runtime.runBudget, runningReservations: runtime.jobs.filter(item => item.status === 'running').map(item => ({ jobId: item.jobId, stage: item.stage, reservedTokens: item.reservedTokens })).sort((a, b) => a.jobId.localeCompare(b.jobId)) };
  } catch { return { status: 'budget-state-unavailable' }; }
}
function revisionRecoveryRetryInputs() {
  if (action !== 'recover' || script !== 'apex-recover.mjs' || process.platform === 'win32') return undefined;
  try {
    const pending = pendingRevisionTransactions(runDirectory);
    if (pending.length !== 1 || !fs.existsSync(operationDirectory)) return undefined;
    const receipts = fs.readdirSync(operationDirectory).filter(name => name.endsWith('.json')).map(name => JSON.parse(fs.readFileSync(path.join(operationDirectory, name), 'utf8'))).filter(item => item.action === 'recover' && item.script === 'apex-recover.mjs' && item.status === 'failed').sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)));
    const previous = receipts[0], local = previous?.localProcess;
    if (receipts[1] && receipts[1].finishedAt === previous?.finishedAt) return undefined;
    const interrupted = receipts.filter(item => item.signal && item.revisionTransactionId === pending[0].transactionId);
    if (!previous?.signal || previous.owner?.host !== os.hostname() || pending[0].ownerHost !== os.hostname() || previous.revisionTransactionId !== pending[0].transactionId || (previous.revisionReplayClaimId || null) !== (pending[0].replayClaimId || null) || interrupted.length >= 3 || local?.platform !== process.platform || !Number.isSafeInteger(local.processGroup) || local.processGroup <= 0 || local.pid !== local.processGroup) return undefined;
    try { process.kill(-local.processGroup, 0); return undefined; } catch (error) { if (error.code !== 'ESRCH') return undefined; }
    return { transactionId: pending[0].transactionId, interruptedReceipt: previous.authorizationRef, interruptedAttempts: interrupted.length, replayClaimId: pending[0].replayClaimId || null, replayAttempts: pending[0].replayAttempts || 0 };
  } catch { return undefined; }
}
function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function digest(value) { return crypto.createHash('sha256').update(stableJson(value)).digest('hex'); }
function failedOperationWithSameKey(operationKey) {
  if (!fs.existsSync(operationDirectory)) return null;
  for (const name of fs.readdirSync(operationDirectory).filter(item => item.endsWith('.json'))) {
    const record = JSON.parse(fs.readFileSync(path.join(operationDirectory, name), 'utf8'));
    if (['failed', 'interrupted'].includes(record.status) && record.operationKey === operationKey) return path.join('operations', name);
  }
  return null;
}
function unresolvedRetryAllowed(operationKey) {
  const matching = fs.readdirSync(operationDirectory).filter(name => name.endsWith('.json')).map(name => JSON.parse(fs.readFileSync(path.join(operationDirectory, name), 'utf8'))).filter(record => ['failed', 'interrupted'].includes(record.status) && record.operationKey === operationKey);
  return matching.length > 0 && matching.every(record => record.status === 'failed' && unresolvedCauseChanged(record.stderr, projectRoot));
}
function outputFileHashes(stdout) {
  const runRoot = fs.realpathSync(runDirectory), paths = new Set();
  const collect = value => {
    if (typeof value === 'string') {
      const candidate = path.resolve(value);
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return;
      const actual = fs.realpathSync(candidate);
      // A valid run path may have a different spelling (e.g. /var versus
      // /private/var on macOS); resolve both sides while rejecting symlink
      // escapes out of the current run.
      if (actual.startsWith(`${runRoot}${path.sep}`)) paths.add(actual);
      return;
    }
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  for (const line of String(stdout || '').split(/\r?\n/).reverse()) { try { collect(JSON.parse(line)); } catch {} }
  return Object.fromEntries([...paths].sort().map(file => [path.relative(runRoot, file), fileHash(file)]));
}
const currentInputHashes = checkedInputHashes(inputFileHashes, 'operation input files');
const currentRunInputHashes = checkedInputHashes(runInputHashes, 'run input files');
const productionBefore = action === 'generate_visual' ? productionSnapshot() : null;
const fingerprint = crypto.createHash('sha256').update(JSON.stringify({ action, script, scriptArgs })).digest('hex');
const receiptFile = path.join(operationDirectory, `${path.basename(authorizationRef, '.json')}.json`);
fs.mkdirSync(operationDirectory, { recursive: true });
if (fs.existsSync(receiptFile)) {
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  if (receipt.fingerprint !== fingerprint) fail('authorization receipt was already used for a different operation');
  if (receipt.status === 'succeeded') { if (script === 'agent-runtime.mjs' && scriptArgs[0] === 'claim') fail('agent claim replay requires a fresh Router authorization and the same claim key so the current lease is revalidated'); if (script === 'agent-runtime.mjs' && scriptArgs[0] === 'skill') fail('agent skill replay requires a fresh Router authorization and current lease; reconcile the prior load before requesting it again'); if (script === 'agent-runtime.mjs' && scriptArgs[0] === 'status') fail('agent status replay requires a fresh Router authorization to observe current jobs'); if (script === 'agent-runtime.mjs' && scriptArgs[0] === 'run-budget') fail('run budget replay requires a fresh Router authorization to observe the current configuration'); if (script === 'existing-code-reference.mjs' && scriptArgs[0] === 'verify-inspection') fail('inspection verification requires a fresh Router authorization to recheck current inputs'); if (JSON.stringify(receipt.inputFileHashes || {}) !== JSON.stringify(currentInputHashes)) fail('authorized operation input files changed; obtain a new Router authorization before retrying'); process.stdout.write(receipt.stdout || ''); process.stderr.write(receipt.stderr || ''); process.exit(0); }
  fail(`operation receipt is ${receipt.status}; obtain a new Router authorization before retrying`);
}
const verification = spawnSync(process.execPath, [router, 'verify-authorization', projectRoot, runId, sessionId, authorizationRef, action], { encoding: 'utf8', timeout: 30_000, killSignal: 'SIGTERM' });
if (verification.status !== 0) fail((verification.stderr || verification.stdout).trim());
let verificationResult;
try { verificationResult = JSON.parse(verification.stdout); }
catch { fail('Router authorization verification returned invalid JSON'); }
const stateHash = verificationResult?.authorizationToken?.stateHash;
if (!stateHash) fail('Router authorization verification did not return its bound state hash');
const claimBudgetInputs = agentClaimBudgetInputs();
const revisionRetryInputs = revisionRecoveryRetryInputs();
let requiredVisualSkill;
let replayingVisualClaim = false;
if (action === 'plan_visual' && script === 'agent-runtime.mjs' && scriptArgs[0] === 'claim' && scriptArgs[3] === 'visual') {
  try { replayingVisualClaim = agentRuntimeStatus(runDirectory, scriptArgs[2]).jobs[0]?.status === 'running'; } catch {}
}
if (!replayingVisualClaim && action === 'plan_visual' && ((script === 'role-advisory.mjs' && ['select', 'record'].includes(scriptArgs[0]) && scriptArgs[2] === 'visual') || (script === 'agent-runtime.mjs' && scriptArgs[0] === 'claim' && scriptArgs[3] === 'visual'))) {
  try { const skill = resolveTasteSkill(); requiredVisualSkill = { status: 'available', path: skill.path, sha256: skill.sha256 }; }
  catch { requiredVisualSkill = { status: 'unavailable' }; }
}
let optionalSkillInput, optionalSkillContext, optionalSkillRecovery;
if (script === 'agent-runtime.mjs' && scriptArgs[0] === 'skill') {
  try {
    const job = agentRuntimeStatus(runDirectory, scriptArgs[2]).jobs[0];
    if (job && job.stage === scriptArgs[3]) optionalSkillContext = { jobId: job.jobId, stage: job.stage, attempt: job.attempt, name: scriptArgs[5], expectedSha256: scriptArgs[6] };
    if (optionalSkillContext) optionalSkillRecovery = recoveredOptionalSkillReceipts(runDirectory, optionalSkillContext);
    const skill = job && job.stage === scriptArgs[3] ? availableAgentSkills(job.stage, job.payload?.roleId).find(item => item.name === scriptArgs[5]) : null;
    optionalSkillInput = skill ? { status: 'available', name: skill.name, path: skill.path, sha256: skill.sha256 } : { status: 'unavailable' };
    if (skill?.name === 'ui-ux-pro-max-catalog' && /^sha256:[a-f0-9]{64}$/.test(scriptArgs[6] || '') && scriptArgs[6] !== skill.sha256) {
      try { const source = verifyDesignCatalog(); optionalSkillInput.catalogSource = { status: 'available', manifestSha256: source.manifestSha256 }; }
      catch { optionalSkillInput.catalogSource = { status: 'unavailable' }; }
    }
  } catch { optionalSkillInput = { status: 'unavailable' }; }
}
let inspectionBoundary;
if (script === 'existing-code-reference.mjs' && ['inspect-imports', 'inspect-legacy-snapshot'].includes(scriptArgs[0])) {
  inspectionBoundary = inspectionBoundaryState(runDirectory);
}
let prebaselineInspection;
if ((script === 'role-advisory.mjs' && scriptArgs[2] === 'prebaseline') || (script === 'agent-runtime.mjs' && ['prebaseline', 'prebaseline-independent'].includes(scriptArgs[3])) || script === 'prebaseline-independent-review.mjs' || (script === 'existing-code-reference.mjs' && (['inspect-imports', 'inspect-legacy-snapshot'].includes(scriptArgs[0]) || (scriptArgs[0] === 'capture' && verificationResult.executionDirective?.currentStep?.id === 'prebaseline-reviewed-capture')))) {
  try { const state = readRunState(runDirectory); prebaselineInspection = currentImportInspection(runDirectory, projectRoot, state.artifacts?.unresolvedImportInspection); }
  catch (error) { prebaselineInspection = { status: 'stale-or-unverified', reason: error.message }; }
}
let existingRuntimeWatch;
if (action === 'collect_existing_baseline' && (['browser-capture.mjs', 'baseline-collector.mjs', 'existing-runtime-observe.mjs', 'runtime-drift-review.mjs'].includes(script) || (script === 'agent-runtime.mjs' && scriptArgs[3] === 'runtime-drift-review'))) {
  try {
    const state = readRunState(runDirectory), referencePath = fs.realpathSync(path.resolve(runDirectory, state.artifacts.codeReference));
    if (!referencePath.startsWith(`${fs.realpathSync(runDirectory)}${path.sep}`)) throw new Error('reference outside Run');
    const reference = JSON.parse(fs.readFileSync(referencePath, 'utf8'));
    existingRuntimeWatch = declaredRuntimeWatch(projectRoot, reference);
  }
  catch { existingRuntimeWatch = { protocol: '1.0', status: 'unverified', reason: 'runtime-watch-input-unavailable' }; }
}
const runtimeWatchHash = existingRuntimeWatch === undefined ? undefined : `sha256:${crypto.createHash('sha256').update(JSON.stringify(existingRuntimeWatch)).digest('hex')}`;
let runtimeObservationListener;
if (script === 'existing-runtime-observe.mjs') {
  runtimeObservationListener = { status: 'unverified' };
  try {
    const root = fs.realpathSync(runDirectory), localJson = ref => {
      if (typeof ref !== 'string' || path.isAbsolute(ref)) throw new Error('invalid Run-local evidence');
      const file = fs.realpathSync(path.resolve(root, ref));
      if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('evidence outside Run');
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    };
    const state = readRunState(runDirectory), baseline = localJson(state.artifacts.existingBaseline);
    const capture = localJson(baseline.displayEvidence.path);
    const url = new URL(capture.evidence[0].url);
    if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && url.port) {
      const listener = observeLocalListener(Number(url.port), projectRoot);
      if (listener) runtimeObservationListener = { status: 'process-observed', ...listener };
    }
  } catch { /* Listener identity is optional evidence, never an ownership claim. */ }
}
let independentRoleId;
if (script === 'prebaseline-independent-review.mjs' && scriptArgs[0] === 'record') { try { independentRoleId = JSON.parse(fs.readFileSync(path.resolve(scriptArgs[3]), 'utf8')).roleId; } catch {} }
if (script === 'agent-runtime.mjs' && scriptArgs[3] === 'prebaseline-independent') { try { independentRoleId = agentRuntimeStatus(runDirectory, scriptArgs[2]).jobs[0]?.agentId; } catch {} }
const prebaselineContext = prebaselineInspection === undefined ? null : { stage: 'prebaseline', command: scriptArgs[0], inspection: prebaselineInspection.inspection || null, inspectionStatus: prebaselineInspection.status, inspectionReason: prebaselineInspection.reason || null, selectionSha256: currentRunInputHashes['advisories/prebaseline/selection.json'] || 'absent', ...(inspectionBoundary === undefined ? {} : { inspectionBoundary }), ...(script === 'existing-code-reference.mjs' && scriptArgs[0] === 'capture' ? { reviewInputsSha256: verificationResult.executionDirective?.currentStep?.independentReviewInputs?.sha256 || null } : {}), ...((script === 'prebaseline-independent-review.mjs' || (script === 'agent-runtime.mjs' && scriptArgs[3] === 'prebaseline-independent')) ? { independent: true, ...(typeof independentRoleId === 'string' ? { independentRoleId } : {}) } : {}) };
const inventoryRecoveryInputs = action === 'recover' && script === 'apex-recover.mjs' ? inventoryPublicationRecoveryInputs(runDirectory) : undefined;
const referenceRecoveryInputs = action === 'recover' && script === 'apex-recover.mjs' ? referencePublicationInputs(runDirectory) : undefined;
const stitchRecoveryInputs = action === 'recover' && script === 'apex-recover.mjs' ? stitchJobPublicationInputs(runDirectory) : undefined;
let inventoryRecoveryContext;
if (inventoryRecoveryInputs?.status === 'pending' || referenceRecoveryInputs?.status === 'pending' || stitchRecoveryInputs?.status === 'pending') {
  const contextHash = digest({ inventoryRecoveryInputs, referenceRecoveryInputs, stitchRecoveryInputs });
  const history = fs.readdirSync(operationDirectory).filter(name => name.endsWith('.json'));
  if (history.length > 10000) fail('inventory recovery history exceeds the bounded inspection limit');
  const interruptedAttempts = history.reduce((count, name) => {
    try { const receipt = JSON.parse(fs.readFileSync(path.join(operationDirectory, name), 'utf8')); return count + (receipt.action === 'recover' && receipt.script === 'apex-recover.mjs' && receipt.inventoryRecoveryContext?.contextHash === contextHash && ((receipt.status === 'failed' && receipt.signal === 'SIGKILL' && !receipt.timedOut && receipt.ledgerIntegrity !== 'unverified') || (receipt.status === 'interrupted' && receipt.recovery?.kind === 'local-gateway-exited')) ? 1 : 0); } catch { return count; }
  }, 0);
  if (interruptedAttempts >= 3) fail('publication recovery has already been interrupted three times for the same evidence; inspect the original receipts before another attempt');
  inventoryRecoveryContext = { contextHash, interruptedAttempt: Math.min(interruptedAttempts, 2) };
}
let runtimeReviewCrashContext;
if (script === 'runtime-drift-review.mjs' && ['select', 'record'].includes(scriptArgs[0])) {
  const binding = path.resolve(runDirectory, scriptArgs[2] || '');
  let bindingHash = 'unavailable';
  try { const root = fs.realpathSync(runDirectory), real = fs.realpathSync(binding); if (real.startsWith(`${root}${path.sep}`) && fs.statSync(real).isFile()) bindingHash = fileHash(real); } catch {}
  const dependencies = ['runtime-drift-review.mjs', 'runtime-drift-review-context.mjs', 'run-ledger.mjs', 'verification-policy.mjs'].map(name => fileHash(path.join(apexRoot, 'scripts', name)));
  const contextHash = digest({ fingerprint, bindingHash, existingRuntimeWatch, dependencies });
  const history = fs.readdirSync(operationDirectory).filter(name => name.endsWith('.json'));
  if (history.length > 10000) fail('runtime review history exceeds the bounded inspection limit');
  const interruptedAttempts = history.reduce((count, name) => {
    try { const receipt = JSON.parse(fs.readFileSync(path.join(operationDirectory, name), 'utf8')); return count + (receipt.script === 'runtime-drift-review.mjs' && receipt.runtimeReviewCrashContext?.contextHash === contextHash && receipt.status === 'failed' && receipt.signal === 'SIGKILL' && !receipt.timedOut && receipt.ledgerIntegrity !== 'unverified' ? 1 : 0); } catch { return count; }
  }, 0);
  if (interruptedAttempts >= 3) fail('runtime review was interrupted three times for the same evidence; inspect the original operation before retrying');
  runtimeReviewCrashContext = { contextHash, interruptedAttempt: interruptedAttempts, runtimeWatch: existingRuntimeWatch, dependencies };
}
let roleRegistryInput;
function roleRegistryFingerprint() {
  try { return fileHash(path.join(apexRoot, 'registry', 'agency-role-registry.json')); }
  catch (error) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ESTALE', 'EISDIR'].includes(error.code)) return 'unavailable';
    throw error;
  }
}
if (script === 'role-advisory.mjs' && scriptArgs[0] === 'select') {
  roleRegistryInput = roleRegistryFingerprint();
}
const inputDigest = digest({ argumentFiles: currentInputHashes, runInputs: currentRunInputHashes, roleEvidence: roleEvidenceInputs(), ...(roleRegistryInput === undefined ? {} : { roleRegistryInput }), ...(claimBudgetInputs === undefined ? {} : { agentClaimBudget: claimBudgetInputs }), ...(revisionRetryInputs === undefined ? {} : { revisionRecoveryRetry: revisionRetryInputs }), ...(requiredVisualSkill === undefined ? {} : { requiredVisualSkill }), ...(optionalSkillInput === undefined ? {} : { optionalSkillInput }), ...(optionalSkillRecovery === undefined ? {} : { optionalSkillRecovery }), ...(inspectionBoundary === undefined ? {} : { inspectionBoundary }), ...(prebaselineInspection === undefined ? {} : { prebaselineInspection }), ...(existingRuntimeWatch === undefined ? {} : { existingRuntimeWatch }), ...(runtimeObservationListener === undefined ? {} : { runtimeObservationListener }), ...(inventoryRecoveryInputs === undefined ? {} : { inventoryRecoveryInputs }), ...(referenceRecoveryInputs === undefined ? {} : { referenceRecoveryInputs }), ...(inventoryRecoveryContext === undefined ? {} : { inventoryRecoveryContext }) });
// An authorization is deliberately single-use, but a fresh authorization is
// not evidence that the failed action now has different inputs.  Without this
// operation key, hosts can create an infinite retry loop by asking Router for
// another token after the same deterministic failure.
const operationKey = digest({ runId, action, script, fingerprint, stateHash, inputDigest });
const priorFailure = failedOperationWithSameKey(operationKey);
if (priorFailure) {
  const prior = JSON.parse(fs.readFileSync(path.join(runDirectory, priorFailure), 'utf8'));
  const releasedRuntimeLock = script === 'visual-sandbox-runtime.mjs' && scriptArgs[0] === 'start' && prior.status === 'failed' && /another runtime start is active or its lock is unavailable/.test(prior.stderr || '') && runtimeStartLockAvailable(runDirectory);
  const recoveredRuntime = script === 'visual-sandbox-runtime.mjs' && scriptArgs[0] === 'start' && prior.status === 'failed' && /existing run-local Demo process is running but its URL is unavailable/.test(prior.stderr || '') && recoveredRuntimeReady(runDirectory, runId);
  const changedImport = script === 'existing-code-reference.mjs' && scriptArgs[0] === 'capture' && unresolvedRetryAllowed(operationKey);
  if (!releasedRuntimeLock && !recoveredRuntime && !changedImport) fail(`an identical controlled operation already failed or was interrupted (${priorFailure}); inspect its outcome and change the observed cause, state, or input before requesting another retry`);
}
const startedAt = new Date().toISOString();
// The same short lock fences Run revision and gateway admission. Long-running
// work starts only after its durable running receipt is visible.
withBaselineApprovalLock(runDirectory, () => {
  const stateFile = path.join(runDirectory, 'state.json');
  if (crypto.createHash('sha256').update(fs.readFileSync(stateFile)).digest('hex') !== stateHash) fail('Run state changed after authorization; request a fresh Router authorization');
  if (!Number.isFinite(Date.parse(verificationResult.authorizationToken.expiresAt)) || Date.parse(verificationResult.authorizationToken.expiresAt) <= Date.now()) fail('Router authorization expired before operation admission');
  if (action !== 'recover' && pendingRevisionTransactions(runDirectory).length) fail('Run revision is in progress; recover or wait before starting another operation');
  if (action !== 'recover') {
    const operations = inspectRunningOperations(runDirectory);
    if (operations.interrupted.length) fail('an interrupted operation requires recovery before admitting another operation');
    if (operations.deferred.some(item => !['gateway-live', 'subprocess-group-live'].includes(item.reason))) fail('an operation owner is unverified; investigate before admitting another operation');
  }
  if (JSON.stringify(checkedInputHashes(inputFileHashes, 'operation input files')) !== JSON.stringify(currentInputHashes)) fail('operation input files changed before admission; request a fresh Router authorization');
  if (JSON.stringify(checkedInputHashes(runInputHashes, 'run input files')) !== JSON.stringify(currentRunInputHashes)) fail('run input files changed before admission; request a fresh Router authorization');
  if (roleRegistryInput !== undefined && roleRegistryFingerprint() !== roleRegistryInput) fail('role registry input files changed before admission; request a fresh Router authorization');
  publishOperationReceipt(receiptFile, { schemaVersion: '3.1', authorizationRef, action, script, fingerprint, operationKey, stateHash, inputDigest, inputFileHashes: currentInputHashes, runInputHashes: currentRunInputHashes, ...(optionalSkillContext ? { optionalSkillContext } : {}), ...(prebaselineContext ? { prebaselineContext } : {}), ...(inventoryRecoveryContext ? { inventoryRecoveryContext } : {}), ...(runtimeReviewCrashContext ? { runtimeReviewCrashContext } : {}), status: 'running', startedAt, owner: { pid: process.pid, host: os.hostname() } }, { create: true });
});
let localProcessIdentity = null;
let inspectionScopeHash;
if (script === 'existing-code-reference.mjs' && ['inspect-imports', 'inspect-legacy-snapshot'].includes(scriptArgs[0])) {
  try { inspectionScopeHash = currentInputHashes[path.relative(fs.realpathSync(runDirectory), fs.realpathSync(path.resolve(scriptArgs[3])))] || ''; } catch { inspectionScopeHash = ''; }
}
const execution = await runControlledSubprocess(process.execPath, [target, ...scriptArgs], {
  timeoutMs: executionTimeoutMs, runDir: runDirectory, startGate: true,
  onSpawn: localProcess => {
    localProcessIdentity = localProcess;
    const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
    if (receipt.status !== 'running' || receipt.authorizationRef !== authorizationRef) throw new Error('running operation receipt changed');
    const temporary = `${receiptFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify({ ...receipt, localProcess }, null, 2)}\n`);
    fs.renameSync(temporary, receiptFile);
  },
  env: { ...process.env, APEX_ROUTER_PROJECT_ROOT: projectRoot, APEX_ROUTER_RUN_ID: runId, APEX_ROUTER_SESSION_ID: sessionId, APEX_ROUTER_AUTHORIZATION_REF: authorizationRef, APEX_ROUTER_ACTION: action, APEX_ROUTER_OPERATION_RECEIPT: path.relative(runDirectory, receiptFile), ...(inspectionScopeHash === undefined ? {} : { APEX_ROUTER_INSPECTION_SCOPE_SHA256: inspectionScopeHash, APEX_ROUTER_INSPECTION_REVISION_STATE: currentRunInputHashes['prompt-revisions.ndjson'] || 'absent' }), ...(runtimeWatchHash === undefined ? {} : { APEX_ROUTER_EXISTING_RUNTIME_WATCH_SHA256: runtimeWatchHash }) }
});
const finishedAt = new Date().toISOString();
if (execution.error?.code === 'APEX_MONITOR_UNAVAILABLE') {
  // Do not call readRunState here: its legacy migration can create a new
  // ledger from the projection when the original ledger is unavailable.
  // The local receipt remains recoverable, but neither cancellation nor any
  // external side effect can be inferred from the missing ledger.
  const receipt = { schemaVersion: '3.2', authorizationRef, action, script, fingerprint, operationKey, stateHash, inputDigest, inputFileHashes: currentInputHashes, runInputHashes: currentRunInputHashes, ...(optionalSkillContext ? { optionalSkillContext } : {}), ...(prebaselineContext ? { prebaselineContext } : {}), ...(inventoryRecoveryContext ? { inventoryRecoveryContext } : {}), ...(runtimeReviewCrashContext ? { runtimeReviewCrashContext } : {}), outputFileHashes: {}, outputFileFingerprints: {}, status: 'failed', startedAt, finishedAt, durationMs: Date.parse(finishedAt) - Date.parse(startedAt), timeoutMs: executionTimeoutMs, timedOut: false, exitCode: 1, stdout: execution.stdout || '', stderr: `APEX_MONITOR_UNAVAILABLE: ${execution.error.message}\nRun ledger integrity and external side effects remain unverified; inspect the original ledger before retrying.\n`, ledgerIntegrity: 'unverified', externalSideEffects: 'unverified' };
  const temporary = `${receiptFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(receipt, null, 2)}\n`);
  fs.renameSync(temporary, receiptFile);
  const incidentFile = path.join(runDirectory, 'ledger-integrity-incident.json');
  const incidentTemp = `${incidentFile}.${process.pid}.tmp`;
  fs.writeFileSync(incidentTemp, `${JSON.stringify({ schemaVersion: '1.0', kind: 'cancellation-monitor-unavailable', status: 'requires-ledger-investigation', authorizationRef, stateHash, observedAt: finishedAt, externalSideEffects: 'unverified' }, null, 2)}\n`);
  fs.renameSync(incidentTemp, incidentFile);
  try { updateOperationIndex(receiptFile, receipt); } catch (error) { process.stderr.write(`operation index unavailable: ${error.message}\n`); }
  process.stdout.write(receipt.stdout); process.stderr.write(receipt.stderr);
  process.exit(1);
}
if (recordLateCancelledOperation(runDirectory, { authorizationRef, action, script, startedAt, finishedAt, exitCode: execution.status, signal: execution.signal, interruptionRequested: execution.cancelled, timedOut: execution.error?.code === 'ETIMEDOUT' })) {
  fail('the operation finished after cancellation; its result is not accepted and external side effects require verification');
}
// Most legacy scripts still project their final state directly to state.json.
// They are never allowed to run outside this gateway, so immediately import
// that projection into the durable ledger before declaring the operation
// successful. This closes the migration window without turning every legacy
// script into a different execution path in one risky release.
let stateReconciliationError = null;
try { readRunState(runDirectory); } catch (error) { stateReconciliationError = `run-state reconciliation failed: ${error.message}`; }
const productionAfter = action === 'generate_visual' ? productionSnapshot() : null;
const productionChangedFiles = productionBefore && productionAfter ? productionChanges(productionBefore, productionAfter) : [];
const productionBoundaryError = productionChangedFiles.length ? `generate_visual modified formal project files outside .apex: ${productionChangedFiles.map(item => item.path).join(', ')}; Demo generation is restricted to the current run visual-sandbox` : null;
const timedOut = execution.error?.code === 'ETIMEDOUT';
const executionError = execution.error ? `${execution.error.code || 'spawn-error'}: ${execution.error.message}${execution.error.code === 'APEX_SUBPROCESS_IDENTITY_UNAVAILABLE' ? '; external side effects remain unverified' : ''}` : '';
const succeeded = execution.status === 0 && !execution.error && !productionBoundaryError && !stateReconciliationError;
// Failed operations may still emit useful evidence; hashes identify it without marking it as a successful artifact.
const outputHashes = outputFileHashes(execution.stdout);
const outputFingerprints = Object.fromEntries(Object.keys(outputHashes).map(relative => [relative, fileFingerprint(path.join(runDirectory, relative))]));
if (succeeded) {
  try {
    const parentArtifactIds = Object.entries(currentInputHashes).map(([reference, sha256]) => `input:${sha256}:${reference}`);
    for (const [reference, sha256] of Object.entries(currentInputHashes)) recordArtifact(runDirectory, { artifactId: `input:${sha256}:${reference}`, reference, sha256, status: 'input', metadata: { action, authorizationRef, operationKey } });
    for (const [reference, sha256] of Object.entries(outputHashes)) {
      recordArtifact(runDirectory, { artifactId: `${authorizationRef}:${reference}`, reference, sha256, metadata: { action, script, authorizationRef, operationKey }, parentArtifactIds });
    }
  } catch (error) {
    if (recordLateCancelledOperation(runDirectory, { authorizationRef, action, script, startedAt, finishedAt, exitCode: execution.status, stage: 'artifact-registration' })) fail('the operation was cancelled before its result could be registered; external side effects require verification');
    throw error;
  }
}
if (recordLateCancelledOperation(runDirectory, { authorizationRef, action, script, startedAt, finishedAt, exitCode: execution.status, stage: 'receipt-write' })) fail('the operation was cancelled before its receipt could be committed; external side effects require verification');
const pendingRevision = action === 'recover' && script === 'apex-recover.mjs' ? pendingRevisionTransactions(runDirectory)[0] || null : null;
const receipt = { schemaVersion: '3.2', authorizationRef, action, script, fingerprint, operationKey, stateHash, inputDigest, inputFileHashes: currentInputHashes, runInputHashes: currentRunInputHashes, ...(optionalSkillContext ? { optionalSkillContext } : {}), ...(prebaselineContext ? { prebaselineContext } : {}), ...(inventoryRecoveryContext ? { inventoryRecoveryContext } : {}), ...(runtimeReviewCrashContext ? { runtimeReviewCrashContext } : {}), outputFileHashes: outputHashes, outputFileFingerprints: outputFingerprints, productionBoundary: action === 'generate_visual' ? { allowedRoot: path.join(runDirectory, 'visual-sandbox'), snapshotMode: productionBefore?.mode || null, protectedFiles: Object.keys(productionBefore?.files || {}), changedFiles: productionChangedFiles, formalProjectUnchanged: !productionBoundaryError } : null, status: succeeded ? 'succeeded' : 'failed', startedAt, finishedAt, durationMs: Date.parse(finishedAt) - Date.parse(startedAt), timeoutMs: executionTimeoutMs, timedOut, signal: execution.signal || null, owner: { pid: process.pid, host: os.hostname() }, localProcess: localProcessIdentity, revisionTransactionId: pendingRevision?.transactionId || null, revisionReplayClaimId: pendingRevision?.replayClaimId || null, exitCode: succeeded ? 0 : (execution.status || 1), stdout: execution.stdout || '', stderr: `${execution.stderr || ''}${executionError ? `${executionError}\n` : ''}${stateReconciliationError ? `${stateReconciliationError}\n` : ''}${timedOut ? `operation exceeded controlled timeout (${executionTimeoutMs}ms)\n` : ''}${productionBoundaryError ? `${productionBoundaryError}\n` : ''}` };
publishOperationReceipt(receiptFile, receipt);
updateOperationIndex(receiptFile, receipt);
if (succeeded) try { completeInventoryPublication(runDirectory, receipt); } catch (error) { process.stderr.write(`inventory publication finalization requires recovery: ${error.message}\n`); process.exitCode = 1; }
if (succeeded) try { completeReferencePublication(runDirectory, receipt); } catch (error) { process.stderr.write(`reference publication finalization requires recovery: ${error.message}\n`); process.exitCode = 1; }
if (succeeded) try { completeStitchJobPublication(runDirectory, receipt); } catch (error) { process.stderr.write(`Stitch job publication finalization requires recovery: ${error.message}\n`); process.exitCode = 1; }
process.stdout.write(receipt.stdout); process.stderr.write(receipt.stderr);
if (!succeeded) process.exit(receipt.exitCode || 1);
