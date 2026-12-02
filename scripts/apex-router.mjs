#!/usr/bin/env node
import { implementationRegistrationCurrent } from './implementation-registration.mjs';
import { continuationProgress } from './continuation-progress.mjs';
import { validBoundMainViewport } from './viewport-main-evidence.mjs';
import { responsiveEvidenceFailures } from './responsive-evidence.mjs';
import { observeLocalListener } from './local-listener-observation.mjs';
import { prebaselineDependencyState } from './prebaseline-build-dependency-state.mjs';
import { prebaselineSourceCoverage } from './prebaseline-runtime-probe.mjs';
import { prebaselineIndependentReviewBatchContext, validatePrebaselineIndependentReview } from './prebaseline-independent-review-context.mjs';
import { assertRecordedCodeReference, validateReviewedImportExceptions } from './reviewed-import-exceptions.mjs';
import { existingRoleContext } from './existing-role-context.mjs';
import { legacyExistingInspection, legacyExistingSnapshotInputs } from './legacy-existing-inspection.mjs';
import { declaredRuntimeWatch, declaredRuntimeWatchCurrent, declaredRuntimeSnapshotValid } from './existing-runtime-watch.mjs';
import { compareExistingRuntimeCaptures } from './existing-runtime-comparison.mjs';
import { RUNTIME_REVIEW_STAGE, runtimeDriftReviewContext, validateRuntimeDriftReview } from './runtime-drift-review-context.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { inventoryPublicationRecoveryInputs } from './inventory-publication-recovery.mjs';
import { referencePublicationState } from './reference-publication-recovery.mjs';
import { stitchJobPublicationInputs } from './stitch-job-publication.mjs';
import { archivedMissingReferences } from './recovery-archive.mjs';
import { inspectRunningOperations } from './operation-recovery.mjs';
import { recoveredOptionalSkillReceipt, recoveredOptionalSkillReceipts } from './optional-skill-recovery.mjs';
import { controlledOutput, ledgerBoundOutput, declaredVerificationCommand } from './verification-policy.mjs';
import { qualityVerificationPending } from './quality-workflow.mjs';
import { industryReviewFailures } from './industry-review-progress.mjs';
import { gate1RoleSummaryCurrent, visualRoleSummaryCurrent, approvedRoleSummariesCurrent, roleInputReference, visualProductInputsCurrent } from './role-summary-binding.mjs';
import { canonicalApexRoot, globalBridge } from './apex-paths.mjs';
/**
 * Code-level admission point for Codex sessions. Existing gates and skills are
 * preserved; this router creates project-local runs and returns an action
 * allow-list scoped to one project, run, and session.
 */
import crypto from 'node:crypto';
import os from 'node:os';
import { demoPresentation, verifyChatPresentation } from './chat-demo.mjs';
import { observedControlCoverageStatus, validateInteractionContract, verifyDemoInteractions } from './interactive-demo.mjs';
import { validateLegacyDemoRecapture } from './legacy-demo-recapture.mjs';
import { acquireRuntimeStartLock, runtimeStartLockAvailable } from './runtime-start-lock.mjs';
import { readRuntimeLaunchIntent, findRuntimeLaunchProcess, recoveredRuntimeReady } from './runtime-launch-intent.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertAffectedOnlyPresentation, protectedFileChecks } from './scope-boundary.mjs';
import { bindStitchScreen, resolveStitchScreenReference } from './stitch-screen-binding.mjs';
import { evidenceFor, pass } from './structure-evidence.mjs';
import { stitchScreenProgress } from './stitch-screen-progress.mjs';
import { formalRouteCoverage } from './formal-route-coverage.mjs';
import { formalStitchProgress } from './formal-stitch-progress.mjs';
import { formalDirectProgress } from './formal-direct-progress.mjs';
import { implementationSealCurrent } from './implementation-seal.mjs';
import { stitchMachineSealCurrent, stitchMachineSealRequired } from './stitch-machine-seal.mjs';
import { assertDesignContractCurrent } from './design-contract-evidence.mjs';
import { formalReviewArtifacts, hasFormalObservation, requiredFormalTasks, validateProductTaskReview } from './formal-interaction-evidence.mjs';
import { validateDeliveryRoleReview } from './delivery-role-review.mjs';
import { validateRequirementReview } from './requirement-review.mjs';
import { visualRevisionBindingCurrent } from './visual-revision-binding.mjs';
import { newlyAvailableResources, newlyAvailableConfigs, newlyPreferredImports, assertResourceCoverage } from './existing-resource-freshness.mjs';
import { unresolvedCauseChanged, unresolvedFailureSummary, currentImportInspection } from './existing-import-inspection.mjs';
import { PREBASELINE_REVIEWER_ID, inspectionBoundaryState, prebaselineReviewContext, prebaselineReviewBatchPlan, validatePrebaselineImportReviews, validatePrebaselineReviewCoverage, summarizePrebaselineReviews, prebaselineObservationBinding, prebaselineIndependentReviewInputs } from './prebaseline-import-review.mjs';
import { assessResourceVerification } from './existing-resource-runtime.mjs';
import { assertWorkflowNode } from './workflow-node-registry.mjs';
import { preserveRoleManifest } from './role-manifest-archive.mjs';
import { loadTasteSkill, resolveTasteSkill, availableAgentSkills } from './required-visual-skill.mjs';
import { agentRuntimeStatus, publicAgentRuntimeStatus, appendLedgerEvent, beginRevisionTransaction, commitRunState, externalSubmissionIntents, fenceRunCancellation, finalizeCommittedRevision, initializeLedger, invalidationEvents, pendingRevisionTransactions, readRunState, reconcileRun, recordArtifact, revisionInvalidationEvents, archiveArtifacts, supersedeQueuedAgentJobs } from './run-ledger.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bridgeSource = path.join(apexRoot, 'runtime', 'host-bridges', 'codex-skill', 'SKILL.md');
const bridgeSync = path.join(apexRoot, 'scripts', 'sync-codex-bridge.mjs');
const validator = path.join(apexRoot, 'scripts', 'apex-validate.mjs');
const DEFAULT_LEASE_MS = 15 * 60 * 1000;
const usesCombinedPlan = state => state.roleChain?.confirmationModel === 'two-confirmations';
const stitchSealStale = (state, runDir) => Boolean(runDir && state.locks?.stitchApproved && state.locks?.stitchCurrent && stitchMachineSealRequired(state) && !stitchMachineSealCurrent(runDir, state));
const confirmationEpoch = (state, gate) => Number(state.confirmationEpochs?.[gate] || 0);
function invalidateConfirmationEpochs(state, gates) {
  state.confirmationEpochs = { ...(state.confirmationEpochs || {}) };
  for (const gate of gates) state.confirmationEpochs[gate] = confirmationEpoch(state, gate) + 1;
}
function fail(message) { console.error(`APEX router failed: ${message}`); process.exit(1); }
function json(value) { console.log(JSON.stringify(value, null, 2)); }
function now() { return new Date().toISOString(); }
const stateReadVersions = new WeakMap();
function rememberState(file, value) {
  if (path.basename(file) === 'state.json' && value && typeof value === 'object') stateReadVersions.set(value, { directory: path.resolve(path.dirname(file)), hash: sha256Text(JSON.stringify(value)) });
  return value;
}
function read(file) { return rememberState(file, JSON.parse(fs.readFileSync(file, 'utf8'))); }
function write(file, value) {
  // state.json remains a compatibility projection, while the durable ledger is
  // committed first.  This lets a later Router invocation repair a torn or
  // stale projection instead of guessing a flow transition from chat history.
  if (path.basename(file) === 'state.json') {
    const runDirectory = path.dirname(file);
    const observed = stateReadVersions.get(value);
    if (observed && observed.directory !== path.resolve(runDirectory)) throw new Error('state snapshot belongs to a different Run');
    const committed = commitRunState(runDirectory, value, { reason: 'router-state-write', expectedStateHash: observed?.hash || null });
    stateReadVersions.set(value, { directory: path.resolve(runDirectory), hash: committed.stateHash });
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temporary, file);
}
function writeText(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); }
function sha(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function sha256Text(value) { return `sha256:${sha(value)}`; }
function hashFile(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function sha256File(file) { return `sha256:${hashFile(file)}`; }
function fileFingerprint(file) { const stat = fs.statSync(file); return { dev: String(stat.dev), ino: String(stat.ino), size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs }; }
function sameFingerprint(expected, file) { if (!expected || !file || !fs.existsSync(file)) return false; const actual = fileFingerprint(file); return Object.entries(expected).every(([key, value]) => actual[key] === value); }
function operationReceipt(file) {
  try { const receipt = read(file); if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) throw new Error('invalid receipt'); return receipt; }
  catch { return { status: 'unreadable' }; }
}
function operationRecords(dir) {
  const operations = path.join(dir, 'operations'); const indexFile = path.join(dir, 'operations-index.json');
  if (fs.existsSync(indexFile)) {
    try {
      const indexed = Object.entries(read(indexFile).receipts || {}).map(([relative, receipt]) => ({ path: path.join(dir, relative), receipt }));
      // The index is a performance cache, never the sole source of truth for
      // a security decision. A crash between receipt write and index update
      // must fall back to the append-only operation receipts, not fabricate a
      // missing-output blocker.
      const known = new Map(indexed.map((item, index) => [item.path, index]));
      const operations = path.join(dir, 'operations');
      if (fs.existsSync(operations)) for (const name of fs.readdirSync(operations)) {
        const file = path.join(operations, name);
        if (!name.endsWith('.json')) continue;
        // The receipt file is the durable operation record. The index omits
        // diagnostic fields in some host versions, so it may accelerate a
        // lookup but must never replace stderr, exit code, or failure type.
        const durable = { path: file, receipt: operationReceipt(file) };
        if (known.has(file)) indexed[known.get(file)] = durable;
        else { known.set(file, indexed.length); indexed.push(durable); }
      }
      return indexed;
    } catch {}
  }
  if (!fs.existsSync(operations)) return [];
  return fs.readdirSync(operations).filter(name => name.endsWith('.json')).map(name => ({ path: path.join(operations, name), receipt: operationReceipt(path.join(operations, name)) }));
}
function pendingOperationSummary(operations) {
  const limit = 20;
  return {
    deferred: operations.deferred.slice(0, limit).map(item => ({ reference: item.reference, reason: item.reason })),
    deferredCount: operations.deferred.length,
    interrupted: operations.interrupted.slice(0, limit).map(item => ({ reference: item.reference })),
    interruptedCount: operations.interrupted.length,
    truncated: operations.deferred.length > limit || operations.interrupted.length > limit
  };
}
function outputReceiptFor(dir, artifact, strict = true) { return receiptFor(dir, artifact, 'verify', strict); }
function actionOutputReceiptFor(dir, artifact, action, strict = false) { return receiptFor(dir, artifact, action, strict); }
function receiptFor(dir, artifact, action, strict) {
  const relative = path.relative(dir, artifact); const expected = strict ? sha256File(artifact) : null;
  const matches = operationRecords(dir).filter(item => {
    if (item.receipt.status !== 'succeeded' || item.receipt.action !== action) return false;
    if (strict) return item.receipt.outputFileHashes?.[relative] === expected;
    // Old runs have receipts but no index fingerprints. Preserve compatibility
    // by doing the slower authoritative comparison only for those old records.
    return item.receipt.outputFileFingerprints?.[relative] ? sameFingerprint(item.receipt.outputFileFingerprints[relative], artifact) : item.receipt.outputFileHashes?.[relative] === sha256File(artifact);
  });
  return matches.length ? matches.sort((a, b) => String(b.receipt.finishedAt || '').localeCompare(String(a.receipt.finishedAt || '')))[0] : null;
}
function failureCategory(receipt) {
  const evidence = `${receipt.stderr || ''}\n${receipt.stdout || ''}`;
  if (receipt.script === 'runtime-drift-review.mjs' && receipt.signal === 'SIGKILL' && !receipt.timedOut && receipt.ledgerIntegrity !== 'unverified') return 'runtime-review-interrupted';
  if (['runtime-drift-review.mjs', 'agent-runtime.mjs'].includes(receipt.script) && /runtime (?:observation|screen evidence|source snapshot|comparison|review).* (?:stale|changed|invalid|no longer matches)/i.test(evidence)) return 'runtime-review-stale';
  if (receipt.script === 'existing-code-reference.mjs' && /^APEX_UNRESOLVED_LOCAL_IMPORTS:/m.test(evidence)) return 'unresolved-local-import';
  if (/project code changed after complete reference capture|scoped source changed after code reference capture/i.test(evidence)) return 'source-drift';
  if (/generate_visual modified formal project files outside \.apex/i.test(evidence)) {
    // Receipts written before the formal-source boundary fix contained only a
    // boolean and compared the entire project directory.  They can be proved
    // obsolete because they cannot identify a changed protected file.  A new
    // receipt always carries the exact protected snapshot and changedFiles;
    // only that new evidence may block a Demo retry.
    if (!Array.isArray(receipt.productionBoundary?.changedFiles)) return 'obsolete-boundary-snapshot';
    return 'production-boundary';
  }
  if (/(?:stage|run)-token-budget-exhausted/i.test(evidence)) return 'token-budget-exhausted';
  if (/another runtime start is active or its lock is unavailable/i.test(evidence)) return 'runtime-start-locked';
  if (/existing run-local Demo process is running but its URL is unavailable/i.test(evidence)) return 'runtime-recovery-unavailable';
  if (/required taste-skill changed after role selection/i.test(evidence)) return 'required-skill-drift';
  if (/required taste-skill (?:is not installed|is empty)/i.test(evidence)) return 'required-skill-unavailable';
  if (/optional-skill-outcome-unverified/i.test(evidence)) return 'optional-skill-outcome-unverified';
  if (/optional-skill-budget-insufficient/i.test(evidence)) return 'optional-skill-budget-insufficient';
  if (/optional agent skill is missing or changed/i.test(evidence)) return 'optional-skill-unavailable';
  if (/PROJECT_DELETION_POLICY|deletion policy|delete(?:d|\s+operation)?\s+(?:is\s+)?forbidden/i.test(evidence)) return 'policy-denied';
  if (/EACCES|EPERM|permission denied|not permitted/i.test(evidence)) return 'permission-denied';
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|network|browser.*unavailable/i.test(evidence)) return 'external-unavailable';
  if (/JSON|schema|parse|validation/i.test(evidence)) return 'invalid-internal-input';
  return 'execution-failed';
}
function latestBlockingOperation(runDir, action) {
  if (!runDir || !action) return null;
  const receipts = operationRecords(runDir)
    .filter(item => item.receipt?.action === action && ['succeeded', 'failed', 'interrupted'].includes(item.receipt?.status))
    .sort((left, right) => String(right.receipt.finishedAt || right.receipt.startedAt || '').localeCompare(String(left.receipt.finishedAt || left.receipt.startedAt || '')));
  // A different successful sub-operation in the same phase cannot establish
  // the outcome of an interrupted one. Only a later success with the same
  // command fingerprint can supersede it. A failed import capture is cleared
  // only by a later ledger-bound current reference, not by an inspection.
  // External side-effect registries enforce their own submission barriers.
  const completedFingerprints = new Set();
  const laterCodeReferences = [];
  let unresolved = null;
  for (const item of receipts) {
    if (item.receipt.status === 'succeeded' && item.receipt.fingerprint) completedFingerprints.add(item.receipt.fingerprint);
    if (item.receipt.status === 'succeeded' && item.receipt.script === 'existing-code-reference.mjs') laterCodeReferences.push(item.receipt);
    if (item.receipt.status === 'interrupted' && (!item.receipt.fingerprint || !completedFingerprints.has(item.receipt.fingerprint))) { unresolved = item; break; }
    if (item.receipt.status === 'failed' && failureCategory(item.receipt) === 'unresolved-local-import') {
      let completedCurrentCodeReference = false;
      if (laterCodeReferences.length) try {
        const projection = read(path.join(runDir, 'state.json'));
        const reference = projection.artifacts?.codeReference, skeleton = projection.artifacts?.pageSkeleton;
        const referenceFile = artifactFile(runDir, reference), skeletonFile = artifactFile(runDir, skeleton);
        if (referenceFile && skeletonFile) {
          const referenceHash = sha256File(referenceFile), skeletonHash = sha256File(skeletonFile);
          completedCurrentCodeReference = laterCodeReferences.some(receipt => receipt.outputFileHashes?.[reference] === referenceHash && receipt.outputFileHashes?.[skeleton] === skeletonHash && ledgerBoundOutput(runDir, receipt, reference, referenceHash) && ledgerBoundOutput(runDir, receipt, skeleton, skeletonHash));
        }
      } catch {}
      if (!completedCurrentCodeReference) { unresolved = item; break; }
    }
  }
  const latest = unresolved || receipts[0];
  if (!latest || latest.receipt.status === 'succeeded') return null;
  const receipt = latest.receipt;
  const category = receipt.status === 'interrupted' ? 'operation-interrupted' : failureCategory(receipt);
  const observedError = category === 'unresolved-local-import' ? 'Literal local imports could not be resolved; inspect the bounded diagnostics and original controlled operation receipt.' : `${receipt.stderr || receipt.stdout || 'controlled operation failed without stderr'}`.trim().slice(0, 1200);
  return {
    kind: receipt.status === 'interrupted' ? 'operation-interrupted' : 'operation-failed',
    category,
    action,
    script: receipt.script || null,
    ...(category === 'runtime-review-interrupted' ? { runtimeReviewInterruptedAttempts: Number.isInteger(receipt.runtimeReviewCrashContext?.interruptedAttempt) ? receipt.runtimeReviewCrashContext.interruptedAttempt + 1 : 3, runtimeReviewCrashContext: receipt.runtimeReviewCrashContext || null } : {}),
    ...(category === 'unresolved-local-import' ? { unresolvedImportCauseChanged: unresolvedCauseChanged(receipt.stderr, path.resolve(runDir, '..', '..', '..')), unresolvedImportDiagnostics: unresolvedFailureSummary(receipt.stderr) } : {}),
    ...(receipt.optionalSkillContext ? { optionalSkillContext: receipt.optionalSkillContext } : {}),
    operationReceipt: path.relative(runDir, latest.path),
    exitCode: receipt.exitCode ?? null,
    observedError,
    retryPolicy: receipt.status === 'interrupted' ? 'do-not-repeat-automatically; inspect the original operation and any external side effects before a newly authorized retry' : 'do-not-repeat-automatically; require an explicit remediation or a newly authorized retry after the observed cause changes'
  };
}
// A changed assertion is a concrete remediation; a new authorization alone is not.
function correctedStateCapture(runDir, failure) {
  try {
    if (failure?.action !== 'verify' || failure.script !== 'browser-capture.mjs') return null;
    const receiptFile = artifactFile(runDir, failure.operationReceipt);
    if (!receiptFile || !fs.realpathSync(receiptFile).startsWith(`${fs.realpathSync(path.join(runDir, 'operations'))}${path.sep}`)) return null;
    const receipt = read(receiptFile), captureRef = 'evidence/runtime-browser-capture.json', captureFile = artifactFile(runDir, captureRef);
    if (receipt.status !== 'failed' || receipt.timedOut || receipt.signal || receipt.exitCode !== 2 || !captureFile || receipt.outputFileHashes?.[captureRef] !== sha256File(captureFile)) return null;
    const capture = read(captureFile), failed = (capture.evidence || []).filter(item => item.status !== 'captured');
    const repairable = new Set(['selector-not-unique', 'element-not-visible', 'element-offscreen', 'element-transparent', 'text-mismatch']);
    if (capture.kind !== 'runtime' || capture.status !== 'failed' || !failed.length || failed.some(item => !repairable.has(item.stateObservationStatus) || !item.stateAssertion || !item.id) || (capture.formalInteractions && capture.formalInteractions.status !== 'passed')) return null;
    const origin = new URL(failed[0].url);
    if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.username || origin.password || failed.some(item => new URL(item.url).origin !== origin.origin)) return null;
    const candidates = Object.entries(receipt.inputFileHashes || {}).flatMap(([reference, previousHash]) => {
      const file = artifactFile(runDir, reference);
      if (!file || sha256File(file) === previousHash) return [];
      try {
        const spec = read(file);
        if (!Array.isArray(spec.screens) || !failed.every(item => {
          const screens = spec.screens.filter(screen => screen.id === item.id);
          return screens.length === 1 && screens[0].stateAssertion && JSON.stringify(screens[0].stateAssertion) !== JSON.stringify(item.stateAssertion);
        })) return [];
        return [{ spec: reference, baseUrl: `${origin.origin}/` }];
      } catch { return []; }
    });
    return candidates.length === 1 ? candidates[0] : null;
  } catch { return null; }
}
function unrecoveredBaselineProcessCrash(runDir) {
  if (!runDir) return false;
  const records = operationRecords(runDir).map(item => item.receipt).filter(Boolean);
  const crashes = records.filter(item => item.action === 'collect_existing_baseline' && ['project-intake.mjs', 'existing-code-reference.mjs', 'runtime-drift-review.mjs'].includes(item.script) && item.status === 'failed' && item.signal === 'SIGKILL' && !item.timedOut && item.ledgerIntegrity !== 'unverified');
  return crashes.some(failure => {
    const at = String(failure.finishedAt || failure.startedAt || '');
    return !records.some(item => {
      if (item.status !== 'succeeded' || String(item.finishedAt || '') <= at) return false;
      if (item.action === failure.action && typeof failure.fingerprint === 'string' && item.fingerprint === failure.fingerprint) return true;
      if (item.action !== 'recover' || item.script !== 'apex-recover.mjs') return false;
      try { return JSON.parse(item.stdout).reconciliation?.status === 'consistent'; } catch { return false; }
    });
  });
}
function runtimeReviewEnvironmentChanged(runDir, context) {
  try {
    if (!context || !Array.isArray(context.dependencies) || !context.runtimeWatch) return false;
    const dependencies = ['runtime-drift-review.mjs', 'runtime-drift-review-context.mjs', 'run-ledger.mjs', 'verification-policy.mjs'].map(name => sha256File(path.join(apexRoot, 'scripts', name)));
    const state = stateOf(runDir), reference = read(artifactFile(runDir, state.artifacts.codeReference));
    return JSON.stringify(dependencies) !== JSON.stringify(context.dependencies) || JSON.stringify(declaredRuntimeWatch(reference.projectRoot, reference)) !== JSON.stringify(context.runtimeWatch);
  } catch { return false; }
}
function repeatedRemediableFailures(runDir, action, category) {
  return operationRecords(runDir).filter(item => item.receipt?.action === action && item.receipt?.status === 'failed' && failureCategory(item.receipt) === category).length;
}
function continuationStall(runDir, action, stepId) {
  try {
    const record = read(path.join(runDir, 'hook-continuation-stall.json'));
    if (record.action !== action || record.currentStep !== stepId || Number(record.attempts) < 3 || !record.progressHash) return null;
    try { if (record.progressHash !== continuationProgress(runDir, action)) return null; } catch { /* Keep the existing block when progress cannot be checked. */ }
    return { kind: 'continuation-stalled', category: 'executor-no-progress', action, script: null, operationReceipt: 'hook-continuation-stall.json', exitCode: null, observedError: `The host ended ${Number(record.attempts)} times with no new state, job transition or verified output for ${stepId}.`, retryPolicy: 'inspect the current authorization/executor and resume only after the observed no-progress cause is corrected' };
  } catch { return null; }
}
function approvalRecoveryBlock(state) {
  const recovery = state.approvalRecovery;
  if (recovery?.status !== 'failed') return null;
  return { kind: 'approval-transition-recovery-failed', category: 'approval-transition', action: recovery.gate, script: null, operationReceipt: recovery.receipt, exitCode: null, observedError: recovery.error, retryPolicy: 'do not request the same confirmation; repair the failed state transition and let Router recover the recorded approval' };
}
function assertCore() { if (fs.realpathSync(apexRoot) !== fs.realpathSync(canonicalApexRoot)) fail(`APEX must run from canonical root: ${canonicalApexRoot}`); }
function apexVersion() { const manifest = fs.readFileSync(path.join(apexRoot, 'manifest.yaml'), 'utf8'); return manifest.match(/^version:\s*([^\s]+)/m)?.[1] || 'unknown'; }
function assertBridgeSynchronized() {
  const synchronization = spawnSync(process.execPath, [bridgeSync], { encoding: 'utf8' });
  if (synchronization.status !== 0) fail(`unable to synchronize the global APEX Skill: ${(synchronization.stderr || synchronization.stdout).trim()}`);
  if (!fs.existsSync(bridgeSource) || !fs.existsSync(globalBridge)) fail('APEX Codex bridge is missing');
  if (hashFile(bridgeSource) !== hashFile(globalBridge)) fail('APEX Codex bridge remains stale after automatic synchronization');
}
function projectRoot(input) {
  const target = fs.realpathSync(path.resolve(input));
  if (!fs.statSync(target).isDirectory()) fail(`project root is not a directory: ${target}`);
  const core = fs.realpathSync(canonicalApexRoot);
  if (target === core || target.startsWith(`${core}${path.sep}`)) fail('project runtime artifacts must not be stored inside the APEX Core root');
  return target;
}
function projectId(root) { return `project_${sha(root).slice(0, 24)}`; }
const trackIgnoredDirectories = new Set(['.git', '.apex', '.worktrees', 'node_modules', 'dist', 'build', 'coverage', '.next', '.nuxt', 'vendor', 'target']);
const trackTransientDirectory = name => trackIgnoredDirectories.has(name) || /^(visual-sandbox|runtime-demo|apex-demo|\.tmp|tmp)$/i.test(name);
function classifyTrack(root) {
  const gitFiles = spawnSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  let files = []; let sourceBasis = 'filesystem-with-transient-directories-excluded';
  if (gitFiles.status === 0) {
    const virtualEnvironment = new Map();
    files = gitFiles.stdout.split('\0').filter(Boolean).filter(file => {
      const parts = file.split('/');
      if (parts.slice(0, -1).some(trackTransientDirectory) || !fs.existsSync(path.join(root, file))) return false;
      for (let i = 1; i < parts.length; i++) {
        const dir = parts.slice(0, i).join('/');
        if (!virtualEnvironment.has(dir)) virtualEnvironment.set(dir, fs.existsSync(path.join(root, dir, 'pyvenv.cfg')));
        if (virtualEnvironment.get(dir)) return false;
      }
      return true;
    });
    sourceBasis = 'git-tracked-and-unignored-project-files';
  } else {
    const pending = [root];
    while (pending.length) {
      const current = pending.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (trackTransientDirectory(entry.name)) continue;
        const absolute = path.join(current, entry.name);
        if (entry.isDirectory() && !fs.existsSync(path.join(absolute, 'pyvenv.cfg'))) pending.push(absolute);
        else if (entry.isFile()) files.push(path.relative(root, absolute).split(path.sep).join('/'));
        if (files.length > 1000000) fail('automatic project classification exceeded 1000000 files; select the project root and track explicitly');
      }
    }
  }
  // A component file alone is not an Existing visual baseline. We require a
  // formal page, view, route-level UI, or application UI entrypoint.
  const visualEntrypoint = files.find(file => /(^|\/)(app|pages|views)\/.*\.(tsx|jsx|vue|svelte|html|htm)$|(^|\/)(App|main|index)\.(tsx|jsx|vue|svelte|html|htm)$/.test(file));
  const serverEvidence = files.some(file => /(^|\/)(api|server|controllers?|models?|routes?|services?|db|prisma)\//i.test(file) || /(^|\/)(server|app|main|index)\.(py|go|java|rb|cs|ts|js)$/.test(file));
  return visualEntrypoint
    ? { track: 'existing', reason: 'detected a formal existing page or visual UI entrypoint', sourceBasis, visualEntrypoint, preserveBackend: serverEvidence }
    : { track: 'greenfield', reason: serverEvidence ? 'detected formal API/data/service code but no formal existing visual UI entrypoint' : 'no formal existing visual UI entrypoint was detected', sourceBasis, visualEntrypoint: null, preserveBackend: serverEvidence };
}
function sessionFile(root, sessionId) {
  if (!sessionId || typeof sessionId !== 'string') fail('sessionId is required');
  return path.join(root, '.apex', 'sessions', `${sha(sessionId)}.json`);
}
function sessionBinding(root, sessionId) {
  const file = sessionFile(root, sessionId);
  return fs.existsSync(file) ? read(file) : null;
}
function currentBridgeSnapshot() {
  return { apexVersion: apexVersion(), bridgeHash: hashFile(bridgeSource), canonicalBridge: bridgeSource, publishedBridge: globalBridge };
}
function sessionContextStatus(root, sessionId) {
  const current = currentBridgeSnapshot();
  if (!sessionId) return { status: 'not-bound', autoRefreshApplied: false, current };
  const binding = sessionBinding(root, sessionId);
  if (!binding || binding.projectId !== projectId(root)) return { status: 'not-bound', autoRefreshApplied: false, current };
  const refreshPending = binding.apexVersion !== current.apexVersion || binding.bridgeHash !== current.bridgeHash;
  return {
    status: refreshPending ? 'refresh-pending' : 'current',
    autoRefreshApplied: false,
    bound: { apexVersion: binding.apexVersion, bridgeHash: binding.bridgeHash, boundAt: binding.boundAt },
    current
  };
}
function refreshSessionContext(root, sessionId) {
  const binding = sessionBinding(root, sessionId);
  if (!binding || binding.projectId !== projectId(root)) fail('this session has no APEX run for the project; use intake instead');
  const current = currentBridgeSnapshot();
  const changed = binding.apexVersion !== current.apexVersion || binding.bridgeHash !== current.bridgeHash;
  const refreshedAt = now();
  const next = {
    ...binding,
    ...current,
    refreshedAt,
    lastCheckedAt: refreshedAt,
    ...(changed ? { previousBridge: { apexVersion: binding.apexVersion, bridgeHash: binding.bridgeHash, refreshedAt } } : {})
  };
  delete next.contextRefreshRequiredAt;
  delete next.lastDetectedBridge;
  write(sessionFile(root, sessionId), next);
  if (changed) appendEvent(runDir(root, binding.runId), { type: 'session-context-auto-refreshed', sessionId, from: binding.apexVersion, to: current.apexVersion, bridgeHash: current.bridgeHash });
  return { status: changed ? 'auto-refreshed' : 'current', autoRefreshApplied: changed, bound: { apexVersion: next.apexVersion, bridgeHash: next.bridgeHash, boundAt: next.boundAt, refreshedAt }, current };
}
function bindSession(root, sessionId, runId) {
  const existing = sessionBinding(root, sessionId);
  if (existing && existing.projectId === projectId(root) && existing.runId !== runId) fail(`session is already bound to run ${existing.runId}; use resume for that run or start a different Codex session`);
  write(sessionFile(root, sessionId), { schemaVersion: '3.0', projectId: projectId(root), runId, sessionId, ...currentBridgeSnapshot(), boundAt: now(), refreshedAt: now() });
}
function clearSessionHistory(root, sessionId, reason) {
  const binding = sessionBinding(root, sessionId);
  if (!binding || binding.projectId !== projectId(root)) fail('this session has no APEX run for the project; use intake instead');
  const previous = { runId: binding.runId, runDir: runDir(root, binding.runId) };
  if (!fs.existsSync(path.join(previous.runDir, 'state.json'))) fail(`bound run state does not exist: ${previous.runDir}`);
  appendEvent(previous.runDir, { type: 'run-restarted-by-user', sessionId, replacementReason: reason });
  const lease = fs.existsSync(leaseFile(root)) ? read(leaseFile(root)) : null;
  if (lease && lease.runId === previous.runId && lease.sessionId === sessionId) {
    fs.rmSync(leaseDirectory(root), { recursive: true, force: true });
    appendEvent(previous.runDir, { type: 'mutation-lease-released-for-restart', sessionId, leaseId: lease.leaseId });
  }
  fs.unlinkSync(sessionFile(root, sessionId));
  return previous;
}
function purgeRetiredRun(root, previous, activeRunDir) {
  const runsRoot = path.resolve(root, '.apex', 'runs');
  const retiredDir = path.resolve(previous.runDir);
  const activeDir = path.resolve(activeRunDir);
  if (!retiredDir.startsWith(`${runsRoot}${path.sep}`) || retiredDir === runsRoot || retiredDir === activeDir) fail('refusing to purge an invalid or active retired run directory');
  if (fs.existsSync(retiredDir)) fs.rmSync(retiredDir, { recursive: true, force: false });
  return { runId: previous.runId, purged: !fs.existsSync(retiredDir), scope: 'current-session-bound-run-only' };
}
const gate1Artifacts = ['intentBrief', 'deliveryContract', 'gate1Presentation', 'projectInventory', 'existingBaseline', 'codeReference', 'pageSkeleton', 'experienceStrategy', 'experienceQualityEvidence', 'domainModel', 'apiContract', 'functionalFreeze'];
// Formal Existing evidence remains valid when the user refines the requested
// product behavior.  Everything derived from that behavior must be rebuilt;
// otherwise an approved Gate 1 receipt can silently describe an older scope.
const gate1DerivedArtifacts = ['intentBrief', 'deliveryContract', 'gate1Presentation', 'gate1PresentationManifest', 'experienceStrategy', 'experienceQualityEvidence', 'domainModel', 'apiContract', 'functionalFreeze', 'changeScope'];
const visualAndImplementationArtifacts = ['motionContract', 'motionEvidence', 'visualExecutionPlan', 'visualPlanPresentation', 'visualPlanPresentationManifest', 'demoSourceManifest', 'visualSandboxFiles', 'visualSandboxRuntime', 'runtimeDemo', 'runtimeDemoPresentation', 'runtimeSourceLock', 'runtimeVisualBaseline', 'runtimeMaterialization', 'runtimeMaterializationAudit', 'materializedAssets', 'materializedAssetsAudit', 'designCandidates', 'visualSourceManifest', 'visualReference', 'visualScreenReferences', 'gate1VisualOutput', 'siteContract', 'stitchFreeze', 'stitchParityEvidence', 'stitchPresentation', 'stitchPresentationManifest', 'implementationParityEvidence', 'visualBundle', 'implementationMap', 'implementationPresentation', 'implementationPresentationManifest', 'runtimeStateMatrix', 'verificationPlan', 'verificationBundle', 'pageDelta', 'implementationRegistration', 'dependencyLock'];
function clearArtifactReferences(state, names) {
  const cleared = [];
  for (const name of names) {
    if (state.artifacts?.[name]) cleared.push(name);
    if (state.artifacts && name in state.artifacts) state.artifacts[name] = null;
  }
  return cleared;
}
function inheritGate1Context(source, target) {
  const sourceState = stateOf(source.runDir);
  const targetState = stateOf(target.runDir);
  if (sourceState.gates?.gate1?.status !== 'passed' || sourceState.track !== targetState.track || sourceState.scope !== targetState.scope) return { retained: false, artifacts: [] };
  const sourceRoot = path.resolve(source.runDir);
  const retained = [];
  for (const name of gate1Artifacts) {
    const reference = sourceState.artifacts?.[name];
    if (!reference) continue;
    const sourceFile = path.resolve(source.runDir, reference);
    if (!fs.existsSync(sourceFile) || !fs.statSync(sourceFile).isFile()) fail(`retained Gate 1 artifact is missing: ${name}`);
    if (sourceFile.startsWith(`${sourceRoot}${path.sep}`)) {
      const relative = path.relative(source.runDir, sourceFile);
      const targetFile = path.resolve(target.runDir, relative);
      if (!targetFile.startsWith(`${path.resolve(target.runDir)}${path.sep}`)) fail(`retained Gate 1 artifact is outside the new run: ${name}`);
      fs.mkdirSync(path.dirname(targetFile), { recursive: true });
      fs.copyFileSync(sourceFile, targetFile);
      targetState.artifacts[name] = relative;
    } else targetState.artifacts[name] = path.isAbsolute(reference) ? reference : sourceFile;
    retained.push(name);
  }
  targetState.gates.gate1 = { status: 'passed', at: sourceState.gates.gate1.at, evidence: [`inherited-from-run:${source.runId}`, ...retained] };
  targetState.locks.requirementsApproved = true;
  targetState.phase = targetState.track === 'greenfield' ? 'G-04 VISUAL_PLAN' : 'E-06 VISUAL_PLAN';
  targetState.revision = Number(targetState.revision || 0) + 1;
  targetState.updatedAt = now();
  write(path.join(target.runDir, 'state.json'), targetState);
  appendEvent(target.runDir, { type: 'gate1-context-retained', sourceRunId: source.runId, artifacts: retained });
  return { retained: true, artifacts: retained };
}
function assertSessionBinding(root, sessionId, requestedRunId) {
  const binding = sessionBinding(root, sessionId);
  if (!binding || binding.projectId !== projectId(root)) fail('this session has no APEX run for the project; a new Codex session must use intake to create a new run');
  if (requestedRunId && binding.runId !== requestedRunId) fail(`session is bound to run ${binding.runId}, not ${requestedRunId}; cross-session or cross-run resume is not allowed`);
  // The Router is the executable policy boundary.  Every continued session is
  // rebound to the current canonical Bridge before it can inspect, authorize,
  // or mutate a run; a stale prompt snapshot must never require a new session.
  refreshSessionContext(root, sessionId);
  return binding.runId;
}
function runDir(root, runId) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(runId || '')) fail('runId must contain only letters, numbers, dot, underscore, or dash');
  return path.join(root, '.apex', 'runs', runId);
}
function stateOf(dir) { try { return rememberState(path.join(dir, 'state.json'), readRunState(dir)); } catch (error) { fail(error.message); } }
function appendEvent(dir, event) {
  const entry = { at: now(), ...event };
  appendLedgerEvent(dir, entry);
  fs.appendFileSync(path.join(dir, 'events.ndjson'), `${JSON.stringify(entry)}\n`);
}
const cancellationReceiptName = 'cancellation-receipt.json';
const cancellationRetainedEntries = new Set(['state.json', 'events.ndjson', 'run-ledger.sqlite', 'run-ledger.sqlite-wal', 'run-ledger.sqlite-shm', 'ledger-established.json', 'ledger-integrity-incident.json', cancellationReceiptName]);
function isCurrentRunChild(runDir, candidate) {
  const root = path.resolve(runDir);
  const resolved = path.resolve(candidate);
  return path.dirname(resolved) === root;
}
function pause(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function assertExplicitCurrentRunCancellation(userInstruction) {
  const text = String(userInstruction || '').trim().replace(/\s+/g, ' ');
  const cancellation = /(?:取消|终止|结束|停止)\s*(?:当前\s*)?(?:APEX\s*)?(?:执行|任务|运行|流程|run|execution|task|workflow)|\b(?:cancel|terminate|stop)\s+(?:the\s+)?current\s+(?:apex\s+)?(?:run|execution|task|workflow)\b/i.test(text);
  const revision = /修改|调整|重新分析|重新设计|方案有问题|优化|改动|revise|modify|redesign|reanaly[sz]e/i.test(text);
  if (!cancellation || revision) fail('cancel requires an unambiguous user instruction to terminate the current APEX execution; plan revisions must use revise');
  return 'explicit-current-run-cancellation';
}

// Creating a Run is itself a stateful operation: it creates a project-local
// execution record, binds the current Codex session, and enables the Stop
// continuation hook.  Keep that boundary as explicit as destructive actions.
// A host must pass the user's original authorization, rather than infer it
// from a UI-related request or its own plan.
function assertExplicitApexConsent(userInstruction) {
  const text = String(userInstruction || '').trim();
  const consent = /^(?:(?:确认|同意|请|可以)(?:使用|调用|启用|启动)?|(?:使用|调用|启用|启动))(?:最新(?:版本)?的?)?\s*APEX\b|^\[APEX\](?:\s|$)|^(?:confirm|use|invoke|enable|start)(?:\s+(?:the\s+)?(?:latest\s+)?)?APEX\b/i.test(text);
  if (!consent) fail('intake requires the user\'s explicit APEX consent (for example: “确认调用 APEX”); a UI request, plan, or host statement is not consent');
  return text;
}
function processInfo(pid, field) {
  const result = spawnSync('/bin/ps', ['-p', String(pid), '-o', `${field}=`], { encoding: 'utf8', timeout: 1000 });
  if (result.error || (result.status !== 0 && !(result.status === 1 && !String(result.stderr || '').trim()))) throw new Error(`process inspection unavailable: ${result.error?.code || result.status}`);
  return String(result.stdout || '').trim();
}
function processIsLive(pid) {
  const status = processInfo(pid, 'stat');
  return Boolean(status) && !status.includes('Z');
}
function runtimeRecordCandidates(runDir, runId, intent, launchedPid) {
  const candidates = [path.join(runDir, 'visual-sandbox-runtime.json')];
  const registry = path.join(runDir, 'runtime-services.json');
  if (fs.existsSync(registry) || fs.lstatSync(registry, { throwIfNoEntry: false })) {
    try {
      const realRun = fs.realpathSync(runDir), realRegistry = fs.realpathSync(registry);
      if (!realRegistry.startsWith(`${realRun}${path.sep}`) || !fs.statSync(realRegistry).isFile()) throw new Error('registry-outside-run');
      const contents = read(realRegistry), services = contents.services;
      if (!Array.isArray(services) || (contents.runId && contents.runId !== runId)) throw new Error('invalid-service-registry');
      for (const service of services) {
        if (typeof service?.record !== 'string' || path.isAbsolute(service.record) || !isCurrentRunChild(runDir, path.resolve(runDir, service.record))) throw new Error('invalid-service-record-reference');
        const file = path.resolve(runDir, service.record);
        if (!fs.existsSync(file)) {
          const intentUrl = intent && `http://${intent.bindHost === '::1' ? '[::1]' : intent.bindHost}:${intent.port}/`;
          if (service.record === 'visual-sandbox-runtime.json' && launchedPid && service.pid === launchedPid && service.url === intentUrl && service.runtimeRoot === 'visual-sandbox') continue;
          throw new Error('registered-service-record-missing');
        }
        if (!fs.realpathSync(file).startsWith(`${realRun}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('service-record-outside-run');
        candidates.push(file);
      }
    } catch (error) { return { candidates: [], error: error.message }; }
  }
  return { candidates: [...new Set(candidates)], error: null };
}
function stopRunLocalServices(runDir, runId) {
  const stopped = [], alreadyStopped = [], refused = [];
  let lock;
  try { lock = acquireRuntimeStartLock(runDir); } catch { return { stopped, alreadyStopped, refused: [{ record: 'runtime-launch-intent.json', reason: 'runtime-start-active-or-lock-unavailable' }] }; }
  try {
  let intent, launchedPid;
  try { intent = readRuntimeLaunchIntent(runDir, runId); launchedPid = intent ? findRuntimeLaunchProcess(intent) : null; }
  catch (error) { return { stopped, alreadyStopped, refused: [{ record: 'runtime-launch-intent.json', reason: error.message }] }; }
  const records = runtimeRecordCandidates(runDir, runId, intent, launchedPid);
  if (records.error) return { stopped, alreadyStopped, refused: [{ record: 'runtime-services.json', reason: records.error }] };
  const candidates = records.candidates.map(file => ({ file }));
  if (intent && launchedPid) candidates.push({ file: path.join(runDir, 'runtime-launch-intent.json'), record: { pid: launchedPid, runtimeRoot: 'visual-sandbox', url: `http://${intent.bindHost === '::1' ? '[::1]' : intent.bindHost}:${intent.port}/` } });
  const handled = new Set();
  for (const candidate of candidates) {
    const recordFile = candidate.file;
    if (!candidate.record && !fs.existsSync(recordFile)) continue;
    let record;
    try { if (!fs.realpathSync(recordFile).startsWith(`${fs.realpathSync(runDir)}${path.sep}`)) throw new Error('outside run'); record = candidate.record || read(recordFile); } catch { refused.push({ record: path.basename(recordFile), reason: 'invalid-runtime-record' }); continue; }
    const pid = Number(record?.pid);
    if (handled.has(pid)) continue;
    handled.add(pid);
    const runtimeRoot = typeof record?.runtimeRoot === 'string' ? path.resolve(runDir, record.runtimeRoot) : null;
    const expectedRoot = path.resolve(runDir, 'visual-sandbox');
    if (!Number.isInteger(pid) || pid <= 1 || runtimeRoot !== expectedRoot || !isCurrentRunChild(runDir, runtimeRoot)) {
      refused.push({ record: path.basename(recordFile), reason: 'runtime-record-not-owned-by-current-run' });
      continue;
    }
    let command;
    try { command = processInfo(pid, 'command'); }
    catch (error) { refused.push({ record: path.basename(recordFile), pid, reason: `process-inspection-failed:${error.message}` }); continue; }
    if (!command) { alreadyStopped.push({ record: path.basename(recordFile), pid }); continue; }
    const canonicalRuntimeRoot = fs.existsSync(runtimeRoot) ? fs.realpathSync(runtimeRoot) : null;
    const canonicalExpectedRoot = fs.existsSync(expectedRoot) ? fs.realpathSync(expectedRoot) : null;
    if (!canonicalRuntimeRoot || canonicalRuntimeRoot !== canonicalExpectedRoot) { refused.push({ record: path.basename(recordFile), pid, reason: 'runtime-root-unavailable-for-live-process' }); continue; }
    if (!command.includes('visual-sandbox-runtime.mjs serve') || !command.includes(`--apex-run-id ${runId}`) || (!command.includes(runtimeRoot) && !command.includes(canonicalExpectedRoot))) {
      refused.push({ record: path.basename(recordFile), pid, reason: 'pid-command-does-not-match-current-run-runtime' });
      continue;
    }
    try {
      process.kill(pid, 'SIGTERM');
      const deadline = Date.now() + 2000;
      while (processIsLive(pid) && Date.now() < deadline) pause(25);
      if (processIsLive(pid)) process.kill(pid, 'SIGKILL');
      pause(25);
      if (processIsLive(pid)) { refused.push({ record: path.basename(recordFile), pid, reason: 'runtime-stop-did-not-exit' }); continue; }
      stopped.push({ record: path.basename(recordFile), pid, url: typeof record.url === 'string' ? record.url : null });
    } catch (error) { refused.push({ record: path.basename(recordFile), pid, reason: `runtime-stop-failed:${error.code || error.message}` }); }
  }
  return { stopped, alreadyStopped, refused };
  } finally { try { lock.exec('ROLLBACK'); } finally { lock.close(); } }
}
function reclaimCancelledRun(root, run, sessionId, reason) {
  const state = stateOf(run.runDir);
  const services = stopRunLocalServices(run.runDir, run.runId);
  if (services.refused.length) fail(`refusing cancellation cleanup because a runtime process cannot be proven run-local: ${services.refused.map(item => item.reason).join(', ')}`);
  const removed = [];
  for (const entry of fs.readdirSync(run.runDir, { withFileTypes: true })) {
    if (cancellationRetainedEntries.has(entry.name)) continue;
    const target = path.join(run.runDir, entry.name);
    if (!isCurrentRunChild(run.runDir, target)) fail(`refusing to reclaim an entry outside the current run: ${entry.name}`);
    fs.rmSync(target, { recursive: true, force: true });
    removed.push(entry.name);
  }
  state.lifecycle = 'cancelled';
  state.revision = Number(state.revision || 0) + 1;
  state.updatedAt = now();
  for (const key of Object.keys(state.artifacts || {})) state.artifacts[key] = key === 'roleDecisionSummaries' ? {} : null;
  state.handoff = null;
  state.cancellation = { receipt: cancellationReceiptName, at: state.updatedAt, reason, sessionId, temporaryArtifactsReclaimed: true };
  commitRunState(run.runDir, state, { reason: 'run-cancellation-reclaimed' });
  const cancelledAgentJobs = agentRuntimeStatus(run.runDir).jobs.filter(job => job.status === 'cancelled').map(job => ({ jobId: job.jobId, agentId: job.agentId, attempt: job.attempt }));
  const receipt = {
    schemaVersion: '1.0', type: 'run-cancellation-reclamation', projectId: projectId(root), runId: run.runId, sessionId,
    cancelledAt: state.updatedAt, reason, temporaryArtifactsReclaimed: true, removedEntries: removed,
    services: { stopped: services.stopped, alreadyStopped: services.alreadyStopped },
    agents: { fencedJobs: cancelledAgentJobs, externalInterruption: 'not-confirmed' },
    externalJobs: externalSubmissionIntents(run.runDir).filter(item => item.operation !== 'upload' && !['ready', 'not-submitted'].includes(item.status)),
    externalUploads: externalSubmissionIntents(run.runDir).filter(item => item.operation === 'upload' && !['consumed', 'not-submitted'].includes(item.status))
  };
  write(path.join(run.runDir, cancellationReceiptName), receipt);
  appendEvent(run.runDir, { type: 'run-temporary-artifacts-reclaimed', sessionId, receipt: cancellationReceiptName, removedEntries: removed, stoppedServices: services.stopped.map(item => item.pid), alreadyStoppedServices: services.alreadyStopped.map(item => item.pid) });
  return { receipt: cancellationReceiptName, removedEntries: removed, services };
}
function revokeDownstreamDeliveryState(state, reason) {
  // Proof and Gate 3 are descendants of Gate 2. A visual or implementation
  // reset must never leave a stale delivery claim active.
  const revoked = [];
  if (state.gates?.proof?.status === 'passed') {
    state.gates.proof = { status: 'revoked', at: now(), evidence: [reason] };
    revoked.push('proof');
  }
  if (state.gates?.gate3?.status === 'passed') {
    state.gates.gate3 = { status: 'revoked', at: now(), evidence: [reason] };
    revoked.push('gate3');
  }
  for (const artifact of ['runtimeStateMatrix', 'verificationInventory', 'verificationPlan', 'verificationBundle', 'industryBenchmarkEvidence', 'evidenceProvenance']) {
    if (state.artifacts?.[artifact]) { state.artifacts[artifact] = null; revoked.push(artifact); }
  }
  return revoked;
}
function reconcileGateDependencyState(dir, state) {
  const gate2Open = state.gates?.gate2?.status === 'passed' && state.locks?.implementationAllowed === true;
  if (!gate2Open && !state.locks?.implementationApproved && /GATE_2$/.test(state.phase || '')) {
    state.phase = state.track === 'greenfield' ? 'G-07 COMPILE' : 'E-09 COMPILE';
    state.revision = Number(state.revision || 0) + 1;
    state.updatedAt = now();
    write(path.join(dir, 'state.json'), state);
    appendEvent(dir, { type: 'phase-recovered-before-implementation-approval', reason: 'compile-artifact-must-not-open-gate2' });
  }
  if (gate2Open || (state.gates?.proof?.status !== 'passed' && state.gates?.gate3?.status !== 'passed')) return state;
  const revoked = revokeDownstreamDeliveryState(state, 'upstream-gate2-is-not-open');
  // A pending Gate 2 does not imply that implementation freeze was approved.
  // Keep/recover the compile phase until the named implementation checkpoint
  // has been approved; only then may the Gate-2 transition own E-10/G-08.
  if (!state.locks?.implementationApproved) state.phase = state.track === 'greenfield' ? 'G-07 COMPILE' : 'E-09 COMPILE';
  state.revision = Number(state.revision || 0) + 1;
  state.updatedAt = now();
  write(path.join(dir, 'state.json'), state);
  appendEvent(dir, { type: 'gate-dependency-state-reconciled', reason: 'upstream-gate2-is-not-open', revoked });
  return state;
}
function invalidateVisualIntermediates(dir, reason, transactionId = null, additional = []) {
  // These are generated, reviewable outputs.  Clearing their state references
  // alone is insufficient: an old runtime-demo.json or visual-sandbox can be
  // mistaken for the current Demo by a host that discovers files by name.
  // Preserve the evidence trail under invalidated/, but leave no runnable
  // generated visual at the active run root after a material reset.
  const candidates = [...new Set(['visual-execution-plan.json', 'visual-plan-presentation.md', 'visual-plan-presentation-manifest.json', 'visual-sandbox', 'visual-sandbox-files.json', 'runtime-demo.json', 'runtime-source-lock.json', 'runtime-visual-baseline.json', 'design-candidates.json', 'visual-reference.json', 'visual-screen-references.json', 'visual-screen-references', 'gate1-visual-output.json', 'stitch-job.json', 'stitch-freeze.json', 'stitch-raw.json', 'stitch-parity-evidence.json', 'visual-bundle.json', 'implementation-map.json', 'evidence/stitch-ui-import.json', ...additional])];
  const stamp = `${Date.now()}-${crypto.randomUUID()}-${String(reason).replace(/[^A-Za-z0-9._-]/g, '_')}`;
  const archive = path.join(dir, 'invalidated', stamp); const moved = [];
  const planned = candidates.filter(relative => fs.existsSync(path.join(dir, relative)));
  if (planned.length) appendEvent(dir, { type: 'visual-intermediates-invalidation-started', reason, archive: path.relative(dir, archive), artifacts: planned, transactionId });
  for (const relative of planned) {
    const source = path.join(dir, relative);
    if (!fs.existsSync(source)) continue;
    const target = path.join(archive, relative); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.renameSync(source, target); moved.push(relative);
  }
  if (moved.length) appendEvent(dir, { type: 'visual-intermediates-invalidated', reason, archive: path.relative(dir, archive), artifacts: moved, transactionId });
  return moved;
}
function invalidateRoleStages(dir, state, stages, reason, transactionId = null) {
  if (!state.roleChain?.enabled || !stages.length) return [];
  const manifestRef = state.artifacts?.roleAdvisoryManifest;
  const manifestFile = manifestRef && artifactFile(dir, manifestRef);
  const moved = [];
  const stamp = `${Date.now()}-role-${crypto.randomUUID()}-${String(reason).replace(/[^A-Za-z0-9._-]/g, '_')}`;
  const planned = stages.filter(stage => fs.existsSync(path.join(dir, 'advisories', stage))).map(stage => `advisories/${stage}`);
  if (planned.length) appendEvent(dir, { type: 'role-advisories-invalidation-started', reason, stages, archive: path.join('invalidated', stamp), artifacts: planned, transactionId });
  for (const stage of stages) {
    const source = path.join(dir, 'advisories', stage);
    if (fs.existsSync(source)) {
      const target = path.join(dir, 'invalidated', stamp, 'advisories', stage);
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.renameSync(source, target); moved.push(`advisories/${stage}`);
    }
    if (state.artifacts?.roleDecisionSummaries) delete state.artifacts.roleDecisionSummaries[stage];
  }
  if (manifestFile && fs.existsSync(manifestFile)) {
    let manifest;
    try { manifest = read(manifestFile); } catch { state.artifacts.roleAdvisoryManifest = null; }
    if (manifest && stages.some(stage => Object.hasOwn(manifest.stages || {}, stage))) {
      preserveRoleManifest(dir, manifestRef, path.join(dir, 'invalidated', stamp), 'role-stages-invalidated');
      for (const stage of stages) delete manifest.stages?.[stage];
      write(manifestFile, manifest);
    }
  }
  if (moved.length) appendEvent(dir, { type: 'role-advisories-invalidated', reason, stages, archive: path.join('invalidated', stamp), artifacts: moved, transactionId });
  return moved;
}
function runControllerCommand(command, args) {
  executeRouterController(command, args);
  return { status: 0, stdout: '', stderr: '' };
}
function executeRouterController(command, args) {
  const die = message => { throw new Error(`APEX controller failed: ${message}`); };
  const stateFile = dir => path.join(dir, 'state.json');
  const load = dir => read(stateFile(dir));
  const save = (dir, state) => { state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(stateFile(dir), state); };
  const validate = (stage, dir, ...extra) => {
    const result = spawnSync(process.execPath, [validator, stage, dir, ...extra], { encoding: 'utf8' });
    if (result.status !== 0) die((result.stderr || result.stdout).trim());
  };
  const approval = (dir, reference, gate, state) => {
    if (!reference) die(`a ${gate} approval receipt is required`);
    const approvals = path.resolve(dir, 'approvals');
    const file = path.resolve(dir, reference);
    if (!file.startsWith(`${approvals}${path.sep}`) || !fs.existsSync(file)) die(`approval receipt must exist under ${approvals}`);
    const receipt = read(file);
    if (receipt.schemaVersion !== '3.0' || receipt.status !== 'approved' || receipt.gate !== gate || receipt.runId !== state.runId || !receipt.projectId || !receipt.sessionId || Number(receipt.confirmationEpoch || 0) !== confirmationEpoch(state, gate)) die(`invalid or superseded ${gate} approval receipt`);
    if (!Array.isArray(receipt.artifactHashes) || !receipt.artifactHashes.length) die(`approval receipt has no frozen artifact hashes`);
    for (const item of receipt.artifactHashes) {
      const artifact = path.resolve(dir, item.path || '');
      if (!artifact.startsWith(`${path.resolve(dir)}${path.sep}`) || !fs.existsSync(artifact) || hashFile(artifact) !== item.sha256) die(`approval artifact hash no longer matches: ${item.path}`);
    }
    return receipt;
  };
  const writeTemplate = (dir, target, template) => write(path.join(dir, target), read(path.join(apexRoot, 'core', 'templates', template)));
  if (command === 'init') {
    const [projectRoot, runId, track, scope = 'standard', authorization = 'interactive'] = args;
    if (!projectRoot || !runId || !['greenfield', 'existing'].includes(track)) die('usage: init <project-root> <run-id> <greenfield|existing> [lite|standard|full] [interactive|autonomous]');
    if (!['lite', 'standard', 'full'].includes(scope) || !['interactive', 'autonomous'].includes(authorization)) die('invalid scope or authorization');
    const dir = path.join(path.resolve(projectRoot), '.apex', 'runs', runId);
    if (fs.existsSync(dir)) die(`run already exists: ${dir}`);
    fs.mkdirSync(path.join(dir, 'checkpoints'), { recursive: true });
    const state = read(path.join(apexRoot, 'core', 'templates', 'run-state.example.json'));
    Object.assign(state, { runId, revision: 0, track, scope, authorization, lifecycle: 'active', phase: track === 'greenfield' ? 'G-01 PRODUCT' : 'E-01 BASELINE', updatedAt: now() });
    // Contract fixtures intentionally exercise the pre-role-chain state
    // machine. This test-only switch is never emitted by normal invocation.
    if (process.env.APEX_TEST_LEGACY_ROLE_CHAIN === '1') state.roleChain = { version: '1.0', enabled: false, confirmationModel: 'gate-summary-only' };
    initializeLedger(dir, state, 'run-initialized');
    write(stateFile(dir), state);
    write(path.join(dir, 'context-index.json'), { schemaVersion: '3.0', sources: [] });
    write(path.join(dir, 'decisions.json'), { schemaVersion: '3.0', decisions: [] });
    writeTemplate(dir, 'intent-brief.json', 'intent-brief.example.json'); writeTemplate(dir, 'delivery-contract.json', 'delivery-contract.example.json');
    state.artifacts.intentBrief = 'intent-brief.json'; state.artifacts.deliveryContract = 'delivery-contract.json';
    if (track === 'existing') { state.artifacts.projectInventory = 'project-inventory.json'; writeTemplate(dir, 'existing-baseline.json', 'existing-baseline.example.json'); writeTemplate(dir, 'functional-freeze.json', 'functional-freeze.example.json'); state.artifacts.existingBaseline = 'existing-baseline.json'; state.artifacts.functionalFreeze = 'functional-freeze.json'; }
    write(stateFile(dir), state);
  } else if (command === 'pass-gate1') {
    const [runDir, evidence] = args; const dir = path.resolve(runDir); validate('pre-gate1', dir); const state = load(dir); const receipt = approval(dir, evidence, 'gate1', state);
    state.gates.gate1 = { status: 'passed', at: now(), evidence: [evidence, `approval:${receipt.approvalId}`] }; state.locks.requirementsApproved = true; state.locks.visualPlanApproved = false; state.phase = state.track === 'greenfield' ? 'G-04 VISUAL_PLAN' : 'E-06 VISUAL_PLAN'; save(dir, state);
  } else if (command === 'confirm-visual-plan') {
    const [runDir, evidence] = args; const dir = path.resolve(runDir); const state = load(dir);
    const combined = usesCombinedPlan(state) && state.gates.gate1.status !== 'passed';
    if ((!combined && state.gates.gate1.status !== 'passed') || !state.artifacts.visualExecutionPlan) die('a current product plan and visual execution plan are required before visual-plan confirmation');
    if (combined) { if (!checkpointReady(state, dir, 'gate1')) die('the product plan is not current'); validate('pre-gate1', dir); }
    const receipt = approval(dir, evidence, 'visual-plan', state);
    if (usesCombinedPlan(state)) {
      const legacy = receipt.presentation?.renderPolicy === 'concise-issues-changes-and-style-sources';
      const rendered = combinedPlanPresentation(state, dir, { legacy });
      if (!rendered || receipt.presentation?.sha256 !== sha256Text(rendered.content) || receipt.presentation?.renderPolicy !== rendered.renderPolicy) die('visual approval no longer matches the exact combined presentation');
    }
    if (combined) {
      const required = ['intentBrief', 'deliveryContract', 'experienceStrategy', 'experienceQualityEvidence', 'gate1Presentation', 'gate1PresentationManifest', 'gate1PresentationRegistration'].map(name => state.artifacts?.[name]);
      if (receipt.scope !== 'requirements-and-visual-plan' || required.some(ref => !ref || !receipt.artifactHashes.some(item => item.path === ref))) die('combined approval must bind the current product and visual evidence');
      state.gates.gate1 = { status: 'passed', at: now(), evidence: [evidence, `combined-approval:${receipt.approvalId}`] };
      state.locks.requirementsApproved = true;
    }
    state.locks.visualPlanApproved = true; state.phase = state.track === 'greenfield' ? 'G-05 VISUAL' : 'E-07 VISUAL'; save(dir, state);
  } else if (command === 'register') {
    const [runDir, artifact, reference] = args; const dir = path.resolve(runDir); const state = load(dir);
    if (!(artifact in state.artifacts) || !reference) die('unknown artifact or missing reference');
    const file = path.isAbsolute(reference) ? reference : path.join(dir, reference); if (!fs.existsSync(file)) die(`artifact does not exist: ${file}`);
    state.artifacts[artifact] = reference;
    // A completed generated visual is evidence, not a second human Gate. Once
    // its full artifact set is registered after visual-plan approval, advance
    // automatically to the Stitch/direct-code decision boundary.
    if (state.locks.visualPlanApproved && !state.locks.effectApproved && state.artifacts.runtimeDemo && state.artifacts.designCandidates && state.artifacts.visualReference && state.artifacts.gate1VisualOutput) {
      state.locks.effectApproved = true; state.locks.visualApproved = true; state.locks.stitchApproved = false; state.locks.stitchSkipped = false; state.locks.implementationApproved = false; state.locks.stitchCurrent = false;
      state.gates.gate2 = { status: 'pending', at: null, evidence: ['runtime-demo-baseline-registered'] };
      state.phase = state.track === 'greenfield' ? 'G-06 SYNC_FREEZE' : 'E-08 SYNC_FREEZE';
      appendEvent(dir, { type: 'runtime-demo-recorded', artifacts: ['runtimeDemo', 'designCandidates', 'visualReference', 'gate1VisualOutput'] });
    }
    save(dir, state);
  } else if (command === 'confirm-visual') {
    die('visual has no human confirmation checkpoint: register the complete generated visual artifacts after visual-plan confirmation');
  } else if (command === 'confirm-stitch') {
    const [runDir, evidence] = args; const dir = path.resolve(runDir); const state = load(dir); if (!state.locks.effectApproved || !state.artifacts.runtimeDemo || !state.artifacts.stitchFreeze || !state.artifacts.stitchParityEvidence) die('runtime Demo baseline, Stitch candidate, and strict parity evidence are required before Stitch confirmation'); const receipt = approval(dir, evidence, 'stitch', state);
    state.locks.stitchApproved = true; state.locks.implementationApproved = false; save(dir, state);
  } else if (command === 'confirm-implementation') {
    const [runDir, evidence] = args; const dir = path.resolve(runDir); const state = load(dir); if ((!state.locks.stitchCurrent && !state.locks.stitchSkipped) || !state.locks.stitchApproved || !state.artifacts.visualBundle || !state.artifacts.implementationMap) die('confirmed current or explicitly skipped Stitch, Visual Bundle, and Implementation Map are required before implementation confirmation'); const receipt = approval(dir, evidence, 'implementation', state);
    state.locks.implementationApproved = true; save(dir, state);
  } else if (command === 'open-gate2') {
    const dir = path.resolve(args[0] || '.'); const before = hashFile(stateFile(dir)); const state = load(dir); const expectedStateHash = sha256Text(JSON.stringify(state));
    if (hashFile(stateFile(dir)) !== before) die('run state changed before Gate 2 validation; retry with fresh authorization');
    let seal = null;
    if (usesCombinedPlan(state) && !state.locks.implementationApproved) {
      const root = path.dirname(path.dirname(path.dirname(dir))), run = { runDir: dir, runId: state.runId };
      const demoApproval = confirmedDemoReceipt(root, run, state);
      if (!demoApproval || !checkpointReady(state, dir, 'implementation')) die('a current confirmed Demo and complete implementation artifacts are required for the machine seal');
      validate('pre-gate2-machine-seal', dir);
      const refs = [demoApproval, state.artifacts.visualBundle, state.artifacts.implementationMap, state.artifacts.implementationPresentation, state.artifacts.implementationPresentationManifest];
      const artifactHashes = decisionArtifactHashes(run, [], refs);
      const sealId = sha(JSON.stringify(artifactHashes));
      seal = path.join('machine-seals', `implementation-${sealId}.json`);
      write(path.join(dir, seal), { schemaVersion: '3.0', type: 'implementation-machine-seal', status: 'validated', runId: state.runId, demoApproval, artifactHashes, validatedAt: now() });
      state.locks.implementationApproved = true;
    } else validate('pre-gate2', dir);
    // Validate the exact proposed state while the authoritative state remains
    // closed. A crash or validation failure cannot grant implementation access.
    state.gates.gate2 = { status: 'passed', at: now(), evidence: ['machine-pre-gate2-passed', ...(seal ? [seal] : [])] }; state.locks.implementationAllowed = true; state.phase = state.track === 'greenfield' ? 'G-09 PROOF_IMPLEMENT' : 'E-11 IMPLEMENT';
    const candidate = path.join(dir, `.gate2-candidate-${crypto.randomUUID()}.json`);
    try {
      write(candidate, state);
      validate('gate2-candidate', dir, candidate);
      if (hashFile(stateFile(dir)) !== before) die('run state changed during Gate 2 validation; retry with fresh authorization');
      state.revision = Number(state.revision || 0) + 1; state.updatedAt = now();
      commitRunState(dir, state, { reason: 'router-open-gate2', expectedStateHash });
    } finally { fs.rmSync(candidate, { force: true }); }
  } else if (command === 'revoke-stitch') {
    const [runDir, reason = 'stitch-content-changed'] = args; const dir = path.resolve(runDir); const state = load(dir); invalidateConfirmationEpochs(state, ['visual-plan', 'demo', 'stitch', 'implementation']); const invalidated = invalidateVisualIntermediates(dir, reason); const invalidatedRoles = invalidateRoleStages(dir, state, ['visual', 'implementation', 'verify'], reason); state.gates.gate2 = { status: 'revoked', at: now(), evidence: [reason] }; state.locks.effectApproved = false; state.locks.visualApproved = false; state.locks.visualPlanApproved = false; state.locks.stitchApproved = false; state.locks.stitchSkipped = false; state.locks.implementationApproved = false; state.locks.stitchCurrent = false; state.locks.implementationAllowed = false; state.deliveryRoute = null; state.pendingDeliveryRoute = null; state.pendingDeliveryRouteReceipt = null; for (const artifact of ['visualExecutionPlan', 'runtimeDemo', 'designCandidates', 'visualReference', 'visualScreenReferences', 'gate1VisualOutput', 'stitchFreeze', 'stitchParityEvidence', 'visualBundle', 'implementationMap']) state.artifacts[artifact] = null; const revoked = revokeDownstreamDeliveryState(state, reason); state.phase = state.track === 'greenfield' ? 'G-04 VISUAL_PLAN' : 'E-06 VISUAL_PLAN'; save(dir, state); appendEvent(dir, { type: 'visual-reset', reason, invalidated, invalidatedRoles, revoked });
  } else if (command === 'repair-visual-source-identity') {
    const [runDir, evidence] = args; const dir = path.resolve(runDir); const state = load(dir); const repair = latestTechnicalIdentityRepair(state, dir);
    if (!repair.ready) die(`technical visual identity repair is unavailable: ${repair.reason || 'no exact prior approval and equivalent rebuilt plan'}`);
    const receipt = { schemaVersion: '3.0', type: 'technical-visual-source-identity-repair', repairedAt: now(), reason: repair.reason, priorPlan: { path: repair.priorPlan, sha256: repair.priorHash, approval: repair.approval }, currentPlan: { path: repair.currentPlan, sha256: repair.currentHash }, evidence };
    const relative = path.join('repairs', `visual-source-identity-${Date.now()}.json`); write(path.join(dir, relative), receipt);
    state.locks.visualPlanApproved = true; state.locks.effectApproved = false; state.locks.visualApproved = false; state.locks.stitchApproved = false; state.locks.stitchSkipped = false; state.locks.stitchCurrent = false; state.locks.implementationApproved = false; state.locks.implementationAllowed = false; state.deliveryRoute = null; state.pendingDeliveryRoute = null; state.pendingDeliveryRouteReceipt = null; state.artifacts.runtimeDemoPresentation = null; state.gates.gate2 = { status: 'revoked', at: now(), evidence: ['technical-visual-source-identity-repair'] }; const revoked = revokeDownstreamDeliveryState(state, 'technical-visual-source-identity-repair'); state.phase = state.track === 'greenfield' ? 'G-05 VISUAL' : 'E-07 VISUAL'; save(dir, state); appendEvent(dir, { type: 'visual-source-identity-repaired-with-prior-approval', receipt: relative, priorPlan: repair.priorPlan, currentPlan: repair.currentPlan, priorApproval: repair.approval, revoked });
  } else if (command === 'checkpoint') {
    const [runDir, label = 'checkpoint'] = args; const dir = path.resolve(runDir); const state = load(dir); const artifacts = {};
    for (const [name, ref] of Object.entries(state.artifacts)) { if (typeof ref !== 'string' || !ref) continue; const file = path.isAbsolute(ref) ? ref : path.join(dir, ref); if (fs.existsSync(file)) artifacts[name] = { path: ref, hash: hashFile(file) }; }
    const checkpoint = { schemaVersion: '3.0', label, at: now(), phase: state.phase, gates: state.gates, locks: state.locks, artifacts }; const file = path.join(dir, 'checkpoints', `${Date.now()}-${label.replace(/[^a-zA-Z0-9_-]/g, '-')}.json`); write(file, checkpoint); state.checkpoints ||= []; state.checkpoints.push({ path: path.relative(dir, file), at: checkpoint.at, label }); save(dir, state);
  } else if (command === 'pass-proof') {
    const [runDir, evidence] = args; if (!evidence) die('usage: pass-proof <run-dir> <evidence-path>'); const dir = path.resolve(runDir); const evidenceFile = path.resolve(dir, evidence); if (!evidenceFile.startsWith(`${dir}${path.sep}`) || !fs.existsSync(evidenceFile)) die(`proof evidence does not exist inside the run: ${evidenceFile}`); const proof = read(evidenceFile), receipt = outputReceiptFor(dir, evidenceFile); if (proof.status !== 'passed' || !Array.isArray(proof.evidence) || !proof.evidence.length || !receipt) die('proof evidence is not passed raw output of a successful controlled verify operation'); const state = load(dir); state.gates.proof = { status: 'passed', at: now(), evidence: [path.relative(dir, evidenceFile), path.relative(dir, receipt.path)] }; state.phase = state.track === 'greenfield' ? 'G-11 EXPAND' : 'E-13 REGRESSION'; save(dir, state);
  } else if (command === 'open-gate3') {
    const dir = path.resolve(args[0] || '.'); validate('gate3', dir); const state = load(dir); if (!['passed', 'not-required'].includes(state.gates.proof.status)) die('Proof Gate has not passed'); state.gates.gate3 = { status: 'passed', at: now(), evidence: [state.artifacts.verificationBundle || 'verification-bundle.json'] }; state.phase = state.track === 'greenfield' ? 'G-13 MEMORY' : 'E-15 MEMORY'; save(dir, state);
  } else die(`unsupported internal controller command: ${command}`);
}
function registerImplementation(root, run, sessionId, authorizationRef, leaseId, deltaReference) {
  const token = verifyAuthorization(root, run, sessionId, authorizationRef, 'implement');
  const lease = fs.existsSync(leaseFile(root)) ? read(leaseFile(root)) : null;
  if (!validLease(lease) || lease.projectId !== projectId(root) || lease.runId !== run.runId || lease.sessionId !== sessionId || lease.leaseId !== leaseId) fail('implementation registration requires the current project mutation lease');
  const state = stateOf(run.runDir), expectedStateHash = sha256Text(JSON.stringify(state));
  if (state.gates?.gate2?.status !== 'passed' || !state.locks?.implementationAllowed || (usesCombinedPlan(state) && !postGateImplementationCurrent(state, run.runDir))) fail('implementation registration requires current Gate 2 authorization and frozen baseline');
  if (typeof deltaReference !== 'string' || path.isAbsolute(deltaReference)) fail('page delta must be a run-relative file');
  const runRoot = fs.realpathSync(run.runDir), delta = path.resolve(runRoot, deltaReference);
  if (!fs.existsSync(delta) || !fs.realpathSync(delta).startsWith(`${runRoot}${path.sep}`) || !fs.statSync(delta).isFile()) fail('page delta is missing or outside the current Run');
  const validated = spawnSync(process.execPath, [validator, 'validate', 'page-delta.schema.json', delta], { encoding: 'utf8' });
  if (validated.status !== 0) fail(`page delta validation failed: ${(validated.stderr || validated.stdout).trim()}`);
  const value = read(delta), mapFile = artifactFile(run.runDir, state.artifacts?.implementationMap), siteFile = artifactFile(run.runDir, state.artifacts?.siteContract);
  if (!mapFile || !siteFile) fail('implementation map and site contract are required');
  const map = read(mapFile), site = read(siteFile);
  if (value.inherits?.siteContractVersion !== site.version || value.inherits?.siteContractHash !== site.hash) fail('page delta must bind the current site contract');
  const targets = [...new Set((map.entries || []).flatMap(entry => entry.runtimeTarget || []))];
  if (!targets.length) fail('implementation map has no formal targets');
  const files = targets.map(target => {
    if (typeof target !== 'string' || path.isAbsolute(target)) fail('formal target must be project-relative');
    const file = path.resolve(root, target), relativeTarget = path.relative(root, file), first = relativeTarget.split(path.sep)[0];
    const excluded = new Set(['.apex', '.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.nuxt', 'vendor', 'target']);
    if (!file.startsWith(`${root}${path.sep}`) || excluded.has(first) || !fs.existsSync(file) || !fs.realpathSync(file).startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) fail(`formal target is missing, outside the project, or not a formal source: ${target}`);
    return { path: target, sha256: sha256File(file) };
  });
  if (state.track === 'existing') {
    const scopeFile = artifactFile(run.runDir, state.artifacts?.changeScope);
    if (!scopeFile) fail('Existing implementation requires the frozen change scope');
    const scope = read(scopeFile), allowed = new Set(scope.affected?.runtimeTargets || []);
    if (targets.some(target => !allowed.has(target))) fail('formal targets exceed the frozen Existing change scope');
    const changed = protectedFileChecks(root, scope.protected?.files || []).filter(item => !item.passed);
    if (changed.length) fail(`protected Existing files changed outside the approved scope: ${changed.map(item => item.path).join(', ')}`);
  }
  const relative = path.join('registrations', `implementation-${token.tokenId}.json`), receiptFile = path.join(runRoot, relative);
  const receipt = { schemaVersion: '3.0', type: 'implementation-registration', projectId: projectId(root), runId: run.runId, sessionId, authorizationRef, leaseId, pageDelta: { path: path.relative(runRoot, fs.realpathSync(delta)), sha256: sha256File(delta) }, implementationMap: { path: state.artifacts.implementationMap, sha256: sha256File(mapFile) }, files, registeredAt: now() };
  // Recover a crash after the durable receipt but before state commit without
  // changing its timestamp/hash or accepting different implementation bytes.
  if (fs.existsSync(receiptFile)) {
    const previous = read(receiptFile), { registeredAt: ignoredOld, ...oldFacts } = previous, { registeredAt: ignoredNew, ...newFacts } = receipt;
    if (JSON.stringify(oldFacts) !== JSON.stringify(newFacts)) fail('prior implementation registration differs; obtain a fresh authorization');
    receipt.registeredAt = previous.registeredAt;
  } else write(receiptFile, receipt);
  const oldRef = state.artifacts?.implementationRegistration, oldFile = oldRef && artifactFile(runRoot, oldRef), oldReceipt = oldFile && read(oldFile);
  const changed = Boolean(state.artifacts?.pageDelta) && (!oldReceipt || JSON.stringify(oldReceipt.files) !== JSON.stringify(files) || oldReceipt.pageDelta?.sha256 !== receipt.pageDelta.sha256 || oldReceipt.implementationMap?.sha256 !== receipt.implementationMap.sha256);
  if (changed) {
    const captureRef = 'evidence/runtime-browser-capture.json', captureFile = path.join(runRoot, captureRef);
    if (fs.existsSync(captureFile)) {
      const archived = path.join(runRoot, 'invalidated', `implementation-${token.tokenId}`, captureRef);
      fs.mkdirSync(path.dirname(archived), { recursive: true });
      archiveArtifacts(runRoot, [captureRef], 'formal-implementation-changed');
      fs.renameSync(captureFile, archived);
    }
    revokeDownstreamDeliveryState(state, 'formal-implementation-changed');
    state.artifacts.implementationParityEvidence = null;
  }
  recordArtifact(runRoot, { artifactId: `implementation-registration:${token.tokenId}`, reference: relative, sha256: sha256File(receiptFile), metadata: { type: receipt.type, authorizationRef } });
  state.artifacts.pageDelta = receipt.pageDelta.path; state.artifacts.implementationRegistration = relative; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now();
  commitRunState(runRoot, state, { reason: 'implementation-registered', expectedStateHash });
  appendEvent(runRoot, { type: 'implementation-registered', sessionId, receipt: relative, pageDelta: receipt.pageDelta.path, files: files.length });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(runRoot) }, sessionId) };
}
function demoSandboxRoot(runDir, manifest) {
  try {
    const realRun = fs.realpathSync(runDir), root = path.join(realRun, 'visual-sandbox');
    if (fs.realpathSync(root) !== root || typeof manifest?.entrypoint !== 'string' || path.isAbsolute(manifest.entrypoint)) return null;
    const entry = path.resolve(realRun, manifest.entrypoint);
    if (!entry.startsWith(`${root}${path.sep}`) || !fs.realpathSync(entry).startsWith(`${root}${path.sep}`) || !fs.statSync(entry).isFile()) return null;
    return root;
  } catch { return null; }
}
function registerRuntimeDemo(root, run, sessionId, authorizationRef) {
  if (!authorizationRef) fail('runtime Demo registration requires a current register_runtime_demo Router authorization');
  verifyAuthorization(root, run, sessionId, authorizationRef, 'register_runtime_demo');
  const state = stateOf(run.runDir);
  if (state.lifecycle !== 'active' || state.gates?.gate1?.status !== 'passed' || !state.locks?.visualPlanApproved || state.locks?.effectApproved) fail('runtime Demo registration is only available after visual-plan confirmation and before route selection');
  const required = ['runtimeDemo', 'designCandidates', 'visualReference', 'gate1VisualOutput']; const records = [];
  for (const artifact of required) {
    const reference = state.artifacts?.[artifact]; const file = artifactFile(run.runDir, reference);
    if (!file) fail(`runtime Demo registration requires ${artifact}`);
    // Registration is a security boundary: unlike status polling it must
    // recompute the artifact hash, never rely on the fast stat fingerprint.
    const operation = actionOutputReceiptFor(run.runDir, file, 'generate_visual', true);
    if (!operation) fail(`${artifact} is not an unchanged output of a successful generate_visual operation`);
    records.push({ artifact, path: path.relative(run.runDir, file), sha256: sha256File(file), operationReceipt: path.relative(run.runDir, operation.path) });
  }
  const runtimeFile = artifactFile(run.runDir, state.artifacts?.visualSandboxRuntime);
  const sandboxFiles = artifactFile(run.runDir, state.artifacts?.visualSandboxFiles);
  const demo = artifactFile(run.runDir, state.artifacts?.runtimeDemo) && read(artifactFile(run.runDir, state.artifacts.runtimeDemo));
  const runtime = runtimeFile && read(runtimeFile), manifest = sandboxFiles && read(sandboxFiles);
  const sandboxRoot = demoSandboxRoot(run.runDir, manifest);
  if (!runtimeFile || !sandboxFiles || !runtime || !manifest || !sandboxRoot || path.resolve(fs.realpathSync(run.runDir), runtime.runtimeRoot || '') !== sandboxRoot || runtime.status !== 'running' || !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(String(runtime.url || '')) || demo?.url !== runtime.url || !actionOutputReceiptFor(run.runDir, runtimeFile, 'generate_visual', true) || !actionOutputReceiptFor(run.runDir, sandboxFiles, 'generate_visual', true)) fail('runtime Demo registration requires a successful current Run visual-sandbox runtime and manifest; file URLs, formal services, and unverified sources are forbidden');
  if (!interactiveDemoReady(state, run.runDir)) fail('runtime Demo registration requires verified interactive user journeys for the current source');
  if (usesCombinedPlan(state)) {
    const coverage = observedControlCoverageStatus(verifyDemoInteractions(run.runDir, read(artifactFile(run.runDir, demo.interactionEvidence.path)), demo.url, { requireJourneyLocation: true }).controlCoverage, { requireScreens: true });
    if (!coverage.ready) fail(`runtime Demo registration requires coverage of observed controls: ${coverage.reason}${coverage.controls.length ? `: ${coverage.controls.join(', ')}` : ''}`);
  }
  const receipt = { schemaVersion: '3.0', type: 'runtime-demo-registration', projectId: projectId(root), runId: run.runId, sessionId, registeredAt: now(), artifacts: records };
  const relative = path.join('registrations', `runtime-demo-${Date.now()}.json`); write(path.join(run.runDir, relative), receipt);
  runControllerCommand('register', [run.runDir, 'runtimeDemo', state.artifacts.runtimeDemo]);
  appendEvent(run.runDir, { type: 'runtime-demo-registration-verified', sessionId, receipt: relative, artifacts: records.map(item => item.artifact) });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}
function runtimeDemoPresentationReady(root, run, state, sessionId = null, { allowUnverifiedInteractive = false } = {}) {
  const receiptFile = artifactFile(run.runDir, state.artifacts?.runtimeDemoPresentation);
  const runtimeDemoFile = artifactFile(run.runDir, state.artifacts?.runtimeDemo);
  const runtimeFile = artifactFile(run.runDir, state.artifacts?.visualSandboxRuntime);
  const sandboxFiles = artifactFile(run.runDir, state.artifacts?.visualSandboxFiles);
  if (!receiptFile || !runtimeDemoFile || !runtimeFile || !sandboxFiles) return false;
  try {
    const receipt = read(receiptFile), demo = read(runtimeDemoFile), runtime = read(runtimeFile), manifest = read(sandboxFiles);
    const sandboxRoot = demoSandboxRoot(run.runDir, manifest);
    const expectedRoot = path.resolve(fs.realpathSync(run.runDir), runtime.runtimeRoot || '');
    const url = String(demo.url || '');
    const ready = receipt.schemaVersion === '3.0' && receipt.type === 'runtime-demo-presentation'
      && receipt.projectId === projectId(root) && receipt.runId === run.runId
      && (!sessionId || receipt.sessionId === sessionId)
      && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(url) && url === runtime.url && receipt.url === url
      && runtime.status === 'running' && expectedRoot === sandboxRoot
      && receipt.runtimeDemo?.sha256 === sha256File(runtimeDemoFile)
      && receipt.visualSandboxRuntime?.sha256 === sha256File(runtimeFile)
      && receipt.visualSandboxFiles?.sha256 === sha256File(sandboxFiles);
    return ready && (!demo.chatPreview || verifyChatPresentation(run.runDir, demo, manifest, receipt.presentation || {})) && (allowUnverifiedInteractive || demo.kind !== 'interactive-ui-prototype' || interactiveDemoReady(state, run.runDir));
  } catch { return false; }
}
// Bind the actual sandbox files as well as their manifest: hashing only the
// manifest would let a changed served page reuse an old user confirmation.
function demoConfirmationReferences(run, state) {
  const refs = [state.artifacts.runtimeDemoPresentation, state.artifacts.runtimeDemo, state.artifacts.visualSandboxRuntime, state.artifacts.visualSandboxFiles, state.artifacts.visualReference, state.artifacts.gate1VisualOutput, state.artifacts.designCandidates, state.artifacts.visualExecutionPlan];
  if (refs.some(ref => !ref)) return null;
  try {
    if (usesCombinedPlan(state)) { const plan = read(artifactFile(run.runDir, state.artifacts.visualExecutionPlan)); assertDesignContractCurrent(run.runDir, path.dirname(path.dirname(path.dirname(run.runDir))), plan.selectionAnalysis?.designContract); }
    const manifest = read(artifactFile(run.runDir, state.artifacts.visualSandboxFiles));
    if (!Array.isArray(manifest.files) || !manifest.files.length || !manifest.files.some(file => file.path === manifest.entrypoint)) return null;
    const root = path.resolve(run.runDir, 'visual-sandbox');
    for (const item of manifest.files) {
      const file = path.resolve(run.runDir, item.path || '');
      if (!file.startsWith(`${root}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile() || !fs.realpathSync(file).startsWith(`${fs.realpathSync(root)}${path.sep}`) || item.sha256 !== sha256File(file)) return null;
      refs.push(item.path);
    }
    const demo = read(artifactFile(run.runDir, state.artifacts.runtimeDemo));
    if (demo.kind === 'interactive-ui-prototype') {
      const baselineRef = state.artifacts.runtimeVisualBaseline, sourceLockRef = state.artifacts.runtimeSourceLock;
      const baselineFile = artifactFile(run.runDir, baselineRef), sourceLockFile = artifactFile(run.runDir, sourceLockRef);
      if (!baselineFile || !sourceLockFile) return null;
      const baseline = read(baselineFile);
      if (!Array.isArray(baseline.screenCaptures) || !baseline.screenCaptures.length || baseline.sourceLockHash !== sha256File(sourceLockFile)) return null;
      refs.push(baselineRef, sourceLockRef);
      if (!Array.isArray(baseline.journeyCaptures) || !baseline.journeyCaptures.length) return null;
      const captureFile = artifactFile(run.runDir, demo.interactionEvidence?.path);
      if (!captureFile || sha256File(captureFile) !== demo.interactionEvidence.sha256) return null;
      const captured = read(captureFile), journeys = manifest.interactionContract?.journeys;
      if (!Array.isArray(journeys) || !Array.isArray(captured.interactiveDemo?.journeys) || baseline.journeyCaptures.length !== journeys.length || baseline.screenCaptures.length !== captured.evidence?.length) return null;
      if (!journeys.every(journey => {
        const baselineMatches = baseline.journeyCaptures.filter(item => item.id === journey.id);
        const evidenceMatches = captured.interactiveDemo.journeys.filter(item => item.id === journey.id);
        const item = baselineMatches[0], proof = evidenceMatches[0];
        return baselineMatches.length === 1 && evidenceMatches.length === 1 && item.kind === journey.kind && item.task === journey.task && item.route === journey.route && item.url === proof.url && item.finalUrl === proof.finalUrl && item.viewport === proof.viewport && JSON.stringify(item.screenshot) === JSON.stringify(proof.screenshot) && JSON.stringify(item.dom) === JSON.stringify(proof.dom);
      })) return null;
      if (!captured.evidence.every(screen => {
        const matches = baseline.screenCaptures.filter(item => item.id === screen.id), item = matches[0];
        return matches.length === 1 && item.url === screen.url && item.viewport === screen.viewport && item.screenshot?.path === screen.screenshot && item.dom?.path === screen.domHtml;
      })) return null;
      for (const capture of [...baseline.screenCaptures, ...baseline.journeyCaptures]) for (const proof of [capture.screenshot, capture.dom]) {
        const file = artifactFile(run.runDir, proof?.path);
        if (!file || !fs.realpathSync(file).startsWith(`${fs.realpathSync(run.runDir)}${path.sep}`) || sha256File(file) !== proof.sha256) return null;
        refs.push(proof.path);
      }
      if (state.artifacts.visualScreenReferences) {
        const indexFile = artifactFile(run.runDir, state.artifacts.visualScreenReferences);
        if (!indexFile) return null;
        const index = read(indexFile), seen = new Set();
        if (!Array.isArray(index.entries) || !index.entries.length) return null;
        refs.push(state.artifacts.visualScreenReferences);
        for (const entry of index.entries) {
          const key = `${entry.kind}:${entry.id}`, file = artifactFile(run.runDir, entry.path);
          if (seen.has(key) || !file || !fs.realpathSync(file).startsWith(`${fs.realpathSync(run.runDir)}${path.sep}`) || sha256File(file) !== entry.sha256) return null;
          seen.add(key);
          const visual = read(file), evidence = visual.demoEvidence;
          if (visual.demoCapture?.kind !== entry.kind || visual.demoCapture?.id !== entry.id || !evidence?.route || !evidence?.viewport) return null;
          const width = Number(evidence.viewport.split('x')[0]), viewport = width < 768 ? 'mobile' : width < 1100 ? 'tablet' : 'desktop';
          const binding = bindStitchScreen(run.runDir, { screenId: entry.id, demoCapture: visual.demoCapture, route: evidence.route, viewport, state: entry.kind === 'screen' ? 'initial' : `journey:${entry.id}` }, baseline);
          if (JSON.stringify(binding) !== JSON.stringify(evidence) || visual.referenceImage?.sha256 !== binding.screenshot.sha256 || !pass(evidenceFor(visual, fs.readFileSync(artifactFile(run.runDir, binding.dom.path), 'utf8')))) return null;
          refs.push(entry.path);
        }
      }
    }
    return [...new Set(refs)];
  } catch { return null; }
}
// A confirmation is a durable, source-bound user decision, not a presentation receipt.
function confirmedDemoReceipt(root, run, state, sessionId = null) {
  if (!runtimeDemoPresentationReady(root, run, state, sessionId)) return null;
  const presentationFile = artifactFile(run.runDir, state.artifacts?.runtimeDemoPresentation);
  const presentation = read(presentationFile);
  const refs = demoConfirmationReferences(run, state);
  if (!refs) return null;
  const dir = path.join(run.runDir, 'approvals');
  if (!fs.existsSync(dir)) return null;
  for (const name of fs.readdirSync(dir).filter(name => name.startsWith('demo-') && name.endsWith('.json')).sort().reverse()) {
    try {
      const receipt = read(path.join(dir, name));
      if (receipt.schemaVersion !== '3.0' || receipt.type !== 'runtime-demo-confirmation' || receipt.status !== 'approved' || receipt.projectId !== projectId(root) || receipt.runId !== run.runId || receipt.sessionId !== presentation.sessionId || (sessionId && receipt.sessionId !== sessionId) || Number(receipt.confirmationEpoch || 0) !== confirmationEpoch(state, 'demo')) continue;
      if (!Array.isArray(receipt.artifactHashes)) continue;
      // Page references created after the Demo decision are derived from the
      // already confirmed screenshots and DOM and are validated above. Do not
      // reinterpret them as content that the user was previously shown.
      let requiredRefs = refs;
      const indexRef = state.artifacts?.visualScreenReferences;
      if (indexRef && !receipt.artifactHashes.some(item => item.path === indexRef)) {
        const index = read(artifactFile(run.runDir, indexRef));
        const derived = new Set([indexRef, ...(index.entries || []).map(item => item.path)]);
        requiredRefs = refs.filter(ref => !derived.has(ref));
      }
      if (!requiredRefs.every(ref => receipt.artifactHashes.some(item => item.path === ref && artifactFile(run.runDir, ref) && item.sha256 === hashFile(artifactFile(run.runDir, ref))))) continue;
      return path.join('approvals', name);
    } catch { /* stale or incomplete receipts are never approvals */ }
  }
  return null;
}
// This is only a reason to preserve an existing decision during recovery;
// it never grants implementation or Gate authority under the new contract.
function intactRecordedDemoDecision(root, run, state) {
  try {
    const presentation = read(artifactFile(run.runDir, state.artifacts?.runtimeDemoPresentation));
    const required = demoConfirmationReferences(run, state);
    if (!required) return false;
    const directory = path.join(run.runDir, 'approvals');
    for (const name of fs.readdirSync(directory).filter(item => /^demo-.*\.json$/.test(item))) {
      const file = artifactFile(run.runDir, path.join('approvals', name)); if (!file) continue;
      const receipt = read(file), entries = receipt.artifactHashes;
      if (receipt.schemaVersion !== '3.0' || receipt.type !== 'runtime-demo-confirmation' || receipt.status !== 'approved' || receipt.projectId !== projectId(root) || receipt.runId !== run.runId || receipt.sessionId !== presentation.sessionId || Number(receipt.confirmationEpoch || 0) !== confirmationEpoch(state, 'demo') || !/^(?:确认(?:交互式)?\s*demo(?:\s*(?:无问题|没问题|符合预期))?|demo\s*(?:确认|无问题|没问题|符合预期)|确认(?:交互式)?原型)$/i.test(String(receipt.userUtterance || '').trim()) || !Array.isArray(entries) || !entries.length) continue;
      const hashes = new Map(); let valid = true;
      for (const item of entries) { const target = artifactFile(run.runDir, item?.path); if (!target || hashes.has(item.path) || item.sha256 !== hashFile(target)) { valid = false; break; } hashes.set(item.path, item.sha256); }
      // References derived later from the already approved screenshots were
      // never part of the original decision. Their integrity was checked by
      // demoConfirmationReferences; do not require a retroactive signature.
      let requiredRefs = required;
      const indexRef = state.artifacts?.visualScreenReferences;
      if (valid && indexRef && !hashes.has(indexRef)) {
        const index = read(artifactFile(run.runDir, indexRef));
        const derived = new Set([indexRef, ...(index.entries || []).map(item => item.path)]);
        requiredRefs = required.filter(ref => !derived.has(ref));
      }
      if (valid && requiredRefs.every(ref => hashes.has(ref))) return path.join('approvals', name);
    }
  } catch { /* Missing or invalid historical evidence never grants authority. */ }
  return false;
}
function intactVisualPlanDecision(root, run, state) {
  try {
    if (!state.locks?.visualPlanApproved || state.gates?.gate1?.status !== 'passed' || !usesCombinedPlan(state)) return false;
    const refs = (state.gates.gate1.evidence || []).filter(ref => /^approvals\/visual-plan-[^/]+\.json$/.test(ref));
    if (refs.length !== 1) return false;
    const file = artifactFile(run.runDir, refs[0]), receipt = read(file), entries = receipt.artifactHashes;
    if (receipt.schemaVersion !== '3.0' || receipt.gate !== 'visual-plan' || receipt.status !== 'approved' || receipt.scope !== 'requirements-and-visual-plan' || receipt.projectId !== projectId(root) || receipt.runId !== run.runId || Number(receipt.confirmationEpoch || 0) !== confirmationEpoch(state, 'visual-plan') || !Array.isArray(entries) || !entries.length) return false;
    const seen = new Set();
    for (const item of entries) { const target = artifactFile(run.runDir, item?.path); if (!target || seen.has(item.path) || hashFile(target) !== item.sha256) return false; seen.add(item.path); }
    if (![state.artifacts?.visualExecutionPlan, state.artifacts?.visualPlanPresentation, state.artifacts?.intentBrief, state.artifacts?.deliveryContract].every(ref => ref && seen.has(ref))) return false;
    const legacy = receipt.presentation?.renderPolicy === 'concise-issues-changes-and-style-sources';
    const rendered = combinedPlanPresentation(state, run.runDir, { legacy });
    if (!rendered || receipt.presentation?.renderPolicy !== rendered.renderPolicy || receipt.presentation.sha256 !== sha256Text(rendered.content)) return false;
    return refs[0];
  } catch { return false; }
}
function hasRecordedDemoDecision(runDir) {
  try { return fs.readdirSync(path.join(runDir, 'approvals')).some(name => /^demo-.*\.json$/.test(name)); }
  catch { return true; }
}
function pendingLegacyDemoApproval(root, run, state) {
  if (state.deliveryRoute || state.locks?.stitchApproved || state.locks?.stitchSkipped || hasRecordedDemoDecision(run.runDir)) return false;
  if (!intactVisualPlanDecision(root, run, state) || !runtimeDemoPresentationReady(root, run, state, null, { allowUnverifiedInteractive: true }) || !demoConfirmationReferences(run, state)) return false;
  return ['runtimeDemo', 'visualSandboxRuntime', 'visualSandboxFiles', 'designCandidates', 'visualReference', 'gate1VisualOutput'].every(name => { const file = artifactFile(run.runDir, state.artifacts?.[name]); return file && actionOutputReceiptFor(run.runDir, file, 'generate_visual', true); });
}
function legacyDemoRecaptureCurrent(state, runDir) {
  if (!runDir || state.gates?.gate1?.status !== 'passed' || !state.locks?.effectApproved || !usesCombinedPlan(state)) return false;
  try {
    const root = path.dirname(path.dirname(path.dirname(runDir))), run = { runDir, runId: state.runId };
    const demoApproval = intactRecordedDemoDecision(root, run, state), visualApproval = intactVisualPlanDecision(root, run, state);
    if (!demoApproval && !(visualApproval && pendingLegacyDemoApproval(root, run, state))) return false;
    const demoFile = artifactFile(runDir, state.artifacts?.runtimeDemo), demo = read(demoFile);
    const originalFile = artifactFile(runDir, demo.interactionEvidence?.path);
    if (!originalFile || sha256File(originalFile) !== demo.interactionEvidence.sha256) return false;
    for (const { receipt } of operationRecords(runDir)) {
      if (receipt.action !== 'recapture_legacy_demo' || receipt.script !== 'legacy-demo-recapture-run.mjs' || receipt.status !== 'succeeded') continue;
      for (const [reference, digest] of Object.entries(receipt.outputFileHashes || {})) {
        if (!/^evidence\/legacy-demo-recapture\/[a-f0-9-]{36}\/binding\.json$/.test(reference.split(path.sep).join('/'))) continue;
        const file = artifactFile(runDir, reference); if (!file || sha256File(file) !== digest || !ledgerBoundOutput(runDir, receipt, reference, digest, true)) continue;
        const binding = read(file), captureFile = artifactFile(runDir, binding.recapture?.path);
        const approval = binding.approvalKind === 'visual-plan' ? visualApproval : demoApproval, approvalFile = artifactFile(runDir, approval);
        if (!approval || (binding.approvalKind === 'visual-plan' && hasRecordedDemoDecision(runDir) && !demoApproval)) continue;
        if (binding.schemaVersion !== '1.0' || binding.type !== 'legacy-demo-recapture' || binding.status !== 'captured' || binding.runId !== state.runId || binding.approval?.path !== approval || binding.approval.sha256 !== sha256File(approvalFile) || binding.originalDemo?.path !== state.artifacts.runtimeDemo || binding.originalDemo.sha256 !== sha256File(demoFile) || binding.originalCapture?.path !== demo.interactionEvidence.path || binding.originalCapture.sha256 !== sha256File(originalFile) || !captureFile || binding.recapture.sha256 !== sha256File(captureFile) || receipt.outputFileHashes?.[binding.recapture.path] !== binding.recapture.sha256 || !ledgerBoundOutput(runDir, receipt, binding.recapture.path, binding.recapture.sha256, true)) continue;
        try { validateLegacyDemoRecapture(runDir, read(originalFile), read(captureFile)); return true; }
        catch { /* An invalid older recapture must not hide a later valid one. */ }
      }
    }
  } catch { /* Missing, stale or uncontrolled supplemental evidence grants nothing. */ }
  return false;
}
function legacyDemoRecaptureRequired(state, runDir) {
  try {
    if (legacyDemoRecaptureCurrent(state, runDir)) return false;
    const demo = read(artifactFile(runDir, state.artifacts?.runtimeDemo));
    const capture = read(artifactFile(runDir, demo.interactionEvidence?.path));
    const journeys = capture.interactiveDemo?.journeys, screens = capture.evidence;
    if (!Array.isArray(journeys) || !journeys.length || !Array.isArray(screens) || !screens.length) return false;
    if (journeys.some(item => item.failedResources !== undefined && (!Array.isArray(item.failedResources) || item.failedResources.length)) || screens.some(item => item.resourceObservation && (item.resourceObservation.status !== 'passed' || !Array.isArray(item.resourceObservation.failedResources) || item.resourceObservation.failedResources.length || !Array.isArray(item.resourceObservation.blockedRequests) || item.resourceObservation.blockedRequests.length))) return false;
    return journeys.some(item => item.failedResources === undefined || item.controlInventoryVersion !== '1.2') || screens.some(item => !item.resourceObservation || !item.controlInventory);
  } catch { return false; }
}
function confirmedPreGateLegacyRecaptureRequired(state, runDir) {
  if (!runDir || state.lifecycle !== 'active' || !usesCombinedPlan(state) || state.gates?.gate1?.status !== 'passed' || state.gates?.gate2?.status === 'passed' || !state.locks?.effectApproved || interactiveDemoReady(state, runDir)) return false;
  const root = path.dirname(path.dirname(path.dirname(runDir)));
  const run = { runDir, runId: state.runId };
  return Boolean((intactRecordedDemoDecision(root, run, state) || pendingLegacyDemoApproval(root, run, state)) && legacyDemoRecaptureRequired(state, runDir));
}
function unresolvedPostGateRecovery(runDir, state) {
  if (!runDir || !usesCombinedPlan(state) || state.gates?.gate2?.status !== 'passed' || !state.locks?.implementationAllowed || postGateImplementationCurrent(state, runDir)) return null;
  const root = path.dirname(path.dirname(path.dirname(runDir)));
  const decision = intactRecordedDemoDecision(root, { runDir, runId: state.runId }, state);
  if (!decision) return null;
  const latest = operationRecords(runDir).filter(item => item.receipt?.action === 'recover' && item.receipt?.script === 'apex-recover.mjs' && ['succeeded', 'failed', 'interrupted'].includes(item.receipt.status)).sort((a, b) => String(b.receipt.finishedAt || b.receipt.startedAt || '').localeCompare(String(a.receipt.finishedAt || a.receipt.startedAt || '')))[0];
  if (!latest || latest.receipt.status !== 'succeeded') return null;
  try {
    const outcome = JSON.parse(latest.receipt.stdout);
    if (outcome.reconciliation?.status !== 'consistent' || Number(outcome.reconciliation.revision) !== Number(state.revision)) return null;
    let verificationGap = 'current Demo presentation or implementation seal evidence is incomplete';
    try {
      const demo = read(artifactFile(runDir, state.artifacts?.runtimeDemo));
      const capture = read(artifactFile(runDir, demo.interactionEvidence?.path));
      verifyDemoInteractions(runDir, capture, demo.url, { requireJourneyLocation: true });
    } catch (error) { verificationGap = String(error.message || error).slice(0, 300); }
    return { kind: 'recovery-incomplete', category: 'post-gate-evidence-migration', action: 'recover', script: 'apex-recover.mjs', operationReceipt: path.relative(runDir, latest.path), exitCode: 0, observedError: 'The recorded Demo decision and its bound files are intact, but the current post-Gate evidence requirements remain unsatisfied after recovery. Preserve the existing decision and inspect the missing evidence before continuing.', verificationGap, retainedDecision: decision, retryPolicy: 'do not repeat an unchanged recovery or revoke the existing decision automatically; reconcile or rebuild the missing evidence without changing the confirmed Demo' };
  } catch { return null; }
}
function confirmRuntimeDemo(root, run, sessionId, confirmationId, utterance) {
  const state = stateOf(run.runDir);
  const accepted = /^(?:确认(?:交互式)?\s*demo(?:\s*(?:无问题|没问题|符合预期))?|demo\s*(?:确认|无问题|没问题|符合预期)|确认(?:交互式)?原型)$/i;
  if (!confirmationId || !accepted.test(String(utterance || '').trim())) fail('explicit confirmation of the current Demo is required');
  if (!usesCombinedPlan(state) || state.lifecycle !== 'active' || !state.locks?.effectApproved || state.deliveryRoute || state.locks?.stitchApproved || state.locks?.stitchSkipped || !runtimeDemoPresentationReady(root, run, state, sessionId)) fail('Demo confirmation is unavailable until the current Demo has been presented');
  const refs = demoConfirmationReferences(run, state);
  if (!refs) fail('Demo confirmation requires current baseline artifacts and unchanged sandbox files');
  const hashes = decisionArtifactHashes(run, [], refs);
  const relative = path.join('approvals', `demo-${confirmationId.replace(/[^A-Za-z0-9._-]/g, '_')}.json`);
  const file = path.join(run.runDir, relative);
  const receipt = { schemaVersion: '3.0', type: 'runtime-demo-confirmation', status: 'approved', confirmationId, projectId: projectId(root), runId: run.runId, sessionId, confirmationEpoch: confirmationEpoch(state, 'demo'), userUtterance: utterance, approvedAt: now(), artifactHashes: hashes };
  if (fs.existsSync(file)) {
    const prior = read(file);
    if (prior.confirmationId !== confirmationId || prior.userUtterance !== utterance || prior.sessionId !== sessionId || Number(prior.confirmationEpoch || 0) !== confirmationEpoch(state, 'demo') || JSON.stringify(prior.artifactHashes) !== JSON.stringify(hashes)) fail('Demo confirmation id already belongs to a different decision or baseline');
  } else {
    write(file, receipt);
    appendEvent(run.runDir, { type: 'runtime-demo-confirmed', sessionId, confirmationId, receipt: relative });
  }
  return { receipt: relative, ...routerState(root, { ...run, state }, sessionId) };
}
function presentRuntimeDemo(root, run, sessionId, authorizationRef, presentationId, surface, fallbackReason) {
  if (!authorizationRef || !presentationId) fail('runtime Demo presentation requires a current present_runtime_demo authorization and presentation id');
  verifyAuthorization(root, run, sessionId, authorizationRef, 'present_runtime_demo');
  const state = stateOf(run.runDir);
  if (state.lifecycle !== 'active' || !state.locks?.effectApproved || state.deliveryRoute || state.locks?.stitchApproved || state.locks?.stitchSkipped) fail('runtime Demo presentation is available only after Demo registration and before a delivery route is applied');
  const runtimeDemoFile = artifactFile(run.runDir, state.artifacts?.runtimeDemo);
  const runtimeFile = artifactFile(run.runDir, state.artifacts?.visualSandboxRuntime);
  const sandboxFiles = artifactFile(run.runDir, state.artifacts?.visualSandboxFiles);
  if (!runtimeDemoFile || !runtimeFile || !sandboxFiles) fail('runtime Demo presentation requires current run-local Demo, runtime, and sandbox manifest artifacts');
  const demo = read(runtimeDemoFile), runtime = read(runtimeFile), manifest = read(sandboxFiles);
  const sandboxRoot = demoSandboxRoot(run.runDir, manifest);
  const runtimeRoot = path.resolve(fs.realpathSync(run.runDir), runtime.runtimeRoot || '');
  const url = String(demo.url || '');
  if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url) || url !== runtime.url || runtime.status !== 'running' || runtimeRoot !== sandboxRoot) fail('runtime Demo must be presented from this Run visual-sandbox HTTP URL; file:// URLs, formal project services, and non-run-local sources are forbidden');
  if (demo.kind === 'interactive-ui-prototype' && !interactiveDemoReady(state, run.runDir)) fail('interactive Demo evidence is missing or stale; rebuild before presenting');
  const presentation = { surface: surface || (demo.chatPreview ? 'chat-inline' : 'browser-panel'), ...(demo.chatPreview ? { fragment: demo.chatPreview } : {}), ...(fallbackReason ? { fallbackReason } : {}) };
  if (presentation.surface === 'chat-inline') presentation.deliveryEvidence = 'prepared-for-host-final-response';
  try { verifyChatPresentation(run.runDir, demo, manifest, presentation); } catch (error) { fail(error.message); }
  const safeId = presentationId.replace(/[^A-Za-z0-9._-]/g, '_');
  const relative = path.join('presentations', `runtime-demo-${safeId}.json`);
  const receipt = { schemaVersion: '3.0', type: 'runtime-demo-presentation', projectId: projectId(root), runId: run.runId, sessionId, presentationId, presentedAt: now(), url, presentation,
    runtimeDemo: { path: path.relative(run.runDir, runtimeDemoFile), sha256: sha256File(runtimeDemoFile) },
    visualSandboxRuntime: { path: path.relative(run.runDir, runtimeFile), sha256: sha256File(runtimeFile) },
    visualSandboxFiles: { path: path.relative(run.runDir, sandboxFiles), sha256: sha256File(sandboxFiles) } };
  write(path.join(run.runDir, relative), receipt);
  state.artifacts.runtimeDemoPresentation = relative; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  appendEvent(run.runDir, { type: 'runtime-demo-presented', sessionId, presentationId, receipt: relative, url });
  applyPendingDeliveryRouteAfterRuntimeDemoPresentation(root, run, sessionId);
  return { receipt: relative, presentation: { ...demoPresentation(run.runDir, demo, presentation.surface), ...presentation }, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}
function applyPendingDeliveryRouteAfterRuntimeDemoPresentation(root, run, sessionId) {
  // A queued direct-code instruction is accepted only after the same current
  // Run's HTTP Demo has actually been displayed and durably recorded.
  const registered = stateOf(run.runDir);
  if (!usesCombinedPlan(registered) && registered.pendingDeliveryRoute === 'direct-code') {
    const intent = registered.pendingDeliveryRouteReceipt;
    if (!intent) fail('pending direct-code route is missing its decision receipt');
    if (!runtimeDemoPresentationReady(root, run, registered, sessionId)) fail('pending direct-code route cannot apply before the current run-local Demo presentation receipt exists');
    skipStitchStage(root, { ...run, state: registered }, sessionId, 'pending-direct-code-route', `apply registered direct-code route intent: ${intent}`, [intent]);
    appendEvent(run.runDir, { type: 'pending-delivery-route-applied-after-runtime-demo-presentation', sessionId, route: 'direct-code', intent });
  }
}
function gate1PresentationRegistrationReady(runDir, state) {
  const reference = state.artifacts?.gate1PresentationRegistration;
  const file = artifactFile(runDir, reference);
  if (!file) return false;
  try {
    const receipt = read(file);
    const presentation = artifactFile(runDir, state.artifacts?.gate1Presentation);
    const manifest = artifactFile(runDir, state.artifacts?.gate1PresentationManifest);
    return receipt.schemaVersion === '3.0' && receipt.type === 'gate1-presentation-registration'
      && receipt.runId === state.runId && receipt.presentation?.sha256 === sha256File(presentation)
      && receipt.manifest?.sha256 === sha256File(manifest);
  } catch { return false; }
}
function registerGate1Presentation(root, run, sessionId, authorizationRef) {
  if (!authorizationRef) fail('Gate 1 presentation registration requires a current analyze_requirement Router authorization');
  verifyAuthorization(root, run, sessionId, authorizationRef, 'analyze_requirement');
  const state = stateOf(run.runDir);
  if (state.lifecycle !== 'active' || state.gates?.gate1?.status === 'passed') fail('Gate 1 presentation registration is only available before Gate 1 approval');
  if (state.track === 'existing' && !existingVisualBaselineStatus(run.runDir, state).ready) fail('Gate 1 presentation registration requires a current Existing formal-code and browser baseline');
  if (!gate1PrerequisitesReady(state, run.runDir)) fail('Gate 1 presentation registration requires all automatic requirement, API/domain, baseline, experience, and role-advisory prerequisites');
  const presentation = artifactFile(run.runDir, state.artifacts?.gate1Presentation);
  const manifest = artifactFile(run.runDir, state.artifacts?.gate1PresentationManifest);
  if (!presentation || !manifest || !gate1PresentationReady(state, run.runDir)) fail('Gate 1 presentation registration requires a complete current eight-section presentation and manifest');
  const presentationOperation = actionOutputReceiptFor(run.runDir, presentation, 'analyze_requirement', true);
  const manifestOperation = actionOutputReceiptFor(run.runDir, manifest, 'analyze_requirement', true);
  if (!presentationOperation || !manifestOperation) fail('Gate 1 presentation and manifest must be unchanged outputs of a successful controlled analyze_requirement operation');
  const receipt = {
    schemaVersion: '3.0', type: 'gate1-presentation-registration', projectId: projectId(root), runId: run.runId, sessionId, registeredAt: now(),
    presentation: { path: path.relative(run.runDir, presentation), sha256: sha256File(presentation), operationReceipt: path.relative(run.runDir, presentationOperation.path) },
    manifest: { path: path.relative(run.runDir, manifest), sha256: sha256File(manifest), operationReceipt: path.relative(run.runDir, manifestOperation.path) }
  };
  const relative = path.join('registrations', `gate1-presentation-${Date.now()}.json`); write(path.join(run.runDir, relative), receipt);
  state.artifacts.gate1PresentationRegistration = relative; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  appendEvent(run.runDir, { type: 'gate1-presentation-registered', sessionId, receipt: relative });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}
function registrationReceipts(runDir, type, runId, sessionId) {
  const directory = path.join(runDir, 'registrations');
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory)
    .filter(name => name.endsWith('.json'))
    .map(name => ({ relative: path.join('registrations', name), file: path.join(directory, name) }))
    .map(item => ({ ...item, receipt: (() => { try { return read(item.file); } catch { return null; } })() }))
    .filter(item => item.receipt?.schemaVersion === '3.0' && item.receipt?.type === type && item.receipt?.runId === runId && item.receipt?.sessionId === sessionId)
    .sort((left, right) => String(right.receipt.registeredAt || '').localeCompare(String(left.receipt.registeredAt || '')));
}
function runtimeDemoRegistrationReceiptReady(runDir, state, receipt, currentProjectId) {
  if (!receipt || receipt.projectId !== currentProjectId || !Array.isArray(receipt.artifacts)) return false;
  const required = ['runtimeDemo', 'designCandidates', 'visualReference', 'gate1VisualOutput'];
  if (receipt.artifacts.length !== required.length || receipt.artifacts.some(item => !required.includes(item.artifact))) return false;
  return receipt.artifacts.every(item => {
    const file = artifactFile(runDir, state.artifacts?.[item.artifact]);
    const operation = file && actionOutputReceiptFor(runDir, file, 'generate_visual', true);
    return file && item.path === path.relative(runDir, file) && item.sha256 === sha256File(file)
      && operation && item.operationReceipt === path.relative(runDir, operation.path);
  });
}
function gate1PresentationRegistrationReceiptReady(runDir, state, receipt, currentProjectId) {
  const presentation = artifactFile(runDir, state.artifacts?.gate1Presentation);
  const manifest = artifactFile(runDir, state.artifacts?.gate1PresentationManifest);
  const presentationOperation = presentation && actionOutputReceiptFor(runDir, presentation, 'analyze_requirement', true);
  const manifestOperation = manifest && actionOutputReceiptFor(runDir, manifest, 'analyze_requirement', true);
  return receipt?.projectId === currentProjectId && receipt?.presentation?.path === (presentation && path.relative(runDir, presentation))
    && receipt.presentation?.sha256 === (presentation && sha256File(presentation))
    && receipt.presentation?.operationReceipt === (presentationOperation && path.relative(runDir, presentationOperation.path))
    && receipt?.manifest?.path === (manifest && path.relative(runDir, manifest))
    && receipt.manifest?.sha256 === (manifest && sha256File(manifest))
    && receipt.manifest?.operationReceipt === (manifestOperation && path.relative(runDir, manifestOperation.path));
}
function recoverRecordedRegistration(root, run, sessionId) {
  let state = stateOf(run.runDir);
  if (['cancelled', 'handed-off'].includes(state.lifecycle)) return null;
  // Receipt write precedes state mutation.  Replaying only a receipt whose
  // hashes, operation outputs, project/run/session and artifact paths still
  // match makes this recovery idempotent and rules out stale cross-run data.
  if (state.gates?.gate1?.status !== 'passed' && !gate1PresentationRegistrationReady(run.runDir, state)) {
    const candidate = registrationReceipts(run.runDir, 'gate1-presentation-registration', state.runId, sessionId)
      .find(item => gate1PresentationRegistrationReceiptReady(run.runDir, state, item.receipt, projectId(root)));
    if (candidate) {
      state.artifacts.gate1PresentationRegistration = candidate.relative;
      state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
      appendEvent(run.runDir, { type: 'gate1-presentation-registration-recovered', sessionId, receipt: candidate.relative });
      return { type: 'gate1-presentation-registration', receipt: candidate.relative };
    }
  }
  state = stateOf(run.runDir);
  if (state.gates?.gate1?.status === 'passed' && state.locks?.visualPlanApproved && !state.locks?.effectApproved) {
    const candidate = registrationReceipts(run.runDir, 'runtime-demo-registration', state.runId, sessionId)
      .find(item => runtimeDemoRegistrationReceiptReady(run.runDir, state, item.receipt, projectId(root)));
    if (candidate) {
      runControllerCommand('register', [run.runDir, 'runtimeDemo', state.artifacts.runtimeDemo]);
      appendEvent(run.runDir, { type: 'runtime-demo-registration-recovered', sessionId, receipt: candidate.relative, artifacts: candidate.receipt.artifacts.map(item => item.artifact) });
      return { type: 'runtime-demo-registration', receipt: candidate.relative };
    }
  }
  return null;
}
function ensureProject(root) {
  const file = path.join(root, '.apex', 'project.json');
  const expected = { schemaVersion: '3.0', projectId: projectId(root), projectRoot: root };
  fs.mkdirSync(path.join(root, '.apex', 'cache'), { recursive: true });
  const gitignore = path.join(root, '.apex', '.gitignore');
  if (!fs.existsSync(gitignore)) writeText(gitignore, "runs/\ncache/\nlocks/\nsessions/\n");
  if (fs.existsSync(file)) { const existing = read(file); if (existing.projectId !== expected.projectId || existing.projectRoot !== root) fail('project identity mismatch; refusing to mix APEX runs'); return existing; }
  write(file, { ...expected, createdAt: now() }); return expected;
}
function candidates(root) {
  const parent = path.join(root, '.apex', 'runs');
  if (!fs.existsSync(parent)) return [];
  return fs.readdirSync(parent, { withFileTypes: true }).filter(item => item.isDirectory() && fs.existsSync(path.join(parent, item.name, 'state.json'))).map(item => {
    const dir = path.join(parent, item.name); return { runId: item.name, runDir: dir, state: stateOf(dir) };
  }).sort((a, b) => String(b.state.updatedAt).localeCompare(String(a.state.updatedAt)));
}
function selectRun(root, requested) {
  if (requested) { const dir = runDir(root, requested); return { runId: requested, runDir: dir, state: stateOf(dir) }; }
  const active = candidates(root).filter(item => item.state.gates?.gate3?.status !== 'passed');
  if (!active.length) fail('no resumable run exists; use intake to create a project-local run');
  if (active.length > 1) { json({ status: 'selection-required', projectRoot: root, candidates: active.map(item => ({ runId: item.runId, phase: item.state.phase, updatedAt: item.state.updatedAt })) }); process.exit(2); }
  return active[0];
}
function artifactFile(runDir, reference) {
  if (!reference || typeof reference !== 'string') return null;
  const root = path.resolve(runDir);
  const file = path.resolve(root, reference);
  try {
    return file.startsWith(`${root}${path.sep}`) && fs.realpathSync(file).startsWith(`${fs.realpathSync(root)}${path.sep}`) && fs.statSync(file).isFile() ? file : null;
  } catch { return null; }
}
function failedImportScope(runDir, failure) {
  try {
    const receiptFile = artifactFile(runDir, failure.operationReceipt), operations = fs.realpathSync(path.join(runDir, 'operations'));
    if (!receiptFile || !fs.realpathSync(receiptFile).startsWith(`${operations}${path.sep}`)) return null;
    const receipt = read(receiptFile);
    if (receipt.status !== 'failed' || receipt.action !== 'collect_existing_baseline' || receipt.script !== 'existing-code-reference.mjs') return null;
    const root = fs.realpathSync(runDir), candidates = new Map();
    for (const [reference, expected] of Object.entries(receipt.inputFileHashes || {})) {
      const file = artifactFile(runDir, reference);
      if (!file || fs.statSync(file).size > 1024 * 1024 || sha256File(file) !== expected) continue;
      let input; try { input = read(file); } catch { continue; }
      if (!Array.isArray(input.routes) || !input.routes.length || !input.routes.every(item => typeof item === 'string' && item) || !Array.isArray(input.codeEntrypoints) || !input.codeEntrypoints.length || !input.codeEntrypoints.every(item => typeof item === 'string' && item)) continue;
      const canonical = path.relative(root, fs.realpathSync(file)).split(path.sep).join('/');
      candidates.set(canonical, { reference: canonical, sha256: expected });
    }
    return candidates.size === 1 ? [...candidates.values()][0] : null;
  } catch { return null; }
}
function prebaselineImportRoleState(runDir, state) {
  try {
    const inFlight = operationRecords(runDir).some(item => item.receipt?.action === 'collect_existing_baseline' && item.receipt.status === 'running' && item.receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF && (item.receipt?.prebaselineContext?.stage === 'prebaseline' || ['prebaseline-import-runtime.mjs', 'prebaseline-import-build.mjs'].includes(item.receipt.script)));
    if (inFlight) return { status: 'operation-wait' };
    const file = path.join(runDir, 'advisories', 'prebaseline', 'selection.json');
    if (!fs.existsSync(file)) return { status: 'select' };
    const selection = read(file);
    if (selection.selectedRoles?.[0]?.startsWith(`${PREBASELINE_REVIEWER_ID}-batch-`)) {
      const roles = selection.selectedRoles, jobs = new Map(agentRuntimeStatus(runDir).jobs.map(job => [job.jobId, job]));
      const active = roles.map(id => jobs.get(selection.agentJobs?.[id])).find(job => job?.status === 'running');
      const stale = () => ({ status: active ? 'wait' : 'repair', jobId: active?.jobId });
      const binding = selection.inputBindings?.find(item => item.artifact === 'unresolvedImportInspection'), projectRoot = path.resolve(runDir, '..', '..', '..');
      const inspectionFile = artifactFile(runDir, state.artifacts?.unresolvedImportInspection);
      if (!inspectionFile || binding?.path !== state.artifacts.unresolvedImportInspection || binding.sha256 !== sha256File(inspectionFile) || selection.registry?.sha256 !== sha256File(path.join(apexRoot, 'registry', 'agency-role-registry.json')) || !controlledOutput(runDir, 'advisories/prebaseline/selection.json', ['role-advisory.mjs'], [], ['collect_existing_baseline'])) return stale();
      let batches; try { batches = prebaselineReviewBatchPlan(runDir, projectRoot, binding.path).batches; } catch { return stale(); }
      if (JSON.stringify(roles) !== JSON.stringify(batches.map(batch => `${PREBASELINE_REVIEWER_ID}-batch-${batch.batch.index}`)) || Object.keys(selection.agentJobs || {}).length !== roles.length) return stale();
      const results = [], advisoryOutputs = [];
      for (const [index, roleId] of roles.entries()) {
        const job = jobs.get(selection.agentJobs[roleId]);
        if (!job || job.agentId !== roleId || job.stage !== 'prebaseline' || job.payload?.roleId !== roleId || job.payload?.reviewPolicy !== 'judgment-only-no-baseline-exception' || JSON.stringify(job.payload?.inputBindings) !== JSON.stringify(selection.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(batches[index])) return stale();
        if (job.status !== 'succeeded') continue;
        const advisoryRef = `advisories/prebaseline/${roleId}.json`, advisoryFile = artifactFile(runDir, advisoryRef);
        if (!advisoryFile || job.result?.advisory !== advisoryRef || job.result.sha256 !== sha256File(advisoryFile) || !controlledOutput(runDir, advisoryRef, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) return stale();
        results.push({ batchIndex: index + 1, reviews: read(advisoryFile).importReviews }); advisoryOutputs.push({ advisoryRef, advisoryHash: job.result.sha256 });
      }
      if (active) return { status: Number.isFinite(Date.parse(active.leaseExpiresAt)) && Date.parse(active.leaseExpiresAt) > Date.now() ? 'running' : 'wait', jobId: active.jobId, roleId: active.agentId };
      const next = roles.map(id => jobs.get(selection.agentJobs[id])).find(job => job.status !== 'succeeded');
      if (next) return { status: next.status !== 'queued' || !Number.isFinite(Date.parse(next.availableAt)) ? 'terminal' : Date.parse(next.availableAt) > Date.now() ? 'backoff' : 'record', jobId: next.jobId, roleId: next.agentId };
      validatePrebaselineReviewCoverage(runDir, projectRoot, binding.path, results);
      return { status: 'done', advisoryOutputs, reviewSummary: summarizePrebaselineReviews(results) };
    }
    const jobId = selection.agentJobs?.[PREBASELINE_REVIEWER_ID];
    if (typeof jobId !== 'string' || !jobId) return { status: 'repair' };
    const job = agentRuntimeStatus(runDir, jobId).jobs[0];
    const stale = () => ({ status: job?.status === 'running' || inFlight ? 'wait' : 'repair', jobId });
    const binding = selection.inputBindings?.find(item => item.artifact === 'unresolvedImportInspection');
    const inspectionFile = artifactFile(runDir, state.artifacts?.unresolvedImportInspection);
    if (!inspectionFile || binding?.path !== state.artifacts.unresolvedImportInspection || binding.sha256 !== sha256File(inspectionFile) || selection.registry?.sha256 !== sha256File(path.join(apexRoot, 'registry', 'agency-role-registry.json')) || JSON.stringify(selection.selectedRoles) !== JSON.stringify([PREBASELINE_REVIEWER_ID]) || !controlledOutput(runDir, 'advisories/prebaseline/selection.json', ['role-advisory.mjs'], [], ['collect_existing_baseline']) || !job || job.agentId !== PREBASELINE_REVIEWER_ID || job.stage !== 'prebaseline' || job.payload?.roleId !== PREBASELINE_REVIEWER_ID || JSON.stringify(job.payload?.inputBindings) !== JSON.stringify(selection.inputBindings)) return stale();
    if (job.status === 'running') return { status: Number.isFinite(Date.parse(job.leaseExpiresAt)) && Date.parse(job.leaseExpiresAt) > Date.now() ? 'running' : 'wait', jobId };
    if (job.status === 'queued') return { status: !Number.isFinite(Date.parse(job.availableAt)) ? 'terminal' : Date.parse(job.availableAt) > Date.now() ? 'backoff' : 'record', jobId };
    if (job.status !== 'succeeded') return { status: 'terminal', jobId };
    const advisoryRef = `advisories/prebaseline/${PREBASELINE_REVIEWER_ID}.json`, advisoryFile = artifactFile(runDir, advisoryRef);
    if (!advisoryFile || job.result?.advisory !== advisoryRef || job.result.sha256 !== sha256File(advisoryFile) || !controlledOutput(runDir, advisoryRef, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) return stale();
    const context = prebaselineReviewContext(runDir, path.resolve(runDir, '..', '..', '..'), binding.path).context;
    if (job.payload?.reviewPolicy !== 'judgment-only-no-baseline-exception' || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context)) return { status: 'repair', jobId };
    const reviews = read(advisoryFile).importReviews;
    validatePrebaselineImportReviews(runDir, path.resolve(runDir, '..', '..', '..'), binding.path, reviews);
    return { status: 'done', jobId, advisoryRef, advisoryHash: job.result.sha256, reviewSummary: summarizePrebaselineReviews([{ reviews }]) };
  } catch { return { status: 'repair' }; }
}
function prebaselineRuntimeObservation(runDir, binding) {
  try {
    const records = operationRecords(runDir).sort((a, b) => String(b.receipt?.finishedAt || '').localeCompare(String(a.receipt?.finishedAt || '')));
    for (const { receipt } of records) {
      if (receipt.status !== 'succeeded' || receipt.action !== 'collect_existing_baseline' || receipt.script !== 'prebaseline-import-runtime.mjs') continue;
      for (const [reference, digest] of Object.entries(receipt.outputFileHashes || {})) {
        if (!/^evidence\/prebaseline-runtime\/[a-f0-9-]{36}\.json$/.test(reference.split(path.sep).join('/'))) continue;
        const file = artifactFile(runDir, reference);
        if (!file || sha256File(file) !== digest || !ledgerBoundOutput(runDir, receipt, reference, digest, true)) continue;
        const observation = read(file);
        if (observation.schemaVersion === '1.0' && observation.type === 'prebaseline-runtime-observation' && observation.status === 'observed' && JSON.stringify(observation.binding) === JSON.stringify(binding) && Array.isArray(observation.routes) && Array.isArray(observation.sources)) {
          let needsReobservation = false, serviceCurrent = 'unverified', reobservationReason = null, resourceRetryLimitReached = false;
          try {
            const url = new URL(observation.origin), previous = observation.serviceProcesses?.before || observation.serviceProcess;
            if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port && url.pathname === '/' && !url.username && !url.password && !url.search && !url.hash && previous) {
              const current = observeLocalListener(Number(url.port), path.resolve(runDir, '..', '..', '..'));
              // A stable replacement listener is a changed input. If the first
              // observation straddled a restart, its after-listener can itself
              // be used for one fresh observation; an unchanged failure cannot.
              needsReobservation = Boolean(current && JSON.stringify(current) !== JSON.stringify(previous));
              if (needsReobservation) reobservationReason = 'listener-changed';
              if (current && !needsReobservation && observation.serviceOwnership === 'project-cwd-observed') serviceCurrent = 'verified';
            }
          } catch { /* An unavailable listener never authorizes a retry. */ }
          if (serviceCurrent === 'verified' && Array.isArray(observation.resourceProbes) && observation.resourceProbes.length > 0 && observation.resourceProbes.length <= 3) {
            try {
              const failed = new Set(observation.routes.flatMap(route => route.failedResources || []).filter(item => Number.isInteger(item.status) && item.status >= 400).map(item => item.path));
              const previous = observation.resourceProbes, paths = previous.map(item => item.path);
              const originalListener = observation.serviceProcesses?.before || observation.serviceProcess;
              let sameServiceObservations = 0;
              for (const record of records) {
                if (record.receipt?.status !== 'succeeded' || record.receipt?.script !== 'prebaseline-import-runtime.mjs' || record.receipt?.action !== 'collect_existing_baseline') continue;
                for (const [ref, expected] of Object.entries(record.receipt.outputFileHashes || {})) {
                  if (!/^evidence\/prebaseline-runtime\/[a-f0-9-]{36}\.json$/.test(ref)) continue;
                  const candidate = artifactFile(runDir, ref); if (!candidate || sha256File(candidate) !== expected || !ledgerBoundOutput(runDir, record.receipt, ref, expected, true)) continue;
                  const value = read(candidate);
                  if (JSON.stringify(value.binding) === JSON.stringify(binding) && value.origin === observation.origin && JSON.stringify(value.serviceProcesses?.before || value.serviceProcess) === JSON.stringify(originalListener) && Array.isArray(value.resourceProbes) && value.resourceProbes.length) sameServiceObservations++;
                }
              }
              resourceRetryLimitReached = sameServiceObservations >= 3;
              if (!resourceRetryLimitReached && new Set(paths).size === paths.length && previous.every(item => failed.has(item.path) && Number.isInteger(item.status))) {
                const probe = spawnSync(process.execPath, [path.join(apexRoot, 'scripts', 'prebaseline-resource-probe.mjs')], { input: JSON.stringify({ origin: observation.origin, paths }), encoding: 'utf8', timeout: 1800, maxBuffer: 16384 });
                const current = probe.status === 0 ? JSON.parse(probe.stdout) : null, url = new URL(observation.origin), listener = observeLocalListener(Number(url.port), path.resolve(runDir, '..', '..', '..'));
                if (Array.isArray(current) && current.length === previous.length && listener && JSON.stringify(listener) === JSON.stringify(observation.serviceProcesses?.before || observation.serviceProcess) && current.every((item, i) => item.path === previous[i].path && Number.isInteger(item.status)) && current.some((item, i) => item.status !== previous[i].status)) { needsReobservation = true; reobservationReason = 'failed-resource-status-changed'; }
              }
            } catch { /* Probe failures remain unknown and never authorize a retry. */ }
          }
          const coverage = prebaselineSourceCoverage(observation.sources);
          return { needsReobservation, ...(reobservationReason ? { reobservationReason } : {}), ...(resourceRetryLimitReached ? { resourceRetryLimitReached: true } : {}), status: 'observed-not-authorized', reference, sha256: digest, serviceOwnership: observation.serviceOwnership || 'unverified', serviceCurrent, routeCount: observation.routes.length, incompleteRoutes: observation.routes.filter(item => item.status !== 'observed').length, sourceCount: observation.sources.length, ...coverage, failedResources: observation.routes.reduce((sum, item) => sum + (item.failedResources?.length || 0), 0), pageErrors: observation.routes.reduce((sum, item) => sum + (item.pageErrors || 0), 0), consoleErrors: observation.routes.reduce((sum, item) => sum + (item.consoleErrors || 0), 0), blockedRequests: observation.routes.reduce((sum, item) => sum + (item.blockedRequests?.length || 0), 0), permitsBaseline: false };
        }
      }
    }
  } catch { /* Missing or stale observations do not grant an exception. */ }
  return null;
}
function prebaselineDeclaredBuild(runDir, state) {
  try {
    const root = path.dirname(path.dirname(path.dirname(runDir))), manifestFile = path.join(root, 'package.json'), inventoryRef = state.artifacts?.projectInventory, inventoryFile = artifactFile(runDir, inventoryRef);
    if (!inventoryFile || !controlledOutput(runDir, inventoryRef, ['project-intake.mjs'], [], ['collect_existing_baseline']) || !fs.realpathSync(manifestFile).startsWith(`${fs.realpathSync(root)}${path.sep}`)) return null;
    const manifest = read(manifestFile), inventory = read(inventoryFile), check = { id: 'package-build', command: 'npm run build' };
    if (!declaredVerificationCommand(check, inventory, manifest)) return null;
    return { command: check.command, manifestSha256: sha256File(manifestFile), inventory: inventoryRef, inventorySha256: sha256File(inventoryFile) };
  } catch { return null; }
}
function prebaselineBuildObservation(runDir, binding, runtime, build) {
  try {
    const matching = [];
    const records = operationRecords(runDir).sort((a, b) => String(b.receipt?.finishedAt || '').localeCompare(String(a.receipt?.finishedAt || '')));
    for (const { receipt } of records) {
      if (receipt.status !== 'succeeded' || receipt.action !== 'collect_existing_baseline' || receipt.script !== 'prebaseline-import-build.mjs') continue;
      for (const [reference, digest] of Object.entries(receipt.outputFileHashes || {})) {
        if (!/^evidence\/prebaseline-build\/[a-f0-9-]{36}\.json$/.test(reference.split(path.sep).join('/'))) continue;
        const file = artifactFile(runDir, reference); if (!file || sha256File(file) !== digest || !ledgerBoundOutput(runDir, receipt, reference, digest, true)) continue;
        const result = read(file);
        if (result.schemaVersion === '1.0' && result.type === 'prebaseline-build-observation' && result.status === 'observed' && JSON.stringify(result.binding) === JSON.stringify(binding) && result.runtime?.reference === runtime.reference && result.runtime.sha256 === runtime.sha256 && JSON.stringify(result.build) === JSON.stringify(build)) {
          matching.push({ result, reference, digest });
        }
      }
    }
    const current = matching[0];
    if (!current) return null;
    const { result, reference, digest } = current;
    let diagnostics;
    if (result.diagnostics) {
      const item = result.diagnostics, expected = reference.replace(/\.json$/, '.diagnostics.json'), file = item.reference === expected ? artifactFile(runDir, expected) : null;
      diagnostics = file && sha256File(file) === item.sha256 && controlledOutput(runDir, expected, ['prebaseline-import-build.mjs'], [], ['collect_existing_baseline']) ? { status: 'verified', reference: expected, sha256: item.sha256, complete: item.complete === true } : { status: 'unverified' };
    }
    const dependencyCurrent = prebaselineDependencyState(path.resolve(runDir, '..', '..', '..'));
    const comparable = Boolean(result.dependencyState && dependencyCurrent);
    const dependencyChanged = comparable && JSON.stringify(result.dependencyState) !== JSON.stringify(dependencyCurrent);
    const retryLimitReached = matching.length >= 3;
    const retryableChange = dependencyChanged && ['passed', 'failed-or-incomplete'].includes(result.buildStatus);
    return { status: dependencyChanged ? 'stale-dependency-state' : 'observed-not-authorized', dependencyStatus: comparable ? (dependencyChanged ? 'changed' : 'unchanged-root-only') : 'unverified', reference, sha256: digest, buildStatus: result.buildStatus, exitCode: result.exitCode, ...(diagnostics ? { diagnostics } : {}), ...(retryableChange && !retryLimitReached ? { needsReobservation: true, reobservationReason: 'dependency-root-changed' } : {}), ...(retryableChange && retryLimitReached ? { retryLimitReached: true } : {}), permitsBaseline: false };
  } catch { /* Uncontrolled or stale build results cannot authorize an exception. */ }
  return null;
}
function prebaselineIndependentReviewState(runDir, inputs) {
  try {
    const records = operationRecords(runDir);
    if (records.some(item => item.receipt?.script === 'prebaseline-independent-review.mjs' && item.receipt.status === 'running' && item.receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF)) return { status: 'wait' };
    const jobs = agentRuntimeStatus(runDir).jobs, token = inputs.sha256.slice(7, 27), project = path.resolve(runDir, '..', '..', '..');
    const staleQueued = jobs.filter(job => job.stage === 'prebaseline-independent' && job.status === 'queued' && job.payload?.reviewContext?.inputsSha256 !== inputs.sha256);
    if (staleQueued.length) return { status: 'repair', count: staleQueued.length };
    let supportedSites = 0, unresolvedSites = 0;
    for (let index = 1; index <= inputs.evidence.roleCount; index++) {
      const selectionRef = `advisories/prebaseline-independent/${token}/${index}.json`, selectionFile = artifactFile(runDir, selectionRef);
      if (!selectionFile) return { status: 'select', index };
      const context = prebaselineIndependentReviewBatchContext(runDir, project, inputs, index), selection = read(selectionFile), job = jobs.find(item => item.jobId === selection.jobId);
      if (!job || selection.stage !== 'prebaseline-independent' || selection.inputsSha256 !== inputs.sha256 || selection.batchIndex !== index || selection.contextHash !== sha256Text(JSON.stringify(context)) || selection.registrySha256 !== sha256File(path.join(apexRoot, 'registry', 'agency-role-registry.json')) || job.payload?.registrySha256 !== selection.registrySha256 || selection.agentId !== job.agentId || job.stage !== selection.stage || job.payload?.reviewPolicy !== 'independent-judgment-no-baseline-exception' || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context)) return { status: job?.status === 'running' ? 'wait' : 'invalid', index };
      if (!controlledOutput(runDir, selectionRef, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline'])) return { status: job.status === 'queued' ? 'select' : job.status === 'running' ? 'wait' : 'invalid', index, jobId: job.jobId };
      if (job.status === 'running') return { status: 'record', index, jobId: job.jobId, running: true };
      if (job.status === 'queued') return { status: !Number.isFinite(Date.parse(job.availableAt)) ? 'invalid' : Date.parse(job.availableAt) > Date.now() ? 'wait' : 'record', index, jobId: job.jobId };
      if (job.status !== 'succeeded') return { status: 'invalid', index, jobId: job.jobId, reason: String(job.error || `independent review job is ${job.status}`).slice(0, 1200) };
      const ref = `advisories/prebaseline-independent/${selection.agentId}.json`, file = artifactFile(runDir, ref);
      if (!file || job.result?.advisory !== ref || job.result.sha256 !== sha256File(file)) return { status: 'invalid', index, jobId: job.jobId };
      const advisory = read(file), verdict = validatePrebaselineIndependentReview(runDir, project, inputs, index, advisory.review, context);
      if (advisory.roleId !== selection.agentId || advisory.stage !== selection.stage || advisory.status !== verdict.status || advisory.inputsSha256 !== verdict.inputsSha256 || advisory.supportedSites !== verdict.supportedSites || advisory.unresolvedSites !== verdict.unresolvedSites || advisory.permitsBaseline !== false || JSON.stringify(advisory.inputBindings) !== JSON.stringify(context.inputBindings)) return { status: 'invalid', index, jobId: job.jobId };
      if (!controlledOutput(runDir, ref, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline'])) return { status: 'record', index, jobId: job.jobId, reconcile: true, review: ref };
      supportedSites += verdict.supportedSites; unresolvedSites += verdict.unresolvedSites;
    }
    return { status: 'done', batches: inputs.evidence.roleCount, supportedSites, unresolvedSites, permitsBaseline: false };
  } catch (error) { return { status: 'invalid', reason: String(error.message || error).slice(0, 1200) }; }
}
function pendingPrebaselineFailure(runDir, state, rootFailure) {
  const records = operationRecords(runDir).filter(item => item.receipt?.action === 'collect_existing_baseline' && ['succeeded', 'failed', 'interrupted'].includes(item.receipt.status)).sort((a, b) => String(b.receipt.finishedAt || b.receipt.startedAt || '').localeCompare(String(a.receipt.finishedAt || a.receipt.startedAt || '')));
  const laterRecords = [];
  for (const item of records) {
    const receipt = item.receipt;
    if (path.relative(runDir, item.path) === rootFailure?.operationReceipt) break;
    if (receipt.status === 'succeeded') { laterRecords.push(receipt); continue; }
    const context = receipt.prebaselineContext;
    const legacyAmbiguous = !context && ['role-advisory.mjs', 'agent-runtime.mjs'].includes(receipt.script);
    if (!legacyAmbiguous && (context?.stage !== 'prebaseline' || !['inspect-imports', 'capture', 'select', 'record', 'repair', 'rebudget', 'claim', 'skill', 'renew'].includes(context.command))) continue;
    if (context?.command === 'capture' && receipt.status !== 'interrupted' && laterRecords.some(record => record.script === 'existing-code-reference.mjs' && record.outputFileHashes?.['code-reference.json'] && ledgerBoundOutput(runDir, record, 'code-reference.json', record.outputFileHashes['code-reference.json']))) continue;
    if (context?.independent && receipt.status !== 'interrupted' && typeof context.independentRoleId === 'string' && /^[a-z0-9-]+$/.test(context.independentRoleId)) {
      const ref = `advisories/prebaseline-independent/${context.independentRoleId}.json`, file = artifactFile(runDir, ref), job = agentRuntimeStatus(runDir).jobs.find(item => item.agentId === context.independentRoleId && item.stage === 'prebaseline-independent');
      if (file && job?.status === 'succeeded' && job.result?.advisory === ref && job.result.sha256 === sha256File(file) && laterRecords.some(record => record.script === 'prebaseline-independent-review.mjs' && record.prebaselineContext?.command === 'record' && record.outputFileHashes?.[ref] === job.result.sha256 && ledgerBoundOutput(runDir, record, ref, job.result.sha256))) continue;
    }
    if (!context?.independent && receipt.status !== 'interrupted' && laterRecords.some(record => record.script === 'role-advisory.mjs' && record.prebaselineContext?.command === 'record')) {
      const role = prebaselineImportRoleState(runDir, state);
      const outputs = role.advisoryOutputs || [{ advisoryRef: role.advisoryRef, advisoryHash: role.advisoryHash }];
      if (role.status === 'done' && laterRecords.some(record => outputs.some(({ advisoryRef, advisoryHash }) => record.outputFileHashes?.[advisoryRef] === advisoryHash && ledgerBoundOutput(runDir, record, advisoryRef, advisoryHash)))) continue;
    }
    if (legacyAmbiguous) return { kind: receipt.status === 'interrupted' ? 'operation-interrupted' : 'operation-failed', category: 'prebaseline-review-failed', action: 'collect_existing_baseline', script: receipt.script, operationReceipt: path.relative(runDir, item.path), exitCode: receipt.exitCode ?? null, observedError: `${receipt.stderr || receipt.stdout || 'unclassified earlier operation failed'}`.trim().slice(0, 1200), retryPolicy: 'inspect the unclassified earlier receipt before continuing', changed: false, interrupted: receipt.status === 'interrupted', command: 'unknown' };
    const current = currentImportInspection(runDir, path.resolve(runDir, '..', '..', '..'), state.artifacts?.unresolvedImportInspection);
    const selection = artifactFile(runDir, 'advisories/prebaseline/selection.json');
    const selectionHash = selection ? sha256File(selection) : 'absent';
    let changed = current.inspection !== context.inspection || current.status !== context.inspectionStatus || (current.reason || null) !== context.inspectionReason || selectionHash !== context.selectionSha256 || (context.command === 'inspect-imports' && JSON.stringify(inspectionBoundaryState(runDir)) !== JSON.stringify(context.inspectionBoundary));
    for (const [reference, hash] of Object.entries(receipt.inputFileHashes || {})) { const file = artifactFile(runDir, reference); if (!file || sha256File(file) !== hash) changed = true; }
    return { kind: receipt.status === 'interrupted' ? 'operation-interrupted' : 'operation-failed', category: 'prebaseline-review-failed', action: 'collect_existing_baseline', script: receipt.script, operationReceipt: path.relative(runDir, item.path), exitCode: receipt.exitCode ?? null, signal: receipt.signal || null, ledgerIntegrity: receipt.ledgerIntegrity || null, observedError: `${receipt.stderr || receipt.stdout || 'prebaseline operation failed'}`.trim().slice(0, 1200), retryPolicy: 'reconcile the recorded attempt; retry only after the observed inputs change', changed, interrupted: receipt.status === 'interrupted', command: context.command, ...(context.command === 'capture' ? { reviewInputsSha256: context.reviewInputsSha256 } : {}) };
  }
  return null;
}
function changeScopeStatus(runDir, state, reference = null) {
  if (state.track !== 'existing' || !state.artifacts?.changeScope) return { ready: true, reason: null };
  const scopeFile = artifactFile(runDir, state.artifacts.changeScope);
  const codeReferenceFile = artifactFile(runDir, state.artifacts?.codeReference);
  if (!scopeFile || !codeReferenceFile) return { ready: false, reason: 'change scope and complete code reference are required together' };
  try {
    const scope = read(scopeFile);
    const codeReference = reference || read(codeReferenceFile);
    const referenceFiles = new Map((codeReference.files || []).map(item => [item.path, item.sha256]));
    const affectedTargets = new Set(scope.affected?.runtimeTargets || []);
    const protectedFiles = new Map((scope.protected?.files || []).map(item => [item.path, item.sha256]));
    if (![...affectedTargets].every(item => referenceFiles.has(item))) return { ready: false, reason: 'change scope contains a runtime target outside the frozen code reference' };
    for (const [file, hash] of referenceFiles) {
      if (affectedTargets.has(file)) continue;
      if (protectedFiles.get(file) !== hash) return { ready: false, reason: `change scope protected complement is stale for ${file}` };
    }
    if ([...protectedFiles.keys()].some(file => !referenceFiles.has(file) || affectedTargets.has(file))) return { ready: false, reason: 'change scope protection set is not the exact complement of the frozen code reference' };
  } catch { return { ready: false, reason: 'change scope artifacts are unreadable' }; }
  return { ready: true, reason: null };
}
function legacyConfirmedSnapshot(runDir, state) {
  try {
    if (state.track !== 'existing' || !usesCombinedPlan(state) || !state.locks?.visualPlanApproved || state.gates?.gate2?.status === 'passed') return null;
    const project = fs.realpathSync(path.resolve(runDir, '..', '..', '..')), root = fs.realpathSync(runDir);
    const file = artifactFile(runDir, state.artifacts?.codeReference), reference = read(file);
    if (reference.importInspection === 'literal-relative-script-v9') return null;
    if (!intactVisualPlanDecision(project, { runDir, runId: state.runId }, state)) return { ready: false, reason: 'original visual approval is missing or changed' };
    if (reference.complete !== true || fs.realpathSync(reference.projectRoot) !== project || !Array.isArray(reference.files) || !reference.files.length || !Array.isArray(reference.scope?.routes) || !reference.scope.routes.length || !Array.isArray(reference.scope?.entrypoints) || !reference.scope.entrypoints.length) return { ready: false, reason: 'original approved source reference is invalid' };
    for (const item of reference.files) {
      const source = fs.realpathSync(path.resolve(project, item.path)), copy = fs.realpathSync(path.resolve(root, item.copyPath));
      if (!source.startsWith(`${project}${path.sep}`) || !copy.startsWith(`${root}${path.sep}`) || sha256File(source) !== item.sha256 || sha256File(copy) !== item.sha256) return { ready: false, reason: `original approved source changed: ${item.path}` };
    }
    return { ready: true, routes: reference.scope.routes, entrypoints: reference.scope.entrypoints };
  } catch (error) { return { ready: false, reason: `original approved source cannot be checked: ${error.message}` }; }
}
function existingCodeReferenceFreshness(runDir, state) {
  if (state.track !== 'existing') return { ready: true, reason: null };
  const referenceFile = artifactFile(runDir, state.artifacts?.codeReference);
  const skeletonFile = artifactFile(runDir, state.artifacts?.pageSkeleton);
  if (!referenceFile || !skeletonFile) return { ready: false, reason: 'complete code reference and page skeleton are required' };
  try {
    const reference = read(referenceFile), skeleton = read(skeletonFile);
    const projectRoot = path.resolve(reference.projectRoot || path.join(runDir, '..', '..', '..'));
    if (reference.complete !== true || !reference.sourceTreeHash || !Array.isArray(reference.files) || !reference.files.length) return { ready: false, reason: 'code reference is not a complete source snapshot' };
    assertRecordedCodeReference(runDir, state.artifacts.codeReference);
    validateReviewedImportExceptions(runDir, projectRoot, reference, new Set(), { implementationAllowed: state.gates?.gate2?.status === 'passed' && state.locks?.implementationAllowed === true });
    const newResources = newlyAvailableResources(reference, projectRoot);
    if (newResources.length) return { ready: false, reason: `scoped source changed after code reference capture: previously unavailable resource ${newResources[0]}` };
    const newConfigs = newlyAvailableConfigs(reference, projectRoot);
    if (newConfigs.length) return { ready: false, reason: `scoped source changed after code reference capture: new entrypoint configuration ${newConfigs[0]}` };
    const newImports = newlyPreferredImports(reference, projectRoot);
    if (newImports.length) return { ready: false, reason: `scoped source changed after code reference capture: new higher-priority import ${newImports[0]}` };
    if (skeleton.sourceTreeHash !== reference.sourceTreeHash || !skeleton.skeletonHash || !Array.isArray(skeleton.nodes) || !skeleton.nodes.length) return { ready: false, reason: 'page skeleton does not bind the complete code reference' };
    for (const item of reference.files) {
      const source = path.resolve(projectRoot, item.path || ''); const copy = path.resolve(runDir, item.copyPath || '');
      if (!source.startsWith(`${projectRoot}${path.sep}`) || !copy.startsWith(`${path.resolve(runDir)}${path.sep}`) || !fs.existsSync(copy)) return { ready: false, reason: `scoped source or immutable snapshot is missing: ${item.path || '<unknown>'}` };
      if (!fs.existsSync(source)) return { ready: false, reason: `scoped source changed after code reference capture: missing ${item.path || '<unknown>'}` };
      if (sha256File(source) !== item.sha256 || sha256File(copy) !== item.sha256) return { ready: false, reason: `scoped source changed after code reference capture: ${item.path}` };
    }
    if (state.roleChain?.confirmationModel === 'two-confirmations' && reference.importInspection !== 'literal-relative-script-v9') {
      const project = path.dirname(path.dirname(path.dirname(runDir)));
      const approval = intactVisualPlanDecision(project, { runDir, runId: state.runId }, state);
      const supplement = approval && legacyExistingInspection(runDir, state);
      if (supplement?.reasonCode === 'dependency-outside-approved-snapshot') return { ready: false, reason: `scoped source changed after code reference capture: ${supplement.reason}` };
      if (!supplement?.ready) return { ready: false, reason: 'code reference predates literal local import inspection; recapture or supplement before proceeding' };
    }
    return { ready: true, reason: null, reference, skeleton, referenceFile, skeletonFile };
  } catch (error) { return { ready: false, reason: `code reference or page skeleton is unreadable: ${error.message}` }; }
}
function existingBrowserCaptureFreshness(runDir, state, referenceStatus = existingCodeReferenceFreshness(runDir, state)) {
  if (state.track !== 'existing') return { ready: true, reason: null };
  if (!referenceStatus.ready) return { ready: false, reason: referenceStatus.reason };
  const displayFile = path.join(runDir, 'evidence', 'existing-browser-capture.json');
  if (!fs.existsSync(displayFile)) return { ready: false, reason: 'real Existing browser evidence is missing' };
  try {
    const display = read(displayFile), snapshot = display.sourceSnapshot;
    const bound = display.kind === 'existing' && display.status === 'passed' && snapshot
      && snapshot.codeReference === state.artifacts?.codeReference
      && snapshot.codeReferenceSha256 === sha256File(referenceStatus.referenceFile)
      && snapshot.sourceTreeHash === referenceStatus.reference.sourceTreeHash
      && snapshot.pageSkeleton === state.artifacts?.pageSkeleton
      && snapshot.pageSkeletonSha256 === sha256File(referenceStatus.skeletonFile)
      && snapshot.pageSkeletonHash === referenceStatus.skeleton.skeletonHash;
    if (!bound) return { ready: false, reason: 'Existing browser evidence is not bound to the current code reference and page skeleton' };
    if (snapshot.runtimeSourceSnapshotProtocol === '1.0' && (!Array.isArray(display.evidence) || !display.evidence.length || display.evidence.length > 1000 || display.evidence.some(item => { const screenshot = artifactFile(runDir, item.screenshot), dom = artifactFile(runDir, item.domHtml); return item.status !== 'captured' || !screenshot || !dom || sha256File(screenshot) !== item.screenshotSha256 || sha256File(dom) !== item.domSha256; }))) return { ready: false, reason: 'original Existing screenshot or DOM evidence is missing or changed', originalDisplayInvalid: true };
    if (snapshot.runtimeSourceSnapshotProtocol === '1.0' && !declaredRuntimeSnapshotValid(runDir, snapshot.runtimeWatch, snapshot.runtimeSourceSnapshot)) return { ready: false, reason: 'declared runtime source snapshot is missing or changed', runtimeSnapshotInvalid: true };
    const runtimeWatch = declaredRuntimeWatchCurrent(referenceStatus.reference.projectRoot, referenceStatus.reference, snapshot.runtimeWatch);
    if (!runtimeWatch.ready) return { ready: false, reason: runtimeWatch.reason, runtimeWatchChanged: true };
    return { ready: true, reason: null, displayFile, runtimeWatchStatus: runtimeWatch.status };
  } catch (error) { return { ready: false, reason: `Existing browser evidence is unreadable: ${error.message}` }; }
}
function currentExistingRuntimeObservation(runDir, state) {
  try {
    const baselineFile = artifactFile(runDir, state.artifacts?.existingBaseline), baseline = read(baselineFile);
    const originalFile = artifactFile(runDir, baseline.displayEvidence?.path), reference = read(artifactFile(runDir, state.artifacts?.codeReference));
    if (!originalFile || sha256File(originalFile) !== baseline.displayEvidence.hash) return null;
    for (const { receipt } of operationRecords(runDir).reverse()) {
      if (receipt.action !== 'collect_existing_baseline' || receipt.script !== 'existing-runtime-observe.mjs' || receipt.status !== 'succeeded') continue;
      for (const [ref, digest] of Object.entries(receipt.outputFileHashes || {})) {
        if (!/^evidence\/existing-runtime-observation\/[a-f0-9-]{36}\/binding\.json$/.test(ref.split(path.sep).join('/'))) continue;
        const file = artifactFile(runDir, ref); if (!file || sha256File(file) !== digest || !ledgerBoundOutput(runDir, receipt, ref, digest, true)) continue;
        const binding = read(file), captureFile = artifactFile(runDir, binding.currentCapture?.path);
        if (binding.type !== 'existing-runtime-observation' || binding.status !== 'observed' || binding.runId !== state.runId || binding.baseline?.path !== state.artifacts.existingBaseline || binding.baseline.sha256 !== sha256File(baselineFile) || binding.originalCapture?.path !== baseline.displayEvidence.path || binding.originalCapture.sha256 !== sha256File(originalFile) || !captureFile || binding.currentCapture.sha256 !== sha256File(captureFile) || receipt.outputFileHashes?.[binding.currentCapture.path] !== binding.currentCapture.sha256 || !ledgerBoundOutput(runDir, receipt, binding.currentCapture.path, binding.currentCapture.sha256, true)) continue;
        const capture = read(captureFile);
        if (capture.kind !== 'existing-runtime-observation' || capture.status !== 'passed' || JSON.stringify(binding.runtimeWatch) !== JSON.stringify(capture.sourceSnapshot?.runtimeWatch) || !declaredRuntimeWatchCurrent(reference.projectRoot, reference, binding.runtimeWatch).ready || !declaredRuntimeSnapshotValid(runDir, binding.runtimeWatch, capture.sourceSnapshot?.runtimeSourceSnapshot) || !Array.isArray(capture.evidence) || !capture.evidence.length) continue;
        if (capture.evidence.some(item => { const screenshot = artifactFile(runDir, item.screenshot), dom = artifactFile(runDir, item.domHtml); return item.status !== 'captured' || !screenshot || !dom || sha256File(screenshot) !== item.screenshotSha256 || sha256File(dom) !== item.domSha256; })) continue;
        let comparison;
        if (binding.comparison) {
          const file = artifactFile(runDir, binding.comparison.path);
          if (!file || sha256File(file) !== binding.comparison.sha256 || receipt.outputFileHashes?.[binding.comparison.path] !== binding.comparison.sha256 || !ledgerBoundOutput(runDir, receipt, binding.comparison.path, binding.comparison.sha256, true)) continue;
          const value = read(file);
          if (JSON.stringify(value) !== JSON.stringify(compareExistingRuntimeCaptures(read(originalFile), capture))) continue;
          comparison = { path: binding.comparison.path, sha256: binding.comparison.sha256, totals: value.totals, status: value.status };
        }
        return { binding: ref, capture: binding.currentCapture.path, ...(comparison ? { comparison } : {}) };
      }
    }
  } catch { /* Incomplete observations cannot authorize a continuation. */ }
  return null;
}
function runtimeDriftReviewState(runDir, observation) {
  try {
    const records = operationRecords(runDir);
    if (records.some(item => item.receipt?.script === 'runtime-drift-review.mjs' && item.receipt.status === 'running' && item.receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF)) return { status: 'wait' };
    const context = runtimeDriftReviewContext(runDir, observation.binding), token = path.basename(path.dirname(observation.binding));
    const selectionRef = `advisories/${RUNTIME_REVIEW_STAGE}/${token}/selection.json`, selectionFile = artifactFile(runDir, selectionRef);
    const jobs = agentRuntimeStatus(runDir).jobs, other = jobs.find(job => job.stage === RUNTIME_REVIEW_STAGE && job.status === 'running' && job.payload?.reviewContext?.binding !== observation.binding);
    if (other) return { status: 'wait', jobId: other.jobId };
    if (!selectionFile) return { status: 'select' };
    const selection = read(selectionFile), job = jobs.find(item => item.jobId === selection.jobId);
    if (!job || job.agentId !== selection.agentId || job.stage !== RUNTIME_REVIEW_STAGE || selection.binding !== observation.binding || selection.registrySha256 !== sha256File(path.join(apexRoot, 'registry', 'agency-role-registry.json')) || job.payload?.registrySha256 !== selection.registrySha256 || selection.inputHash !== sha256Text(JSON.stringify(context)) || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context) || job.payload?.reviewPolicy !== 'judgment-only-no-continuation') return { status: job?.status === 'running' ? 'wait' : 'invalid' };
    if (!controlledOutput(runDir, selectionRef, ['runtime-drift-review.mjs'], [], ['collect_existing_baseline'])) return { status: job.status === 'queued' ? 'select' : 'invalid' };
    if (job.status === 'running') return { status: Number.isFinite(Date.parse(job.leaseExpiresAt)) && Date.parse(job.leaseExpiresAt) > Date.now() ? 'running' : 'wait', jobId: job.jobId };
    if (job.status === 'queued') return { status: !Number.isFinite(Date.parse(job.availableAt)) ? 'invalid' : Date.parse(job.availableAt) > Date.now() ? 'wait' : 'record', jobId: job.jobId };
    if (job.status !== 'succeeded') return { status: 'invalid', jobId: job.jobId };
    const reviewRef = `advisories/${RUNTIME_REVIEW_STAGE}/${selection.agentId}.json`, reviewFile = artifactFile(runDir, reviewRef);
    if (!reviewFile || job.result?.advisory !== reviewRef || job.result.sha256 !== sha256File(reviewFile)) return { status: 'invalid', jobId: job.jobId };
    const advisory = read(reviewFile);
    if (advisory.roleId !== selection.agentId || advisory.stage !== RUNTIME_REVIEW_STAGE || advisory.status !== 'professional-judgment-unverified' || advisory.permitsContinuation !== false || JSON.stringify(advisory.inputBindings) !== JSON.stringify(context.inputBindings)) return { status: 'invalid', jobId: job.jobId };
    validateRuntimeDriftReview(context, advisory.review);
    if (!controlledOutput(runDir, reviewRef, ['runtime-drift-review.mjs'], [], ['collect_existing_baseline'])) return { status: 'record', jobId: job.jobId, reconcile: true, review: reviewRef };
    return { status: 'done', jobId: job.jobId, review: reviewRef, decision: advisory.review.decision };
  } catch { return { status: 'invalid' }; }
}
function functionalFreezeStatus(runDir, state) {
  // Compact Router contract fixtures intentionally omit full baseline schemas.
  // Normal invocations never set this test-only switch.
  if (process.env.APEX_TEST_LEGACY_ROLE_CHAIN === '1') return { ready: true, reason: null };
  if (state.track !== 'existing') return { ready: true, reason: null };
  const freezeFile = artifactFile(runDir, state.artifacts?.functionalFreeze);
  const referenceFile = artifactFile(runDir, state.artifacts?.codeReference);
  const skeletonFile = artifactFile(runDir, state.artifacts?.pageSkeleton);
  const baselineFile = artifactFile(runDir, state.artifacts?.existingBaseline);
  const scopeFile = artifactFile(runDir, state.artifacts?.changeScope);
  if (!freezeFile || !referenceFile || !skeletonFile || !baselineFile || !scopeFile) return { ready: false, reason: 'functional freeze and its complete baseline bindings are required' };
  try {
    const freeze = read(freezeFile), reference = read(referenceFile), skeleton = read(skeletonFile), baseline = read(baselineFile), scope = read(scopeFile);
    if (containsGateTemplatePlaceholder(freeze) || !Array.isArray(freeze.items) || !freeze.items.length) return { ready: false, reason: 'functional freeze is a template or contains no frozen items' };
    const bindings = freeze.sourceBindings;
    if (!bindings || bindings.codeReference?.path !== state.artifacts.codeReference || bindings.codeReference?.sha256 !== sha256File(referenceFile) || bindings.codeReference?.sourceTreeHash !== reference.sourceTreeHash || bindings.pageSkeleton?.path !== state.artifacts.pageSkeleton || bindings.pageSkeleton?.sha256 !== sha256File(skeletonFile) || bindings.pageSkeleton?.skeletonHash !== skeleton.skeletonHash || bindings.existingBaseline?.path !== state.artifacts.existingBaseline || bindings.existingBaseline?.sha256 !== sha256File(baselineFile) || bindings.changeScope?.path !== state.artifacts.changeScope || bindings.changeScope?.sha256 !== sha256File(scopeFile)) return { ready: false, reason: 'functional freeze is not bound to the current baseline evidence and scope' };
    const names = new Set(freeze.items.map(item => item?.name));
    if ((scope.affected?.visualNodes || []).some(name => !names.has(name))) return { ready: false, reason: 'functional freeze does not cover every affected visual node' };
    const boundTargets = new Set(bindings.runtimeTargets || []);
    if ((scope.affected?.runtimeTargets || []).some(target => !boundTargets.has(target)) || [...boundTargets].some(target => !(scope.affected?.runtimeTargets || []).includes(target))) return { ready: false, reason: 'functional freeze runtime targets do not match the change closure' };
    return { ready: true, reason: null };
  } catch (error) { return { ready: false, reason: `functional freeze is unreadable: ${error.message}` }; }
}
function existingVisualBaselineStatus(runDir, state) {
  if (state.track !== 'existing') return { ready: true, reason: null };
  const inventoryFile = artifactFile(runDir, state.artifacts?.projectInventory);
  const referenceFile = artifactFile(runDir, state.artifacts?.codeReference);
  const skeletonFile = artifactFile(runDir, state.artifacts?.pageSkeleton);
  const baselineFile = artifactFile(runDir, state.artifacts?.existingBaseline);
  if (!inventoryFile || !referenceFile || !skeletonFile || !baselineFile) return { ready: false, reason: 'project inventory, complete code reference, page skeleton, and existing baseline are required' };
  try {
    // The aggregate baseline status must report the same first invalid
    // dependency as automaticWorkStep. Otherwise it can label a stale scope
    // as the issue while the executor correctly requires browser recapture.
    const referenceStatus = existingCodeReferenceFreshness(runDir, state);
    if (!referenceStatus.ready) return referenceStatus;
    const browserStatus = existingBrowserCaptureFreshness(runDir, state, referenceStatus);
    if (!browserStatus.ready) return browserStatus;
    const inventory = read(inventoryFile);
    if (inventory.scanCoverage && inventory.scanCoverage.complete !== true) return { ready: false, reason: 'project inventory scan was truncated; expand its limits and rescan' };
    const reference = read(referenceFile);
    const skeleton = read(skeletonFile);
    const baseline = read(baselineFile);
    const displayFile = artifactFile(runDir, baseline.displayEvidence?.path);
    if (!Array.isArray(inventory.entrypoints) || !inventory.entrypoints.length) return { ready: false, reason: 'project inventory has no real entrypoint evidence' };
    if (reference.complete !== true || !Array.isArray(reference.files) || !reference.files.length || !reference.sourceTreeHash) return { ready: false, reason: 'code reference is not a complete source snapshot' };
    const projectRoot = path.resolve(reference.projectRoot || path.join(runDir, '..', '..', '..'));
    const postGate2Targets = (() => {
      if (state.gates?.gate2?.status !== 'passed') return new Set();
      const scopeFile = artifactFile(runDir, state.artifacts?.changeScope);
      const mapFile = artifactFile(runDir, state.artifacts?.implementationMap);
      if (!scopeFile || !mapFile) return null;
      const scope = read(scopeFile), map = read(mapFile);
      if (map.scopeControl?.changeScopeHash !== sha256File(scopeFile) || map.scopeControl?.implementationPolicy !== 'deny-outside-change-closure') return null;
      const allowed = new Set(scope.affected?.runtimeTargets || []);
      if ((map.entries || []).some(entry => (entry.runtimeTarget || []).some(target => !allowed.has(target)))) return null;
      return allowed;
    })();
    if (postGate2Targets === null) return { ready: false, reason: 'post-Gate-2 implementation is not bound to the frozen change closure' };
    for (const item of reference.files) {
      const source = path.resolve(projectRoot, item.path || '');
      if (!source.startsWith(`${projectRoot}${path.sep}`) || !fs.existsSync(source) || !fs.statSync(source).isFile()) return { ready: false, reason: `scoped source is missing or outside the project: ${item.path || '<unknown>'}` };
      if (!postGate2Targets.has(item.path) && sha256File(source) !== item.sha256) return { ready: false, reason: `scoped source changed outside the approved implementation closure: ${item.path}` };
    }
    if (skeleton.sourceTreeHash !== reference.sourceTreeHash || !skeleton.skeletonHash || !Array.isArray(skeleton.nodes) || !skeleton.nodes.length) return { ready: false, reason: 'page skeleton does not bind the complete code reference' };
    if (!displayFile || !baseline.displayEvidence?.hash || !Array.isArray(baseline.displayEvidence?.capturedRoutes) || !baseline.displayEvidence.capturedRoutes.length) return { ready: false, reason: 'real browser display evidence is required' };
    const display = read(displayFile);
    if (display.kind !== 'existing' || display.status !== 'passed' || baseline.displayEvidence.hash !== sha256File(displayFile)) return { ready: false, reason: 'Existing browser display evidence is missing, replaced, or no longer matches the frozen baseline hash' };
    if (baseline.codeReference?.complete !== true || baseline.codeReference.sourceTreeHash !== reference.sourceTreeHash || baseline.codeReference.pageSkeletonHash !== skeleton.skeletonHash) return { ready: false, reason: 'existing baseline is not bound to the current code reference and page skeleton' };
    assertResourceCoverage(reference, baseline);
    const scope = changeScopeStatus(runDir, state, reference);
    if (!scope.ready) return scope;
  } catch {
    return { ready: false, reason: 'existing visual baseline artifacts are unreadable' };
  }
  return { ready: true, reason: null };
}
function existingVisualPlanBindingStatus(runDir, state) {
  if (state.track !== 'existing') return { ready: true, reason: null };
  const planFile = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
  const skeletonFile = artifactFile(runDir, state.artifacts?.pageSkeleton);
  if (!planFile || !skeletonFile) return { ready: false, reason: 'confirmed visual plan and frozen page skeleton are required' };
  try {
    const plan = read(planFile), skeleton = read(skeletonFile);
    const selectedVisualNodes = new Set((plan.sourceSelections || []).flatMap(selection => selection.visualNodes || []));
    const mappings = plan.existingPageSkeleton?.mappings || [];
    const mappingByVisualNode = new Map(mappings.map(mapping => [mapping?.visualNode, mapping?.nodeId]));
    const knownNodeIds = new Set((skeleton.nodes || []).map(node => node.id));
    if (!plan.existingPageSkeleton || plan.existingPageSkeleton.sourceTreeHash !== skeleton.sourceTreeHash || plan.existingPageSkeleton.skeletonHash !== skeleton.skeletonHash) return { ready: false, reason: 'visual plan is not bound to the current frozen page skeleton' };
    if (!selectedVisualNodes.size || mappingByVisualNode.size !== selectedVisualNodes.size || [...selectedVisualNodes].some(node => !mappingByVisualNode.has(node)) || [...mappingByVisualNode.entries()].some(([node, nodeId]) => !selectedVisualNodes.has(node) || !knownNodeIds.has(nodeId))) return { ready: false, reason: 'visual plan does not map every selected visual node to a valid frozen page-skeleton node' };
  } catch { return { ready: false, reason: 'visual plan page-skeleton mapping is unreadable' }; }
  return { ready: true, reason: null };
}
function visualPlanSourceBindingStatus(runDir, state) {
  const planFile = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
  if (!planFile) return { ready: false, reason: 'visual execution plan is missing' };
  try {
    const plan = read(planFile);
    if (usesCombinedPlan(state)) {
      assertDesignContractCurrent(runDir, path.dirname(path.dirname(path.dirname(runDir))), plan.selectionAnalysis?.designContract);
      // A confirmed plan must stop authorizing Demo generation when either
      // stage's bound role summary has since changed. Old test/legacy runs
      // without presentation manifests retain their existing migration path.
      if (!approvedRoleSummariesCurrent(state, runDir)) return { ready: false, reason: 'confirmed role summary is missing or stale' };
    }
    const requiredKinds = ['layout', 'component', 'style', 'font', 'content'];
    const byNode = new Map();
    for (const selection of plan.sourceSelections || []) {
      if (!selection?.id || !selection?.kind || !Array.isArray(selection.visualNodes) || !selection.visualNodes.length) return { ready: false, reason: 'visual plan contains an unreadable source selection' };
      if (selection.kind === 'content' && (!selection.parameters?.origin || !Array.isArray(selection.parameters.fields) || !selection.parameters.fields.length || !selection.parameters.implementation)) return { ready: false, reason: `content source ${selection.id} lacks origin, fields, or implementation binding` };
      for (const node of selection.visualNodes) {
        const kinds = byNode.get(node) || new Set();
        kinds.add(selection.kind);
        byNode.set(node, kinds);
      }
    }
    if (!byNode.size) return { ready: false, reason: 'visual plan has no source-bound visual nodes' };
    for (const [node, kinds] of byNode) {
      const missing = requiredKinds.filter(kind => !kinds.has(kind));
      if (missing.length) return { ready: false, reason: `visual node ${node} lacks confirmed ${missing.join(', ')} source selections` };
    }
    return { ready: true, reason: null };
  } catch { return { ready: false, reason: 'visual plan source bindings are unreadable' }; }
}
function canonicalRuntimePackageName(value) {
  const normalized = String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalized === 'apacheecharts' ? 'echarts' : normalized;
}
function normalizeTechnicalIdentityPlan(plan) {
  const normalized = JSON.parse(JSON.stringify(plan));
  normalized.sourceSelections = (normalized.sourceSelections || []).map(selection => selection?.materialization === 'runtime-package'
    ? { ...selection, sourceId: canonicalRuntimePackageName(selection.sourceId) }
    : selection);
  normalized.dependencies = (normalized.dependencies || []).map(dependency => ({ ...dependency, package: canonicalRuntimePackageName(dependency.package) || dependency.package }));
  if (Array.isArray(normalized.selectionAnalysis?.libraryComparisons)) {
    normalized.selectionAnalysis.libraryComparisons = normalized.selectionAnalysis.libraryComparisons.map(comparison => ({
      ...comparison,
      candidates: (comparison.candidates || []).map(candidate => ({ ...candidate, sourceId: canonicalRuntimePackageName(candidate.sourceId) || candidate.sourceId }))
    }));
  }
  return normalized;
}
function latestTechnicalIdentityRepair(state, runDir) {
  if (!runDir || state.gates?.gate1?.status !== 'passed' || state.locks?.visualPlanApproved || !visualPlanReady(state, runDir)) return { ready: false, reason: null };
  const eventFile = path.join(runDir, 'events.ndjson');
  if (!fs.existsSync(eventFile)) return { ready: false, reason: null };
  try {
    const events = fs.readFileSync(eventFile, 'utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
    const resetIndex = events.map(event => event.type).lastIndexOf('visual-reset');
    const reset = resetIndex >= 0 ? events[resetIndex] : null;
    // The invalidation operation owns the archive path; visual-reset is the
    // state transition that follows it. Join the paired receipts by reason
    // instead of assuming the transition duplicates operation metadata.
    const invalidation = reset && events.slice(0, resetIndex + 1).reverse().find(event => event.type === 'visual-intermediates-invalidated' && event.reason === reset.reason && event.archive);
    if (!reset?.reason || !String(reset.reason).startsWith('源完整性修复：') || !invalidation?.archive) return { ready: false, reason: null };
    const priorPlan = artifactFile(runDir, path.join(invalidation.archive, 'visual-execution-plan.json'));
    const currentPlan = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
    if (!priorPlan || !currentPlan || !fs.existsSync(priorPlan) || !fs.existsSync(currentPlan)) return { ready: false, reason: 'technical repair plan artifacts are missing' };
    const priorHash = hashFile(priorPlan), currentHash = hashFile(currentPlan);
    if (JSON.stringify(normalizeTechnicalIdentityPlan(read(priorPlan))) !== JSON.stringify(normalizeTechnicalIdentityPlan(read(currentPlan)))) return { ready: false, reason: 'the rebuilt plan changes more than the canonical runtime package identity' };
    const approvalDir = path.join(runDir, 'approvals');
    const approval = fs.existsSync(approvalDir) && fs.readdirSync(approvalDir).filter(name => name.startsWith('visual-plan-') && name.endsWith('.json')).map(name => ({ relative: path.join('approvals', name), value: read(path.join(approvalDir, name)) })).find(item => item.value.status === 'approved' && item.value.gate === 'visual-plan' && item.value.artifactHashes?.some(artifact => artifact.path === 'visual-execution-plan.json' && artifact.sha256 === priorHash));
    if (!approval) return { ready: false, reason: 'no approval receipt binds the prior visual plan' };
    return { ready: true, reason: reset.reason, archive: invalidation.archive, priorPlan: path.relative(runDir, priorPlan), priorHash, currentPlan: state.artifacts.visualExecutionPlan, currentHash, approval: approval.relative };
  } catch { return { ready: false, reason: 'technical identity repair evidence is unreadable' }; }
}
function interactiveDemoReady(state, runDir) {
  try {
    const demo = read(artifactFile(runDir, state.artifacts?.runtimeDemo));
    const captureFile = artifactFile(runDir, demo.interactionEvidence?.path);
    if (!captureFile) return false;
    if (demo.kind !== 'interactive-ui-prototype' || demo.interactionEvidence?.sha256 !== sha256File(captureFile)) return false;
    verifyDemoInteractions(runDir, read(captureFile), demo.url, { requireJourneyLocation: usesCombinedPlan(state) });
    return true;
  } catch { return legacyDemoRecaptureCurrent(state, runDir); }
}
function interactiveDemoRefreshRequired(state, runDir) {
  if (!runDir || !state.locks?.effectApproved || state.gates?.gate2?.status === 'passed') return false;
  try { return read(artifactFile(runDir, state.artifacts?.runtimeDemo)).kind === 'interactive-ui-prototype' && !interactiveDemoReady(state, runDir); } catch { return false; }
}
function runtimeDemoRegistrationReady(state, runDir) {
  if (!runDir || !state.artifacts?.runtimeDemo || !state.artifacts?.designCandidates || !state.artifacts?.visualReference || !state.artifacts?.gate1VisualOutput) return false;
  if (!interactiveDemoReady(state, runDir)) return false;
  if (usesCombinedPlan(state)) {
    try { const demo = read(artifactFile(runDir, state.artifacts.runtimeDemo)); const capture = read(artifactFile(runDir, demo.interactionEvidence.path)); if (!observedControlCoverageStatus(verifyDemoInteractions(runDir, capture, demo.url, { requireJourneyLocation: true }).controlCoverage, { requireScreens: true }).ready) return false; }
    catch { return false; }
  }
  const required = ['runtimeDemo', 'designCandidates', 'visualReference', 'gate1VisualOutput'];
  return required.every(artifact => {
    const reference = state.artifacts[artifact];
    const file = artifactFile(runDir, reference);
    return file && actionOutputReceiptFor(runDir, file, 'generate_visual');
  });
}
const visualPlanPresentationSections = ['## 1. 目标与范围', '## 2. 信息架构与布局', '## 3. 视觉 Token', '## 4. 组件与交互', '## 5. 图标、图表与素材', '## 6. 动效与可访问性', '## 7. 响应式与状态', '## 8. 真实来源与物化', '## 9. 候选比较与取舍', '## 10. 实施影响与验收'];
const gate1PresentationSections = ['## 1. 需求方向与成功标准', '## 2. 用户、场景与核心任务', '## 3. 轨道判断与正式基线', '## 4. 产品范围、页面与功能边界', '## 5. 信息架构、数据、API 与权限', '## 6. 交付路径、技术约束与不包含项', '## 7. 质量门槛、验证与验收', '## 8. 已知事实、假设、待决项与风险'];
const stitchPresentationSections = ['## 1. 候选范围与入口', '## 2. 已冻结页面与视口', '## 3. 差异与一致性证据', '## 4. 真实来源与锁定内容', '## 5. 风险、限制与可调整项', '## 6. 确认后的实施影响'];
const implementationPresentationSections = ['## 1. 实施目标与范围', '## 2. 正式代码目标', '## 3. 来源物化与依赖', '## 4. 数据、交互与响应式约束', '## 5. 验证、风险与保护边界', '## 6. 确认后的执行链'];
function substantiveSections(content, sections) {
  if (typeof content !== 'string' || /TO_REPLACE|\[object Object\]/.test(content)) return false;
  const hashes = [];
  const complete = sections.every((section, index) => {
    const start = content.indexOf(section);
    if (start < 0) return false;
    const next = index + 1 < sections.length ? content.indexOf(sections[index + 1], start + section.length) : content.length;
    const body = next > start ? content.slice(start + section.length, next).trim() : '';
    const substantive = body.replace(/[#*_`>|\-\s]/g, '');
    if (substantive.length < 40) return false;
    hashes.push(sha256Text(body));
    return true;
  });
  return complete && new Set(hashes).size === sections.length;
}
function containsGateTemplatePlaceholder(value) {
  if (typeof value === 'string') return /(^replace$|\breplace[-\w ]*|<[^>]+>)/i.test(value);
  if (Array.isArray(value)) return value.some(containsGateTemplatePlaceholder);
  return Boolean(value && typeof value === 'object' && Object.values(value).some(containsGateTemplatePlaceholder));
}
function gate1InputArtifactsReady(state, runDir) {
  try {
    for (const name of ['intentBrief', 'deliveryContract']) {
      const file = artifactFile(runDir, state.artifacts?.[name]);
      if (!file || containsGateTemplatePlaceholder(read(file))) return false;
    }
    return true;
  } catch { return false; }
}
function confirmationSourceArtifactsReady(state, runDir, sourceNames) {
  try {
    return sourceNames.every(name => {
      const file = artifactFile(runDir, state.artifacts?.[name]);
      return file && !containsGateTemplatePlaceholder(read(file));
    });
  } catch { return false; }
}
function confirmationInputsValidated(runDir, checkpoint) {
  // Router contract fixtures intentionally use compact, schema-incomplete
  // stand-ins to exercise state routing. Production runs never receive this
  // switch and always execute the full pre-confirmation validator.
  if (process.env.APEX_TEST_LEGACY_ROLE_CHAIN === '1') return true;
  const validation = checkpoint === 'gate1'
    ? spawnSync(process.execPath, [validator, 'pre-gate1', runDir], { encoding: 'utf8' })
    : spawnSync(process.execPath, [validator, 'pre-confirmation', runDir, checkpoint], { encoding: 'utf8' });
  return validation.status === 0;
}
function displayList(values, empty = '无') {
  const items = (Array.isArray(values) ? values : []).map(value => typeof value === 'string' ? value : value?.id || value?.path || value?.name || value?.visualNode || '').filter(Boolean);
  return items.length ? items.map(value => `- ${value}`).join('\n') : `- ${empty}`;
}
function durableConfirmationPresentationReady(state, runDir, checkpoint, sections, sourceNames, action) {
  try {
    const presentationRef = state.artifacts?.[`${checkpoint}Presentation`];
    const manifestRef = state.artifacts?.[`${checkpoint}PresentationManifest`];
    const presentation = artifactFile(runDir, presentationRef), manifestFile = artifactFile(runDir, manifestRef);
    if (!confirmationSourceArtifactsReady(state, runDir, sourceNames) || !confirmationInputsValidated(runDir, checkpoint) || !presentation || !manifestFile || !substantiveSections(fs.readFileSync(presentation, 'utf8'), sections) || !actionOutputReceiptFor(runDir, presentation, action) || !actionOutputReceiptFor(runDir, manifestFile, action)) return false;
    const manifest = read(manifestFile);
    if (manifest.schemaVersion !== '1.1' || manifest.status !== 'ready-for-user-confirmation' || manifest.checkpoint !== checkpoint || manifest.presentation !== presentationRef || manifest.presentationSha256 !== sha256File(presentation) || JSON.stringify(manifest.sections) !== JSON.stringify(sections)) return false;
    const body = fs.readFileSync(presentation, 'utf8');
    if (!Array.isArray(manifest.sectionProof) || manifest.sectionProof.length !== sections.length) return false;
    const proofsCurrent = manifest.sectionProof.every((proof, index) => {
      const heading = sections[index], start = body.indexOf(heading), next = index + 1 < sections.length ? body.indexOf(sections[index + 1], start + heading.length) : body.length;
      const sectionBody = start >= 0 && next > start ? body.slice(start + heading.length, next).trim() : '';
      return proof.id === index + 1 && proof.heading === heading && typeof proof.requiredFact === 'string' && proof.substantiveChars >= 40 && proof.sha256 === sha256Text(sectionBody);
    });
    if (!proofsCurrent) return false;
    return sourceNames.every(name => {
      const source = manifest.sources?.[name], currentRef = state.artifacts?.[name], current = artifactFile(runDir, currentRef);
      return current && source?.path === currentRef && source?.sha256 === sha256File(current);
    });
  } catch { return false; }
}
function gate1PresentationReady(state, runDir) {
  const presentation = artifactFile(runDir, state.artifacts?.gate1Presentation);
  const manifestFile = artifactFile(runDir, state.artifacts?.gate1PresentationManifest);
  if (!gate1InputArtifactsReady(state, runDir) || !presentation || !manifestFile || !substantiveSections(fs.readFileSync(presentation, 'utf8'), gate1PresentationSections)) return false;
  try {
    const manifest = read(manifestFile);
    if (manifest.status !== 'ready-for-user-confirmation' || manifest.track !== state.track || manifest.presentationSha256 !== sha256File(presentation)) return false;
    const required = ['intentBrief', 'deliveryContract', 'experienceStrategy'];
    if (deliveryRequiresApiContracts(state, runDir)) required.push('domainModel', 'apiContract');
    if (state.track === 'existing') required.push('projectInventory', 'existingBaseline', 'functionalFreeze', 'changeScope');
    const sourcesCurrent = required.every(name => {
      const source = manifest.sources?.[name], file = artifactFile(runDir, source?.path);
      return file && source.sha256 === sha256File(file) && source.path === state.artifacts?.[name];
    });
    if (!sourcesCurrent || !gate1RoleSummaryCurrent(state, runDir, manifest)) return false;
    if (state.track === 'existing') {
      const scope = read(artifactFile(runDir, state.artifacts.changeScope));
      const result = assertAffectedOnlyPresentation(fs.readFileSync(presentation, 'utf8'), scope, { requireBaselineSection: true });
      if (manifest.presentationScopeValidation?.status !== 'passed' || manifest.presentationScopeValidation?.policy !== result.policy) return false;
    }
    return true;
  } catch { return false; }
}
function visualPlanReady(state, runDir) {
  if (usesCombinedPlan(state) && state.gates?.gate1?.status !== 'passed' && !checkpointReady(state, runDir, 'gate1')) return false;
  const plan = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
  const presentation = artifactFile(runDir, state.artifacts?.visualPlanPresentation);
  const manifestFile = artifactFile(runDir, state.artifacts?.visualPlanPresentationManifest);
  if (!confirmationSourceArtifactsReady(state, runDir, ['visualExecutionPlan']) || !confirmationInputsValidated(runDir, 'visual-plan') || !plan || !presentation || !manifestFile || !visualPlanSourceBindingStatus(runDir, state).ready || !substantiveSections(fs.readFileSync(presentation, 'utf8'), visualPlanPresentationSections) || !roleStageReady(state, runDir, 'visual')) return false;
  try {
    const manifest = read(manifestFile);
    const scopeCurrent = state.track !== 'existing' || (manifest.changeScope === state.artifacts?.changeScope && artifactFile(runDir, manifest.changeScope) && manifest.changeScopeSha256 === sha256File(artifactFile(runDir, manifest.changeScope)));
    const basicReady = scopeCurrent && manifest.status === 'ready-for-user-confirmation'
      && manifest.visualExecutionPlan === state.artifacts.visualExecutionPlan
      && manifest.visualExecutionPlanSha256 === sha256File(plan)
      && manifest.presentation === state.artifacts.visualPlanPresentation
      && manifest.presentationSha256 === sha256File(presentation);
    if (!basicReady || !visualRoleSummaryCurrent(state, runDir, manifest)) return false;
    if (state.track === 'existing') {
      const scope = read(artifactFile(runDir, state.artifacts.changeScope));
      const result = assertAffectedOnlyPresentation(fs.readFileSync(presentation, 'utf8'), scope);
      if (manifest.presentationScopeValidation?.status !== 'passed' || manifest.presentationScopeValidation?.policy !== result.policy) return false;
    }
    return true;
  } catch { return false; }
}
function roleStageReady(state, runDir, stage) {
  // Runs created before the role-chain release have no roleChain field. Keep
  // them resumable; every new run gets roleChain.enabled from the template.
  if (!state.roleChain?.enabled) return true;
  const manifestFile = artifactFile(runDir, state.artifacts?.roleAdvisoryManifest);
  if (!manifestFile) return false;
  try {
    const manifest = read(manifestFile); const expectedRegistry = path.join(apexRoot, 'registry', 'agency-role-registry.json');
    const entry = manifest.stages?.[stage];
    if (manifest.schemaVersion !== '1.0' || manifest.status !== 'ready' || !entry || entry.status !== 'ready' || !Array.isArray(entry.selectedRoles) || !entry.selectedRoles.length || entry.selectedRoles.length !== entry.advisories?.length || manifest.registry?.sha256 !== sha256File(expectedRegistry)) return false;
    const summary = artifactFile(runDir, entry.summary);
    if (!summary || !fs.existsSync(summary) || entry.summarySha256 !== sha256File(summary)) return false;
    const operationIndex = fs.existsSync(path.join(runDir, 'operations-index.json')) ? read(path.join(runDir, 'operations-index.json')).receipts || {} : {};
    const advisoryReceiptsCurrent = entry.advisories.every(item => {
      const file = artifactFile(runDir, item.path);
      const receipt = item.operationReceipt && operationIndex[item.operationReceipt];
      return file && fs.existsSync(file) && sha256File(file) === item.sha256 && entry.selectedRoles.includes(item.roleId) && receipt?.status === 'succeeded' && receipt.script === 'role-advisory.mjs' && receipt.outputFileHashes?.[item.path] === item.sha256;
    });
    if (!advisoryReceiptsCurrent) return false;
    // Version 1.1 binds each selected profession to a durable Job.  A
    // hand-written summary/receipt is not sufficient: every selected job
    // must have reached succeeded in the same run ledger, with no running or
    // dead-letter substitute hidden behind a human-readable summary.
    if (Number.parseFloat(state.roleChain.version || '1.0') < 1.1) return true;
    const selectionFile = path.join(runDir, 'advisories', stage, 'selection.json');
    if (!fs.existsSync(selectionFile)) return false;
    const selection = read(selectionFile);
    if (usesCombinedPlan(state)) {
      const required = { gate1: 'product-manager', visual: 'ui-designer', implementation: 'frontend-engineer' }[stage];
      if (required && (!selection.selectedRoles?.includes(required) || !entry.advisories.some(item => item.roleId === required))) return false;
      if (stage === 'visual' && !visualProductInputsCurrent(state, runDir, selection.inputBindings, { acceptApprovedLegacy: true })) return false;
    }
    if (usesCombinedPlan(state) && state.track === 'existing' && ['gate1', 'visual'].includes(stage)) {
      const confirmed = stage === 'gate1' ? state.gates?.gate1?.status === 'passed' : Boolean(state.locks?.visualPlanApproved);
      if (selection.existingContext || !confirmed) {
        if (!selection.existingContext || JSON.stringify(selection.existingContext) !== JSON.stringify(existingRoleContext(runDir, state)) || !selection.inputBindings?.some(binding => binding.artifact === 'existingBaseline' && binding.path === state.artifacts?.existingBaseline)) return false;
      }
    }
    if (usesCombinedPlan(state) && stage === 'implementation' && ['visualSourceManifest', 'dependencyLock', 'visualBundle', 'implementationMap'].some(artifact => !state.artifacts?.[artifact] || !selection.inputBindings?.some(binding => binding.artifact === artifact && binding.path === state.artifacts[artifact]))) return false;
    if (usesCombinedPlan(state) && stage === 'verify' && formalReviewArtifacts.some(artifact => !state.artifacts?.[artifact] || !selection.inputBindings?.some(binding => binding.artifact === artifact && binding.path === state.artifacts[artifact]))) return false;
    if (usesCombinedPlan(state) && stage === 'verify' && fs.existsSync(path.join(runDir, 'prompt-revisions.ndjson')) && !selection.inputBindings?.some(binding => binding.artifact === 'requirementRevisions' && binding.path === 'prompt-revisions.ndjson')) return false;
    if (usesCombinedPlan(state) && stage === 'verify') {
      const productEntry = entry.advisories.find(item => item.roleId === 'product-manager');
      if (!['product-manager', 'ui-designer', 'frontend-engineer'].every(role => selection.selectedRoles.includes(role) && entry.advisories.some(item => item.roleId === role)) || !productEntry) return false;
      const advisory = read(artifactFile(runDir, productEntry.path));
      validateProductTaskReview(runDir, state, advisory.productReview);
      validateRequirementReview(runDir, state, advisory.requirementReview, advisory.requestCoverage);
      for (const roleId of ['ui-designer', 'frontend-engineer']) {
        const item = entry.advisories.find(record => record.roleId === roleId);
        validateDeliveryRoleReview(roleId, read(artifactFile(runDir, item.path)).deliveryReview, selection.inputBindings);
      }
    }
    if (selection.schemaVersion !== '1.1' || JSON.stringify(selection.selectedRoles) !== JSON.stringify(entry.selectedRoles) || !selection.agentJobs || Object.keys(selection.agentJobs).length !== entry.selectedRoles.length) return false;
    const bindingsCurrent = (selection.inputBindings || []).every(binding => {
      // visualRevision is intentionally a first-class role input without
      // becoming a state.artifacts entry; it is the append-only prompt log.
      const file = ['visualRevision', 'requirementRevisions'].includes(binding.artifact)
        ? path.resolve(runDir, binding.path)
        : artifactFile(runDir, roleInputReference(state, binding.artifact));
      return file && file.startsWith(`${path.resolve(runDir)}${path.sep}`)
        && fs.existsSync(file)
        && fs.realpathSync(file).startsWith(`${fs.realpathSync(runDir)}${path.sep}`)
        && (['visualRevision', 'requirementRevisions'].includes(binding.artifact) || roleInputReference(state, binding.artifact) === binding.path)
        && (binding.artifact === 'visualRevision'
          ? visualRevisionBindingCurrent(file, binding.sha256)
          : sha256File(file) === binding.sha256);
    });
    if (!bindingsCurrent) return false;
    const jobs = new Map(agentRuntimeStatus(runDir).jobs.map(job => [job.jobId, job]));
    return entry.selectedRoles.every(roleId => {
      const job = jobs.get(selection.agentJobs[roleId]);
      return job?.agentId === roleId && job.stage === stage && job.status === 'succeeded' && (!selection.existingContext || JSON.stringify(job.payload?.existingContext) === JSON.stringify(selection.existingContext));
    });
  } catch { return false; }
}
function deliveryRequiresApiContracts(state, runDir) {
  try {
    const contract = artifactFile(runDir, state.artifacts?.deliveryContract);
    if (!contract) return false;
    return (read(contract).capabilities || []).some(capability => ['backend', 'api-contract'].includes(capability));
  } catch { return false; }
}
function roleStageState(state, runDir, stage) {
  if (!state.roleChain?.enabled) return 'not-required';
  const manifestFile = artifactFile(runDir, state.artifacts?.roleAdvisoryManifest);
  const repairState = () => {
    try {
      const selection = read(path.join(runDir, 'advisories', stage, 'selection.json'));
      const ids = new Set(Object.values(selection.agentJobs || {}));
      return agentRuntimeStatus(runDir).jobs.some(job => ids.has(job.jobId) && job.stage === stage && job.status === 'running') ? 'wait' : 'repair';
    } catch { return 'repair'; }
  };
  const selectedStageState = () => {
    const selectionFile = path.join(runDir, 'advisories', stage, 'selection.json');
    if (!fs.existsSync(selectionFile)) return 'select';
    try {
      const selection = read(selectionFile);
      if (!Array.isArray(selection.selectedRoles) || !selection.selectedRoles.length) return 'select';
      if (usesCombinedPlan(state) && stage === 'gate1' && !selection.selectedRoles.includes('product-manager')) return repairState();
      if (usesCombinedPlan(state) && stage === 'visual' && !selection.selectedRoles.includes('ui-designer')) return repairState();
      if (usesCombinedPlan(state) && stage === 'visual' && !visualProductInputsCurrent(state, runDir, selection.inputBindings, { acceptApprovedLegacy: true })) return repairState();
      if (usesCombinedPlan(state) && stage === 'implementation' && !selection.selectedRoles.includes('frontend-engineer')) return repairState();
      if (usesCombinedPlan(state) && state.track === 'existing' && ['gate1', 'visual'].includes(stage)) {
        const confirmed = stage === 'gate1' ? state.gates?.gate1?.status === 'passed' : Boolean(state.locks?.visualPlanApproved);
        if (selection.existingContext || !confirmed) {
          try { if (!selection.existingContext || JSON.stringify(selection.existingContext) !== JSON.stringify(existingRoleContext(runDir, state))) return repairState(); }
          catch { return repairState(); }
        }
      }
      if (usesCombinedPlan(state) && stage === 'visual' && selection.selectedRoles.includes('ui-designer')) {
        if (!selection.tasteSkill) return repairState();
        try { loadTasteSkill(selection.tasteSkill); }
        catch (error) {
          const recovery = repairState();
          if (/changed after role selection/.test(error.message) || recovery === 'wait') return recovery;
          // Selection is retained until the required skill becomes available;
          // select will record the actual dependency error and stop retries.
          return 'select';
        }
      }
      if (usesCombinedPlan(state) && stage === 'implementation' && ['visualSourceManifest', 'dependencyLock', 'visualBundle', 'implementationMap'].some(artifact => state.artifacts?.[artifact] && !selection.inputBindings?.some(binding => binding.artifact === artifact && binding.path === state.artifacts[artifact]))) return repairState();
      if (usesCombinedPlan(state) && stage === 'verify' && formalReviewArtifacts.some(artifact => state.artifacts?.[artifact] && !selection.inputBindings?.some(binding => binding.artifact === artifact && binding.path === state.artifacts[artifact]))) return repairState();
      if (usesCombinedPlan(state) && stage === 'verify' && fs.existsSync(path.join(runDir, 'prompt-revisions.ndjson')) && !selection.inputBindings?.some(binding => binding.artifact === 'requirementRevisions' && binding.path === 'prompt-revisions.ndjson')) return repairState();
      if (usesCombinedPlan(state) && stage === 'verify' && selection.inputBindings?.some(binding => binding.artifact === 'requirementRevisions' && (!fs.existsSync(path.join(runDir, 'prompt-revisions.ndjson')) || binding.sha256 !== sha256File(path.join(runDir, 'prompt-revisions.ndjson'))))) return repairState();
      if (usesCombinedPlan(state) && stage === 'verify' && !['product-manager', 'ui-designer', 'frontend-engineer'].every(role => selection.selectedRoles.includes(role))) return repairState();
      // Legacy selections used a fixed split that could be smaller than the
      // deterministic context they froze. Route that state to a guarded
      // migration before allowing a record attempt that must fail.
      const supportedBudgetPolicies = new Set([
        'frozen-input-floor-plus-output-and-retry-reserve',
        'frozen-input-floor-plus-output-and-retry-reserve-and-one-repair-epoch',
        'role-input-and-required-skill-reserve-v2'
      ]);
      const runtime = agentRuntimeStatus(runDir);
      const jobs = new Map(runtime.jobs.map(job => [job.jobId, job]));
      const registrations = new Map(runtime.sessions.map(session => [session.agentId, session.registrationStage]));
      if (selection.selectedRoles.some(roleId => { const job = jobs.get(selection.agentJobs?.[roleId]); return job?.status === 'queued' && registrations.get(job.agentId) !== job.stage; })) return repairState();
      const running = selection.selectedRoles.some(roleId => jobs.get(selection.agentJobs?.[roleId])?.status === 'running');
      const budgetObsolete = !supportedBudgetPolicies.has(selection.tokenBudget?.policy) || selection.tokenBudget.policy !== 'role-input-and-required-skill-reserve-v2' || !Number.isInteger(selection.tokenBudget?.perAgent) || selection.tokenBudget.perAgent < Number(selection.tokenBudget?.inputFloor || 0) || selection.selectedRoles.some(roleId => !Number.isInteger(selection.tokenBudget?.perRole?.[roleId]));
      if (budgetObsolete && !running) return 'rebudget';
      if (!budgetObsolete && selection.selectedRoles.some(roleId => {
        const job = jobs.get(selection.agentJobs?.[roleId]);
        return job?.status === 'queued' && (Number(job.payload?.tokenBudget) !== Number(selection.tokenBudget.perRole[roleId]) || Number(job.payload?.stageTokenBudget) !== Number(selection.tokenBudget.stage));
      }) && !running) return 'rebudget';
      const everyAdvisoryExists = selection.selectedRoles.every(roleId => fs.existsSync(path.join(runDir, 'advisories', stage, `${roleId}.json`)));
      return everyAdvisoryExists ? 'summarize' : 'record';
    } catch { return 'select'; }
  };
  if (!manifestFile) return selectedStageState();
  try {
    const entry = read(manifestFile).stages?.[stage];
    if (!entry?.selectedRoles?.length) return selectedStageState();
    if (!entry.advisories || entry.advisories.length !== entry.selectedRoles.length) return 'record';
    if (!entry.summary || !artifactFile(runDir, entry.summary)) return 'summarize';
    return roleStageReady(state, runDir, stage) ? 'ready' : repairState();
  } catch { return 'select'; }
}
function visualSandboxSourceReady(state, runDir) {
  const manifestFile = artifactFile(runDir, state.artifacts?.demoSourceManifest);
  const sandboxFile = artifactFile(runDir, state.artifacts?.visualSandboxFiles);
  if (!manifestFile || !sandboxFile) return { ready: false, reason: 'Demo source manifest or sandbox materialization is missing' };
  try {
    const source = read(manifestFile), sandbox = read(sandboxFile);
    validateInteractionContract(source.interactionContract);
    if (JSON.stringify(source.interactionContract) !== JSON.stringify(sandbox.interactionContract)) return { ready: false, reason: 'interactive contract differs from materialized Demo' };
    if (!Array.isArray(source.sourceBindings) || !source.sourceBindings.length || sandbox.status !== 'materialized' || !sandbox.entrypoint) return { ready: false, reason: 'Demo source bindings or materialization manifest is incomplete' };
    const entry = artifactFile(runDir, sandbox.entrypoint);
    if (!entry || !fs.existsSync(entry)) return { ready: false, reason: 'materialized Demo entrypoint is missing' };
    const renderedSource = fs.readFileSync(entry, 'utf8');
    const plan = read(artifactFile(runDir, state.artifacts?.visualExecutionPlan));
    const selections = new Map((plan.sourceSelections || []).map(item => [item.id, item]));
    const declaredFiles = new Set((source.files || []).map(item => item.path));
    const missing = source.sourceBindings.map(item => {
      const id = item?.sourceSelectionId;
      if (typeof id !== 'string') return id;
      const isDomDeclared = new RegExp(`data-apex-source-selection=[\"'][^\"']*\\b${id}\\b[^\"']*[\"']`).test(renderedSource);
      const selection = selections.get(id);
      const isRuntimeAsset = ['style', 'font', 'motion', 'component'].includes(selection?.kind) && Array.isArray(item.files) && item.files.length && item.files.every(file => declaredFiles.has(file));
      return isDomDeclared || isRuntimeAsset ? null : id;
    }).filter(Boolean);
    return missing.length ? { ready: false, reason: `materialized Demo does not declare its selected sources: ${missing.join(', ')}` } : { ready: true, reason: null };
  } catch { return { ready: false, reason: 'Demo source or sandbox materialization is unreadable' }; }
}
function formalCaptureArtifactsCurrent(runDir, capture) {
  try {
    if (!Array.isArray(capture?.evidence) || !capture.evidence.length) return false;
    return capture.evidence.every(screen => [[screen.screenshot, screen.screenshotSha256], [screen.domHtml, screen.domSha256]].every(([reference, expected]) => {
      const file = artifactFile(runDir, reference);
      return file && /^sha256:[a-f0-9]{64}$/.test(expected || '') && sha256File(file) === expected;
    }));
  } catch { return false; }
}
function formalRuntimeSourceProvenanceStatus(state, runDir) {
  try {
    const manifestFile = artifactFile(runDir, state.artifacts?.visualSourceManifest);
    const planFile = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
    const mapFile = artifactFile(runDir, state.artifacts?.implementationMap);
    const lockFile = artifactFile(runDir, state.artifacts?.runtimeSourceLock);
    if (!manifestFile || !planFile || !mapFile || !lockFile) return { ready: false, enforce: false, needsImplementation: false, reason: 'frozen visual source, implementation-map, or runtime-source-lock artifact is missing' };
    const manifest = read(manifestFile), plan = read(planFile), map = read(mapFile), sourceLock = read(lockFile);
    const projectRoot = sourceLock.projectRoot;
    if (!projectRoot || !fs.existsSync(projectRoot)) return { ready: false, enforce: true, needsImplementation: false, needsRecovery: true, reason: 'formal project root for runtime provenance is unavailable' };
    const realProjectRoot = fs.realpathSync(path.resolve(runDir, '..', '..', '..'));
    if (fs.realpathSync(projectRoot) !== realProjectRoot) return { ready: false, enforce: true, needsImplementation: false, needsRecovery: true, reason: 'runtime source lock belongs to a different project' };
    const selections = new Set((plan.sourceSelections || []).map(selection => selection.id));
    const mapEntries = new Map((map.entries || []).map(entry => [entry.visualNode, entry]));
    const missingCodeMarkers = [];
    for (const binding of manifest.bindings || []) {
      const entry = mapEntries.get(binding.visualNode);
      const selected = (plan.sourceSelections || []).filter(selection => (selection.visualNodes || []).includes(binding.visualNode));
      if (!entry || !binding.sourceMarker || !selected.length || selected.some(selection => !selections.has(selection.id))) return { ready: false, enforce: true, needsImplementation: false, reason: `frozen source binding is incomplete: ${binding.visualNode || '<unknown>'}` };
      const emitted = (entry.runtimeTarget || []).some(target => {
        if (typeof target !== 'string' || !target || path.isAbsolute(target)) return false;
        const file = path.resolve(projectRoot, target);
        if (!file.startsWith(`${path.resolve(projectRoot)}${path.sep}`) || !fs.existsSync(file) || !fs.realpathSync(file).startsWith(`${realProjectRoot}${path.sep}`) || !fs.statSync(file).isFile()) return false;
        const source = fs.readFileSync(file, 'utf8');
        return source.includes(`data-apex-source=\"${binding.sourceMarker}\"`) || source.includes(`data-apex-source='${binding.sourceMarker}'`);
      });
      if (!emitted) missingCodeMarkers.push(`${binding.visualNode}:${binding.sourceMarker}`);
    }
    if (missingCodeMarkers.length) return { ready: false, enforce: true, needsImplementation: true, reason: `formal implementation does not emit frozen DOM source markers (${missingCodeMarkers.join(', ')})` };
    const captureFile = path.join(runDir, 'evidence', 'runtime-browser-capture.json');
    if (usesCombinedPlan(state) && state.gates?.gate3?.status !== 'passed' && fs.existsSync(captureFile)) {
      const capture = read(captureFile);
      if (capture.kind === 'runtime' && Array.isArray(capture.sourceBindings) && capture.sourceBindings.length && (capture.sourceMainViewportProtocol !== '1.0' || !Array.isArray(capture.evidence) || capture.evidence.some(item => !validBoundMainViewport(item.sourceMainViewport)))) return { ready: false, enforce: true, needsImplementation: false, reason: 'formal main viewport observations require a current browser recapture' };
      if (capture.kind === 'runtime' && Array.isArray(capture.sourceBindings) && capture.sourceBindings.length && !formalCaptureArtifactsCurrent(runDir, capture)) return { ready: false, enforce: true, needsImplementation: false, reason: 'formal screenshot or DOM evidence changed and requires browser recapture' };
    }
    const matrixFile = artifactFile(runDir, state.artifacts?.runtimeStateMatrix);
    if (!matrixFile) return { ready: false, enforce: true, needsImplementation: false, reason: 'runtime state matrix has not been captured after formal source markers were emitted' };
    const matrix = read(matrixFile), provenance = matrix.sourceProvenance;
    if (usesCombinedPlan(state) && state.gates?.gate3?.status !== 'passed') {
      const capture = read(captureFile), bundle = read(artifactFile(runDir, state.artifacts?.visualBundle));
      const failures = responsiveEvidenceFailures(runDir, capture, operationRecords(runDir).map(item => item.receipt), matrix, bundle.responsive);
      if (failures.length) return { ready: false, enforce: true, needsImplementation: false, reason: `current responsive evidence is incomplete: ${failures[0]}` };
    }
    if (!provenance?.ready || !Array.isArray(provenance.bindings) || provenance.bindings.length !== (manifest.bindings || []).length) return { ready: false, enforce: true, needsImplementation: false, reason: 'runtime state matrix lacks complete browser-bound formal source provenance' };
    const expected = new Set((plan.sourceSelections || []).map(selection => selection.id));
    if (![...expected].every(id => provenance.sourceSelectionIds?.includes(id))) return { ready: false, enforce: true, needsImplementation: false, reason: 'runtime state matrix does not bind every selected visual source' };
    return { ready: true, enforce: true, needsImplementation: false, reason: null };
  } catch (error) { return { ready: false, enforce: true, needsImplementation: false, reason: `formal runtime provenance is unreadable: ${error.message}` }; }
}
function formalCaptureSourceReady(state, runDir) {
  try {
    const file = path.join(runDir, 'evidence', 'runtime-browser-capture.json');
    const manifest = read(artifactFile(runDir, state.artifacts?.visualSourceManifest));
    const plan = read(artifactFile(runDir, state.artifacts?.visualExecutionPlan));
    const capture = read(file), bindings = capture.sourceBindings || [];
    const expected = new Set((plan.sourceSelections || []).map(item => item.id));
    if (capture.kind !== 'runtime' || capture.status !== 'passed' || !bindings.length || !capture.evidence?.length || bindings.length !== (manifest.bindings || []).length) return false;
    if (usesCombinedPlan(state) && (capture.sourceMainViewportProtocol !== '1.0' || capture.evidence.some(item => !validBoundMainViewport(item.sourceMainViewport)))) return false;
    if (usesCombinedPlan(state) && !formalCaptureArtifactsCurrent(runDir, capture)) return false;
    if (usesCombinedPlan(state)) {
      const sandbox = read(artifactFile(runDir, state.artifacts?.visualSandboxFiles));
      const strategyFile = artifactFile(runDir, state.artifacts?.experienceStrategy);
      const tasks = requiredFormalTasks(sandbox, strategyFile ? read(strategyFile) : {}, { requireProductPlan: true });
      if (!tasks.size || capture.formalInteractions?.status !== 'passed' || [...tasks].some(task => !(capture.formalInteractions.journeys || []).some(item => item.task === task && item.status === 'passed' && item.evidence && Array.isArray(item.steps) && item.steps.length && item.steps.every(hasFormalObservation)))) return false;
    }
    if (![...expected].every(id => capture.sourceSelectionIds?.includes(id)) || (capture.sourceSelectionIds || []).some(id => !expected.has(id))) return false;
    if (!(manifest.bindings || []).every(item => bindings.some(binding => binding.visualNode === item.visualNode && binding.selector === item.selector && binding.sourceMarker === item.sourceMarker))) return false;
    if (capture.evidence.some(item => item.status !== 'captured' || !Array.isArray(item.sourceBindings) || bindings.some(binding => !item.sourceBindings.some(actual => actual.visualNode === binding.visualNode && actual.selector === binding.selector && actual.sourceMarker === binding.sourceMarker && actual.rendered === true)) || [...expected].some(id => !item.sourceSelections?.includes(id)))) return false;
    const reference = path.relative(runDir, file), digest = sha256File(file);
    return operationRecords(runDir).some(({ receipt }) => receipt?.action === 'verify' && receipt.status === 'succeeded' && path.basename(receipt.script || '') === 'browser-capture.mjs' && receipt.outputFileHashes?.[reference] === digest);
  } catch { return false; }
}
function gate3VerificationBundleReady(state, runDir) {
  if (!state.artifacts?.verificationBundle) return false;
  if (!usesCombinedPlan(state)) return Boolean(artifactFile(runDir, state.artifacts.verificationBundle));
  return Boolean(!qualityVerificationPending(state, runDir) && state.artifacts?.verificationPlan && controlledOutput(runDir, state.artifacts.verificationBundle, ['verification-orchestrator.mjs'], [state.artifacts.verificationPlan]));
}
function gate3ProvenanceReady(state, runDir) {
  try {
    const file = artifactFile(runDir, state.artifacts?.evidenceProvenance);
    if (!file || !fs.existsSync(file)) return false;
    const envelope = read(file), root = fs.realpathSync(runDir), operations = fs.realpathSync(path.join(root, 'operations'));
    if (envelope.status !== 'passed' || !Array.isArray(envelope.entries) || !envelope.entries.length) return false;
    const ids = new Set();
    return envelope.entries.every(entry => {
      if (!entry.id || ids.has(entry.id) || entry.result !== 'passed') return false;
      ids.add(entry.id);
      const evidence = fs.realpathSync(path.resolve(runDir, entry.path)), receipt = fs.realpathSync(path.resolve(runDir, entry.operationReceipt));
      if (!evidence.startsWith(`${root}${path.sep}`) || !receipt.startsWith(`${operations}${path.sep}`)) return false;
      const operation = read(receipt);
      return entry.sha256 === sha256File(evidence) && operation.status === 'succeeded' && operation.outputFileHashes?.[entry.path] === entry.sha256;
    });
  } catch { return false; }
}
function gate3IndustryEvidenceReady(state, runDir) {
  try {
    const file = artifactFile(runDir, state.artifacts?.industryBenchmarkEvidence);
    const provenance = artifactFile(runDir, state.artifacts?.evidenceProvenance);
    const plan = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
    if (!file || !provenance || !plan) return false;
    const evidence = read(file);
    return evidence.status === 'passed' && evidence.provenanceHash === sha256File(provenance) && evidence.visualPlanHash === sha256File(plan) && (!usesCombinedPlan(state) || Boolean(evidence.reviewPath && controlledOutput(runDir, state.artifacts.industryBenchmarkEvidence, ['industry-benchmark.mjs'], [evidence.reviewPath])));
  } catch { return false; }
}
function automaticWorkStep(state, runDir, action) {
  const runFile = name => artifactFile(runDir, state.artifacts?.[name]);
  const roleWait = '当前旧角色任务仍在运行。每次以新的当前授权调用 agent-runtime.mjs status 查看租约；等待实际执行结束，不得重复启动或归档。租约确已过期时使用 recover 动作调用 apex-recover.mjs，再重新读取 Router；时间无效或远端状态不明时保留证据并调查。';
  const step = (id, title, produces, details, followUpAction = action) => {
    const contract = assertWorkflowNode(id, followUpAction, produces);
    return {
      id,
      title,
      produces,
      details,
      authorizationAction: followUpAction,
      mandatory: true,
      userInteraction: 'forbidden',
      afterCompletion: 're-read-router-status-and-execute-the-next-current-step',
      // This makes the next operation executable by contract instead of
      // asking a host to infer it from a status sentence.
      execution: {
        nodeId: id,
        executor: contract.executor,
        inputPolicy: contract.inputPolicy,
        requiredOutputs: contract.outputs,
        completion: contract.completion,
        failurePolicy: contract.failurePolicy,
        stateCommit: contract.stateCommit,
        retry: contract.retry
      }
    };
  };
  if (action === 'recapture_legacy_demo') {
    const root = path.dirname(path.dirname(path.dirname(runDir))), run = { runDir, runId: state.runId };
    const demoApproval = intactRecordedDemoDecision(root, run, state), visualApproval = demoApproval ? null : intactVisualPlanDecision(root, run, state);
    return { ...step('recapture-legacy-demo', '补采旧版 Demo 的浏览器证据', ['evidence/legacy-demo-recapture/*/binding.json'], '从原方案绑定的 Demo 源码启动隔离服务，重新采集原页面、视口与交互；保留已有确认和截图，并以受控操作回执绑定新增证据。若 Demo 尚未获用户确认，补采后仍须展示并等待明确确认。'), legacyApprovalRef: demoApproval || visualApproval, legacyApprovalKind: demoApproval ? 'demo' : 'visual-plan' };
  }
  if (action === 'recover') {
    const operations = inspectRunningOperations(runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
    const unknown = operations.deferred.find(item => !['gateway-live', 'subprocess-group-live'].includes(item.reason));
    if (unknown || (operations.interrupted.length && operations.deferred.length)) {
      return { ...step('operation-recovery-wait', '核查已有受控操作', [], unknown ? '已有操作状态不可核验；保留回执并调查其进程及外部副作用，不得派发新操作或推断已退出。' : '已有操作中断，其他操作仍在运行；等待其退出后再恢复，不得派发新操作。'), pendingOperations: pendingOperationSummary(operations), ...(unknown ? { legacyBlock: { kind: 'operation-recovery-unverified', category: 'operation-owner-unverified', action: 'recover', script: 'apex-recover.mjs', operationReceipt: unknown.reference, observedError: unknown.reason, retryPolicy: 'verify the operation owner and any external side effects before recovery' } } : {}) };
    }
    const provenance = formalRuntimeSourceProvenanceStatus(state, runDir);
    const retainedDecision = state.gates?.gate2?.status === 'passed' && !postGateImplementationCurrent(state, runDir) && intactRecordedDemoDecision(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
    const cause = retainedDecision ? `已确认 Demo 的原始回执 ${retainedDecision} 及其绑定工件仍完整，但新版后置证据尚未通过；须保留原确认并核对缺失证据，不得自动撤销或重新要求用户确认。` : provenance.needsRecovery ? `当前原因：${provenance.reason}。须核对已确认来源锁及其账本记录，不得将其他项目的来源作为当前项目证据。` : '';
    return step('reconcile-run-integrity', '修复并重新对账当前 Run 的完整性', ['run-ledger.sqlite', 'state.json'], `当前 Run 的产物、谱系或 Agent 作业存在不一致。${cause}通过 recover 调用 apex-recover.mjs；无法自动修复时必须保留失败回执，禁止继续 Gate。`);
  }
  if (action === 'collect_existing_baseline') {
    if (!runFile('projectInventory')) return step('capture-project-inventory', '扫描正式项目入口、技术栈与脚本', ['project-inventory.json'], '通过 collect_existing_baseline 调用 project-intake.mjs scan；仅扫描正式项目，排除 .apex 与临时 Demo。');
    const inventory = read(artifactFile(runDir, state.artifacts.projectInventory));
    if (inventory.scanCoverage && inventory.scanCoverage.complete !== true) return step('expand-project-inventory', '扩大项目扫描范围', ['project-inventory.json'], '扫描结果存在截断。以新的 collect_existing_baseline 授权调用 project-intake.mjs expand <run-dir> <project-root>；脚本按截断情况扩大限制并重扫，达到上限时记录失败回执且保持未验证。不得增加用户确认或重复执行未改变的失败输入。');
    const reference = existingCodeReferenceFreshness(runDir, state);
    if (!reference.ready) {
      // An approved snapshot cannot be overwritten. A verified change to the
      // live project needs a new baseline and new confirmation, not a capture
      // command that the approval guard is required to reject.
      if (state.locks?.visualPlanApproved && usesCombinedPlan(state) && state.gates?.gate2?.status !== 'passed' && reference.reason?.startsWith('scoped source changed after code reference capture:')) {
        const approval = intactVisualPlanDecision(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
        if (approval) {
          try {
            runtimeRebaselineTargets(runDir, state, true);
            const oldReference = read(artifactFile(runDir, state.artifacts.codeReference));
            if (!Array.isArray(oldReference.files) || !oldReference.files.length || oldReference.files.some(item => { const copy = artifactFile(runDir, item.copyPath); return !copy || sha256File(copy) !== item.sha256; })) throw new Error('approved immutable source snapshot is missing or changed');
            const capture = read(artifactFile(runDir, 'evidence/existing-browser-capture.json'));
            if (!Array.isArray(capture.evidence) || !capture.evidence.length || capture.evidence.some(screen => [[screen.screenshot, screen.screenshotSha256], [screen.domHtml, screen.domSha256]].some(([ref, digest]) => { const file = artifactFile(runDir, ref); return !file || sha256File(file) !== digest; }))) throw new Error('approved browser evidence is missing or changed');
            if (agentRuntimeStatus(runDir).jobs.some(job => job.status === 'running')) return step('runtime-drift-review-wait', '等待现有角色作业', [], '保留原确认与基线，等待运行中的角色完成或受控恢复后再重建。');
            const operations = inspectRunningOperations(runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
            if (operations.deferred.length || operations.interrupted.length) return { ...step('prebaseline-operation-wait', '等待已有受控操作', [], '保留原确认和基线，等待已有操作结束；进程已退出时先受控恢复，状态不可核验时保留现场。不得并发重建或重复启动。'), pendingOperations: pendingOperationSummary(operations) };
            return { ...step('rebaseline-existing-source', '保留历史确认并重建已变化的代码基线', ['invalidated/*', 'prompt-revisions.ndjson'], '原始代码或依赖配置已变化；保留确认及不可变证据，重新采集实际项目，交由基线、产品和设计角色核对，再请求确认新的视觉方案。'), sourceDriftReason: reference.reason };
          } catch { /* Missing or modified historical evidence remains blocked. */ }
        }
        return { ...step('existing-runtime-watch-blocked', '核对已确认的代码基线', [], '原代码基线或历史证据无法核验；保留原确认与现场，不能覆盖原工件。'), legacyBlock: { kind: 'evidence-blocked', category: 'existing-approved-source-drift-unverified', observedError: reference.reason, retryPolicy: 'reconcile immutable historical evidence before rebuilding', changed: true } };
      }
      const legacy = legacyConfirmedSnapshot(runDir, state);
      if (legacy) {
        const inspectionRunning = operationRecords(runDir).some(item => item.receipt?.status === 'running' && item.receipt.action === 'collect_existing_baseline' && item.receipt.script === 'existing-code-reference.mjs' && item.receipt.prebaselineContext?.command === 'inspect-imports' && item.receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF);
        if (inspectionRunning) return step('prebaseline-operation-wait', '等待已有旧版基线检查', [], '检查已有受控操作及进程；结果未知时不得重复启动，必要时进行受控恢复。');
        const inspected = state.artifacts?.unresolvedImportInspection ? currentImportInspection(runDir, path.resolve(runDir, '..', '..', '..'), state.artifacts.unresolvedImportInspection) : null;
        const candidateChanged = inspected?.status === 'stale-or-unverified' && ['unresolved import source or candidate changed', 'previously absent resource candidate appeared', 'inspection scanner version changed'].includes(inspected.reason);
        let needsResourceCoverage = false;
        if (inspected?.status === 'current-unverified' && inspected.unresolvedCount === 0) {
          try { needsResourceCoverage = !Array.isArray(read(artifactFile(runDir, inspected.inspection)).unresolvedResources); } catch { /* Invalid evidence stays blocked. */ }
        }
        if (!legacy.ready || (inspected && !candidateChanged && !needsResourceCoverage)) {
          const reason = !legacy.ready ? legacy.reason : inspected.status !== 'current-unverified' ? inspected.reason : inspected.unresolvedCount ? `supplemental inspection found ${inspected.unresolvedCount} unresolved imports` : legacyExistingInspection(runDir, state).reason;
          return { ...step('legacy-baseline-blocked', '保留确认并核查旧版基线', [], '保留原视觉确认与原始基线；核对附加检查或源码变化，不能反复扫描或静默撤销用户确认。'), legacyBlock: { kind: 'evidence-blocked', category: 'legacy-baseline-unverified', observedError: reason || 'legacy inspection cannot be reconciled', inspection: inspected?.inspection || null, retryPolicy: 'reconcile the recorded evidence and actual source before retrying', changed: false } };
        }
        const scopeValue = { routes: legacy.routes, codeEntrypoints: legacy.entrypoints }, scopeRef = `legacy-baseline-inspection-scope-${sha(JSON.stringify(scopeValue)).slice(0, 20)}.json`, scopeFile = path.join(runDir, scopeRef);
        let scopeExists = false;
        try { fs.lstatSync(scopeFile); scopeExists = true; } catch (error) { if (error.code !== 'ENOENT') scopeExists = true; }
        if (scopeExists) {
          try { if (!artifactFile(runDir, scopeRef) || JSON.stringify(read(scopeFile)) !== JSON.stringify(scopeValue)) throw new Error('scope input differs'); }
          catch { return { ...step('legacy-baseline-blocked', '保留确认并核查旧版基线', [], '保留原始确认和现有范围文件；不得覆盖不一致的范围输入。'), legacyBlock: { kind: 'evidence-blocked', category: 'legacy-baseline-unverified', observedError: 'legacy inspection scope input is inconsistent', inspection: null, retryPolicy: 'reconcile the existing scope input without overwriting it', changed: false } }; }
        }
        return { ...step('inspect-legacy-code-reference', '补充旧版已确认基线的依赖检查', ['inspections/imports-*.json'], `从原冻结代码引用生成 Run 内 ${scopeRef}，若文件已存在须先核对一致；以 collect_existing_baseline 调用 existing-code-reference.mjs inspect-imports，不得改写原基线、视觉方案或确认。`), legacyInspectionScope: { path: scopeRef, ...scopeValue } };
      }
      let completedReview = null;
      const failure = latestBlockingOperation(runDir, action);
      if (failure?.category === 'unresolved-local-import' && state.roleChain?.enabled && state.roleChain?.confirmationModel === 'two-confirmations') {
        const role = prebaselineImportRoleState(runDir, state);
        if (role.status === 'done') completedReview = role.reviewSummary;
        const inspection = currentImportInspection(runDir, path.resolve(runDir, '..', '..', '..'), state.artifacts?.unresolvedImportInspection);
        const scope = failedImportScope(runDir, failure);
        const independentRunning = agentRuntimeStatus(runDir).jobs.find(job => job.stage === 'prebaseline-independent' && job.status === 'running');
        const waitIndependent = () => ({ ...step('prebaseline-independent-wait', '等待已领取的独立复核', [], '证据发生变化时保留原作业，等待其完成或受控恢复，不得重复派发。'), ...(independentRunning && Number.isFinite(Date.parse(independentRunning.leaseExpiresAt)) && Date.parse(independentRunning.leaseExpiresAt) > Date.now() ? { waitRole: { jobId: independentRunning.jobId, leaseExpiresAt: independentRunning.leaseExpiresAt } } : {}) });
        if (independentRunning && (failure.unresolvedImportCauseChanged || inspection.status !== 'current-unverified')) return waitIndependent();
        if (role.status === 'operation-wait') return step('prebaseline-operation-wait', '等待既有基线分析操作', [], '检查已有受控操作回执及进程；结果未知时不得重复启动，必要时进行受控恢复。');
        if (role.status === 'wait' || (role.status === 'running' && (failure.unresolvedImportCauseChanged || inspection.status !== 'current-unverified'))) {
          const job = role.jobId ? agentRuntimeStatus(runDir, role.jobId).jobs[0] : null;
          const lease = job?.status === 'running' && Number.isFinite(Date.parse(job.leaseExpiresAt)) && Date.parse(job.leaseExpiresAt) > Date.now() ? { jobId: job.jobId, leaseExpiresAt: job.leaseExpiresAt } : null;
          return { ...step('prebaseline-role-wait', '等待运行中的基线分析角色', [], roleWait), ...(lease ? { waitRole: lease } : {}) };
        }
        if (['record', 'backoff'].includes(role.status) && (failure.unresolvedImportCauseChanged || inspection.status !== 'current-unverified')) return step('prebaseline-role-repair', '修复过期的基线分析任务', [], '先受控处理过期的排队任务，再重新读取 Router；不得复用过期证据。');
        if (!failure.unresolvedImportCauseChanged && scope) {
          if (role.status === 'repair') return step('prebaseline-role-repair', '修复基线分析角色绑定', [], '通过 role-advisory.mjs repair 对账角色任务与当前证据，保留既有回执。');
          let sameScope = false;
          try { const data = read(artifactFile(runDir, inspection.inspection)); sameScope = data.scope.inputReference === scope.reference && data.scope.inputSha256 === scope.sha256; } catch {}
          if (inspection.status !== 'current-unverified' || !sameScope) return step('inspect-unresolved-imports', '检查未解析的本地依赖', ['inspections/imports-*.json'], `通过 existing-code-reference.mjs inspect-imports 使用原失败回执绑定的 Run 内范围 ${scope.reference}；结果仅为未验证证据，不能放行基线。`);
          if (inspection.unresolvedCount > 0) {
            if (role.status === 'select') return step('prebaseline-role-select', '选择基线依赖分析角色', ['advisories/prebaseline/selection.json'], '基于当前受控检查选择专业角色；其判断不构成依赖例外许可。');
            if ((role.status === 'record' || role.status === 'running') && role.roleId) return step('prebaseline-batch-record', '完成当前依赖分析批次', ['advisories/prebaseline/*-batch-*.json'], `使用已有角色 ${role.roleId} 的受控作业 ${role.jobId} 和租约，只处理该批冻结上下文；不得重复派发或放行基线。`);
            if (role.status === 'record' || role.status === 'running') return step('prebaseline-role-record', '完成基线依赖专业分析', ['advisories/prebaseline/prebaseline-codebase-onboarding-engineer.json'], '使用同一受控作业和租约分析当前源码，记录有依据的判断；不得重复派发或放行基线。');
            if (role.status === 'backoff') return step('prebaseline-role-wait', '等待基线分析任务退避', [], '等待现有作业可重试时间，重新读取 Router；不得创建重复作业。');
            if (role.status === 'done' && role.reviewSummary?.candidatesRequiringIndependentProof > 0 && role.reviewSummary.mustResolveOrInvestigate === 0) {
              let binding; try { binding = prebaselineObservationBinding(runDir, path.resolve(runDir, '..', '..', '..'), inspection.inspection); }
              catch { return step('prebaseline-role-repair', '修复基线分析角色绑定', [], '当前角色回执或检查绑定已变化；先受控对账，再重新读取 Router。'); }
              const observation = prebaselineRuntimeObservation(runDir, binding);
              if (!observation) return independentRunning ? waitIndependent() : { ...step('prebaseline-runtime-observe', '观察候选依赖的实际页面加载', ['evidence/prebaseline-runtime/*.json'], '以当前项目的本机 HTTP 服务和检查范围中的全部路由运行受控浏览器观察，记录实际加载源码、失败与控制台错误；观察不等于构建通过或例外许可。'), observationBinding: binding };
              if (observation.needsReobservation) return independentRunning ? waitIndependent() : { ...step('prebaseline-runtime-observe', '在已变化的项目服务上重新观察', ['evidence/prebaseline-runtime/*.json'], observation.reobservationReason === 'failed-resource-status-changed' ? '同一已核验服务的失败资源 HEAD 状态已变化；在原范围重新观察一次，HEAD 不证明 GET 或依赖例外可用。' : '已核验监听进程发生变化；使用原检查范围重新观察一次，不得将重试视为依赖例外许可。'), observationBinding: binding };
              completedReview = { ...completedReview, runtimeObservation: observation };
              const clean = observation.serviceOwnership === 'project-cwd-observed' && observation.serviceCurrent === 'verified' && !observation.incompleteRoutes && !observation.unobservedSources && !observation.failedResources && !observation.pageErrors && !observation.consoleErrors && !observation.blockedRequests;
              const build = clean ? prebaselineDeclaredBuild(runDir, state) : null;
              if (!build && independentRunning) return waitIndependent();
              if (build) {
                const buildObservation = prebaselineBuildObservation(runDir, binding, observation, build);
                if (!buildObservation) return independentRunning ? waitIndependent() : { ...step('prebaseline-build-observe', '在隔离快照中观察项目构建', ['evidence/prebaseline-build/*.json'], '仅执行项目当前声明的 npm run build，在受限快照中记录真实结果；构建结果不能单独授权依赖例外。'), observationBinding: binding, runtimeObservation: observation, buildBinding: build };
                if (buildObservation.needsReobservation) return independentRunning ? waitIndependent() : { ...step('prebaseline-build-observe', '在依赖目录变化后重新观察项目构建', ['evidence/prebaseline-build/*.json'], '项目依赖目录状态在原构建后已变化；在原检查和运行观察绑定下有限重试，保留旧证据，构建结果不能单独授权依赖例外。'), observationBinding: binding, runtimeObservation: observation, buildBinding: build };
                const independentReviewInputs = prebaselineIndependentReviewInputs(binding, observation, buildObservation, role.reviewSummary);
                if (independentRunning && (!independentReviewInputs || independentRunning.payload?.reviewContext?.inputsSha256 !== independentReviewInputs.sha256)) return waitIndependent();
                completedReview = { ...completedReview, buildObservation, ...(independentReviewInputs ? { independentReviewInputs } : {}) };
                if (independentReviewInputs) {
                  const independent = prebaselineIndependentReviewState(runDir, independentReviewInputs);
                  if (independent.status === 'repair') return { ...step('prebaseline-independent-repair', '对账过期的独立依赖复核', [], '取消不再匹配当前证据的排队作业，保留历史与回执；运行中作业不得取消或重复派发。'), independentReviewInputs, independentBatch: 1, staleIndependentJobs: independent.count };
                  if (independent.status === 'select') return { ...step('prebaseline-independent-select', '调度独立依赖复核角色', ['advisories/prebaseline-independent/*/*.json'], '选择当前批次的独立代码审查角色，绑定原分析、浏览器和构建证据；不得把判断当作基线放行。'), independentReviewInputs, independentBatch: independent.index };
                  if (independent.status === 'record') return { ...step('prebaseline-independent-record', '完成独立依赖复核', ['advisories/prebaseline-independent/independent-code-reviewer-*.json'], independent.reconcile ? `使用当前 Run 内 ${independent.review} 调用 record 对账已完成的原作业，不得重新派发。` : '领取或续接当前批次原作业，逐项核对引用与证据并登记判断，不得批准基线。'), independentReviewInputs, independentBatch: independent.index, independentJob: independent };
                  if (independent.status === 'wait') return independentRunning ? waitIndependent() : { ...step('prebaseline-independent-wait', '等待既有独立依赖复核', [], '等待原作业或受控操作，不能重复派发。'), independentReviewInputs, independentBatch: independent.index };
                  if (independent.status === 'done' && independent.unresolvedSites === 0 && independent.supportedSites > 0) return { ...step('prebaseline-reviewed-capture', '采集经过独立复核的代码基线', ['code-reference.json', 'page-skeleton.json'], `使用原范围 ${scope.reference} 调用 existing-code-reference.mjs capture；只对当前逐位置复核支持的候选记录有范围的例外，保留其证据与局限，后续功能验证仍须执行。`), independentReviewInputs, reviewedImportScope: scope };
                  if (independent.status === 'done') completedReview = { ...completedReview, independentReview: independent };
                  else if (independent.status === 'invalid') return { ...step('prebaseline-independent-blocked', '核对独立复核证据', [], '保留已有作业和证据，先核查失效或无法对账的独立复核。'), legacyBlock: { kind: 'evidence-blocked', category: 'independent-review-unverified', observedError: independent.reason || 'independent review evidence or job is unavailable or stale', ...(independent.jobId ? { jobId: independent.jobId } : {}), ...(independent.index ? { batchIndex: independent.index } : {}), retryPolicy: 'reconcile the existing review and current evidence before retrying' } };
                }
              }
            }
          }
        }
      }
      return { ...step('freeze-code-reference', '从当前目标页生成或刷新 Existing 代码闭包与页面骨架', ['baseline-code-scope-input.json', 'code-reference.json', 'page-skeleton.json'], `内部根据当前需求、真实入口和路由生成范围输入，再调用 existing-code-reference.mjs capture。当前原因：${reference.reason}。不得使用模板 Replace 值，也不得复用已漂移的快照。`), ...(completedReview ? { professionalReview: completedReview } : {}) };
    }
    const display = existingBrowserCaptureFreshness(runDir, state, reference);
    if (display.originalDisplayInvalid && state.locks?.visualPlanApproved) return { ...step('existing-runtime-watch-blocked', '核对已确认的原始页面证据', [], '保留原确认与现有证据，先受控核对缺失或变化的原始截图与 DOM；不能静默覆盖或反复补采。'), legacyBlock: { kind: 'evidence-blocked', category: 'existing-original-display-invalid', observedError: display.reason, retryPolicy: 'inspect and reconcile original evidence integrity before retrying', changed: true } };
    if (display.runtimeSnapshotInvalid) return { ...step('existing-runtime-watch-blocked', '核对服务入口快照完整性', [], '保留已有证据和确认，先受控核对缺失或变化的入口快照；不能覆盖证据或反复重采。'), legacyBlock: { kind: 'evidence-blocked', category: 'existing-runtime-snapshot-invalid', observedError: display.reason, retryPolicy: 'inspect and reconcile immutable snapshot integrity before retrying', changed: true } };
    if (display.runtimeWatchChanged && state.locks?.visualPlanApproved) {
      const observation = currentExistingRuntimeObservation(runDir, state);
      if (!observation?.comparison) return step('observe-existing-runtime-drift', '补采入口变化后的页面证据', ['evidence/existing-runtime-observation/*/binding.json'], '保留原确认与原基线，通过 existing-runtime-observe.mjs 使用原页面与视口补采当前浏览器证据，并生成可核对的对照。该观察不证明资源等价或自动放行。');
      const review = runtimeDriftReviewState(runDir, observation);
      if (review.status === 'select') return { ...step('runtime-drift-review-select', '调度运行入口变化的工程核对', ['advisories/runtime-drift-review/*/selection.json'], '调用 runtime-drift-review.mjs select，绑定当前补采、原始基线及已确认视觉方案，创建一个持久工程角色作业。'), runtimeObservation: observation };
      if (review.status === 'record' || review.status === 'running') return { ...step('runtime-drift-review-record', '完成运行入口变化的工程核对', ['advisories/runtime-drift-review/runtime-drift-codebase-engineer-*.json'], review.reconcile ? '使用当前绑定和已完成的 review 文件调用 runtime-drift-review.mjs record，补登记原作业的结果；不得重派角色。' : '通过 agent-runtime.mjs claim 领取 runtime-drift-review 作业，使用现有租约由代码工程角色分别检查源码、视觉、功能和资源；通过 runtime-drift-review.mjs record 记录绑定判断。运行中作业只续接，不得重复派发；判断本身不授权继续。'), runtimeObservation: observation, reviewJob: review };
      if (review.status === 'wait') return { ...step('runtime-drift-review-wait', '等待现有工程核对作业', [], '等待原作业完成、退避或受控恢复；不得重复派发。'), runtimeObservation: observation, reviewJob: review };
      if (review.status === 'done' && usesCombinedPlan(state) && intactVisualPlanDecision(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state)) {
        if (agentRuntimeStatus(runDir).jobs.some(job => job.status === 'running')) return { ...step('runtime-drift-review-wait', '等待现有角色作业', [], '保留确认与基线，等待运行中的角色完成或受控恢复后再重建基线。'), runtimeObservation: observation, runtimeReview: review };
        const operations = inspectRunningOperations(runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
        if (operations.deferred.length || operations.interrupted.length) return { ...step('prebaseline-operation-wait', '等待已有受控操作', [], '保留原确认和基线，等待已有操作结束；进程已退出时先受控恢复，状态不可核验时保留现场。不得并发重建或重复启动。'), pendingOperations: pendingOperationSummary(operations), runtimeObservation: observation, runtimeReview: review };
        try {
          runtimeRebaselineTargets(runDir, state, true);
          return { ...step('rebaseline-existing-runtime', '保留历史确认并重新建立变化后的基线', ['invalidated/*', 'prompt-revisions.ndjson'], '通过 Router 受控转换保存原方案与基线，重新采集现状并让产品与设计角色重建方案；旧确认不再授权变化后的方案，随后只在视觉方案确认点请用户确认。'), runtimeObservation: observation, runtimeReview: review };
        } catch { /* Missing original evidence cannot be safely archived. */ }
      }
      return { ...step('existing-runtime-watch-blocked', '核对已确认方案的服务入口变化', [], '保留原确认、原基线、补采与工程判断；专业判断不能替代缺失的原响应、功能及监听进程证据，也不能自行授权继续。'), runtimeObservation: observation, ...(review.status === 'done' ? { runtimeReview: review } : {}), legacyBlock: { kind: 'evidence-blocked', category: review.status === 'done' ? 'existing-runtime-source-drift' : 'existing-runtime-review-invalid', observedError: display.reason, retryPolicy: 'reconcile the changed declared runtime entry and captured resources before retrying', changed: true } };
    }
    if (!display.ready) return step('capture-existing-browser-baseline', '采集并绑定当前 Existing 页面截图与 DOM 证据', ['browser-spec.json', 'evidence/existing-browser-capture.json'], `内部基于当前冻结代码引用和页面骨架生成浏览器规格并调用 browser-capture.mjs capture。当前原因：${display.reason}。截图和 DOM 必须绑定同一 sourceTreeHash，且仅作证据，不是用户确认。`);
    const baseline = existingVisualBaselineStatus(runDir, state);
    const scope = state.artifacts?.changeScope ? changeScopeStatus(runDir, state) : { ready: false, reason: 'change scope has not been recorded' };
    if (!baseline.ready && (!state.artifacts?.changeScope || scope.ready)) return step('freeze-existing-baseline', '从同一版本的真实代码、DOM、截图和样式源冻结 Existing 基线', ['existing-baseline-input.json', 'existing-baseline.json'], `内部生成真实基线输入并调用 baseline-collector.mjs capture；当前校验原因：${baseline.reason}。禁止提交占位符、1970 时间或 Replace 模板。`);
    if (!scope.ready) return step('freeze-change-scope', '刷新本次受影响闭包与未改动保护补集', ['change-scope-input.json', 'change-scope.json'], `内部从最新完整代码引用生成局部变更闭包，再以 record_context 调用 contract-recorder.mjs scope。当前原因：${scope.reason}。`, 'record_context');
    if (!functionalFreezeStatus(runDir, state).ready) return step('compile-functional-freeze', '从冻结页面骨架、代码快照和变更闭包生成可验证功能冻结', ['functional-freeze.json'], `内部通过 collect_existing_baseline 调用 functional-freeze-compiler.mjs compile；当前原因：${functionalFreezeStatus(runDir, state).reason}。不得使用初始化模板、空数组或人工改写状态。`);
    const roles = roleStageState(state, runDir, 'baseline');
    if (roles !== 'ready' && roles !== 'not-required') return step(`baseline-role-${roles}`, '完成 Existing 基线专业角色汇总', ['advisories/baseline/selection.json', 'advisories/baseline/*.json', 'advisories/baseline/role-decision-summary.md'], roles === 'wait' ? roleWait : `通过 collect_existing_baseline 调用 role-advisory.mjs ${roles}；基线分析师须对每个未定位资源填写 resourceReviews，依据代码、现状和变更范围判断 out-of-scope 或 requires-verification 并说明理由。已选角色必须形成可验证结论，失败保留受控回执并停止当前 Gate。`);
    return step('continue-gate1-analysis', '转入 Gate 1 需求与交付方案编译', [], 'Existing 基线已有效；重新读取 Router 后必须授权 analyze_requirement 并继续完整 Gate 1 链。', 'analyze_requirement');
  }
  if (action === 'analyze_requirement') {
    // A prior Core version could reach Gate 1 with the init-time functional
    // freeze template still registered. Route that defect back to its owned
    // baseline compiler instead of exposing a presentation that will fail on
    // the user's approval click.
    if (state.track === 'existing' && !functionalFreezeStatus(runDir, state).ready) return step('compile-functional-freeze', '修复并编译 Existing 功能冻结', ['functional-freeze.json'], `当前功能冻结不可用于 Gate 1：${functionalFreezeStatus(runDir, state).reason}。通过 collect_existing_baseline 调用 functional-freeze-compiler.mjs compile，完成后重新读取 Router；不得绕过或手工编辑冻结工件。`, 'collect_existing_baseline');
    if (!runFile('intentBrief') || !runFile('deliveryContract') || !gate1InputArtifactsReady(state, runDir)) return step('derive-intent-and-delivery', '根据用户需求和冻结基线生成需求及交付契约', ['intent-brief.json', 'delivery-contract.json'], '内部从当前任务和 Existing/Greenfield 基线提炼可验证目标、范围、能力与不包含项；初始化模板、Replace 文本或未绑定字段必须在此自动替换，绝不得先展示确认。', 'record_context');
    if (deliveryRequiresApiContracts(state, runDir) && !runFile('domainModel')) return step('record-domain-model', '登记领域模型', ['domain-model-input.json', 'domain-model.json'], '基于当前代码/API 证据生成领域模型输入，再以 record_context 调用 contract-recorder.mjs domain。', 'record_context');
    if (deliveryRequiresApiContracts(state, runDir) && !runFile('apiContract')) return step('record-api-contract', '登记 API 契约', ['api-contract-input.json', 'api-contract.json'], '基于当前代码/API 证据生成 API 契约输入，再以 record_context 调用 contract-recorder.mjs api。', 'record_context');
    if (!runFile('experienceStrategy') || !runFile('experienceQualityEvidence')) return step('evaluate-experience-strategy', '评估体验策略与质量证据', ['experience-strategy.json', 'experience-quality-evidence.json'], '通过 analyze_requirement 调用 experience-evaluator.mjs；质量结论必须绑定当前需求与基线。');
    const roles = roleStageState(state, runDir, 'gate1');
    if (roles !== 'ready' && roles !== 'not-required') return step(`gate1-role-${roles}`, '完成 Gate 1 专业角色汇总', ['advisories/gate1/selection.json', 'advisories/gate1/*.json', 'advisories/gate1/role-decision-summary.md'], roles === 'wait' ? roleWait : `通过 analyze_requirement 调用 role-advisory.mjs ${roles}；角色结论必须可验证并写入八节方案的内部专业协作摘要。`);
    // Presence is not readiness. A stale body, manifest, source hash, or
    // affected-scope proof must be rebuilt here rather than falling through
    // with analyze_requirement but no runnable currentStep.
    if (!gate1PresentationReady(state, runDir)) return step('compile-gate1-presentation', '生成或重建完整八节需求与交付方案', ['gate1-presentation.md', 'gate1-presentation-manifest.json'], '通过 analyze_requirement 调用 contract-recorder.mjs gate1-presentation，重新绑定当前需求、冻结基线与范围证明。完成后不得停止，必须登记该方案。');
    if (!gate1PresentationRegistrationReady(runDir, state)) return step('register-gate1-presentation', '登记完整产品方案', ['registrations/gate1-presentation-*.json'], usesCombinedPlan(state) ? '重新授权 analyze_requirement 后调用 Router register-gate1-presentation；完成后继续视觉方案，不单独要求产品确认。' : '重新授权 analyze_requirement 后调用 Router register-gate1-presentation；随后完整流式展示八节方案，并且只显示“确认需求与交付方案”。');
    if (!confirmationInputsValidated(runDir, 'gate1')) {
      const validation = spawnSync(process.execPath, [validator, 'pre-gate1', runDir], { encoding: 'utf8' });
      const reason = (validation.stderr || validation.stdout || validation.error?.message || 'Gate 1 validation failed').trim();
      return step('repair-gate1-validation', '修复产品方案的前置验证', [], `当前 Gate 1 真实校验失败：${reason}。根据失败原因通过对应的 record_context、collect_existing_baseline 或 analyze_requirement 受控动作修复源工件和受影响的角色汇总与方案登记；不得跳过校验或重复提交未改变的输入。`);
    }
  }
  if (action === 'plan_visual') {
    // A Gate 1 approval must never leave the host in an automatic state with
    // no concrete instruction.  The visual-plan compiler owns the complete
    // plan, role summary and ten-section presentation as one controlled chain.
    const roles = roleStageState(state, runDir, 'visual');
    if (roles !== 'ready' && roles !== 'not-required') return step(`visual-role-${roles}`, '完成视觉阶段专业角色汇总', ['advisories/visual/selection.json', 'advisories/visual/*.json', 'advisories/visual/role-decision-summary.md'], roles === 'wait' ? roleWait : `以 plan_visual 调用 role-advisory.mjs ${roles}；UX、UI、图表/动效与视觉审查结论必须完成并绑定当前来源，才能编译十节视觉方案。`);
    return step('compile-complete-visual-plan', '编译完整视觉方案及十节确认内容', ['visual-execution-plan.json', 'visual-plan-presentation.md', 'visual-plan-presentation-manifest.json'], '基于已确认需求、冻结基线、DESIGN 规范和专业角色结论，以 plan_visual 生成视觉执行方案及完整十节展示内容；在 selectionAnalysis.skillRuleDecisions 中逐条关联设计师采用的 Skill 规则、具体设计决策、理由和已选来源；完成后重新读取 Router，并且只呈现“确认视觉方案”。不得以一句摘要、文件卡片或“继续”替代该确认。');
  }
  if (action === 'generate_visual') {
    if (usesCombinedPlan(state)) {
      try {
        const strategyFile = artifactFile(runDir, state.artifacts?.experienceStrategy);
        if (!strategyFile) throw new Error('产品方案文件缺失');
        requiredFormalTasks({}, read(strategyFile), { requireProductPlan: true });
      } catch (error) {
        return step('restore-product-plan-before-demo', '恢复已确认产品方案证据', ['experience-strategy.json'], `产品任务清单不可用：${error.message}。先通过受控恢复核查并恢复原始方案；无法恢复时按实际情况重新形成并确认受影响方案。不要反复生成 Demo 或虚构任务。`);
      }
    }
    const manifest = artifactFile(runDir, state.artifacts?.demoSourceManifest) || path.join(runDir, 'demo-source-manifest.json');
    if (!fs.existsSync(manifest)) return step('compile-demo-source-manifest', '编译运行时 Demo 源清单', ['demo-source-input.json', 'demo-source-manifest.json'], '从已确认视觉方案、精确来源选择和 Existing 页面骨架自动构建可交互 UI 原型（前端 Demo）；默认声明 chatPreview.fragment，编写自包含 HTML/CSS/JavaScript 片段，由编译器生成同源 index.html；不兼容时说明具体回退原因。demo-source-input.json 必须包含 interactionContract：示例数据提示、功能任务、真实操作及前后状态断言、重置流程，格式见 core/runtime/interactive-demo-contract.md；以 generate_visual 调用 demo-source-compiler.mjs compile，再调用 visual-sandbox-writer.mjs materialize。清单缺失是自动链内部步骤，禁止作为用户阻断或确认。');
    if (!runFile('visualSandboxFiles')) return step('materialize-run-local-demo-code', '物化当前 Run 的运行时 Demo 源码', ['visual-sandbox/index.html', 'visual-sandbox-files.json'], '以当前 Demo 源清单调用 visual-sandbox-writer.mjs materialize；只能写入当前 Run 的 visual-sandbox，正式项目代码不得变更。');
    const sandbox = visualSandboxSourceReady(state, runDir);
    if (!sandbox.ready) return step('rebuild-invalid-run-local-demo-source', '重建未绑定真实来源的运行时 Demo 源码', ['demo-source-input.json', 'demo-source-manifest.json', 'visual-sandbox-files.json'], `当前沙盒源码不可作为视觉证据：${sandbox.reason}。内部必须从已确认来源选择重建源码，并为每项选择写入 data-apex-source-selection 标记；禁止将该内部缺陷展示为用户确认、继续按钮或已完成 Demo。`);
    if (!runFile('visualSandboxRuntime')) return step('start-run-local-demo', '启动当前 Run 的运行时 Demo', ['visual-sandbox-runtime.json'], '以 generate_visual 调用 visual-sandbox-runtime.mjs start；启动当前 Run 的 visual-sandbox 静态运行时并登记可访问 URL。不得只报告“沙盒已生成”。');
    const runtimeEvidence = path.join(runDir, 'evidence', 'runtime-browser-capture.json');
    const runtimeEvidenceCurrent = (() => {
      try {
        const evidence = read(runtimeEvidence);
        const runtime = read(artifactFile(runDir, state.artifacts?.visualSandboxRuntime));
        const selected = new Set((read(artifactFile(runDir, state.artifacts?.visualExecutionPlan)).sourceSelections || []).map(item => item.id));
        const captured = new Set(evidence.sourceSelectionIds || []);
        verifyDemoInteractions(runDir, evidence, runtime.url, { requireJourneyLocation: usesCombinedPlan(state) });
        return Boolean(runtime.url && evidence.status === 'passed'
          && Array.isArray(evidence.evidence) && evidence.evidence.length
          && evidence.evidence.every(item => { try { return item.status === 'captured' && new URL(item.url).origin === new URL(runtime.url).origin; } catch { return false; } })
          && [...selected].every(id => captured.has(id)));
      } catch { return false; }
    })();
    if (!runtimeEvidenceCurrent) return step('capture-runtime-browser-evidence', '验证前端 Demo 的任务交互并采集浏览器证据', ['runtime-browser-spec.json', 'evidence/runtime-browser-capture.json'], '内部从已确认来源、入口和运行时 URL 生成浏览器规格，再调用 browser-capture.mjs capture；必须验证 DOM 中每项已选来源，并真实执行 interactionContract 的全部操作，核对可见状态变化与重置；截图、动效帧不能代替交互通过证据。');
    if (usesCombinedPlan(state)) {
      const runtime = read(artifactFile(runDir, state.artifacts.visualSandboxRuntime));
      const coverage = observedControlCoverageStatus(verifyDemoInteractions(runDir, read(runtimeEvidence), runtime.url, { requireJourneyLocation: true }).controlCoverage, { requireScreens: true });
      if (coverage.reason === 'browser control inventory is missing') return step('capture-runtime-browser-evidence', '重新采集 Demo 的控件与交互证据', ['runtime-browser-spec.json', 'evidence/runtime-browser-capture.json'], '当前交互回执缺少控件盘点；在同一 Run 重新调用 browser-capture.mjs，核实真实旅程及已观察控件，不新增用户确认。');
      if (coverage.reason === 'browser control inventory was truncated') return step('capture-runtime-browser-evidence', '扩大控件盘点容量并重新采集', ['runtime-browser-spec.json', 'evidence/runtime-browser-capture.json'], '浏览器控件盘点达到容量上限；根据实际页面规模提高 browser spec 的 controlInventoryLimit（上限 5000），重新采集。不得删除必要控件以绕过检查；超过上限时保持未验证并定位容量问题。');
      if (coverage.reason === 'browser control identity is ambiguous') return step('repair-demo-control-coverage', '消除控件身份冲突并重新验证', ['demo-source-input.json', 'demo-source-manifest.json', 'visual-sandbox-files.json'], `同一路由中的控件身份对应了不同标签、角色或类型：${coverage.controls.join('、')}。为不同控件提供稳定且独立的身份，重新编译、物化并采集交互证据；不新增用户确认。`);
      if (!coverage.ready) return step('repair-demo-control-coverage', '补全已观察控件的真实交互', ['demo-source-input.json', 'demo-source-manifest.json', 'visual-sandbox-files.json'], `当前控件盘点未通过：${coverage.reason}${coverage.controls.length ? `；未覆盖：${coverage.controls.join('、')}` : ''}。在当前已确认视觉方案内补充可重复的交互旅程或修复控件，重新编译源码、物化并采集浏览器证据；不新增用户确认。禁用、只读或隐藏控件不在此项盘点内，未访问状态仍须结合产品方案检查。`);
    }
    if (!runFile('runtimeVisualBaseline') || !runFile('runtimeDemo') || !runFile('runtimeSourceLock') || !interactiveDemoReady(state, runDir)) return step('freeze-runtime-visual-baseline', '冻结真实运行时视觉基线', ['runtime-visual-baseline-input.json', 'runtime-source-lock.json', 'runtime-visual-baseline.json', 'runtime-demo.json'], '内部根据已确认来源、真实浏览器证据和运行时依赖生成基线输入，并调用 runtime-visual-baseline.mjs compile；不得手填 URL、截图或来源哈希。');
    if (!runFile('visualReference') || !runFile('gate1VisualOutput')) return step('emit-runtime-visual-reference', '从已冻结 Demo 生成视觉引用', ['visual-reference-input.json', 'visual-reference.json', 'gate1-visual-output.json'], '内部仅使用已冻结运行时截图、内容锁、布局锁、图表口径和 Existing 页面骨架映射调用 visual-reference-compiler.mjs emit。');
    if (!runFile('designCandidates')) return step('record-selected-runtime-design-candidate', '登记已确认方案的运行时候选证据', ['design-candidates.json'], '内部将视觉方案中的已选候选与其真实运行时截图、策略哈希和取舍依据写入 design-candidates.json，再调用 experience-evaluator.mjs candidates；禁止生成虚假的替代效果图或要求用户再次确认视觉。');
  }
  if (action === 'verify') {
    if (state.track === 'existing' && usesCombinedPlan(state) && state.gates?.gate2?.status === 'passed') {
      const reference = artifactFile(runDir, state.artifacts?.codeReference);
      let legacy = false;
      try { legacy = read(reference).importInspection !== 'literal-relative-script-v9'; } catch {}
      if (legacy) {
        const inputs = legacyExistingSnapshotInputs(runDir, state);
        const supplement = inputs.ready && legacyExistingInspection(runDir, state, { allowedSourceChanges: new Set(inputs.allowedTargets) });
        if (!supplement?.ready) {
          const running = operationRecords(runDir).some(item => item.receipt?.status === 'running' && item.receipt.action === 'verify' && item.receipt.script === 'existing-code-reference.mjs' && item.receipt.prebaselineContext?.command === 'inspect-legacy-snapshot' && item.receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF);
          if (running) return step('legacy-snapshot-inspection-wait', '等待正在运行的旧版快照检查', [], '先检查现有受控操作与进程；不得并发重复扫描。');
          const priorInspection = inputs.ready && state.artifacts?.unresolvedImportInspection ? currentImportInspection(runDir, path.resolve(runDir, '..', '..', '..'), state.artifacts.unresolvedImportInspection, { allowedSourceChanges: new Set(inputs.allowedTargets), allowLegacySnapshot: true }) : null;
          const scannerUpgrade = priorInspection?.reason === 'inspection scanner version changed';
          if (!inputs.ready || (state.artifacts?.unresolvedImportInspection && !scannerUpgrade)) return { ...step('legacy-snapshot-inspection-blocked', '核对旧版实施前依赖证据', [], '保留已确认方案和原始快照，核对失效或未解决的依赖证据，不得重复扫描或放行。'), legacyBlock: { kind: 'evidence-blocked', category: 'legacy-baseline-unverified', observedError: inputs.reason || supplement?.reason || 'legacy snapshot inspection is unavailable', retryPolicy: 'reconcile original source and controlled evidence before retrying', changed: false } };
          const scopeValue = { routes: inputs.routes, codeEntrypoints: inputs.entrypoints }, scopeRef = `legacy-snapshot-inspection-scope-${sha(JSON.stringify(scopeValue)).slice(0, 20)}.json`, scopeFile = path.join(runDir, scopeRef);
          let scopeExists = false; try { fs.lstatSync(scopeFile); scopeExists = true; } catch (error) { if (error.code !== 'ENOENT') scopeExists = true; }
          if (scopeExists) { try { if (!artifactFile(runDir, scopeRef) || JSON.stringify(read(scopeFile)) !== JSON.stringify(scopeValue)) throw new Error('scope differs'); } catch { return { ...step('legacy-snapshot-inspection-blocked', '核对旧版实施前依赖范围', [], '已存在的范围输入不一致，保留现有文件并核对，不得覆盖。'), legacyBlock: { kind: 'evidence-blocked', category: 'legacy-baseline-unverified', observedError: 'legacy snapshot inspection scope input is inconsistent', retryPolicy: 'reconcile the existing scope input without overwriting it', changed: false } }; } }
          return { ...step('inspect-legacy-existing-snapshot', '检查旧版已确认源码快照的依赖', ['inspections/imports-*.json'], `按原冻结范围创建 Run 内 ${scopeRef}，以 verify 调用 existing-code-reference.mjs inspect-legacy-snapshot；不修改原确认或正式代码。`), legacyInspectionScope: { path: scopeRef, ...scopeValue }, legacySnapshotBinding: { reference: inputs.reference, scope: inputs.scope, implementationMap: inputs.implementationMap } };
        }
      }
    }
    if (usesCombinedPlan(state)) {
      try {
        const strategyFile = artifactFile(runDir, state.artifacts?.experienceStrategy);
        if (!strategyFile) throw new Error('产品方案文件缺失');
        requiredFormalTasks({}, read(strategyFile), { requireProductPlan: true });
      } catch (error) {
        return step('restore-product-plan-evidence', '恢复已确认产品方案证据', ['experience-strategy.json'], `产品任务清单不可用：${error.message}。先通过受控恢复核查并恢复原始已确认方案；无法恢复时按实际情况重新形成并确认受影响方案。不要重复采集浏览器证据或虚构任务。`);
      }
    }
    const provenance = formalRuntimeSourceProvenanceStatus(state, runDir);
    if (provenance.enforce && !provenance.ready) {
      if (!formalCaptureSourceReady(state, runDir)) return step('capture-formal-runtime-source-provenance', '采集正式页面的来源选择证据', ['evidence/runtime-browser-capture.json'], `以 verify 调用 browser-capture.mjs，从冻结 Visual Source Manifest 采集实际 DOM 来源标记，并在 formalJourneys 中执行每项已确认任务、记录前后状态和受控回执。当前原因：${provenance.reason}。`);
      return step('capture-runtime-state-matrix', '校验正式页面状态与交互矩阵', ['runtime-state-matrix.json'], `根据真实浏览器截图、响应式范围、状态与已确认任务的 formalJourneys 前后变化证据构建矩阵输入，以 verify 调用 stability-evidence.mjs verify <run-dir> <matrix-input.json>；当前原因：${provenance.reason}。若主内容被裁切，先修复正式页面再重新采集，不得重复提交未变化的矩阵。`);
    }
    if (state.track === 'existing' && usesCombinedPlan(state)) {
      try {
        const resourceReview = assessResourceVerification(runDir, state);
        if (resourceReview.status === 'unverified') return step('capture-formal-resource-evidence', '验证范围内未定位的页面资源', ['resource-browser-spec.json', 'evidence/runtime-browser-capture.json'], `在原正式浏览器采集配置中保留全部已确认页面、视口与 formalJourneys，并为每项待验证引用在每个采集屏幕填写 resourceChecks（source、reference、screenId、selector）；确不适用的屏幕可填写 resourceExemptions（source、reference、screenId、selector、rationale），记录具体产品和页面理由，并由浏览器核对普通 DOM 和开放 Shadow DOM 的资源及目标元素；存在关闭的 Shadow DOM、iframe、浏览器结构检查不可用或超过 10000 个节点时保持未验证。每个资源至少有一处真实检查。当前支持同源 img、元素实际采用的 CSS 背景图片，以及匹配 DOM 的脚本和样式表成功加载；脚本执行与业务功能仍需单独验证，背景图片解码可能再次读取该 URL。字体、视频、跨域资源及其他状态不能借此判定通过；旧快照缺少引用类型时，回退受影响的基线阶段重采并重审。无法核实时保持未验证。待验证：${resourceReview.pending.length} 项。`);
      } catch (error) {
        return step('repair-existing-resource-review', '修复既有网站资源审查证据', ['role-advisory-manifest.json'], `基线资源审查不可用：${error.message}。恢复原始受控审查及其输入；无法恢复时，按 Router 回退受影响的基线阶段重新采集，不得跳过。`);
      }
    }
    if (usesCombinedPlan(state) && runFile('runtimeVisualBaseline')) {
      const baseline = read(artifactFile(runDir, state.artifacts.runtimeVisualBaseline));
      const captureFile = path.join(runDir, 'evidence', 'runtime-browser-capture.json');
      const coverage = formalRouteCoverage(runDir, baseline, fs.existsSync(captureFile) ? read(captureFile) : null, operationRecords(runDir).map(item => item.receipt));
      if (coverage.status === 'incomplete') return step('capture-formal-route-coverage', '采集所有已确认页面的正式运行证据', ['evidence/runtime-browser-capture.json'], `以 verify 调用 browser-capture.mjs，逐个覆盖已确认 Demo 的路由与视口组合并保留实际截图、DOM 和受控回执。当前原因：${coverage.reason}。`);
    }
    if (usesCombinedPlan(state)) {
      const direct = formalDirectProgress(runDir, state, operationRecords(runDir).map(item => item.receipt));
      if (direct.status === 'missing-capture') return step('capture-formal-route-coverage', '采集所有已确认页面的正式运行证据', ['evidence/runtime-browser-capture.json'], `以 verify 采集与每个已确认 Demo 路由及视口匹配的正式页面。当前原因：${direct.reason}。`);
      if (direct.status === 'missing-reference') return step('compile-formal-screen-reference', '为正式页面编译已确认 Demo 参考', ['visual-screen-references.json'], `以 verify 调用 visual-reference-compiler.mjs emit-screen，绑定 Demo 页面 ${direct.demoCaptureId} 的已确认截图和 DOM；根据视觉方案生成页面契约。${direct.reason}`);
      if (direct.status === 'pending') return step('verify-formal-direct-screen', '逐页验证正式实现与已确认 Demo', ['evidence/parity/implementation-result-*.json'], `以 verify 调用 strict-replica.mjs runtime <run-dir> ${direct.captureId}，核对该正式页面与对应 Demo 页面。${direct.reason || ''}`);
      const progress = formalStitchProgress(runDir, state, operationRecords(runDir).map(item => item.receipt));
      if (progress.status === 'missing-capture') return step('capture-formal-route-coverage', '采集所有已确认页面的正式运行证据', ['evidence/runtime-browser-capture.json'], `以 verify 调用 browser-capture.mjs，为每个 Stitch 页面采集匹配的正式路由和视口。当前原因：${progress.reason}。`);
      if (progress.status === 'pending') return step('verify-formal-stitch-screen', '逐页验证正式实现与已确认设计', ['evidence/parity/implementation-result-*.json'], `以 verify 调用 strict-replica.mjs runtime <run-dir> ${progress.captureId} ${progress.screenId}，核对该正式页面与对应冻结 Stitch 页面。${progress.reason || ''}`);
    }
    if (!runFile('runtimeStateMatrix')) return step('capture-runtime-state-matrix', '校验正式页面的视口、状态与关键交互证据', ['runtime-state-matrix.json'], '先以 browser-capture.mjs 采集真实视口、状态及 formalJourneys 操作前后变化；非默认适用状态须在对应 screen 设置 stateAssertion（name、selector、textIncludes），以真实可见文字观察绑定截图；为已确认 Demo 的每项任务保留受控交互回执，再以 verify 调用 stability-evidence.mjs verify <run-dir> <matrix-input.json> 校验并登记矩阵。');
    if (usesCombinedPlan(state) && !runFile('verificationInventory')) return step('capture-verification-inventory', '采集当前正式项目的验证清单', ['verification-inventory.json'], '以 verify 调用 project-intake.mjs scan，只读扫描当前正式项目及声明的测试命令；不覆盖 Existing 的原始基线清单。');
    if (!runFile('verificationPlan')) return step('compile-verification-plan', '根据项目声明脚本编译验证计划', ['verification-plan.json'], '以 verify 调用 verification-planner.mjs generate；只选取项目已声明且安全的检查，不得猜测或虚构测试命令。');
    const pendingQuality = qualityVerificationPending(state, runDir);
    if (pendingQuality?.stage === 'parity') return step('verify-required-visual-parity', '验证正式页面与确认设计的一致性', ['implementation-parity-evidence.json'], '以 verify 对当前正式页面运行 strict-replica.mjs runtime，逐个核对已确认 Demo 或 Stitch 页面及视口；缺失参考或不一致时修复真实原因，不得伪造通过。');
    if (pendingQuality?.kind === 'visual' && pendingQuality.stage === 'evidence') return step('compile-visual-quality-evidence', '登记真实视觉还原证据', ['evidence/visual-verification.json'], '以 verify 调用 quality-evidence.mjs verify <run-dir> visual <input.json> <project-root>，由当前受控的逐页还原和浏览器证据生成结果；该检查不代替用户审美确认。');
    if (pendingQuality?.stage === 'measurement') return step(`capture-${pendingQuality.kind}-measurement`, '采集项目声明的质量测量', [`evidence/${pendingQuality.kind}-measurement.json`], `以 verify 调用 quality-measurement.mjs measure <run-dir> ${pendingQuality.kind} <project-check-id>；仅使用当前清单中真实声明的项目检查脚本，脚本输出约定的自动化 JSON 报告。缺少可执行检查或运行失败时保留未验证或失败，不得编造结果。`);
    if (pendingQuality?.stage === 'evidence') return step(`compile-${pendingQuality.kind}-evidence`, '核验质量测量并登记结果', [`evidence/${pendingQuality.kind}-verification.json`], `以 verify 调用 quality-evidence.mjs verify <run-dir> ${pendingQuality.kind} <input.json> <project-root>，输入 measurementPath 指向本 Run 的受控测量；存在违规、未完成项或超过目标时保留真实失败。`);
    if (pendingQuality) return step('repair-quality-context', '修复质量验证上下文', [], '当前质量验证合同或测量上下文不可读取；修复具体缺失项并重新执行对应受控动作，不得跳过检查。');
    if (!gate3VerificationBundleReady(state, runDir)) return step('run-controlled-verification', '执行受控验证并生成证据包', ['verification-bundle.json'], '以 verify 调用 verification-orchestrator.mjs，汇总运行时状态、构建/测试、结构、视觉、无障碍与实现映射证据；失败必须形成可观察 operation receipt。');
    if (!gate3ProvenanceReady(state, runDir)) return step('seal-verification-evidence', '封存当前验证证据来源', ['evidence-provenance.json'], '从当前 Run 的成功受控操作回执中选择实际生成且哈希未变的正式页面、测试或构建证据，以 record_context 调用 evidence-provenance.mjs seal；不得把未执行或失败的检查标为通过。', 'record_context');
    if (!gate3IndustryEvidenceReady(state, runDir)) {
      const failures = industryReviewFailures(state, runDir);
      const repair = failures.length ? `上次真实复核未通过或未验证：${failures.map(item => `${item.criterion}(${item.result})`).join('、')}。先补充对应实际观察或修复实际缺陷，再重新复核；证据不足时保持未验证，不得重复提交相同结论或伪造通过。` : '';
      return step('compile-evidence-bound-industry-review', '生成并执行证据绑定的行业基准复核', ['industry-benchmark-review.json', 'industry-benchmark-evidence.json'], `基于本次正式页浏览器证据、冻结来源选择与视觉方案，为每项行业准则生成独立观察、评分和证据 ID，再以 verify 调用 industry-benchmark.mjs verify。不得复制视觉方案的计划分数，也不得把该内部复核变成用户确认。${repair}`);
    }
    const roles = roleStageState(state, runDir, 'verify');
    if (roles !== 'ready' && roles !== 'not-required') return step(`verify-role-${roles}`, '完成验证阶段专业角色汇总', ['advisories/verify/selection.json', 'advisories/verify/*.json', 'advisories/verify/role-decision-summary.md'], roles === 'wait' ? roleWait : `通过 verify 调用 role-advisory.mjs ${roles}；设计师查看已确认 Demo 与正式页面的对应截图、视口和状态，分别以 deliveryReview 记录 hierarchy、visualConsistency、responsiveStates 的判断、具体理由与绑定的 visualSandboxFiles 和 runtimeStateMatrix 路径；前端工程师检查已确认来源、实施映射与真实交互，分别记录 sourceParity、runtimeBehavior、responsiveStates，并引用相应绑定路径。每项包含 dimension、verdict、rationale、evidence；不能证明时保持阻断，不得编造通过。产品角色对照需求记录、用户调整记录、产品方案、已确认 Demo、实施映射和正式证据，填写 productReview。requirementReview 对每条 successCriteria 与 acceptance 填写 source、从 0 开始的 index、criterion、verdict、productTasks、implementationTargets、evidenceIds、rationale、implementationRationale；无对应任务或代码目标时以空数组及理由说明。requestCoverage 填写 verdict、rationale、unmappedRequirements；存在调整记录时，revisionReviews 逐条填写 index、原记录 reason、verdict、rationale、criterionRefs 和 evidenceIds；origin 为 runtime-evidence 的记录是运行环境变化，不得冒称用户新增要求。证据不足或结果不符时如实记录 failed 或 unverified，修复后重新验证。不新增用户交互。`);
  }
  if (action === 'register_runtime_demo') return step('register-runtime-demo', '登记已验证的运行时 Demo', ['registrations/runtime-demo-*.json'], usesCombinedPlan(state) ? '核验当前 Run 的 Demo、来源锁、运行时基线、视觉引用与候选证据均来自成功受控动作，再调用 Router register-runtime-demo；随后展示 Demo 并等待用户明确确认，确认后才提供路线选择。' : '核验当前 Run 的 Demo、来源锁、运行时基线、视觉引用与候选证据均来自成功受控动作，再登记、展示并按旧模型提供路线选择。');
  if (action === 'present_runtime_demo') return step('present-run-local-runtime-demo', '展示当前 Run 的运行时 Demo 并登记展示回执', ['presentations/runtime-demo-*.json'], '默认聊天内展示：读取 runtime-demo.json.chatPreview，与同 Run 的 visual-sandbox-files.json 核对哈希；以 chat-inline 登记 present-runtime-demo，在本轮 final 原样输出返回的 presentation.contentReference，随后按当前确认模型展示 Router 返回的 Demo 确认或路线选择。片段由同源 HTTP Demo 验收，不能用 URL iframe 或另画原型代替。此回执证明已准备输出，不伪称宿主已渲染或用户已点击。缺少片段或宿主不支持时，实际打开当前 Run 的 HTTP URL，以 browser-panel 及具体 fallback-reason 登记并说明原因。只有截图、源码或链接不算展示；禁止正式服务和其他 Run。');
  if (action === 'sync_stitch') {
    const unresolvedUploads = externalSubmissionIntents(runDir).filter(item => item.provider === 'stitch' && item.operation === 'upload' && !['consumed', 'not-submitted'].includes(item.status));
    if (unresolvedUploads.length) return step('inspect-pending-stitch-upload', '核查未完成的 Stitch 上传', ['run-ledger.sqlite'], `当前 Run 有 ${unresolvedUploads.length} 个上传状态尚未解决。只读运行 project-external-inspect.mjs inspect <run-dir>，核查已有远端结果和持久回执；结果不明时保留占位，不得重新上传、提交或仅凭本地进程退出认定远端失败。`);
    if (!runFile('stitchFreeze')) {
      const jobFile = artifactFile(runDir, 'stitch-job.json');
      if (jobFile) {
        try {
          const job = read(jobFile);
          if (['bound', 'pending'].includes(job.status) && job.projectId && job.screenId) {
            const due = job.nextObservationAt === undefined ? null : Date.parse(job.nextObservationAt);
            if (job.nextObservationAt !== undefined && (typeof job.nextObservationAt !== 'string' || !Number.isFinite(due))) return { ...step('stitch-observation-invalid', '核对 Stitch 观察等待状态', [], '保留现有任务与远端意图，检查无效的下一次观察时间；不得重新提交。'), legacyBlock: { kind: 'evidence-blocked', category: 'stitch-observation-invalid', observedError: 'invalid next observation time', retryPolicy: 'reconcile the existing job without submitting again', changed: false } };
            if (due !== null && due > Date.now()) return { ...step('wait-stitch-observation', '等待 Stitch 下一次观察', [], '按下一次观察时间等待，保留现有任务；不得重传或重复提交，也不需要用户确认。'), nextObservationAt: job.nextObservationAt };
            return { ...step('observe-stitch-candidate', '观察已有 Stitch 结果', ['stitch-job.json'], '以 observe_stitch 授权调用 stitch-sync.mjs await-screen，观察已绑定的原项目和 Screen；未就绪时按退避时间等待，不得重新提交。', 'observe_stitch'), nextObservationAt: job.nextObservationAt || null };
          }
        } catch { /* Other job evidence is handled by the existing integrity and recovery checks. */ }
      }
    }
    if (!runFile('stitchFreeze')) return step('create-stitch-candidate', '生成并冻结 Stitch 候选内容', ['evidence/stitch/freezes/stitch-freeze-*.json'], '以 sync_stitch 提交或恢复当前 Run 对应的 Stitch 作业，并将导出结果保存为内容寻址的冻结快照；以账本登记的路径为准，不得复用其它 Run 或 Session 的候选。需要 Stitch 设计语言适配时，可先以同一动作调用 stitch-sync.mjs skills <run-dir> list，再按需 load 所选技能；仅引用与已确认 Demo 一致的规则，不强制加载或静默修改设计。');
    if (usesCombinedPlan(state)) {
      const freeze = read(artifactFile(runDir, state.artifacts.stitchFreeze));
      if (freeze.approvedScreens?.length > 1) {
        const progress = stitchScreenProgress(runDir, state, freeze, operationRecords(runDir).map(item => item.receipt));
        if (progress.status === 'missing-reference') return step('compile-stitch-screen-reference', '从已确认 Demo 编译页面视觉参考', ['visual-screen-references.json', 'visual-screen-references/*.json'], `读取冻结 Stitch 页面 ${progress.screenId} 的 demoCapture、已确认 Demo 截图和 DOM，以及视觉方案与范围；构建该页面的文字、布局、图表和组件契约，以 sync_stitch 调用 visual-reference-compiler.mjs emit-screen。当前原因：${progress.reason}。不得伪造或更改已确认 Demo。`);
        if (progress.status !== 'ready') return step('verify-stitch-candidate-screen', '逐页验证 Stitch 与已确认 Demo', ['evidence/parity/stitch-result-*.json'], `对页面 ${progress.screenId || '（无效页面集合）'} 执行 strict-replica.mjs stitch <run-dir> <screen-id>；必须使用其已确认 Demo 截图、DOM 和页面参考。当前状态：${progress.status}${progress.reason ? `（${progress.reason}）` : ''}。逐页通过后才可尝试封存。`);
      }
    }
    if (!runFile('stitchParityEvidence')) return step('verify-stitch-candidate-parity', '采集 Stitch 候选与运行时 Demo 的严格一致性证据', ['stitch-parity-evidence.json'], usesCombinedPlan(state) ? '以 sync_stitch 对当前冻结候选执行结构与视觉一致性校验；一致时自动封存，存在真实差异时展示差异并提供用户选择。' : '以 sync_stitch 对当前冻结候选执行结构与视觉一致性校验；完成后重新读取 Router，并完整展示候选、差异、来源、风险与调整项，再仅呈现“确认 Stitch 内容”。');
    if (usesCombinedPlan(state) && (!state.locks?.stitchApproved || stitchSealStale(state, runDir))) return step('seal-unchanged-stitch-candidate', '校验并自动冻结与 Demo 一致的 Stitch 候选', ['machine-seals/stitch-*.json'], '以 sync_stitch 调用 stitch-sync.mjs seal；仅当当前候选、结构、画面、内容及 Demo 基线全部通过校验时自动冻结。存在差异时保留真实失败证据，不得静默替换用户确认的 Demo。');
    if (!durableConfirmationPresentationReady(state, runDir, 'stitch', stitchPresentationSections, ['stitchFreeze', 'stitchParityEvidence'], 'sync_stitch')) return step('compile-stitch-confirmation-presentation', '编译来源绑定的 Stitch 确认正文', ['stitch-presentation.md', 'stitch-presentation-manifest.json'], '以 sync_stitch 调用 confirmation-presentation.mjs compile <run-dir> stitch。正文必须绑定当前候选、冻结页面、来源锁与严格一致性证据；不得以文件清单、短摘要或临时聊天拼接替代。');
    return step('publish-complete-stitch-presentation', '整理完整 Stitch 候选确认内容', [state.artifacts.stitchFreeze, 'stitch-parity-evidence.json'], '当前候选与一致性证据已齐备；重新读取 Router 以打开唯一的 Stitch 确认点。不得以进度文字或通用“继续”结束。');
  }
  if (action === 'compile_visual_bundle') {
    if (!runFile('siteContract')) return step('derive-site-contract', '从已锁定视觉方案生成站点实施契约', ['site-contract.json'], '以 compile_visual_bundle 从已确认视觉方案、来源锁和当前项目边界生成站点契约；不得扩大到未受影响页面。');
    if (usesCombinedPlan(state) && !runFile('visualSourceManifest')) return step('freeze-visual-source-manifest', '冻结已确认 Demo 的实现来源', ['visual-source-manifest.json'], '根据已确认视觉方案、运行时来源锁和真实 Demo，为每个节点生成精确来源与正式代码目标，再以 compile_visual_bundle 调用 visual-source.mjs compile；完成后实施角色才可基于当前来源工作。');
    if (usesCombinedPlan(state) && !runFile('dependencyLock')) return step('resolve-visual-dependencies', '解析已确认视觉来源的依赖锁', ['dependency-lock.json'], '依据已确认视觉方案和来源生成依赖选择并调用 asset-resolver.mjs resolve；没有外部依赖时生成真实空锁，不得安装项目依赖。');
    if (usesCombinedPlan(state) && (!runFile('visualBundle') || !runFile('implementationMap'))) return step('compile-visual-bundle-and-implementation-map', '编译待实施角色审核的视觉包与代码映射', ['visual-bundle.json', 'implementation-map.json'], '根据已确认 Demo、冻结来源和依赖锁，调用 bundle-compiler.mjs 编译待审核实施映射；随后由前端工程师和代码审查角色检查实际映射，未通过机器 Gate 2 前不得修改正式项目。');
    const roles = roleStageState(state, runDir, 'implementation');
    if (roles !== 'ready' && roles !== 'not-required') return step(`implementation-role-${roles}`, '完成实施阶段专业角色汇总', ['advisories/implementation/selection.json', 'advisories/implementation/*.json', 'advisories/implementation/role-decision-summary.md'], roles === 'wait' ? roleWait : `以 compile_visual_bundle 调用 role-advisory.mjs ${roles}，将前端、设计、可访问性和验证约束汇总进实施冻结；不得新增用户交互。`);
    if (!runFile('visualBundle') || !runFile('implementationMap')) return step('compile-visual-bundle-and-implementation-map', '编译视觉实施包与受影响代码映射', ['visual-bundle.json', 'implementation-map.json'], '以 compile_visual_bundle 物化已选依赖并编译实施包及 Implementation Map；只能包含已确认的页面、组件、来源和运行时目标。直接落地时 screenId 对应已确认 Demo 截图标识，须覆盖每个不同路由；同一路由的不同视口可共用一个页面映射。Stitch 路线须覆盖全部冻结页面标识。完成后按当前确认模型继续后续步骤。');
    if (!durableConfirmationPresentationReady(state, runDir, 'implementation', implementationPresentationSections, ['visualBundle', 'implementationMap'], 'compile_visual_bundle')) return step('compile-implementation-confirmation-presentation', '编译来源绑定的实施冻结确认正文', ['implementation-presentation.md', 'implementation-presentation-manifest.json'], '以 compile_visual_bundle 调用 confirmation-presentation.mjs compile <run-dir> implementation。正文必须绑定当前 Visual Bundle、Implementation Map、正式代码目标与验收边界；不得以文件清单、短摘要或临时聊天拼接替代。');
    return step('publish-complete-implementation-freeze', '整理完整实施冻结内容', ['visual-bundle.json', 'implementation-map.json'], usesCombinedPlan(state) ? '实施包与代码映射已齐备；重新读取 Router，继续 Gate 2 机器校验，无需额外用户确认。' : '实施包与代码映射已齐备；重新读取 Router 以打开唯一的实施冻结确认点。不得以文件清单或“继续”代替完整确认内容。');
  }
  if (action === 'open_gate2') return step('run-pre-gate2-and-open-implementation', '执行 Gate 2 机器校验并开启正式实施权限', ['Gate 2 机器校验结果'], usesCombinedPlan(state) ? '通过 Router transition open-gate2 校验已确认 Demo、实施工件和完整 Gate 2 契约；校验成功后记录机器冻结回执并开启实施权限，不额外要求用户确认。' : '先执行 pre-gate2 完整契约校验；通过后立即调用 open-gate2 转换。该转换不是用户确认，也不能以“已授权”或文件卡片代替实际转换。');
  if (action === 'implement') {
    const provenance = formalRuntimeSourceProvenanceStatus(state, runDir);
    if (provenance.needsImplementation) return step('emit-formal-runtime-source-markers', '把冻结来源标记写入正式受影响节点', ['正式项目受影响实现文件', 'evidence/implementation-audit.json'], `仅在已批准的 Implementation Map 目标和选择器上写入精确 data-apex-source 标记，随后重新采集浏览器证据。当前原因：${provenance.reason}。不得把标记写在注释、配置或 Run 工件中，也不得修改未受影响页面。`, 'implement');
    return step('apply-approved-formal-implementation', '按已批准实施映射落地正式代码', ['page-delta.json', '正式页运行时证据'], '获取当前 Run 的项目级 mutation lease 后，仅物化已锁定依赖，并在 Implementation Map 允许的正式项目文件中完成实现、重启和运行时验证。不得把“已授权”或沙盒 Demo 当作代码已落地。', 'implement');
  }
  if (action === 'open_gate3') return step('validate-gate3-delivery-evidence', '核验 Gate 3 交付证据并登记最终交付', ['industry-benchmark-evidence.json', 'Gate 3 delivery evidence'], '以 open_gate3 重新运行 Gate 3 机器校验；只有通过才登记最终交付。失败仅报告受控验证实际缺口，不得返回泛化的继续提示。');
  if (action === 'pass_proof') return step('pass-controlled-proof-gate', '登记受控验证生成的 Proof Gate 证据', ['Proof Gate passed evidence'], '使用当前 Run 中由成功 verify 操作生成且哈希未变、包含非空 evidence 的 passed 证据执行 pass-proof；例如前端实施审计生成的 evidence/implementation-audit.json。通过后重新读取 Router，若仍缺行业基准复核则自动回到 verify，不得向用户追加确认。');
  if (action === 'repair_visual_source_identity') return step('restore-approved-visual-plan-after-package-identity-repair', '恢复已批准视觉方案并继续运行时 Demo 链路', ['repairs/visual-source-identity-*.json'], '仅当已批准方案与重建方案逐字段一致，且差异严格限于受控的运行时包名标准化（Apache ECharts -> echarts）时，才恢复原确认。不得重展示视觉方案、不得要求用户重新确认。');
  if (action === 'revoke_visual') return step('reopen-incomplete-existing-visual-plan', '撤销来源或页面骨架不完整的视觉方案并重建', ['visual-execution-plan.json', 'visual-plan-presentation.md'], '当前视觉方案缺少每个可视节点必需的已确认来源绑定，或 Existing 页面骨架映射不完整；通过受控 revoke-stitch 转换撤销无效方案，随后自动重编译完整十节方案并仅呈现“确认视觉方案”。这是内部契约修复，不是用户确认或 Demo 失败。');
  return null;
}
function formalPageEvidenceReady(state, runDir) {
  if (!usesCombinedPlan(state) || !runDir) return true;
  try {
    const baselineFile = artifactFile(runDir, state.artifacts?.runtimeVisualBaseline);
    if (!baselineFile) return false;
    const captureFile = path.join(runDir, 'evidence', 'runtime-browser-capture.json');
    const receipts = operationRecords(runDir).map(item => item.receipt);
    const coverage = formalRouteCoverage(runDir, read(baselineFile), fs.existsSync(captureFile) ? read(captureFile) : null, receipts);
    const parity = formalStitchProgress(runDir, state, receipts), direct = formalDirectProgress(runDir, state, receipts);
    return ['ready', 'not-required'].includes(coverage.status) && ['ready', 'not-required'].includes(parity.status) && ['ready', 'not-required'].includes(direct.status);
  } catch { return false; }
}
function gate1PrerequisitesReady(state, runDir) {
  if (!runDir) return false;
  const required = ['intentBrief', 'deliveryContract', 'experienceStrategy', 'experienceQualityEvidence'];
  if (state.track === 'existing') {
    if (!existingVisualBaselineStatus(runDir, state).ready) return false;
    required.push('projectInventory', 'existingBaseline', 'codeReference', 'pageSkeleton', 'functionalFreeze', 'changeScope');
  }
  try {
    if (required.some(name => !artifactFile(runDir, state.artifacts?.[name]))) return false;
    if (!roleStageReady(state, runDir, 'gate1') || (state.track === 'existing' && (!roleStageReady(state, runDir, 'baseline') || !functionalFreezeStatus(runDir, state).ready))) return false;
    return !deliveryRequiresApiContracts(state, runDir) || ['domainModel', 'apiContract'].every(name => artifactFile(runDir, state.artifacts?.[name]));
  } catch { return false; }
}
function checkpointReady(state, runDir, checkpoint) {
  if (!runDir) return false;
  if (checkpoint === 'gate1') {
    // This controls only whether a completed proposal may be shown.  The
    // approval path below still runs pre-gate1, including full source hashes.
    const required = ['gate1Presentation', 'gate1PresentationManifest'];
    try {
      if (!gate1PrerequisitesReady(state, runDir) || required.some(name => !artifactFile(runDir, state.artifacts?.[name])) || !confirmationInputsValidated(runDir, 'gate1') || !gate1PresentationReady(state, runDir) || !gate1PresentationRegistrationReady(runDir, state)) return false;
      return true;
    } catch { return false; }
  }
  if (checkpoint === 'visual-plan') return visualPlanReady(state, runDir);
  if (checkpoint === 'stitch') return Boolean(state.deliveryRoute === 'stitch' && state.artifacts?.stitchFreeze && state.artifacts?.stitchParityEvidence && durableConfirmationPresentationReady(state, runDir, 'stitch', stitchPresentationSections, ['stitchFreeze', 'stitchParityEvidence'], 'sync_stitch'));
  if (checkpoint === 'implementation') return Boolean(roleStageReady(state, runDir, 'implementation') && (state.locks?.stitchCurrent || state.locks?.stitchSkipped) && state.locks?.stitchApproved && state.artifacts?.visualBundle && state.artifacts?.implementationMap && durableConfirmationPresentationReady(state, runDir, 'implementation', implementationPresentationSections, ['visualBundle', 'implementationMap'], 'compile_visual_bundle'));
  return false;
}
function postGateImplementationCurrent(state, runDir) {
  if (!runDir) return false;
  if (stitchMachineSealRequired(state) && !stitchMachineSealCurrent(runDir, state)) return false;
  const approval = confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
  return Boolean(approval && implementationSealCurrent(runDir, state, approval));
}
function allowedActions(state, runDir = null) {
  // A durable Run can be inspected when its projection is stale, but it must
  // never advance while its artifacts, lineage, or Agent jobs disagree with
  // the ledger.  This is intentionally checked before lifecycle/gate logic:
  // recovery is the only safe predecessor of every ordinary workflow action.
  if (runDir) {
    const operations = inspectRunningOperations(runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
    if (operations.deferred.some(item => !['gateway-live', 'subprocess-group-live'].includes(item.reason))) return ['inspect_run'];
    try {
      if (reconcileRun(runDir).status !== 'consistent') return ['inspect_run', 'recover'];
    } catch {
      return ['inspect_run', 'recover'];
    }
    if (inventoryPublicationRecoveryInputs(runDir).status !== 'none' || referencePublicationState(runDir).status !== 'none' || stitchJobPublicationInputs(runDir).status !== 'none' || unrecoveredBaselineProcessCrash(runDir)) return ['inspect_run', 'recover'];
    if (operations.interrupted.length) return operations.deferred.length ? ['inspect_run'] : ['inspect_run', 'recover'];
  }
  if (state.lifecycle === 'cancelled') return ['inspect_run', 'recover'];
  if (state.lifecycle === 'handed-off') return ['inspect_run', 'recover', 'resume_handoff'];
  const gate1 = state.gates?.gate1?.status === 'passed';
  const gate2 = state.gates?.gate2?.status === 'passed' && state.locks?.implementationAllowed === true;
  const gate3 = state.gates?.gate3?.status === 'passed';
  const actions = new Set(['inspect_run', 'record_context', 'recover']);
  // Gate 2 authority depends on the current Demo and machine-sealed implementation artifacts.
  if (gate2 && usesCombinedPlan(state) && !postGateImplementationCurrent(state, runDir)) {
    const approval = runDir && confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
    const retainedDecision = runDir && intactRecordedDemoDecision(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
    if (!approval && !retainedDecision) actions.add('revoke_visual');
    if (retainedDecision && unresolvedPostGateRecovery(runDir, state) && legacyDemoRecaptureRequired(state, runDir)) actions.add('recapture_legacy_demo');
    return [...actions].sort();
  }
  if (confirmedPreGateLegacyRecaptureRequired(state, runDir)) { actions.add('recapture_legacy_demo'); return [...actions].sort(); }
  if (!gate1) {
    actions.add('analyze_requirement');
    // Gate 1 production is governed by analyze_requirement.  Do not expose a
    // synthetic plan_product action: it has no controlled executor and used
    // to leave Greenfield runs in a no-input state with no runnable next step.
    if (state.track === 'existing') actions.add('collect_existing_baseline');
    // The new model prepares product facts internally before asking for one combined plan approval.
    if (usesCombinedPlan(state) && runDir && checkpointReady(state, runDir, 'gate1')) { actions.add('plan_visual'); actions.add('revoke_visual'); if (visualPlanReady(state, runDir)) actions.add('request_visual_plan_approval'); }
  }
  const existingBaseline = runDir ? existingVisualBaselineStatus(runDir, state) : { ready: state.track !== 'existing', reason: 'run directory is required to verify Existing baseline' };
  if (gate1 && !gate2 && !existingBaseline.ready) {
    actions.add('collect_existing_baseline');
    if (!runDir || !legacyConfirmedSnapshot(runDir, state)) actions.add('revoke_visual');
  } else if (gate1 && !gate2) {
    const technicalRepair = latestTechnicalIdentityRepair(state, runDir);
    if (technicalRepair.ready) {
      actions.add('repair_visual_source_identity');
      return [...actions].sort();
    }
    const visualBinding = runDir ? existingVisualPlanBindingStatus(runDir, state) : { ready: state.track !== 'existing', reason: 'run directory is required to verify Existing visual-plan mapping' };
    const visualSources = runDir ? visualPlanSourceBindingStatus(runDir, state) : { ready: false, reason: 'run directory is required to verify visual-plan source bindings' };
    if (state.locks?.visualPlanApproved && (!visualBinding.ready || !visualSources.ready)) {
      actions.add('revoke_visual');
      return [...actions].sort();
    }
    if (!state.locks?.visualPlanApproved) {
      ['plan_visual', 'revoke_visual'].forEach(action => actions.add(action));
      if (checkpointReady(state, runDir, 'visual-plan')) actions.add('request_visual_plan_approval');
    }
    // The visual plan is the only visual user confirmation.  Until the real
    // effect artifacts are registered, generation is the sole forward action;
    // compiling a bundle here would let a host bypass the runtime image.
    else if (!state.locks?.effectApproved) {
      ['generate_visual', 'revoke_visual'].forEach(action => actions.add(action));
      if (state.pendingDeliveryRoute === 'direct-code') actions.add('select_delivery_route');
      if (runtimeDemoRegistrationReady(state, runDir)) actions.add('register_runtime_demo');
    }
    else if (interactiveDemoRefreshRequired(state, runDir)) actions.add('revoke_visual');
    else if (!runtimeDemoPresentationReadyForState(state, runDir)) ['present_runtime_demo', 'revoke_visual'].forEach(action => actions.add(action));
    else if (usesCombinedPlan(state) && !confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state)) { actions.add('revoke_visual'); if (!state.deliveryRoute && !state.locks?.stitchApproved && !state.locks?.stitchSkipped && demoConfirmationReferences({ runDir, runId: state.runId }, state)) actions.add('confirm_runtime_demo'); }
    else if (!state.locks?.stitchApproved && !state.locks?.stitchSkipped && !state.deliveryRoute) ['select_delivery_route', 'revoke_visual'].forEach(action => actions.add(action));
    else if (currentStitchDifference(state, runDir)) { actions.add('select_delivery_route'); actions.add('revoke_visual'); }
    else if (stitchSealStale(state, runDir)) ['sync_stitch', 'revoke_visual'].forEach(action => actions.add(action));
    else if (!state.locks?.stitchApproved && !state.locks?.stitchSkipped && state.deliveryRoute === 'stitch') {
      ['sync_stitch', 'observe_stitch', 'validate_stitch', 'revoke_visual'].forEach(action => actions.add(action));
      if (checkpointReady(state, runDir, 'stitch')) actions.add('request_stitch_approval');
    } else if (!state.locks?.stitchCurrent && !state.locks?.stitchSkipped) ['sync_stitch', 'revoke_visual'].forEach(action => actions.add(action));
    else if (!state.locks?.implementationApproved) {
      ['compile_visual_bundle', 'revoke_visual'].forEach(action => actions.add(action));
      if (checkpointReady(state, runDir, 'implementation')) actions.add(usesCombinedPlan(state) ? 'open_gate2' : 'request_implementation_approval');
    }
    else ['compile_visual_bundle', 'open_gate2', 'revoke_visual'].forEach(action => actions.add(action));
  }
  // Do not expose downstream Gate 2 operations before their evidence exists.
  // Otherwise a host can receive an authorization for a command that must
  // fail, and mistake that validation failure for a user-facing blocker.
  if (gate2 && !gate3) {
    actions.add('revoke_visual');
    const provenance = formalRuntimeSourceProvenanceStatus(state, runDir);
    if (provenance.needsRecovery) return ['inspect_run', 'recover'];
    if (!state.artifacts?.pageDelta || !implementationRegistrationCurrent(runDir, state, path.dirname(path.dirname(path.dirname(runDir)))) || provenance.needsImplementation) ['prepare_workspace', 'implement'].forEach(action => actions.add(action));
    else if ((provenance.enforce && !provenance.ready) || !gate3VerificationBundleReady(state, runDir) || !formalPageEvidenceReady(state, runDir) || !roleStageReady(state, runDir, 'verify') || (usesCombinedPlan(state) && (!gate3ProvenanceReady(state, runDir) || !gate3IndustryEvidenceReady(state, runDir)))) actions.add('verify');
    else if (!['passed', 'not-required'].includes(state.gates?.proof?.status)) actions.add('pass_proof');
    else if (!gate3ProvenanceReady(state, runDir) || !gate3IndustryEvidenceReady(state, runDir) || !roleStageReady(state, runDir, 'verify')) actions.add('verify');
    else actions.add('open_gate3');
  }
  if (gate3) actions.add('read_delivery_evidence');
  for (const checkpoint of ['gate1', 'visual-plan', 'stitch', 'implementation']) {
    if (checkpointIsAwaitingDecision(state, checkpoint) && checkpointReady(state, runDir, checkpoint)) actions.add('skip_checkpoint');
  }
  return [...actions].sort();
}
function nextRequiredAction(state, runDir = null) {
  if (runDir) {
    try {
      if (reconcileRun(runDir).status !== 'consistent') return 'recover';
    } catch {
      return 'recover';
    }
    if (inventoryPublicationRecoveryInputs(runDir).status !== 'none' || referencePublicationState(runDir).status !== 'none' || stitchJobPublicationInputs(runDir).status !== 'none' || unrecoveredBaselineProcessCrash(runDir)) return 'recover';
    const operations = inspectRunningOperations(runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
    if (operations.interrupted.length || operations.deferred.some(item => !['gateway-live', 'subprocess-group-live'].includes(item.reason))) return 'recover';
  }
  if (state.lifecycle === 'active' && state.gates?.gate2?.status === 'passed' && state.locks?.implementationAllowed && usesCombinedPlan(state) && !postGateImplementationCurrent(state, runDir)) {
    const approval = runDir && confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
    const retainedDecision = runDir && intactRecordedDemoDecision(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
    if (retainedDecision && unresolvedPostGateRecovery(runDir, state) && legacyDemoRecaptureRequired(state, runDir)) return 'recapture_legacy_demo';
    return approval || retainedDecision ? 'recover' : 'revoke_visual';
  }
  if (confirmedPreGateLegacyRecaptureRequired(state, runDir)) return 'recapture_legacy_demo';
  if (state.lifecycle === 'active' && state.gates?.gate1?.status !== 'passed') {
    const existingBaseline = runDir ? existingVisualBaselineStatus(runDir, state) : { ready: state.track !== 'existing' };
    if (state.track === 'existing' && !existingBaseline.ready) return 'collect_existing_baseline';
    // Baseline-role receipts are part of the Existing evidence package.  A
    // stale or missing one has a concrete repair step in the baseline chain;
    // it must not leak into Gate 1 as an analyze_requirement action with no
    // executable substep.
    const baselineRoles = state.track === 'existing' ? roleStageState(state, runDir, 'baseline') : 'not-required';
    if (baselineRoles !== 'ready' && baselineRoles !== 'not-required') return 'collect_existing_baseline';
    if (!checkpointReady(state, runDir, 'gate1')) return 'analyze_requirement';
    if (usesCombinedPlan(state) && !visualPlanReady(state, runDir)) return 'plan_visual';
  }
  // Existing evidence remains a hard dependency until Gate 2 opens.  A
  // visual-plan revocation can make the protected change-scope complement
  // stale *after* Gate 1 has passed.  In that state allowedActions correctly
  // exposes collect_existing_baseline, but the former next-action branch fell
  // through to plan_visual.  That produced an impossible directive: the host
  // repeatedly requested authorization for plan_visual and Router repeatedly
  // refused it.  Keep the executable next action and allowedActions aligned.
  if (state.lifecycle === 'active' && state.track === 'existing' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed') {
    const existingBaseline = runDir ? existingVisualBaselineStatus(runDir, state) : { ready: false };
    if (!existingBaseline.ready) return 'collect_existing_baseline';
  }
  if (state.lifecycle === 'active' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed' && !state.locks?.visualPlanApproved && !visualPlanReady(state, runDir)) return 'plan_visual';
  if (state.lifecycle === 'active' && latestTechnicalIdentityRepair(state, runDir).ready) return 'repair_visual_source_identity';
  if (state.lifecycle === 'active' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed' && state.locks?.visualPlanApproved && (!existingVisualPlanBindingStatus(runDir, state).ready || !visualPlanSourceBindingStatus(runDir, state).ready)) return 'revoke_visual';
  // A confirmed visual plan is an execution boundary, not another chat prompt.
  // The host must obtain authorization and run the existing generation chain
  // before it can expose the Stitch/direct-code route decision.
  if (state.lifecycle === 'active' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed' && state.locks?.visualPlanApproved && !state.locks?.effectApproved) return runtimeDemoRegistrationReady(state, runDir) ? 'register_runtime_demo' : 'generate_visual';
  if (state.lifecycle === 'active' && interactiveDemoRefreshRequired(state, runDir)) return 'revoke_visual';
  if (state.lifecycle === 'active' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed' && state.locks?.effectApproved && !runtimeDemoPresentationReadyForState(state, runDir)) return 'present_runtime_demo';
  if (state.lifecycle === 'active' && usesCombinedPlan(state) && state.locks?.effectApproved && runtimeDemoPresentationReadyForState(state, runDir) && !demoConfirmationReferences({ runDir, runId: state.runId }, state)) return 'revoke_visual';
  if (state.lifecycle === 'active' && usesCombinedPlan(state) && state.locks?.effectApproved && (state.deliveryRoute || state.locks?.stitchSkipped || state.locks?.stitchApproved) && !confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state)) return 'revoke_visual';
  if (currentStitchDifference(state, runDir)) return null;
  if (state.lifecycle === 'active' && state.gates?.gate2?.status !== 'passed' && stitchSealStale(state, runDir)) return 'sync_stitch';
  // Choosing a delivery route is the last user decision before the next
  // checkpoint.  The work that makes that checkpoint reviewable must not turn
  // into a silent no-input state: run it automatically and only then expose
  // the named Stitch or implementation-freeze confirmation.
  if (state.lifecycle === 'active' && state.gates?.gate1?.status === 'passed' && state.gates?.gate2?.status !== 'passed' && state.locks?.effectApproved) {
    if (state.deliveryRoute === 'stitch' && !checkpointReady(state, runDir, 'stitch')) return 'sync_stitch';
    if ((state.locks?.stitchSkipped || state.locks?.stitchApproved) && !checkpointReady(state, runDir, 'implementation')) return 'compile_visual_bundle';
    if (usesCombinedPlan(state) && !state.locks?.implementationApproved && checkpointReady(state, runDir, 'implementation')) return 'open_gate2';
    if (state.locks?.implementationApproved && state.gates?.gate2?.status !== 'passed') return 'open_gate2';
  }
  // Implementation approval is not an endpoint.  Once Gate 2 is open, keep
  // executing the controlled implementation and evidence chain to Gate 3;
  // otherwise a successful machine gate leaves the user in another silent
  // no-input state with no delivery action.
  if (state.lifecycle === 'active' && state.gates?.gate2?.status === 'passed' && state.gates?.gate3?.status !== 'passed') {
    const provenance = formalRuntimeSourceProvenanceStatus(state, runDir);
    if (provenance.needsRecovery) return 'recover';
    if (!state.artifacts?.pageDelta || !implementationRegistrationCurrent(runDir, state, path.dirname(path.dirname(path.dirname(runDir)))) ) return 'implement';
    if (provenance.needsImplementation) return 'implement';
    if (provenance.enforce && !provenance.ready) return 'verify';
    if (!gate3VerificationBundleReady(state, runDir) || !formalPageEvidenceReady(state, runDir) || !roleStageReady(state, runDir, 'verify') || (usesCombinedPlan(state) && (!gate3ProvenanceReady(state, runDir) || !gate3IndustryEvidenceReady(state, runDir)))) return 'verify';
    if (!['passed', 'not-required'].includes(state.gates?.proof?.status)) return 'pass_proof';
    if (!gate3ProvenanceReady(state, runDir) || !gate3IndustryEvidenceReady(state, runDir)) return 'verify';
    return 'open_gate3';
  }
  return null;
}
function responsePolicy(state, runDir = null) {
  return nextRequiredAction(state, runDir) ? 'complete-required-action-before-user-response' : 'decision-only-user-response';
}
function runtimeDemoPresentationReadyForState(state, runDir) {
  if (!runDir) return false;
  return runtimeDemoPresentationReady(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state);
}
function executionDirective(state, runDir = null) {
  const action = nextRequiredAction(state, runDir);
  if (!['recover', 'recapture_legacy_demo', 'analyze_requirement', 'collect_existing_baseline', 'plan_visual', 'generate_visual', 'revoke_visual', 'repair_visual_source_identity', 'register_runtime_demo', 'present_runtime_demo', 'sync_stitch', 'compile_visual_bundle', 'open_gate2', 'implement', 'verify', 'pass_proof', 'open_gate3'].includes(action)) return null;
  const requiresApiContracts = action === 'analyze_requirement' && deliveryRequiresApiContracts(state, runDir);
  // This is deliberately structured rather than prose.  A host must not turn
  // a confirmed visual plan into a generic chat "continue" affordance.
  const currentStep = automaticWorkStep(state, runDir, action);
  if (usesCombinedPlan(state) && currentStep) {
    const details = {
      'register-runtime-demo': '登记当前 Run 的完整 Demo、来源与浏览器证据；随后展示 Demo 并请求明确确认，再选择路线。',
      'present-run-local-runtime-demo': '展示当前 Run 的交互式 Demo 并登记展示回执；展示不等于确认。随后依 Router 请求用户确认 Demo。',
      'verify-stitch-candidate-parity': '采集 Stitch 候选与确认 Demo 的结构和视觉证据；一致时继续机器冻结，实际差异须交由用户决策。',
      'compile-visual-bundle-and-implementation-map': '按确认的 Demo 与产品方案编译实施包和映射；完成后继续内部验证和机器 Gate 2，不新增实施确认。',
      'compile-implementation-confirmation-presentation': '生成来源绑定的实施准备记录供内部验证；机器 Gate 2 不要求新的用户确认。'
    };
    if (details[currentStep.id]) currentStep.details = details[currentStep.id];
  }
  // An automatic action without a next operation is a Router programming
  // error, not a user-visible waiting state.  Fail the contract immediately
  // during development instead of emitting a terminal-forbidden response that
  // leaves the host with nothing runnable.
  if (!currentStep) throw new Error(`APEX Router configuration error: automatic action ${action} has no concrete currentStep`);
  // A receipt is authoritative: a failed attempt must become one explicit,
  // inspectable blocking result. It must never be mistaken for unfinished
  // work and repeatedly re-injected by the host Stop Hook.
  const latestFailure = latestBlockingOperation(runDir, action);
  // Source drift is not a user-facing failure when the Router can prove the
  // next safe operation: rebuild the immutable code reference first, then
  // recapture browser evidence and baseline from that same snapshot.  This is
  // an explicit consistency transition, not a blind retry of the failed
  // baseline collector. Likewise, an old whole-directory Demo boundary
  // receipt is deterministically superseded by the current frozen-source
  // checker; it contains no protected-file evidence and must be retried once
  // with a new authorization. Any current, file-specific failure remains
  // terminal and inspectable.
  const sourceDriftRetries = latestFailure?.category === 'source-drift' ? repeatedRemediableFailures(runDir, action, 'source-drift') : 0;
  let requiredSkillRestored = false;
  if (latestFailure?.category === 'required-skill-unavailable' && ['visual-role-select', 'visual-role-record', 'visual-role-repair'].includes(currentStep.id)) {
    try { resolveTasteSkill(); requiredSkillRestored = true; } catch {}
  }
  let optionalSkillHandled = false;
  if (['optional-skill-unavailable', 'optional-skill-budget-insufficient', 'operation-interrupted'].includes(latestFailure?.category) && latestFailure.script === 'agent-runtime.mjs') {
    try {
      const context = latestFailure.optionalSkillContext, job = agentRuntimeStatus(runDir, context.jobId).jobs[0];
      const expectedAction = { gate1: 'analyze_requirement', visual: 'plan_visual', implementation: 'compile_visual_bundle' }[context.stage];
      const live = expectedAction === action && currentStep.id === `${context.stage}-role-record` && /^[a-z0-9][a-z0-9-]{0,127}$/.test(context.name || '') && /^sha256:[a-f0-9]{64}$/.test(context.expectedSha256 || '') && job && job.stage === context.stage && job.status === 'running' && job.attempt === context.attempt && Number.isFinite(Date.parse(job.leaseExpiresAt)) && Date.parse(job.leaseExpiresAt) > Date.now();
      if (live) {
        const restored = availableAgentSkills(job.stage, job.payload?.roleId).some(skill => skill.name === context.name && skill.sha256 === context.expectedSha256);
        const interrupted = latestFailure.category === 'operation-interrupted';
        const recovered = interrupted && recoveredOptionalSkillReceipt(runDir, latestFailure.operationReceipt, context);
        const interruptions = recovered ? recoveredOptionalSkillReceipts(runDir, context).length : 0;
        optionalSkillHandled = interrupted ? Boolean(recovered && restored && interruptions <= 2) : true;
        if (optionalSkillHandled) currentStep.details += interrupted ? ` 可选 Skill ${context.name} 的网关及本机进程组已退出，但内容是否送达仍未知；若原角色仍需该技能，可使用原租约进行一次受控重试并为再次加载预留预算，不得声称旧加载已成功或重复派发角色。` : latestFailure.category === 'optional-skill-budget-insufficient' ? ` 可选 Skill ${context.name} 的预算不足；保留失败回执，由原角色选择不使用或在预算状态确实变化后重试，不得重复启动角色。` : restored ? ` 已恢复可选 Skill ${context.name}；让该运行中角色使用原租约重试加载，不得启动重复角色。` : ` 可选 Skill ${context.name} 当前不可用；保留失败回执，由该运行中角色记录原因并选择不使用或其他适用能力，不得重复相同失败或启动重复角色。`;
      }
    } catch {}
  }
  const releasedRuntimeStart = action === 'generate_visual' && latestFailure?.category === 'runtime-start-locked' && latestFailure.script === 'visual-sandbox-runtime.mjs' && runtimeStartLockAvailable(runDir);
  const recoveredRuntime = action === 'generate_visual' && latestFailure?.category === 'runtime-recovery-unavailable' && latestFailure.script === 'visual-sandbox-runtime.mjs' && recoveredRuntimeReady(runDir, state.runId);
  const correctedCapture = action === 'verify' && currentStep.id === 'capture-formal-runtime-source-provenance' ? correctedStateCapture(runDir, latestFailure) : null;
  if (correctedCapture) currentStep.details = `状态断言已修正且原失败回执可核验；使用 verify 对 ${correctedCapture.baseUrl} 和当前 Run 内 ${correctedCapture.spec} 重新执行 browser-capture.mjs capture。保留原失败回执；同一断言再次失败时不得重复采集。`;
  const automaticallyRemediableFailure = ((latestFailure?.category === 'source-drift' && currentStep.id === 'freeze-code-reference' && sourceDriftRetries <= 1) || (latestFailure?.category === 'runtime-review-stale' && (currentStep.id === 'observe-existing-runtime-drift' || currentStep.id.startsWith('runtime-drift-review-'))) || (latestFailure?.category === 'runtime-review-interrupted' && (latestFailure.runtimeReviewInterruptedAttempts < 3 || runtimeReviewEnvironmentChanged(runDir, latestFailure.runtimeReviewCrashContext)) && (currentStep.id === 'observe-existing-runtime-drift' || ['runtime-drift-review-select', 'runtime-drift-review-record'].includes(currentStep.id)) && !unrecoveredBaselineProcessCrash(runDir)) || (latestFailure?.category === 'unresolved-local-import' && latestFailure.unresolvedImportCauseChanged) || (latestFailure?.category === 'required-skill-drift' && currentStep.id === 'visual-role-repair') || requiredSkillRestored || optionalSkillHandled || correctedCapture || releasedRuntimeStart || recoveredRuntime || latestFailure?.category === 'obsolete-boundary-snapshot');
  const reviewFailure = latestFailure?.category === 'unresolved-local-import' ? pendingPrebaselineFailure(runDir, state, latestFailure) : null;
  const reviewStep = currentStep.id === 'inspect-unresolved-imports' || currentStep.id.startsWith('prebaseline-');
  const reviewCaptureChanged = reviewFailure?.command === 'capture' && reviewStep && (currentStep.id !== 'prebaseline-reviewed-capture' || currentStep.independentReviewInputs?.sha256 !== reviewFailure.reviewInputsSha256);
  const reviewCanProceed = reviewFailure && !reviewFailure.interrupted && (reviewFailure.changed || reviewCaptureChanged) && (reviewStep || currentStep.id === 'freeze-code-reference');
  const safeIndependentReconcile = currentStep.id === 'prebaseline-independent-record' && currentStep.independentJob?.reconcile === true && reviewFailure?.script === 'prebaseline-independent-review.mjs' && reviewFailure.command === 'record' && reviewFailure.signal === 'SIGKILL' && reviewFailure.ledgerIntegrity !== 'unverified' && !reviewFailure.interrupted;
  const safeObservation = safeIndependentReconcile || currentStep.id === 'prebaseline-operation-wait' || currentStep.id === 'prebaseline-independent-wait' || (currentStep.id === 'prebaseline-role-wait' && ['running', 'wait'].includes(prebaselineImportRoleState(runDir, state).status));
  let blockingOperation = currentStep.legacyBlock || (action === 'recover' ? unresolvedPostGateRecovery(runDir, state) : null) || continuationStall(runDir, action, currentStep.id) || (reviewFailure ? (reviewCanProceed || safeObservation ? null : reviewFailure) : ((automaticallyRemediableFailure || (latestFailure?.category === 'unresolved-local-import' && reviewStep)) ? null : latestFailure));
  if (blockingOperation?.category === 'unresolved-local-import' && currentStep.professionalReview) blockingOperation = { ...blockingOperation, professionalReview: currentStep.professionalReview };
  const { professionalReview: internalReview, legacyBlock: internalLegacyBlock, ...publicCurrentStep } = currentStep;
  return {
    kind: 'must-complete-before-user-response',
    action,
    automatic: true,
    userInput: 'forbidden-until-action-settles',
    terminalUserResponseAllowed: false,
    progressUpdates: 'commentary-only-never-end-the-turn',
    incompleteBehavior: 'continue-the-authorized-chain-without-user-interaction',
    onlyTerminalFailure: 'single-blocking-report-with-observable-error-and-missing-artifacts',
    blockingPolicy: {
      beforeAttempt: 'forbidden',
      rule: `missing ${action === 'analyze_requirement' ? 'complete Gate 1 direction and delivery artifacts' : action === 'collect_existing_baseline' ? 'Existing formal-code and browser baseline' : action === 'plan_visual' ? 'visual-execution-plan.json' : action === 'generate_visual' ? 'runtime Demo' : action === 'register_runtime_demo' ? 'runtime Demo registration' : action === 'sync_stitch' ? 'Stitch candidate and parity evidence' : action === 'compile_visual_bundle' ? 'Visual Bundle and Implementation Map' : action === 'open_gate2' ? 'Gate 2 machine validation' : action === 'implement' ? 'controlled production implementation delta' : action === 'verify' ? 'verification bundle' : action === 'pass_proof' ? 'controlled proof evidence' : 'Gate 3 machine validation'} is an actionable automatic-work condition, not a blocking condition`,
      requiredBeforeBlocking: ['authorize-current-action', 'execute-required-chain', 'capture-operation-receipt'],
      allowedAfterAttempt: 'only report the observed action error together with its failed operation receipt and missing artifacts'
    },
    actionAuthorization: action === 'analyze_requirement'
      ? { action, required: true, runner: 'apex-action.mjs + apex-router.mjs', command: 'register-gate1-presentation', mode: 'run-complete-gate1-chain-then-register-before-presentation', ...(requiresApiContracts ? { internalSubActions: [{ action: 'record_context', script: 'contract-recorder.mjs', command: 'domain', requiredArtifact: 'domain-model.json' }, { action: 'record_context', script: 'contract-recorder.mjs', command: 'api', requiredArtifact: 'api-contract.json' }] } : {}) }
      : action === 'register_runtime_demo'
      ? { action, required: true, runner: 'apex-router.mjs', command: 'register-runtime-demo', mode: 'run-after-router-authorize' }
      : action === 'present_runtime_demo'
      ? { action, required: true, runner: 'apex-router.mjs', command: 'present-runtime-demo', mode: 'emit-verified-chat-fragment-in-final-or-open-run-http-fallback', forbiddenTargets: ['file-url', 'formal-project-service', 'other-run-demo'] }
      : currentStep.id === 'observe-stitch-candidate'
        ? { action: 'observe_stitch', required: true, runner: 'apex-action.mjs', command: 'stitch-sync.mjs await-screen', mode: 'observe-existing-job-only' }
      : currentStep.id === 'wait-stitch-observation'
        ? { action, required: false, runner: 'host-controlled-wait', mode: 'wait-until-next-observation', nextObservationAt: currentStep.nextObservationAt }
      : ['prebaseline-role-wait', 'prebaseline-independent-wait', 'runtime-drift-review-wait'].includes(currentStep.id)
        ? { action, required: false, runner: 'host-controlled-wait', mode: 'wait-for-existing-role-and-recheck-router', ...(currentStep.waitRole ? { waitJobId: currentStep.waitRole.jobId, waitLeaseExpiresAt: currentStep.waitRole.leaseExpiresAt } : {}) }
      : ['prebaseline-operation-wait', 'operation-recovery-wait', 'legacy-snapshot-inspection-wait'].includes(currentStep.id)
        ? { action, required: false, runner: 'host-controlled-wait', mode: 'wait-for-existing-operation-and-recheck-router' }
      : ['rebaseline-existing-runtime', 'rebaseline-existing-source'].includes(currentStep.id)
        ? { action, required: true, runner: 'apex-router.mjs', command: 'transition rebaseline-existing-runtime', mode: 'run-after-router-authorize' }
      : ['open_gate2', 'pass_proof', 'open_gate3', 'revoke_visual', 'repair_visual_source_identity'].includes(action)
        ? { action, required: true, runner: 'apex-router.mjs', command: `transition ${action === 'revoke_visual' ? 'revoke-stitch' : action === 'repair_visual_source_identity' ? 'repair-visual-source-identity' : action.replaceAll('_', '-')}`, mode: 'run-after-router-authorize' }
        : action === 'implement'
          ? { action, required: true, leaseRequired: true, leaseMode: 'acquire-before-router-authorize', runner: 'host-controlled-implementation', mode: 'lease-then-router-authorize-then-apply-approved-implementation-map', scope: 'formal-project-files-only-within-approved-implementation-map', requiredPostconditions: ['page-delta.json', 'selected-dependency-materialization-record', 'no-out-of-scope-project-changes'] }
          : { action, required: true, runner: 'apex-action.mjs', mode: 'run-after-router-authorize' },
    currentStep: publicCurrentStep,
    blockingOperation,
    ...(latestFailure?.category === 'unresolved-local-import' && !blockingOperation ? { remediatingFailure: latestFailure, ...(reviewFailure ? { priorReviewFailure: reviewFailure } : {}) } : {}),
    continuationProtocol: {
      reauthorizeAfterEveryStateWrite: true,
      nextStepSource: 'executionDirective.currentStep',
      terminalRule: 'do not end on a completed substep; repeat Router status and execute currentStep until Router exposes an exact confirmation or a receipt-backed failure',
      forbiddenTerminalStates: ['baseline-captured-only', 'code-reference-captured-only', 'browser-captured-only', 'stage-summary-only']
    },
    streamingProgress: {
      enabled: true,
      mode: 'commentary-step-progress',
      start: `正在执行 APEX 自动步骤：${action}。`,
      updateAfterEachRequiredStep: true,
      format: '已完成自动步骤 {current}/{total}：{step}；正在继续下一项。',
      userInput: 'forbidden-until-action-settles',
      terminalRule: 'progress is commentary only; continue the chain until a complete presentation, route decision, or observed blocking report is available',
      forbiddenDuringProgress: ['confirmation-button', 'generic-continue', 'file-card-only-terminal-response']
    },
    afterSuccess: action === 'recapture_legacy_demo' ? 'recheck_router_and_resume_confirmed_run' : action === 'collect_existing_baseline' ? (usesCombinedPlan(state) ? 'analyze_requirement_then_prepare_visual_plan' : 'analyze_requirement_and_present_complete_gate1_confirmation') : action === 'analyze_requirement' ? (usesCombinedPlan(state) ? 'continue_to_visual_plan_without_separate_product_confirmation' : 'present_complete_gate1_direction_and_delivery_confirmation') : action === 'plan_visual' ? 'present_complete_visual_plan_and_request_visual_plan_confirmation' : action === 'revoke_visual' ? 'rebuild_complete_visual_plan_with_page_skeleton_mapping' : action === 'repair_visual_source_identity' ? 'continue_existing_visual_plan_without_reconfirmation' : action === 'generate_visual' ? 'register_runtime_demo' : action === 'register_runtime_demo' ? 'render_and_record_current_run_runtime_demo' : action === 'present_runtime_demo' ? (usesCombinedPlan(state) ? 'request_explicit_demo_confirmation_before_route_choice' : 'request_delivery_route_after_verified_demo_presentation') : action === 'sync_stitch' ? (usesCombinedPlan(state) ? 'seal_unchanged_candidate_or_request_difference_decision' : 'present_complete_stitch_candidate_and_request_stitch_confirmation') : action === 'compile_visual_bundle' ? (usesCombinedPlan(state) ? 'validate_and_machine_seal_implementation_then_open_gate2' : 'present_complete_implementation_freeze_and_request_implementation_confirmation') : action === 'open_gate2' ? 'continue_to_controlled_implementation' : action === 'implement' ? 'run_full_verification_chain' : action === 'verify' ? 'pass_proof_with_controlled_evidence' : action === 'pass_proof' ? 'open_gate3' : 'present_delivery_evidence',
    requiredChain: action === 'recapture_legacy_demo' ? ['preserve_confirmed_demo', 'recapture_original_screens_and_journeys', 'bind_controlled_supplemental_evidence', 'recheck_router'] : action === 'collect_existing_baseline'
      ? ['scan_formal_project_inventory', 'freeze_code_reference_and_page_skeleton', 'capture_real_browser_baseline', 'bind_existing_baseline', 'freeze_change_scope', 'compile_functional_freeze', 'select_and_run_baseline_role_advisories', 'analyze_requirement_and_emit_complete_gate1_presentation']
      : action === 'analyze_requirement'
      ? ['derive_requirement_and_delivery_contract', ...(requiresApiContracts ? ['derive_and_record_domain_model_from_current_scope', 'derive_and_record_api_contract_from_current_scope'] : []), 'evaluate_experience_strategy', 'select_and_run_gate1_role_advisories', 'synthesize_role_decisions_into_gate1_presentation', 'emit_complete_8_section_gate1_presentation', 'register_complete_gate1_presentation', ...(usesCombinedPlan(state) ? ['continue_to_visual_plan_without_separate_product_confirmation'] : ['render_chat_orientation_and_full_eight_section_plan', 'request_named_gate1_confirmation'])]
      : action === 'plan_visual'
      ? ['analyze_requirement_and_platform_constraints', 'select_and_run_visual_role_advisories', 'compare_real_layout_style_component_icon_chart_motion_sources', 'synthesize_role_decisions_into_visual_presentation', 'emit_visual_execution_plan', 'emit_10_section_visual_plan_presentation']
      : action === 'revoke_visual'
      ? ['revoke_incomplete_visual_plan', 'rebuild_visual_plan_with_exact_source_bindings_and_existing_page_skeleton_mapping', 'render_complete_visual_plan_and_request_visual_plan_confirmation']
      : action === 'repair_visual_source_identity'
      ? ['verify-only-canonical-runtime-package-identity-changed', 'restore-prior-visual-plan-approval', 'continue-runtime-demo-chain-without-user-confirmation']
      : action === 'generate_visual'
      ? ['compile_demo_source_manifest', 'materialize_run_local_demo_code', 'start_run_local_demo', 'capture_browser_and_motion_evidence', 'freeze_runtime_visual_baseline', 'emit_visual_reference', 'register_runtime_demo']
      : action === 'register_runtime_demo'
      ? ['register_runtime_demo', 'render_current_run_visual_sandbox_demo', 'record_runtime_demo_presentation']
      : action === 'present_runtime_demo'
      ? ['read_runtime_demo_url', 'render_only_current_run_visual_sandbox_http_url', 'record_runtime_demo_presentation', ...(usesCombinedPlan(state) ? ['request_explicit_demo_confirmation_before_route_choice'] : ['then_expose_delivery_route_or_apply_previously_queued_direct_code'])]
      : action === 'sync_stitch'
      ? (usesCombinedPlan(state) ? ['submit_or_resume_same_stitch_job', 'capture_strict_export_and_parity_evidence', 'automatically_seal_only_unchanged_stitch_or_expose_verified_difference'] : ['submit_or_resume_same_stitch_job', 'capture_strict_export_and_parity_evidence', 'compile_receipt_bound_stitch_confirmation_body', 'present_complete_stitch_candidate_and_request_stitch_confirmation'])
      : action === 'compile_visual_bundle'
      ? ['derive_and_record_site_contract_from_locked_visual_plan', 'freeze_visual_source_manifest', 'resolve_visual_dependencies', 'compile_visual_bundle_and_implementation_map', 'select_and_run_implementation_role_advisories', 'materialize_only_selected_sources', 'compile_receipt_bound_implementation_confirmation_body', ...(usesCombinedPlan(state) ? ['validate_and_machine_seal_implementation_without_extra_user_confirmation'] : ['present_complete_implementation_freeze_and_request_implementation_confirmation'])]
      : action === 'open_gate2'
      ? ['run_pre_gate2_machine_validation', 'open_gate2', 'continue_to_controlled_implementation']
      : action === 'implement'
      ? ['acquire_project_mutation_lease', 'materialize_selected_dependencies', 'apply_approved_implementation_map', 'emit_page_delta']
      : action === 'verify'
      ? ['capture_formal_page_and_confirmed_demo_parity', 'capture_runtime_state_matrix', 'scan_current_verification_inventory', 'compile_verification_plan', 'measure_required_quality_and_record_evidence', 'run_declared_project_checks', 'emit_verification_bundle_and_proof_evidence', 'seal_verification_evidence', 'compile_evidence_bound_industry_review', 'verify_industry_benchmark_evidence', 'select_and_run_verification_role_advisories', 'synthesize_evidence_and_reality_check']
      : action === 'pass_proof'
      ? ['pass_proof', 'open_gate3']
      : ['open_gate3', 'present_delivery_evidence'],
    completionEvidence: action === 'recapture_legacy_demo' ? ['evidence/legacy-demo-recapture/*/binding.json'] : action === 'collect_existing_baseline' ? ['project-inventory.json', 'code-reference.json', 'page-skeleton.json', 'existing-baseline.json', 'gate1-presentation.md', 'registrations/gate1-presentation-*.json'] : action === 'analyze_requirement' ? ['intent-brief.json', 'delivery-contract.json', ...(requiresApiContracts ? ['domain-model.json', 'api-contract.json'] : []), 'experience-strategy.json', 'gate1-presentation.md', 'registrations/gate1-presentation-*.json'] : action === 'plan_visual' || action === 'revoke_visual' ? ['visual-execution-plan.json', 'visual-plan-presentation.md'] : action === 'generate_visual' ? ['runtime-demo.json', 'runtime-source-lock.json', 'runtime-visual-baseline.json', 'visual-reference.json', 'gate1-visual-output.json', 'design-candidates.json'] : action === 'register_runtime_demo' ? ['registrations/runtime-demo-*.json'] : action === 'present_runtime_demo' ? ['presentations/runtime-demo-*.json'] : action === 'sync_stitch' ? [state.artifacts?.stitchFreeze || 'evidence/stitch/freezes/stitch-freeze-*.json', 'stitch-parity-evidence.json', 'stitch-presentation.md', 'stitch-presentation-manifest.json'] : action === 'compile_visual_bundle' ? ['site-contract.json', 'visual-bundle.json', 'implementation-map.json', 'implementation-presentation.md', 'implementation-presentation-manifest.json'] : action === 'open_gate2' ? ['Gate 2 passed machine evidence'] : action === 'implement' ? ['page-delta.json'] : action === 'verify' ? ['verification-bundle.json', 'proof evidence', 'industry-benchmark-review.json', 'industry-benchmark-evidence.json'] : action === 'pass_proof' ? ['passed proof evidence'] : ['Gate 3 delivery evidence'],
    userVisibleResults: action === 'collect_existing_baseline' || action === 'analyze_requirement' ? (usesCombinedPlan(state) ? ['combined-visual-plan-confirmation', 'blocking-report'] : ['full-gate1-presentation-and-confirmation', 'blocking-report']) : action === 'plan_visual' ? ['full-visual-plan-presentation-and-confirmation', 'blocking-report'] : action === 'generate_visual' || action === 'register_runtime_demo' || action === 'present_runtime_demo' ? ['runtime-demo', 'blocking-report'] : action === 'sync_stitch' ? (usesCombinedPlan(state) ? ['stitch-difference-decision-if-needed', 'blocking-report'] : ['full-stitch-presentation-and-confirmation', 'blocking-report']) : action === 'compile_visual_bundle' ? (usesCombinedPlan(state) ? ['automatic-gate2-and-implementation', 'blocking-report'] : ['full-implementation-freeze-presentation-and-confirmation', 'blocking-report']) : action === 'open_gate3' ? ['delivery-evidence', 'blocking-report'] : ['automatic-chain-progress', 'blocking-report'],
    forbiddenTerminalResults: ['stage-status-only', 'generation-progress-only', 'artifact-file-list-only', ...(action === 'plan_visual' ? ['one-sentence-plan-summary'] : [])],
    prohibitedUserPrompts: ['continue', ...(!usesCombinedPlan(state) ? ['confirm-runtime-demo'] : []), 'poll-for-progress', ...(action === 'plan_visual' ? ['generate-visual-plan', 'report-missing-visual-execution-plan-before-attempt'] : []), ...(action === 'sync_stitch' ? ['confirm-stitch-before-candidate-is-ready'] : []), ...(action === 'compile_visual_bundle' ? ['confirm-implementation-before-freeze-is-ready'] : [])]
  };
}
function terminalResponseContract(state, runDir = null) {
  const approvalBlock = approvalRecoveryBlock(state);
  if (approvalBlock) return { allowed: true, allowedKinds: ['blocking-report'], exactLabels: [], recheckRouterBeforeEndingTurn: true, requiredOperationReceipt: approvalBlock.operationReceipt, blockingOperation: approvalBlock, forbiddenLabels: ['确认', '继续'], reason: 'a recorded approval could not be committed; the same confirmation is forbidden until its transition is repaired' };
  const automatic = executionDirective(state, runDir);
  if (automatic?.blockingOperation) return {
    allowed: true,
    allowedKinds: ['blocking-report'],
    exactLabels: [],
    recheckRouterBeforeEndingTurn: true,
    requiredOperationReceipt: automatic.blockingOperation.operationReceipt,
    blockingOperation: automatic.blockingOperation,
    forbiddenLabels: ['确认', '继续'],
    reason: `the ${automatic.blockingOperation.action} action has an observed ${automatic.blockingOperation.category} receipt; automatic continuation is forbidden until its cause is remediated or an explicit retry is requested`
  };
  if (automatic) return {
    allowed: false,
    allowedKinds: [],
    exactLabels: [],
    mustContinueAction: automatic.action,
    recheckRouterBeforeEndingTurn: true,
    forbiddenLabels: ['确认', '继续'],
    forbiddenClaims: ['已开始改造', '已进入代码改造', '已进入实施冻结', '下一步将生成', '等待用户继续'],
    reason: `the authorized ${automatic.action} chain has not produced its required user-visible result`
  };
  const decision = nextRequiredDecision(state, runDir);
  if (decision) return {
    allowed: true,
    allowedKinds: [decision.id === 'demo-confirmation' ? 'demo-confirmation' : decision.id === 'stitch-difference' ? 'stitch-difference-choice' : 'delivery-route-choice'],
    exactLabels: Object.values(decision.optionLabels),
    recheckRouterBeforeEndingTurn: true,
    requiredPresentation: decision.id === 'demo-confirmation' ? 'runtime-demo-before-explicit-confirmation' : decision.id === 'stitch-difference' ? 'show-evidence-bound-stitch-differences-and-confirmed-demo' : 'runtime-demo-before-complete-route-choice',
    forbiddenLabels: ['确认', '继续'],
    reason: decision.id === 'demo-confirmation' ? 'the current interactive Demo must be shown before explicit confirmation' : decision.id === 'stitch-difference' ? 'show the actual difference and the available user decisions' : 'the registered runtime Demo must be shown with both complete route choices'
  };
  const interaction = userInteractionDirective(state, runDir);
  if (interaction.confirmation?.presentation?.contentRequiredInUserMessage && !String(interaction.confirmation.presentation.content || '').trim()) return {
    allowed: false,
    allowedKinds: [],
    exactLabels: [],
    recheckRouterBeforeEndingTurn: true,
    forbiddenLabels: ['确认', '继续'],
    reason: `the ${interaction.confirmation.label} presentation is empty and must be rebuilt before exposing a user confirmation`
  };
  if (interaction.confirmation) return {
    allowed: true,
    allowedKinds: ['named-confirmation'],
    exactLabels: [interaction.confirmation.label],
    recheckRouterBeforeEndingTurn: true,
    requiredPresentation: interaction.confirmation.presentation?.renderPolicy,
    confirmationPending: true,
    completionClaimForbidden: true,
    presentationMustAppearInChat: interaction.confirmation.presentation?.contentRequiredInUserMessage === true,
    prohibitedOutcomeClaims: ['无需确认', '不重复请求确认', '已恢复并继续执行', '确认已沿用', '方案已自动通过'],
    forbiddenLabels: ['确认', '继续'],
    reason: `only the complete ${interaction.confirmation.label} checkpoint may end this turn`
  };
  return {
    allowed: false,
    allowedKinds: [],
    exactLabels: [],
    recheckRouterBeforeEndingTurn: true,
    forbiddenLabels: ['确认', '继续'],
    reason: 'no generated and validated user decision is available'
  };
}
function currentStitchDifference(state, runDir) {
  if (!runDir || !usesCombinedPlan(state) || state.lifecycle !== 'active' || state.deliveryRoute !== 'stitch' || state.locks?.stitchApproved || state.locks?.stitchSkipped) return null;
  try {
    const root = path.dirname(path.dirname(path.dirname(runDir))), run = { runDir, runId: state.runId };
    if (!confirmedDemoReceipt(root, run, state)) return null;
    const evidenceFile = artifactFile(runDir, state.artifacts.stitchParityEvidence), freezeFile = artifactFile(runDir, state.artifacts.stitchFreeze), referenceFile = artifactFile(runDir, state.artifacts.visualReference);
    if (!evidenceFile || !freezeFile || !referenceFile) return null;
    const receipt = operationRecords(runDir).filter(item => item.receipt?.action === 'sync_stitch' && ['failed', 'succeeded'].includes(item.receipt.status)).sort((a, b) => String(b.receipt.finishedAt || '').localeCompare(String(a.receipt.finishedAt || '')))[0];
    if (!receipt || receipt.receipt.status !== 'failed' || path.basename(receipt.receipt.script || '') !== 'strict-replica.mjs' || receipt.receipt.outputFileHashes?.[path.relative(runDir, evidenceFile)] !== sha256File(evidenceFile)) return null;
    const evidence = read(evidenceFile), freeze = read(freezeFile);
    const screen = freeze.approvedScreens?.find(item => item.imageHash === evidence.stitchImageHash && (!evidence.screenId || item.screenId === evidence.screenId));
    const reference = freeze.approvedScreens?.length > 1 && screen ? resolveStitchScreenReference(runDir, state, screen).visual : read(referenceFile);
    if (evidence.status !== 'failed' || !Array.isArray(evidence.unmatched) || !evidence.unmatched.length || evidence.unmatched.some(item => ['content-verification', 'structure-contract', 'structure-source', 'structure-extraction', 'structure-image-hash'].includes(item.kind)) || evidence.referenceImageHash !== reference.referenceImage?.sha256) return null;
    const image = screen && artifactFile(runDir, screen.imagePath), original = artifactFile(runDir, reference.referenceImage?.path), contract = artifactFile(runDir, evidence.structuralVerification?.contractPath);
    if (!image || !original || !contract || sha256File(image) !== evidence.stitchImageHash || sha256File(original) !== evidence.referenceImageHash || sha256File(contract) !== evidence.structuralVerification.contractHash) return null;
    const structure = read(contract);
    const structurePassed = structure.verification?.status === 'passed';
    const structureDiffers = structure.verification?.status === 'failed' && evidence.unmatched.some(item => item.kind === 'structure-difference');
    if (structure.source !== 'stitch-screen-export' || structure.sourceImageHash !== evidence.stitchImageHash || (!structurePassed && !structureDiffers)) return null;
    if (structureDiffers) {
      const html = artifactFile(runDir, screen.htmlPath);
      if (!html || sha256File(html) !== screen.htmlHash || structure.verification?.inputs?.htmlHash !== screen.htmlHash || structure.verification?.inputs?.screenId !== screen.screenId) return null;
    }
    return { evidence: state.artifacts.stitchParityEvidence, candidateImage: screen.imagePath, referenceImage: reference.referenceImage.path, differences: evidence.unmatched, receipt: path.relative(runDir, receipt.path) };
  } catch { return null; }
}
function nextRequiredDecision(state, runDir = null) {
  const difference = currentStitchDifference(state, runDir);
  if (difference) return { id: 'stitch-difference', title: 'Stitch 结果与已确认 Demo 存在差异', purpose: '选择保留已确认 Demo 并直接落地，或提出调整后重新设计确认。', presentation: difference, options: ['direct-code', 'revise'], optionLabels: { 'direct-code': '保留已确认 Demo，直接落地代码', revise: '调整方案并重新确认' }, unselectedInputPolicy: 'revise-current-visual-plan-and-regenerate-runtime-demo' };
  if (state.lifecycle === 'active' && state.locks?.effectApproved && runtimeDemoPresentationReadyForState(state, runDir) && !state.locks?.stitchApproved && !state.locks?.stitchSkipped && !state.deliveryRoute) {
    if (usesCombinedPlan(state) && !confirmedDemoReceipt(path.dirname(path.dirname(path.dirname(runDir))), { runDir, runId: state.runId }, state)) return { id: 'demo-confirmation', title: '确认交互式 Demo', purpose: '确认当前可操作 Demo 符合预期后，再选择是否进入 Stitch', presentation: { ...demoPresentation(runDir, read(artifactFile(runDir, state.artifacts.runtimeDemo))), openPreviewBeforeChoice: true }, options: ['confirm-demo'], optionLabels: { 'confirm-demo': '确认交互式 Demo' }, unselectedInputPolicy: 'revise-current-visual-plan-and-regenerate-runtime-demo' };
    return {
      id: 'delivery-route',
      title: '可交互 UI 原型（前端 Demo）已生成，请确认后续路线',
      purpose: usesCombinedPlan(state) ? '已确认当前 Demo；选择是否进入 Stitch' : '审阅当前可访问 Demo；选择任一路线即接受该 Demo 作为后续实施基线',
      presentation: { ...demoPresentation(runDir, read(artifactFile(runDir, state.artifacts.runtimeDemo))), openPreviewBeforeChoice: true },
      reviewBeforeChoice: ['亲自操作主要任务与重置示例状态', '实际页面布局与内容', '关键交互与状态', '响应式表现', '组件、图标、图表和动效来源摘要'],
      options: ['stitch', 'direct-code'],
      optionLabels: {
        stitch: '继续执行流程（进入 Stitch）',
        'direct-code': '直接代码（跳过 Stitch，继续实施冻结、Gate 2 与 Gate 3）'
      },
      acceptedUtterances: {
        stitch: ['继续执行流程', '进入 Stitch', '走 Stitch'],
        'direct-code': ['直接代码', '直接生成代码', '直接生成生产代码', '跳过 Stitch 生成代码']
      },
      formalCodeDetection: 'Only formal project files outside .apex count as production code. Runtime Demo and visual-sandbox files never mean that production code already exists.',
      unselectedInputPolicy: 'revise-current-visual-plan-and-regenerate-runtime-demo',
      noSeparateDemoConfirmation: !usesCombinedPlan(state)
    };
  }
  return null;
}
function combinedPlanPresentation(state, runDir, { legacy = false } = {}) {
  const visualFile = artifactFile(runDir, state.artifacts?.visualPlanPresentation);
  const productFile = artifactFile(runDir, state.artifacts?.gate1Presentation);
  if (!visualFile || !productFile) return null;
  const scopeFile = artifactFile(runDir, state.artifacts?.changeScope);
  if (state.track === 'existing' && !scopeFile) return null;
  const scope = scopeFile && read(scopeFile);
  const localized = state.track === 'existing' && scope.mode !== 'sitewide';
  if (!localized) return { content: `${fs.readFileSync(productFile, 'utf8')}\n\n${fs.readFileSync(visualFile, 'utf8')}`, renderPolicy: 'complete-product-and-visual-plan', requiredSections: [...gate1PresentationSections, ...visualPlanPresentationSections], localized };
  const planFile = artifactFile(runDir, state.artifacts?.visualExecutionPlan);
  if (!planFile) return null;
  const plan = read(planFile), changes = plan.deliveryNarrative?.changes || [];
  const sources = new Map((plan.sourceSelections || []).map(item => [item.id, item]));
  if (!changes.length || changes.some(item => !item.scope || !item.currentIssue || !item.change || !item.why || !item.sourceSelectionIds?.length || item.sourceSelectionIds.some(id => !sources.has(id)))) return null;
  const lines = changes.map(item => {
    if (legacy) {
      const choices = item.sourceSelectionIds.map(id => { const source = sources.get(id); return [source.sourceId, source.resourceId, source.version].filter(Boolean).join(' / '); });
      return `### ${item.scope}\n\n- **问题**：${item.currentIssue}\n- **改法**：${item.change}；${item.why}\n- **样式来源**：${[...new Set(choices)].join('；')}`;
    }
    const nodes = new Set(item.sourceSelectionIds.flatMap(id => sources.get(id).visualNodes || []));
    const styles = [...sources.values()].filter(source => source.kind === 'style' && source.visualNodes?.some(node => nodes.has(node)));
    if (!nodes.size || [...nodes].some(node => !styles.some(style => style.visualNodes.includes(node)))) return null;
    const choices = styles.map(source => [source.sourceId, source.resourceId, source.version].filter(Boolean).join(' / '));
    return `### ${item.scope}\n\n- **问题**：${item.currentIssue}\n- **改法**：${item.change}；${item.why}\n- **样式来源**：${[...new Set(choices)].join('；')}`;
  });
  if (lines.some(line => line === null)) return null;
  return { content: `# 本次视觉改造方案\n\n${lines.join('\n\n')}\n`, renderPolicy: legacy ? 'concise-issues-changes-and-style-sources' : 'concise-issues-changes-and-style-sources-v2', requiredSections: ['问题', '改法', '样式来源'], localized };
}
function userInteractionDirective(state, runDir = null) {
  const approvalBlock = approvalRecoveryBlock(state);
  if (approvalBlock) return { mode: 'blocking-report', allowed: ['inspect-operation-receipt', 'remediate-observed-cause'], terminalUserResponseAllowed: true, genericContinueForbidden: true, blockingOperation: approvalBlock, reason: 'a recorded approval transition failed; do not show the same confirmation again' };
  const automatic = executionDirective(state, runDir);
  if (automatic) {
    if (automatic.blockingOperation) return {
      mode: 'blocking-report',
      allowed: ['inspect-operation-receipt', 'remediate-observed-cause', 'explicit-retry'],
      terminalUserResponseAllowed: true,
      genericContinueForbidden: true,
      blockingOperation: automatic.blockingOperation,
      reason: 'a controlled action has already failed; do not repeat it automatically or inject a generic continuation'
    };
    const checkpoint = ['collect_existing_baseline', 'analyze_requirement'].includes(automatic.action) ? 'gate1'
      : automatic.action === 'plan_visual' ? 'visual-plan'
        : automatic.action === 'sync_stitch' ? 'stitch'
          : automatic.action === 'compile_visual_bundle' ? 'implementation' : null;
    return { mode: 'no-user-input', allowed: [], checkpoint, confirmation: null, genericContinueForbidden: true, terminalUserResponseAllowed: false, requiredTerminalResult: automatic.userVisibleResults, reason: `complete ${automatic.action} before asking the user anything; progress text cannot end the turn` };
  }
  const decision = nextRequiredDecision(state, runDir);
  if (decision) return { mode: 'required-choice', allowed: decision.options, genericContinueForbidden: true, decisionId: decision.id, decision, renderPolicy: decision.id === 'demo-confirmation' ? 'show-runtime-demo-and-request-explicit-confirmation' : decision.id === 'stitch-difference' ? 'show-evidence-bound-differences-and-confirmed-demo-with-both-options' : 'show-runtime-demo-first-then-title-purpose-review-points-and-both-labelled-options', selectionEffect: decision.id === 'demo-confirmation' ? 'record-current-demo-as-approved-baseline' : decision.id === 'stitch-difference' ? 'direct-code-keeps-confirmed-demo; revise-reopens-affected-design' : (usesCombinedPlan(state) ? 'enter-selected-route-for-confirmed-demo' : 'accept-current-runtime-demo-as-implementation-baseline-and-enter-selected-route') };
  const checkpoint = state.lifecycle !== 'active' ? null
    : state.gates?.gate1?.status !== 'passed' && !usesCombinedPlan(state) ? 'gate1'
    : !state.locks?.visualPlanApproved ? 'visual-plan'
    : !state.locks?.stitchApproved && !state.locks?.stitchSkipped ? 'stitch'
    : !state.locks?.implementationApproved ? 'implementation'
    : null;
  const gate1File = artifactFile(runDir, state.artifacts?.gate1Presentation);
  const visualPlanFile = artifactFile(runDir, state.artifacts?.visualPlanPresentation);
  const stitchPresentationFile = artifactFile(runDir, state.artifacts?.stitchPresentation);
  const implementationPresentationFile = artifactFile(runDir, state.artifacts?.implementationPresentation);
  const confirmation = {
    gate1: { label: '确认需求与交付方案', unconfirmedInputPolicy: 'revise-current-gate1', presentation: { artifact: state.artifacts?.gate1Presentation, renderPolicy: 'chat-orientation-then-full-human-readable-artifact-not-summary', chatOrientation: { confirming: '确认 APEX 对需求方向、目标用户、范围边界、数据与 API、交付路径、质量门槛及风险假设的理解', reviewFocus: ['目标与成功标准是否正确', '页面、功能、数据和不包含项是否完整', 'Existing/Greenfield 判断及正式基线是否正确', '验收标准和风险是否可以接受'], afterApproval: '自动生成完整视觉方案，并在生成完毕后进入“确认视觉方案”', revisionBehavior: '未明确确认的任何意见都用于修订当前需求与交付方案，不进入下一阶段' }, requiredSections: gate1PresentationSections } },
    'visual-plan': { label: '确认视觉方案', unconfirmedInputPolicy: 'revise-current-visual-plan', presentation: { artifact: state.artifacts?.visualPlanPresentation, renderPolicy: 'chat-orientation-then-full-human-readable-artifact-not-summary', chatOrientation: { confirming: '确认页面的信息架构、布局、视觉 Token、组件、图标/图表、动效、响应式以及真实库来源与落地方式', reviewFocus: ['整体布局和视觉方向是否符合产品目标', '颜色、字体、间距、组件与数据表达是否协调', '真实来源、候选取舍和动效是否合理', 'Existing 改造收益或 Greenfield 选择依据是否清晰'], afterApproval: '自动生成并启动可访问的运行时 Demo，不再追加视觉确认', revisionBehavior: '未明确确认的任何意见都用于修订当前视觉方案，不生成 Demo' }, requiredSections: visualPlanPresentationSections } },
    stitch: { label: '确认 Stitch 内容', unconfirmedInputPolicy: 'revise-current-stitch', presentation: { artifact: state.artifacts?.stitchPresentation, artifacts: [state.artifacts?.stitchFreeze, state.artifacts?.stitchParityEvidence, state.artifacts?.stitchPresentation, state.artifacts?.stitchPresentationManifest], renderPolicy: 'chat-orientation-then-complete-candidate-differences-parity-sources-risks-and-adjustments', chatOrientation: { confirming: '确认当前 Stitch 候选的覆盖范围、冻结页面、差异与一致性证据、真实来源、风险和可调整项', reviewFocus: ['候选是否覆盖了本次需要交付的页面与状态', '差异与一致性证据是否足以支持后续实施', '来源、内容、布局与数据口径是否正确', '风险、排除项及需调整内容是否明确'], afterApproval: '自动编译实施包、代码映射及完整实施冻结方案', revisionBehavior: '未明确确认的任何意见都用于修订当前 Stitch 候选并重新验证' }, requiredSections: stitchPresentationSections } },
    implementation: { label: '确认实施冻结', unconfirmedInputPolicy: 'revise-current-implementation', presentation: { artifact: state.artifacts?.implementationPresentation, artifacts: [state.artifacts?.visualBundle, state.artifacts?.implementationMap, state.artifacts?.implementationPresentation, state.artifacts?.implementationPresentationManifest], renderPolicy: 'chat-orientation-then-complete-code-targets-source-materialization-dependencies-verification-risks-and-adjustments', chatOrientation: { confirming: '确认本次正式代码实施的目标文件、来源物化、依赖、数据与交互约束、验证和保护边界', reviewFocus: ['每个正式代码目标是否必要且范围正确', '来源、依赖、数据和交互约束是否可执行', '验收、风险及未修改内容的保护是否明确', '确认后执行正式修改、验证与交付链是否符合预期'], afterApproval: '自动进入受控正式代码实施、真实页面验证、Proof Gate 和最终交付', revisionBehavior: '未明确确认的任何意见都用于修订当前实施冻结，不会写入正式代码' }, requiredSections: implementationPresentationSections } }
  }[checkpoint] || null;
  if (confirmation?.presentation && state.track === 'existing' && ['gate1', 'visual-plan'].includes(checkpoint)) {
    const scopeFile = artifactFile(runDir, state.artifacts?.changeScope);
    if (scopeFile) {
      const scope = read(scopeFile);
      confirmation.presentation.scope = {
        mode: scope.mode,
        affected: scope.affected,
        protectedPolicy: scope.protected?.policy,
        confirmationContent: scope.presentationPolicy?.confirmationContent,
        unchangedContent: scope.presentationPolicy?.unchangedContent
      };
      if (scope.mode === 'sitewide') {
        confirmation.presentation.renderPolicy = 'chat-orientation-then-complete-existing-site-redesign';
        confirmation.presentation.chatOrientation.confirming = '结合现有网站确认整站问题、改造范围、目标效果与保留的功能和内容';
        confirmation.presentation.chatOrientation.reviewFocus = ['现状和问题是否有真实网站依据', '页面、交互和视觉改法及目标效果是否明确', '保留内容、业务行为和受影响组件是否完整', '样式来源与验收是否明确'];
      } else {
        confirmation.presentation.renderPolicy = 'chat-orientation-then-complete-affected-closure-only-never-republish-unchanged-site-content';
        confirmation.presentation.chatOrientation.confirming = checkpoint === 'gate1'
          ? '仅确认本次局部变更闭包、交付边界和验收；未列入变更闭包的页面、区域、组件与数据展示沿用冻结基线'
          : '仅确认本次受影响节点的布局、数据展示、视觉 Token 差异、组件、动效、来源与落地方式；不重新确认全站内容';
        confirmation.presentation.chatOrientation.reviewFocus = ['本次要调整的节点是否完整且没有扩大范围', '每项改动、原因与验收是否明确', '明确保护的未调整内容是否保持不变', '是否存在必要且已说明的跨组件影响'];
      }
    }
  }
  if (confirmation?.presentation && checkpoint === 'gate1' && gate1File) {
    confirmation.presentation.content = fs.readFileSync(gate1File, 'utf8');
    confirmation.presentation.sha256 = sha256File(gate1File);
    confirmation.presentation.contentRequiredInUserMessage = true;
    confirmation.presentation.streaming = {
      enabled: true,
      mode: 'progressive-section-render',
      start: '正在整理完整的需求与交付方案，将按章节持续输出并校验。',
      sections: gate1PresentationSections,
      progressFormat: '正在生成并校验第 {current}/{total} 节：{title}',
      terminalRule: 'stream chat orientation and every section in order; render the exact confirmation label only after all sections, source binding, and final validation complete',
      forbiddenDuringStream: ['confirmation-button', 'generic-continue', 'partial-approval', 'file-card-only']
    };
  }
  if (confirmation?.presentation && checkpoint === 'visual-plan' && visualPlanFile) {
    const visualContent = fs.readFileSync(visualPlanFile, 'utf8');
    let combinedContent = visualContent;
    let localized = false;
    if (usesCombinedPlan(state)) {
      confirmation.label = '确认视觉改造方案';
      confirmation.presentation.chatOrientation.afterApproval = '自动生成并展示可交互 Demo；用户确认 Demo 后选择是否进入 Stitch。';
      const combined = combinedPlanPresentation(state, runDir);
      if (!combined) return { mode: 'no-user-input', allowed: [], confirmation: null, terminalUserResponseAllowed: false, reason: 'combined presentation cannot be reconstructed from current source artifacts' };
      localized = combined.localized; combinedContent = combined.content;
      confirmation.presentation.renderPolicy = combined.renderPolicy;
      confirmation.presentation.requiredSections = combined.requiredSections;
    }
    confirmation.presentation.content = combinedContent;
    confirmation.presentation.sha256 = sha256Text(combinedContent);
    confirmation.presentation.contentRequiredInUserMessage = true;
    confirmation.presentation.streaming = {
      enabled: !localized,
      mode: localized ? 'concise-scope-presentation' : 'progressive-section-render',
      start: '正在整理完整的视觉实施方案，将按章节持续输出并校验。',
      sections: usesCombinedPlan(state) && !localized ? [...gate1PresentationSections, ...visualPlanPresentationSections] : visualPlanPresentationSections,
      progressFormat: '正在生成并校验第 {current}/{total} 节：{title}',
      terminalRule: 'stream chat orientation and every section in order; render the exact confirmation label only after all sections, source binding, and final validation complete',
      forbiddenDuringStream: ['confirmation-button', 'generic-continue', 'partial-approval', 'file-card-only']
    };
  }
  if (confirmation?.presentation && checkpoint === 'stitch' && stitchPresentationFile) {
      confirmation.presentation.content = fs.readFileSync(stitchPresentationFile, 'utf8');
      confirmation.presentation.sha256 = sha256File(stitchPresentationFile);
      confirmation.presentation.contentRequiredInUserMessage = true;
      confirmation.presentation.streaming = { enabled: true, mode: 'progressive-section-render', start: '正在整理完整 Stitch 候选确认内容，将按章节持续输出并校验。', sections: stitchPresentationSections, progressFormat: '正在生成并校验第 {current}/{total} 节：{title}', terminalRule: 'stream chat orientation and every section in order; render the exact confirmation label only after all sections and parity validation complete', forbiddenDuringStream: ['confirmation-button', 'generic-continue', 'partial-approval', 'file-card-only'] };
  }
  if (confirmation?.presentation && checkpoint === 'implementation' && implementationPresentationFile) {
      confirmation.presentation.content = fs.readFileSync(implementationPresentationFile, 'utf8');
      confirmation.presentation.sha256 = sha256File(implementationPresentationFile);
      confirmation.presentation.contentRequiredInUserMessage = true;
      confirmation.presentation.streaming = { enabled: true, mode: 'progressive-section-render', start: '正在整理完整实施冻结确认内容，将按章节持续输出并校验。', sections: implementationPresentationSections, progressFormat: '正在生成并校验第 {current}/{total} 节：{title}', terminalRule: 'stream chat orientation and every section in order; render the exact confirmation label only after all sections, source bindings and implementation-map validation complete', forbiddenDuringStream: ['confirmation-button', 'generic-continue', 'partial-approval', 'file-card-only'] };
  }
  if (checkpoint && !checkpointReady(state, runDir, checkpoint)) return { mode: 'no-user-input', allowed: [], checkpoint, confirmation: null, genericContinueForbidden: true, reason: `complete and validate the ${checkpoint} confirmation artifacts before exposing any user confirmation` };
  if (confirmation) {
    confirmation.approvalStatus = 'pending-user-confirmation';
    confirmation.presentationRequiredBeforeApproval = confirmation.presentation?.contentRequiredInUserMessage === true;
    confirmation.previousApprovalMayNotBeReused = true;
    confirmation.prohibitedOutcomeClaims = ['无需确认', '不重复请求确认', '确认已沿用', '方案已自动通过'];
  }
  return { mode: checkpoint ? 'work-until-checkpoint' : 'no-user-input', allowed: checkpoint ? [checkpoint] : [], checkpoint, confirmation, genericContinueForbidden: true, reason: checkpoint ? `complete work, then present only “${confirmation.label}”; any other user input revises this same checkpoint` : 'no user interaction is available' };
}
function capabilityExecutionDirective() {
  return {
    mode: 'internal-non-interactive',
    purpose: 'derive product and design context from the current APEX requirement, baseline, contracts, and selected sources',
    capabilities: ['google-design-md', 'ui-ux-pro-max-skill', 'impeccable', 'taste-skill'],
    forbiddenUserPrompts: ['initialize-project-context', 'confirm-product-positioning', 'confirm-PRODUCT.md', 'confirm-DESIGN.md', 'continue', 'generate-visual-plan'],
    rule: 'Capability setup, missing project-context files, candidate research, and plan generation are automatic internal work. Only Router userInteraction or nextRequiredDecision may be presented to the user.'
  };
}
function operatingConstraints(state) {
  return {
    strictFlow: usesCombinedPlan(state) ? 'only Router actions and decisions may advance; confirm the combined product and visual plan, then the interactive Demo, before choosing a route' : 'only Router actions, decisions, and four named confirmations may advance the run',
    completeArtifacts: 'a confirmation is unavailable until its complete user-readable and machine-readable artifact set exists',
    continuousExecution: 'all work between confirmation gates runs automatically without continue, progress-poll, or setup prompts',
    efficientExecution: 'reuse context, source-integrity, and operation indexes; perform full cryptographic verification only at defined trust boundaries',
    tokenPolicy: 'load the current stage index, summaries, frozen contracts, and changed dependency closure only; do not reload unrelated full files'
  };
}
function routerState(root, run, sessionId) {
  const state = reconcileGateDependencyState(run.runDir, run.state || stateOf(run.runDir));
  const baseline = existingVisualBaselineStatus(run.runDir, state);
  let integrity; try { integrity = reconcileRun(run.runDir); } catch (error) { integrity = { status: 'repair-required', issues: [{ type: 'reconciliation-unavailable', error: error.message }] }; }
  const sessionContext = sessionContextStatus(root, sessionId);
  let agentRuntime = null; try { agentRuntime = publicAgentRuntimeStatus(agentRuntimeStatus(run.runDir)); } catch (error) { agentRuntime = { status: 'unavailable', error: error.message }; }
  return { schemaVersion: '3.5', apexVersion: apexVersion(), bridgeHash: hashFile(bridgeSource), projectId: projectId(root), projectRoot: root, runId: run.runId, runDir: run.runDir, sessionId: sessionId || null, sessionContext, track: state.track, scope: state.scope, authorization: state.authorization, confirmationModel: state.roleChain?.confirmationModel || 'gate-summary-only', lifecycle: state.lifecycle || 'active', phase: state.phase, gates: Object.fromEntries(Object.entries(state.gates || {}).map(([key, value]) => [key, value.status])), handoff: state.handoff || null, integrity, agentRuntime, existingVisualBaseline: state.track === 'existing' ? baseline : null, allowedActions: allowedActions(state, run.runDir), nextRequiredAction: nextRequiredAction(state, run.runDir), nextRequiredDecision: nextRequiredDecision(state, run.runDir), responsePolicy: responsePolicy(state, run.runDir), executionDirective: executionDirective(state, run.runDir), terminalResponseContract: terminalResponseContract(state, run.runDir), capabilityExecution: capabilityExecutionDirective(), operatingConstraints: operatingConstraints(state), userInteraction: userInteractionDirective(state, run.runDir), nextRequiredGate: ['cancelled', 'handed-off'].includes(state.lifecycle) ? null : state.gates?.gate1?.status !== 'passed' ? 'gate1' : state.gates?.gate2?.status !== 'passed' ? 'gate2' : state.gates?.gate3?.status !== 'passed' ? 'gate3' : null };
}
function leaseDirectory(root) { return path.join(root, '.apex', 'locks', 'project-mutation.lock'); }
function leaseFile(root) { return path.join(leaseDirectory(root), 'lease.json'); }
function authorizationDirectory(run) { return path.join(run.runDir, 'authorizations'); }
function authorizationFile(run, reference) {
  const directory = path.resolve(authorizationDirectory(run));
  const file = path.resolve(run.runDir, reference || '');
  if (!file.startsWith(`${directory}${path.sep}`) || !fs.existsSync(file)) fail('authorization receipt must exist under the run authorizations directory');
  return file;
}
function validLease(lease) { return lease && Date.parse(lease.expiresAt) > Date.now(); }
function acquireLease(root, run, sessionId, durationMs) {
  if (!sessionId) fail('sessionId is required to acquire a project mutation lease');
  const directory = leaseDirectory(root); const file = leaseFile(root);
  fs.mkdirSync(path.dirname(directory), { recursive: true });
  try { fs.mkdirSync(directory, { recursive: false }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = fs.existsSync(file) ? read(file) : null;
    if (validLease(existing) && (existing.runId !== run.runId || existing.sessionId !== sessionId)) fail(`project mutation lease is held by run ${existing.runId} until ${existing.expiresAt}`);
    if (validLease(existing)) return existing;
    fs.rmSync(directory, { recursive: true, force: true });
    try { fs.mkdirSync(directory, { recursive: false }); }
    catch (retryError) { fail('project mutation lease changed while reclaiming an expired lease; retry the request'); }
  }
  const lease = { schemaVersion: '3.0', leaseId: crypto.randomUUID(), projectId: projectId(root), runId: run.runId, sessionId, issuedAt: now(), expiresAt: new Date(Date.now() + durationMs).toISOString() };
  write(file, lease); appendEvent(run.runDir, { type: 'mutation-lease-acquired', sessionId, leaseId: lease.leaseId, expiresAt: lease.expiresAt }); return lease;
}
function authorize(root, run, sessionId, action, leaseId) {
  const response = routerState(root, run, sessionId);
  if (action === 'recover' && unresolvedPostGateRecovery(run.runDir, stateOf(run.runDir))) {
    json({ status: 'denied', reason: 'the previous recovery did not resolve the historical post-Gate evidence gap; reconcile the missing evidence before another recovery attempt', ...response }); process.exit(3);
  }
  if (action === 'generate_visual' && response.existingVisualBaseline && !response.existingVisualBaseline.ready) {
    json({ status: 'denied', reason: `Existing generate_visual requires a bound real-code/runtime baseline: ${response.existingVisualBaseline.reason}`, ...response }); process.exit(3);
  }
  if (!response.allowedActions.includes(action)) { json({ status: 'denied', reason: `action ${action} is not allowed in phase ${response.phase}`, ...response }); process.exit(3); }
  if (['prepare_workspace', 'implement', 'request_release'].includes(action)) {
    const lease = fs.existsSync(leaseFile(root)) ? read(leaseFile(root)) : null;
    if (!validLease(lease) || lease.runId !== run.runId || lease.sessionId !== sessionId || lease.leaseId !== leaseId) { json({ status: 'denied', reason: 'a current project mutation lease bound to this run and session is required', ...response }); process.exit(3); }
  }
  const token = { schemaVersion: '3.0', tokenId: crypto.randomUUID(), projectId: response.projectId, runId: response.runId, sessionId, action, phase: response.phase, gates: response.gates, stateHash: hashFile(path.join(run.runDir, 'state.json')), issuedAt: now(), expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString() };
  const reference = path.join('authorizations', `${token.tokenId}.json`);
  write(path.join(run.runDir, reference), token);
  // `routerState` contains the run's authorization *mode* (interactive or
  // autonomous).  Keep the one-time token under a distinct name so the
  // object spread cannot silently overwrite it.
  appendEvent(run.runDir, { type: 'action-authorized', sessionId, action, tokenId: token.tokenId, stateHash: token.stateHash }); json({ status: 'authorized', authorizationRef: reference, authorizationToken: token, ...response });
}
function verifyAuthorization(root, run, sessionId, reference, action) {
  const token = read(authorizationFile(run, reference));
  if (token.schemaVersion !== '3.0' || token.projectId !== projectId(root) || token.runId !== run.runId || token.sessionId !== sessionId || token.action !== action) fail('authorization receipt does not match this project, run, session, or action');
  if (Date.parse(token.expiresAt) <= Date.now()) fail('authorization receipt has expired');
  if (token.stateHash !== hashFile(path.join(run.runDir, 'state.json'))) fail('authorization receipt is stale because the run state changed');
  const allowed = allowedActions(stateOf(run.runDir), run.runDir);
  // apex-action creates a durable `running` receipt before starting the
  // child. That receipt intentionally makes the external Router terminal
  // non-interactive; it must not invalidate the very token the child needs
  // to prove its authorization. Accept only the exact current running receipt
  // created by this gateway, never a caller-provided bypass.
  const activeReceiptRef = process.env.APEX_ROUTER_OPERATION_RECEIPT;
  const activeReceipt = activeReceiptRef && artifactFile(run.runDir, activeReceiptRef);
  const activeMatches = Boolean(activeReceipt && activeReceipt.startsWith(`${path.join(run.runDir, 'operations')}${path.sep}`) && (() => { try { const receipt = read(activeReceipt); return receipt.status === 'running' && receipt.authorizationRef === reference && receipt.action === action; } catch { return false; } })());
  const currentState = stateOf(run.runDir);
  if (activeMatches && ['verify', 'implement', 'prepare_workspace', 'pass_proof', 'open_gate3'].includes(action) && currentState.gates?.gate2?.status === 'passed' && currentState.locks?.implementationAllowed && usesCombinedPlan(currentState) && !postGateImplementationCurrent(currentState, run.runDir)) fail('the confirmed Demo or implementation machine seal is no longer current');
  if (!allowed.includes(action) && !activeMatches) fail(`action ${action} is no longer allowed by the current run state`);
  appendEvent(run.runDir, { type: 'action-verified', sessionId, action, tokenId: token.tokenId });
  return token;
}
const approvalControllerCommand = gate => ({ gate1: 'pass-gate1', 'visual-plan': 'confirm-visual-plan', stitch: 'confirm-stitch', implementation: 'confirm-implementation' }[gate]);
function recoverRecordedApproval(root, run, sessionId, locked = false) {
  if (!locked) return withBaselineApprovalLock(run.runDir, () => recoverRecordedApproval(root, run, sessionId, true));
  if (inventoryPublicationRecoveryInputs(run.runDir).status !== 'none' || referencePublicationState(run.runDir).status !== 'none' || stitchJobPublicationInputs(run.runDir).status !== 'none') return null;
  let state = reconcileGateDependencyState(run.runDir, stateOf(run.runDir));
  const approvals = path.join(run.runDir, 'approvals');
  if (!fs.existsSync(approvals) || ['cancelled', 'handed-off'].includes(state.lifecycle)) return null;
  // A prior recovery error suppresses the duplicate UI, not recovery itself:
  // transient I/O or a subsequently repaired internal dependency must still
  // be able to commit the already-recorded decision on a later Router read.
  const stateWithoutRecoveryBlock = { ...state, approvalRecovery: null };
  const pendingGate = ['gate1', 'visual-plan', 'stitch', 'implementation'].find(gate => checkpointIsAwaitingDecision(stateWithoutRecoveryBlock, gate));
  if (!pendingGate) return null;
  const candidates = fs.readdirSync(approvals)
    .filter(name => name.endsWith('.json'))
    .map(name => ({ relative: path.join('approvals', name), file: path.join(approvals, name) }))
    .map(item => ({ ...item, receipt: (() => { try { return read(item.file); } catch { return null; } })() }))
    .filter(item => item.receipt?.status === 'approved' && item.receipt?.gate === pendingGate && item.receipt?.runId === state.runId && item.receipt?.sessionId === sessionId && Number(item.receipt?.confirmationEpoch || 0) === confirmationEpoch(state, pendingGate))
    // Superseded approvals are audit records, not recoverable decisions.
    // Never let a stale hash suppress a current user confirmation forever.
    .filter(item => Array.isArray(item.receipt.artifactHashes) && item.receipt.artifactHashes.length && item.receipt.artifactHashes.every(hash => {
      const artifact = path.resolve(run.runDir, hash.path || '');
      return artifact.startsWith(`${path.resolve(run.runDir)}${path.sep}`) && fs.existsSync(artifact) && hashFile(artifact) === hash.sha256;
    }))
    .sort((left, right) => String(right.receipt.approvedAt || '').localeCompare(String(left.receipt.approvedAt || '')));
  if (!candidates.length) return null;
  const candidate = candidates[0];
  try {
    // A receipt is the durable user decision. A crash after its write must
    // resume this transition, never ask the user to make the same decision.
    runControllerCommand(approvalControllerCommand(pendingGate), [run.runDir, candidate.relative]);
    appendEvent(run.runDir, { type: 'approval-transition-recovered', sessionId, gate: pendingGate, approvalId: candidate.receipt.approvalId, receipt: candidate.relative });
    return { gate: pendingGate, receipt: candidate.relative };
  } catch (error) {
    // Persist one observable recovery failure and suppress the confirmation;
    // repeated status calls must not turn a failed commit into an infinite UI loop.
    state = stateOf(run.runDir);
    const failure = String(error.message || error);
    if (state.approvalRecovery?.receipt !== candidate.relative || state.approvalRecovery?.error !== failure) {
      state.approvalRecovery = { gate: pendingGate, receipt: candidate.relative, status: 'failed', error: failure, at: now() };
      state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
      appendEvent(run.runDir, { type: 'approval-transition-recovery-failed', sessionId, gate: pendingGate, receipt: candidate.relative, error: failure });
    }
    return { gate: pendingGate, receipt: candidate.relative, error: failure };
  }
}
function approvalReceipt(root, run, sessionId, gate, approvalId, references) {
  return withBaselineApprovalLock(run.runDir, () => approvalReceiptLocked(root, run, sessionId, gate, approvalId, references));
}
function approvalReceiptLocked(root, run, sessionId, gate, approvalId, references) {
  if (!['gate1', 'visual-plan', 'stitch', 'implementation'].includes(gate) || !approvalId || !references.length) fail('approval requires gate1|visual-plan|stitch|implementation, an approval id, and at least one run-relative artifact');
  if (inventoryPublicationRecoveryInputs(run.runDir).status !== 'none' || referencePublicationState(run.runDir).status !== 'none' || stitchJobPublicationInputs(run.runDir).status !== 'none') fail('publication recovery must finish before recording a confirmation');
  const recovered = recoverRecordedApproval(root, run, sessionId, true);
  // Recovery may archive stale receipts or reconcile dependent artifacts.
  // Re-read through the same dependency reconciler used by status before
  // deciding whether the current confirmation is available.
  let state = reconcileGateDependencyState(run.runDir, stateOf(run.runDir));
  // An explicit fresh approval supersedes a recovery failure only when the
  // current checkpoint is otherwise ready. The failed receipt remains on
  // disk for audit, but must not permanently disable the named gate.
  if (state.approvalRecovery?.status === 'failed' && state.approvalRecovery?.gate === gate && checkpointReady({ ...state, approvalRecovery: null }, run.runDir, gate)) {
    state.approvalRecovery = null;
    state.revision = Number(state.revision || 0) + 1;
    state.updatedAt = now();
    write(path.join(run.runDir, 'state.json'), state);
  }
  if (recovered && !recovered.error && !checkpointIsAwaitingDecision(state, gate)) return { receipt: recovered.receipt, recoveredApprovalTransition: true, ...routerState(root, { ...run, state }, sessionId) };
  if (recovered?.error) fail(`recorded ${gate} approval could not be committed; duplicate confirmation is suppressed until recovery succeeds: ${recovered.error}`);
  if (!checkpointIsAwaitingDecision(state, gate) || !checkpointReady(state, run.runDir, gate)) fail(`${gate} confirmation is unavailable until its complete generated artifacts are ready`);
  if (gate === 'visual-plan' && state.gates?.gate1?.status !== 'passed' && !(usesCombinedPlan(state) && checkpointReady(state, run.runDir, 'gate1'))) fail('a current product plan is required before a visual plan approval can be recorded');
  if (gate === 'gate1') {
    const presentation = state.artifacts?.gate1Presentation;
    if (!presentation || !references.includes(presentation) || !gate1PresentationReady(state, run.runDir)) fail('Gate 1 approval requires the chat-oriented, source-bound, complete eight-section direction and delivery presentation');
  }
  if (gate !== 'gate1' && !confirmationInputsValidated(run.runDir, gate)) fail(`${gate} confirmation source artifacts are incomplete, invalid, or still contain template placeholders`);
  if (gate === 'visual-plan') {
    const presentation = state.artifacts?.visualPlanPresentation;
    const presentationFile = presentation && artifactFile(run.runDir, presentation);
    if (!state.artifacts?.visualExecutionPlan || !references.includes(state.artifacts.visualExecutionPlan)) fail('visual-plan approval must freeze visualExecutionPlan');
    if (!presentationFile || !references.includes(presentation) || !visualPlanReady(state, run.runDir)) fail('visual-plan approval requires a complete user-readable visualPlanPresentation with all 10 required sections');
  }
  if (gate === 'stitch') {
    if (!state.locks?.effectApproved || !state.artifacts?.runtimeDemo || !state.artifacts?.stitchFreeze || !state.artifacts?.stitchParityEvidence) fail('Stitch approval requires the runtime Demo baseline, Stitch candidate, and strict parity evidence');
    if (!durableConfirmationPresentationReady(state, run.runDir, 'stitch', stitchPresentationSections, ['stitchFreeze', 'stitchParityEvidence'], 'sync_stitch')) fail('Stitch approval requires the current source-bound six-section confirmation presentation and manifest');
    if (![state.artifacts.stitchFreeze, state.artifacts.stitchParityEvidence, state.artifacts.stitchPresentation, state.artifacts.stitchPresentationManifest].every(reference => references.includes(reference))) fail('Stitch approval must freeze the candidate, parity evidence, and the exact confirmation body shown to the user');
  }
  if (gate === 'implementation') {
    if ((!state.locks?.stitchCurrent && !state.locks?.stitchSkipped) || !state.locks?.stitchApproved || !state.artifacts?.visualBundle || !state.artifacts?.implementationMap) fail('implementation approval requires confirmed current or explicitly skipped Stitch, Visual Bundle, and Implementation Map');
    if (!durableConfirmationPresentationReady(state, run.runDir, 'implementation', implementationPresentationSections, ['visualBundle', 'implementationMap'], 'compile_visual_bundle')) fail('implementation approval requires the current source-bound six-section confirmation presentation and manifest');
    if (![state.artifacts.visualBundle, state.artifacts.implementationMap, state.artifacts.implementationPresentation, state.artifacts.implementationPresentationManifest].every(reference => references.includes(reference))) fail('implementation approval must freeze the implementation map and the exact confirmation body shown to the user');
  }
  if (gate === 'gate1') {
    const validation = spawnSync(process.execPath, [path.join(apexRoot, 'scripts', 'apex-validate.mjs'), 'pre-gate1', run.runDir], { encoding: 'utf8' });
    if (validation.status !== 0) fail((validation.stderr || validation.stdout).trim());
  }
  const rootDir = path.resolve(run.runDir);
  const productArtifacts = ['intentBrief', 'deliveryContract', 'experienceStrategy', 'experienceQualityEvidence', 'gate1Presentation', 'gate1PresentationManifest', 'gate1PresentationRegistration', 'projectInventory', 'existingBaseline', 'codeReference', 'pageSkeleton', 'functionalFreeze', 'changeScope', 'domainModel', 'apiContract'];
  const boundReferences = gate === 'visual-plan' && usesCombinedPlan(state) ? [...new Set([...references, ...productArtifacts.map(name => state.artifacts?.[name])].filter(Boolean))] : references;
  const artifactHashes = boundReferences.map(reference => {
    const target = path.resolve(run.runDir, reference);
    if (!target.startsWith(`${rootDir}${path.sep}`) || !fs.existsSync(target) || !fs.statSync(target).isFile()) fail(`approval artifact is missing or outside the run: ${reference}`);
    return { path: path.relative(run.runDir, target), sha256: hashFile(target) };
  });
  const rendered = gate === 'visual-plan' && usesCombinedPlan(state) ? combinedPlanPresentation(state, run.runDir) : null;
  if (gate === 'visual-plan' && usesCombinedPlan(state) && !rendered) fail('combined product and visual presentation cannot be reconstructed');
  const presentation = rendered ? { sha256: sha256Text(rendered.content), renderPolicy: rendered.renderPolicy } : undefined;
  const scopes = { gate1: 'requirements-and-delivery-contract', 'visual-plan': 'pre-image-visual-execution-plan', stitch: 'stitch-candidate', implementation: 'pre-implementation-freeze' }; const receipt = { schemaVersion: '3.0', approvalId, gate, status: 'approved', projectId: projectId(root), runId: run.runId, sessionId, scope: gate === 'visual-plan' && usesCombinedPlan(state) ? 'requirements-and-visual-plan' : scopes[gate], confirmationEpoch: confirmationEpoch(state, gate), ...(presentation ? { presentation } : {}), approvedAt: now(), artifactHashes };
  const safeId = approvalId.replace(/[^A-Za-z0-9._-]/g, '_');
  const relative = path.join('approvals', `${gate}-${safeId}.json`);
  write(path.join(run.runDir, relative), receipt);
  appendEvent(run.runDir, { type: 'approval-recorded', sessionId, gate, approvalId, scope: receipt.scope, artifactCount: artifactHashes.length });
  const command = approvalControllerCommand(gate);
  const result = runControllerCommand(command, [run.runDir, relative]);
  if (result.status !== 0) fail((result.stderr || result.stdout).trim());
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function checkpointIsAwaitingDecision(state, checkpoint) {
  if (state.approvalRecovery?.status === 'failed' && state.approvalRecovery?.gate === checkpoint) return false;
  if (checkpoint === 'gate1') return !usesCombinedPlan(state) && state.gates?.gate1?.status !== 'passed';
  if (checkpoint === 'visual-plan') return (state.gates?.gate1?.status === 'passed' || usesCombinedPlan(state)) && !state.locks?.visualPlanApproved;
  if (checkpoint === 'stitch') return state.locks?.effectApproved === true && state.deliveryRoute === 'stitch' && !state.locks?.stitchApproved;
  if (checkpoint === 'implementation') return (state.locks?.stitchCurrent === true || state.locks?.stitchSkipped === true) && !state.locks?.implementationApproved;
  return false;
}

function decisionArtifactHashes(run, references, required) {
  const rootDir = path.resolve(run.runDir);
  const requested = new Set(references);
  for (const reference of required) requested.add(reference);
  return [...requested].map(reference => {
    const target = path.resolve(run.runDir, reference);
    if (!target.startsWith(`${rootDir}${path.sep}`) || !fs.existsSync(target) || !fs.statSync(target).isFile()) fail(`checkpoint decision artifact is missing or outside the run: ${reference}`);
    return { path: path.relative(run.runDir, target), sha256: hashFile(target) };
  });
}

function requiredCheckpointArtifacts(state, checkpoint) {
  const artifacts = state.artifacts || {};
  if (checkpoint === 'visual-plan') return [artifacts.visualExecutionPlan, artifacts.visualPlanPresentation];
  if (checkpoint === 'stitch') return [artifacts.stitchFreeze, artifacts.stitchParityEvidence, artifacts.stitchPresentation, artifacts.stitchPresentationManifest];
  if (checkpoint === 'implementation') return [artifacts.visualBundle, artifacts.implementationMap, artifacts.implementationPresentation, artifacts.implementationPresentationManifest];
  return [artifacts.intentBrief, artifacts.deliveryContract, artifacts.gate1Presentation];
}

function applyConfirmationWaiver(run, checkpoint, receipt) {
  const state = stateOf(run.runDir);
  if (checkpoint === 'gate1') {
    const validation = spawnSync(process.execPath, [validator, 'pre-gate1', run.runDir], { encoding: 'utf8' });
    if (validation.status !== 0) fail((validation.stderr || validation.stdout).trim());
    state.gates.gate1 = { status: 'passed', at: now(), evidence: [receipt, 'confirmation-waived-by-user'] };
    state.locks.requirementsApproved = true; state.phase = state.track === 'greenfield' ? 'G-05 VISUAL' : 'E-07 VISUAL';
  } else if (checkpoint === 'visual-plan') {
    if (state.gates?.gate1?.status !== 'passed' || !visualPlanReady(state, run.runDir)) fail('Gate 1 and the complete visual execution plan plus presentation are required before skipping visual-plan confirmation');
    state.locks.visualPlanApproved = true; state.phase = state.track === 'greenfield' ? 'G-05 VISUAL' : 'E-07 VISUAL';
  } else if (checkpoint === 'stitch') {
    if (!state.locks?.effectApproved || !state.artifacts?.stitchFreeze || !state.artifacts?.stitchParityEvidence) fail('approved effect image, Stitch candidate, and strict parity evidence are required before skipping the Stitch confirmation');
    state.locks.stitchApproved = true; state.locks.implementationApproved = false;
  } else if (checkpoint === 'implementation') {
    if ((!state.locks?.stitchCurrent && !state.locks?.stitchSkipped) || !state.locks?.stitchApproved || !state.artifacts?.visualBundle || !state.artifacts?.implementationMap) fail('current confirmed-or-stage-skipped Stitch, Visual Bundle, and Implementation Map are required before skipping implementation confirmation');
    state.locks.implementationApproved = true;
  }
  state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
}

function skipCheckpointAndContinue(root, run, sessionId, checkpoint, decisionId, reason, references) {
  const state = stateOf(run.runDir);
  if (!['gate1', 'visual-plan', 'stitch', 'implementation'].includes(checkpoint) || !decisionId || !reason) fail('skip requires gate1|visual-plan|stitch|implementation, a decision id, and a reason');
  if (state.lifecycle !== 'active') fail(`skip is unavailable for lifecycle ${state.lifecycle}`);
  if (!checkpointIsAwaitingDecision(state, checkpoint)) fail(`checkpoint ${checkpoint} is not awaiting a user decision in phase ${state.phase}`);
  if (!checkpointReady(state, run.runDir, checkpoint)) fail(`checkpoint ${checkpoint} has not produced a complete generated artifact set to waive`);
  const required = requiredCheckpointArtifacts(state, checkpoint);
  if (required.some(reference => !reference)) fail(`checkpoint ${checkpoint} has no complete, generated confirmation artifact set to waive`);
  const artifactHashes = decisionArtifactHashes(run, references, required);
  const safeId = decisionId.replace(/[^A-Za-z0-9._-]/g, '_');
  const relative = path.join('decisions', `skip-${checkpoint}-${safeId}.json`);
  const receipt = {
    schemaVersion: '3.0', decisionId, type: 'confirmation-waiver', checkpoint, outcome: 'continued',
    projectId: projectId(root), runId: run.runId, sessionId, reason, decidedAt: now(),
    effects: ['preserve-user-input-and-deliverables', 'waive-only-this-human-confirmation', 'keep-machine-validation-and-downstream-gates-required'], artifactHashes
  };
  write(path.join(run.runDir, relative), receipt);
  applyConfirmationWaiver(run, checkpoint, relative);
  appendEvent(run.runDir, { type: 'checkpoint-confirmation-waived-by-user', sessionId, checkpoint, decisionId, reason, receipt: relative });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function skipStitchStage(root, run, sessionId, decisionId, reason, references) {
  const state = stateOf(run.runDir);
  if (!decisionId || !reason) fail('skip-stage stitch requires a decision id and reason');
  if (state.lifecycle !== 'active' || !state.locks?.effectApproved || state.locks?.stitchApproved || state.locks?.stitchSkipped) fail('Stitch stage is not available for an explicit stage skip');
  if (!runtimeDemoPresentationReady(root, run, state, sessionId)) fail('Stitch cannot be skipped before the current run-local runtime Demo has been presented');
  if (usesCombinedPlan(state) && !confirmedDemoReceipt(root, run, state, sessionId)) fail('the current Demo must be explicitly confirmed before selecting a delivery route');
  const required = [state.artifacts?.runtimeDemo, state.artifacts?.visualReference, state.artifacts?.gate1VisualOutput, state.artifacts?.designCandidates];
  const difference = currentStitchDifference(state, run.runDir);
  if (difference) required.push(difference.evidence, difference.receipt);
  if (required.some(reference => !reference)) fail('a runtime Demo baseline, selected candidate, and generated visual source evidence are required before skipping Stitch');
  const artifactHashes = decisionArtifactHashes(run, references, required);
  const safeId = decisionId.replace(/[^A-Za-z0-9._-]/g, '_'); const relative = path.join('decisions', `skip-stage-stitch-${safeId}.json`);
  const receipt = { schemaVersion: '3.0', decisionId, type: 'stage-skip', checkpoint: 'stitch', outcome: 'continued-with-runtime-demo-baseline', projectId: projectId(root), runId: run.runId, sessionId, reason, decidedAt: now(), effects: ['preserve-user-input-and-deliverables', 'skip-stitch-generation-and-human-confirmation', 'require-runtime-demo-source-lock-gate2-and-gate3'], artifactHashes };
  write(path.join(run.runDir, relative), receipt);
  if (usesCombinedPlan(state)) state.deliveryRoute = 'direct-code';
  state.locks.stitchSkipped = true; state.locks.stitchApproved = true; state.locks.stitchCurrent = false; state.locks.implementationApproved = false; state.pendingDeliveryRoute = null; state.pendingDeliveryRouteReceipt = null; state.phase = state.track === 'greenfield' ? 'G-07 COMPILE' : 'E-09 COMPILE'; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  appendEvent(run.runDir, { type: 'stitch-stage-skipped-by-user', sessionId, decisionId, reason, receipt: relative });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function selectDeliveryRoute(root, run, sessionId, route, decisionId, reason, references) {
  const state = stateOf(run.runDir);
  const normalizedRoute = ['直接代码', '直接生成代码', '直接生成生产代码', '跳过 Stitch 生成代码'].includes(route) ? 'direct-code' : ['继续执行流程', '进入 Stitch', '走 Stitch'].includes(route) ? 'stitch' : route;
  if (!['stitch', 'direct-code'].includes(normalizedRoute) || !decisionId || !reason) fail('select-route requires stitch|direct-code (or its declared Chinese utterance), a decision id, and a reason');
  if (!usesCombinedPlan(state) && normalizedRoute === 'direct-code' && state.lifecycle === 'active' && state.locks?.visualPlanApproved && !state.locks?.effectApproved && !state.locks?.stitchApproved && !state.locks?.stitchSkipped) {
    const safeId = decisionId.replace(/[^A-Za-z0-9._-]/g, '_');
    const relative = path.join('decisions', `delivery-route-intent-${safeId}.json`);
    const receipt = { schemaVersion: '3.0', decisionId, type: 'delivery-route-intent', route: 'direct-code', userUtterance: route, projectId: projectId(root), runId: run.runId, sessionId, reason, decidedAt: now(), effects: ['preserve-the-confirmed-visual-plan', 'wait-for-runtime-demo-registration', 'skip-stitch-after-the-same-demo-is-registered'] };
    write(path.join(run.runDir, relative), receipt);
    state.pendingDeliveryRoute = 'direct-code'; state.pendingDeliveryRouteReceipt = relative; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
    appendEvent(run.runDir, { type: 'delivery-route-intent-recorded', sessionId, route: normalizedRoute, userUtterance: route, decisionId, reason, receipt: relative });
    return { selectedRoute: normalizedRoute, userUtterance: route, disposition: 'queued-until-runtime-demo-registration', productionCodeStatus: 'not-inferred-from-runtime-demo', receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
  }
  if (state.lifecycle !== 'active' || !state.locks?.effectApproved || !state.artifacts?.runtimeDemo || state.locks?.stitchApproved || state.locks?.stitchSkipped) fail('delivery route is unavailable until the runtime Demo is registered and before Stitch is confirmed');
  if (!runtimeDemoPresentationReady(root, run, state, sessionId)) fail('delivery route is unavailable until the current run-local runtime Demo presentation is recorded');
  if (usesCombinedPlan(state) && !confirmedDemoReceipt(root, run, state, sessionId)) fail('the current Demo must be explicitly confirmed before selecting a delivery route');
  if (normalizedRoute === 'direct-code') return { selectedRoute: normalizedRoute, userUtterance: route, productionCodeStatus: 'not-inferred-from-runtime-demo', ...skipStitchStage(root, run, sessionId, decisionId, reason, references) };
  const required = [state.artifacts.runtimeDemo, state.artifacts.visualReference, state.artifacts.gate1VisualOutput, state.artifacts.designCandidates];
  if (required.some(reference => !reference)) fail('runtime Demo source evidence is incomplete; cannot select Stitch');
  const artifactHashes = decisionArtifactHashes(run, references, required);
  const safeId = decisionId.replace(/[^A-Za-z0-9._-]/g, '_'); const relative = path.join('decisions', `delivery-route-stitch-${safeId}.json`);
  const receipt = { schemaVersion: '3.0', decisionId, type: 'delivery-route', route: 'stitch', userUtterance: route, projectId: projectId(root), runId: run.runId, sessionId, reason, decidedAt: now(), artifactHashes };
  write(path.join(run.runDir, relative), receipt);
  state.deliveryRoute = 'stitch'; state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  appendEvent(run.runDir, { type: 'delivery-route-selected', sessionId, route: normalizedRoute, userUtterance: route, decisionId, reason, receipt: relative });
  return { selectedRoute: normalizedRoute, userUtterance: route, productionCodeStatus: 'not-inferred-from-runtime-demo', receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function recordHandoffDecision(root, run, sessionId, checkpoint, decisionId, reason, references) {
  const state = stateOf(run.runDir);
  if (!['gate1', 'visual-plan', 'stitch', 'implementation'].includes(checkpoint) || !decisionId || !reason) fail('handoff requires gate1|visual-plan|stitch|implementation, a decision id, and a reason');
  if (state.lifecycle !== 'active') fail(`handoff is unavailable for lifecycle ${state.lifecycle}`);
  if (!checkpointIsAwaitingDecision(state, checkpoint)) fail(`checkpoint ${checkpoint} is not awaiting a user decision in phase ${state.phase}`);
  const artifactHashes = decisionArtifactHashes(run, references, []);
  const safeId = decisionId.replace(/[^A-Za-z0-9._-]/g, '_');
  const relative = path.join('decisions', `handoff-${checkpoint}-${safeId}.json`);
  const receipt = {
    schemaVersion: '3.0', decisionId, type: 'checkpoint-handoff', checkpoint, outcome: 'handoff',
    projectId: projectId(root), runId: run.runId, sessionId, reason, decidedAt: now(),
    effects: ['preserve-user-input-and-deliverables', 'keep-all-unmet-gates-closed', 'deny-implementation-and-release'], artifactHashes
  };
  write(path.join(run.runDir, relative), receipt);
  state.lifecycle = 'handed-off';
  state.handoff = { checkpoint, decisionId, reason, receipt: relative, at: receipt.decidedAt, resumePhase: state.phase };
  state.locks.implementationAllowed = false;
  state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  const releasedLease = releaseLeaseForRun(root, run, sessionId, 'checkpoint-skipped');
  appendEvent(run.runDir, { type: 'checkpoint-handed-off-by-user', sessionId, checkpoint, decisionId, reason, receipt: relative, releasedLease });
  return { receipt: relative, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function resumeHandoff(root, run, sessionId, reason) {
  const state = stateOf(run.runDir);
  if (state.lifecycle !== 'handed-off' || !state.handoff?.resumePhase) fail('run is not in a resumable checkpoint handoff');
  const handoff = state.handoff;
  state.lifecycle = 'active'; state.phase = handoff.resumePhase;
  state.handoff = { ...handoff, resumedAt: now(), resumeReason: reason || 'user-resumed-checkpoint' };
  state.revision = Number(state.revision || 0) + 1; state.updatedAt = now(); write(path.join(run.runDir, 'state.json'), state);
  appendEvent(run.runDir, { type: 'checkpoint-handoff-resumed', sessionId, checkpoint: handoff.checkpoint, decisionId: handoff.decisionId, reason: state.handoff.resumeReason });
  return routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId);
}

function finishRevisionArchives(runDir, transactionId) {
  const root = fs.realpathSync(runDir), events = revisionInvalidationEvents(runDir, transactionId);
  for (const started of events.filter(event => event.type.endsWith('invalidation-started'))) {
    const archive = typeof started.archive === 'string' && !path.isAbsolute(started.archive) ? path.resolve(root, started.archive) : null;
    if (!archive || path.dirname(archive) !== path.join(root, 'invalidated') || !Array.isArray(started.artifacts)) fail('revision archive plan is invalid');
    const doneType = started.type === 'visual-intermediates-invalidation-started' ? 'visual-intermediates-invalidated' : 'role-advisories-invalidated';
    const already = new Set(events.filter(event => event.type === doneType && event.archive === started.archive).flatMap(event => event.artifacts || []));
    const recovered = [];
    for (const reference of started.artifacts) {
      if (typeof reference !== 'string' || path.isAbsolute(reference)) fail('revision archive reference is invalid');
      const source = path.resolve(root, reference), target = path.resolve(archive, reference);
      if (!source.startsWith(`${root}${path.sep}`) || !target.startsWith(`${archive}${path.sep}`)) fail('revision archive reference escapes the Run');
      if (already.has(reference)) continue;
      const sourceExists = fs.existsSync(source), targetExists = fs.existsSync(target);
      if (sourceExists && targetExists) fail(`revision archive has conflicting source and target: ${reference}`);
      if (targetExists) {
        if (!fs.realpathSync(target).startsWith(`${root}${path.sep}`)) fail(`revision archive is outside the Run: ${reference}`);
        recovered.push(reference);
      } else if (!sourceExists) {
        // A later replay may already have moved this planned item into its
        // own archive before another interruption.
        const alternatives = events.filter(event => event.type.endsWith('invalidation-started') && event.archive !== started.archive && Array.isArray(event.artifacts) && event.artifacts.includes(reference)).filter(event => {
          if (typeof event.archive !== 'string' || path.isAbsolute(event.archive)) return false;
          const otherArchive = path.resolve(root, event.archive), other = path.resolve(otherArchive, reference);
          return path.dirname(otherArchive) === path.join(root, 'invalidated') && other.startsWith(`${otherArchive}${path.sep}`) && fs.existsSync(other) && fs.realpathSync(other).startsWith(`${root}${path.sep}`);
        });
        if (alternatives.length !== 1) fail(`revision archive source and target are missing or ambiguous: ${reference}`);
      }
    }
    if (recovered.length) appendEvent(runDir, { type: doneType, transactionId, reason: started.reason, archive: started.archive, artifacts: recovered, recovered: true });
  }
}

const runtimeRebaselineArtifacts = ['projectInventory', 'codeReference', 'pageSkeleton', 'unresolvedImportInspection', 'existingBaseline', 'functionalFreeze', 'changeScope', 'experienceStrategy', 'experienceQualityEvidence', 'gate1Presentation', 'gate1PresentationManifest'];
function runtimeRebaselineTargets(runDir, state, verify) {
  const root = fs.realpathSync(runDir), targets = [];
  for (const name of runtimeRebaselineArtifacts) {
    const reference = state.artifacts?.[name];
    if (!reference) { if (verify && ['projectInventory', 'codeReference', 'pageSkeleton', 'existingBaseline'].includes(name)) throw new Error(`runtime rebaseline is missing ${name}`); continue; }
    if (typeof reference !== 'string' || path.isAbsolute(reference)) throw new Error(`invalid runtime rebaseline reference: ${name}`);
    const file = path.resolve(root, reference);
    if (!file.startsWith(`${root}${path.sep}`)) throw new Error(`runtime rebaseline reference escapes the Run: ${name}`);
    if (verify && (!fs.lstatSync(file).isFile() || !fs.realpathSync(file).startsWith(`${root}${path.sep}`))) throw new Error(`runtime rebaseline evidence is unavailable: ${name}`);
    targets.push(reference);
  }
  if (verify) {
    const baseline = read(artifactFile(runDir, state.artifacts.existingBaseline)), reference = baseline.displayEvidence?.path;
    const file = artifactFile(runDir, reference);
    if (reference !== 'evidence/existing-browser-capture.json' || !file || sha256File(file) !== baseline.displayEvidence.hash || !fs.lstatSync(file).isFile()) throw new Error('runtime rebaseline original browser evidence is unavailable');
    targets.push(reference);
  } else targets.push('evidence/existing-browser-capture.json');
  return [...new Set(targets)];
}
function recordPromptRevision(root, run, sessionId, checkpoint, impact, reason, replay = null, internalRuntimeRebaseline = false) {
  const state = stateOf(run.runDir);
  const allowed = ['gate1', 'visual-plan', 'visual', 'stitch', 'implementation', 'runtime-drift'];
  if (!allowed.includes(checkpoint) || !['visible', 'implementation-only', 'non-baseline'].includes(impact) || !reason) fail('revision requires gate1|visual-plan|visual|stitch|implementation, visible|implementation-only|non-baseline, and a reason');
  if (checkpoint === 'runtime-drift' && ((!replay && !internalRuntimeRebaseline) || impact !== 'visible' || state.track !== 'existing')) fail('runtime rebaseline requires an authorized internal transition');
  if (!replay && ['visual-plan', 'visual'].includes(checkpoint) && state.gates?.gate1?.status !== 'passed' && !(usesCombinedPlan(state) && checkpointReady(state, run.runDir, 'gate1'))) fail('visual prompt revision requires a current product plan');
  if (!replay && checkpoint === 'stitch' && !state.locks?.effectApproved) fail('Stitch prompt revision requires confirmed effect image');
  if (!replay && checkpoint === 'implementation' && !state.locks?.stitchCurrent && !state.locks?.stitchSkipped) fail('implementation prompt revision requires sealed or explicitly skipped Stitch');
  const transactionId = replay?.transactionId || crypto.randomUUID(), initialStateHash = sha256Text(JSON.stringify(state));
  if (replay && (replay.baseStateHash !== initialStateHash || replay.stateRevision !== Number(state.revision || 0))) fail('revision base state changed before replay');
  if (!replay) beginRevisionTransaction(run.runDir, { protocol: 2, type: 'prompt-revision-transaction-started', transactionId, at: now(), sessionId, checkpoint, impact, reason, fenceAgentClaims: checkpoint === 'runtime-drift', stateRevision: Number(state.revision || 0), baseStateHash: initialStateHash, ownerPid: process.pid, ownerHost: os.hostname() });
  const gate2Open = state.gates?.gate2?.status === 'passed' && state.locks?.implementationAllowed === true;
  const approvalsBefore = { gate1: state.gates?.gate1?.status === 'passed', 'visual-plan': state.locks?.visualPlanApproved === true, stitch: state.locks?.stitchApproved === true, implementation: state.locks?.implementationApproved === true };
  let revisionOutcome = { kind: 'current-checkpoint-revision', checkpoint, impact, reopenedApprovedCheckpoints: [], message: '调整只影响当前未确认工件；将自动重建后回到同一确认点。' };
  if (impact === 'non-baseline') {
    appendEvent(run.runDir, { type: 'prompt-revision-no-baseline-change', sessionId, checkpoint, reason, preserved: ['approvals', 'gate2', 'implementation-authority'] });
    revisionOutcome = { kind: 'non-baseline-clarification', checkpoint, impact, reopenedApprovedCheckpoints: [], message: '该补充未改变已冻结字段；已记录，不解锁任何已确认方案。' };
  } else if (checkpoint === 'runtime-drift') {
    const targets = runtimeRebaselineTargets(run.runDir, state, !replay);
    const jobs = agentRuntimeStatus(run.runDir).jobs;
    if (jobs.some(job => job.status === 'running')) fail('runtime rebaseline must wait for running Agent jobs');
    for (const stage of ['prebaseline', 'baseline', 'gate1', 'visual', 'implementation', 'verify']) {
      const pending = jobs.filter(job => job.stage === stage && job.status === 'queued').map(job => job.jobId);
      if (pending.length) supersedeQueuedAgentJobs(run.runDir, stage, pending);
    }
    invalidateConfirmationEpochs(state, ['gate1', 'visual-plan', 'demo', 'stitch', 'implementation']);
    const invalidated = invalidateVisualIntermediates(run.runDir, 'runtime-drift-rebaseline', transactionId, targets);
    const invalidatedRoles = invalidateRoleStages(run.runDir, state, ['prebaseline', 'baseline', 'gate1', 'visual', 'implementation', 'verify'], 'runtime-drift-rebaseline', transactionId);
    const cleared = clearArtifactReferences(state, [...runtimeRebaselineArtifacts, ...visualAndImplementationArtifacts]);
    state.gates.gate1 = { status: 'pending', at: now(), evidence: ['runtime-drift-rebaseline'] };
    state.gates.gate2 = { status: 'revoked', at: now(), evidence: ['runtime-drift-rebaseline'] };
    const revoked = revokeDownstreamDeliveryState(state, 'runtime-drift-rebaseline');
    for (const name of ['requirementsApproved', 'visualPlanApproved', 'effectApproved', 'visualApproved', 'stitchApproved', 'stitchSkipped', 'stitchCurrent', 'implementationApproved', 'implementationAllowed']) state.locks[name] = false;
    state.deliveryRoute = null; state.pendingDeliveryRoute = null; state.pendingDeliveryRouteReceipt = null; state.phase = 'E-01 BASELINE';
    appendEvent(run.runDir, { type: 'runtime-drift-rebaseline-started', sessionId, reason, invalidated, invalidatedRoles, cleared, revoked, preserved: ['prior-approval-receipts', 'source-snapshot-objects', 'original-user-intent', 'runtime-observation-and-review'] });
    revisionOutcome = { kind: 'runtime-drift-rebaseline', checkpoint, impact, reopenedApprovedCheckpoints: ['visual-plan'], requiredNextConfirmation: '确认视觉改造方案', message: '运行环境变化无法证明与原确认等价；已保留原确认及证据，将重新采集基线并重建设计方案后请求确认。' };
  } else if (checkpoint === 'gate1') {
    invalidateConfirmationEpochs(state, ['gate1', 'visual-plan', 'demo', 'stitch', 'implementation']);
    const previouslyApproved = state.gates?.gate1?.status === 'passed';
    const invalidated = invalidateVisualIntermediates(run.runDir, 'prompt-revision-gate1', transactionId);
    const invalidatedRoles = invalidateRoleStages(run.runDir, state, ['baseline', 'gate1', 'visual', 'implementation', 'verify'], 'prompt-revision-gate1', transactionId);
    const cleared = clearArtifactReferences(state, [...gate1DerivedArtifacts, ...visualAndImplementationArtifacts]);
    state.gates.gate1 = { status: previouslyApproved ? 'revoked' : 'pending', at: now(), evidence: [`prompt-revision:gate1`, reason] };
    state.gates.gate2 = { status: 'revoked', at: now(), evidence: ['prompt-revision:gate1'] };
    const revoked = revokeDownstreamDeliveryState(state, 'prompt-revision:gate1');
    state.locks.requirementsApproved = false;
    state.locks.visualPlanApproved = false;
    state.locks.effectApproved = false;
    state.locks.visualApproved = false;
    state.locks.stitchApproved = false;
    state.locks.stitchSkipped = false;
    state.locks.stitchCurrent = false;
    state.locks.implementationApproved = false;
    state.locks.implementationAllowed = false;
    state.deliveryRoute = null;
    state.phase = state.track === 'greenfield' ? 'G-01 PRODUCT' : 'E-05 IMPACT';
    appendEvent(run.runDir, { type: 'gate1-reopened-for-material-revision', sessionId, reason, previouslyApproved, preserved: state.track === 'existing' ? ['projectInventory', 'existingBaseline', 'codeReference', 'pageSkeleton'] : [], cleared, invalidated, invalidatedRoles, revoked });
    revisionOutcome = { kind: previouslyApproved ? 'reopened-upstream-checkpoint' : 'current-checkpoint-revision', checkpoint, impact, reopenedApprovedCheckpoints: ['gate1', 'visual-plan', 'stitch', 'implementation'].filter(item => approvalsBefore[item]), requiredNextConfirmation: '确认需求与交付方案', message: previouslyApproved ? '此调整改变了已确认的需求与交付边界；已解锁 Gate 1，并撤销其派生方案。APEX 将自动重建完整需求与交付方案，随后请重新确认“确认需求与交付方案”。' : '调整只影响当前需求与交付方案；将自动重建后回到同一确认点。' };
  } else if (checkpoint === 'visual-plan' || checkpoint === 'visual' || (checkpoint === 'implementation' && impact === 'visible')) {
    invalidateConfirmationEpochs(state, ['visual-plan', 'demo', 'stitch', 'implementation']);
    const invalidated = invalidateVisualIntermediates(run.runDir, `prompt-revision-${checkpoint}`, transactionId); const invalidatedRoles = invalidateRoleStages(run.runDir, state, ['visual', 'implementation', 'verify'], `prompt-revision-${checkpoint}`, transactionId); state.locks.visualPlanApproved = false; state.locks.effectApproved = false; state.locks.visualApproved = false; state.locks.stitchApproved = false; state.locks.stitchSkipped = false; state.locks.stitchCurrent = false; state.locks.implementationApproved = false; state.locks.implementationAllowed = false; state.deliveryRoute = null; state.gates.gate2 = { status: 'revoked', at: now(), evidence: [`prompt-revision:${checkpoint}`] }; const cleared = clearArtifactReferences(state, visualAndImplementationArtifacts); const revoked = revokeDownstreamDeliveryState(state, `prompt-revision:${checkpoint}`); state.phase = state.track === 'greenfield' ? 'G-04 VISUAL_PLAN' : 'E-06 VISUAL_PLAN'; appendEvent(run.runDir, { type: 'visual-reset', reason: `prompt-revision:${checkpoint}`, invalidated, invalidatedRoles, cleared, revoked });
    revisionOutcome = { kind: approvalsBefore['visual-plan'] ? 'reopened-upstream-checkpoint' : 'current-checkpoint-revision', checkpoint, impact, reopenedApprovedCheckpoints: ['visual-plan', 'stitch', 'implementation'].filter(item => approvalsBefore[item]), requiredNextConfirmation: '确认视觉方案', message: approvalsBefore['visual-plan'] ? '此调整改变了已确认的视觉方案；已解锁视觉方案及其派生 Demo、路线、Stitch 和实施冻结。APEX 将自动重建完整视觉方案，随后请重新确认“确认视觉方案”。' : '调整只影响当前未确认的视觉方案；将自动重建后回到“确认视觉方案”。' };
  } else if (checkpoint === 'stitch') {
    invalidateConfirmationEpochs(state, ['stitch', 'implementation']);
    const invalidatedRoles = invalidateRoleStages(run.runDir, state, ['implementation', 'verify'], 'prompt-revision-stitch', transactionId); state.locks.stitchApproved = false; state.locks.stitchSkipped = false; state.locks.stitchCurrent = false; state.locks.implementationApproved = false; state.locks.implementationAllowed = false; state.gates.gate2 = { status: 'revoked', at: now(), evidence: ['prompt-revision:stitch'] }; const revoked = revokeDownstreamDeliveryState(state, 'prompt-revision:stitch'); state.phase = state.track === 'greenfield' ? 'G-06 SYNC_FREEZE' : 'E-08 SYNC_FREEZE'; appendEvent(run.runDir, { type: 'role-advisories-reset-after-stitch-revision', invalidatedRoles, revoked });
    revisionOutcome = { kind: approvalsBefore.stitch ? 'reopened-upstream-checkpoint' : 'current-checkpoint-revision', checkpoint, impact, reopenedApprovedCheckpoints: ['stitch', 'implementation'].filter(item => approvalsBefore[item]), requiredNextConfirmation: '确认 Stitch 内容', message: approvalsBefore.stitch ? '此调整改变了已确认的 Stitch 内容；已解锁 Stitch 与实施冻结。APEX 将自动重建并回到“确认 Stitch 内容”。' : '调整只影响当前未确认的 Stitch 工件；将自动重建后回到“确认 Stitch 内容”。' };
  } else if (checkpoint === 'implementation' && !gate2Open) {
    invalidateConfirmationEpochs(state, ['implementation']);
    const invalidatedRoles = invalidateRoleStages(run.runDir, state, ['implementation', 'verify'], 'prompt-revision-implementation', transactionId); state.locks.implementationApproved = false; state.locks.implementationAllowed = false; state.gates.gate2 = { status: 'revoked', at: now(), evidence: ['prompt-revision:implementation'] }; const revoked = revokeDownstreamDeliveryState(state, 'prompt-revision:implementation'); appendEvent(run.runDir, { type: 'role-advisories-reset-after-implementation-revision', invalidatedRoles, revoked });
    revisionOutcome = { kind: approvalsBefore.implementation ? 'reopened-upstream-checkpoint' : 'current-checkpoint-revision', checkpoint, impact, reopenedApprovedCheckpoints: approvalsBefore.implementation ? ['implementation'] : [], requiredNextConfirmation: '确认实施冻结', message: approvalsBefore.implementation ? '此调整改变了已确认的实施冻结；已解锁实施冻结。APEX 将自动重建并回到“确认实施冻结”。' : '调整只影响当前未确认的实施冻结；将自动重建后回到“确认实施冻结”。' };
  } else if (checkpoint === 'implementation') {
    appendEvent(run.runDir, { type: 'post-gate2-implementation-revision-retained', sessionId, reason, preserved: ['gate2', 'implementation-authority'], gate3: 'must-revalidate' });
    revisionOutcome = { kind: 'post-gate2-implementation-revision', checkpoint, impact, reopenedApprovedCheckpoints: [], message: '该调整未改变冻结视觉、动效、依赖或映射；保留 Gate 2 与实施权限，但交付前必须重新通过 Gate 3。' };
  }
  state.revision = Number(state.revision || 0) + 1; state.updatedAt = now();
  const revision = { at: now(), sessionId, checkpoint, impact, reason, ...(checkpoint === 'runtime-drift' ? { origin: 'runtime-evidence' } : {}), stateRevision: state.revision, transactionId, revisionOutcome };
  commitRunState(run.runDir, state, { reason: 'prompt-revision-state', expectedStateHash: initialStateHash, event: { type: 'prompt-revision-state-committed', transactionId, stateHash: sha256Text(JSON.stringify(state)), revision } });
  if (checkpoint === 'runtime-drift') {
    const reconciliation = reconcileRun(run.runDir);
    const events = invalidationEvents(run.runDir).filter(event => event.transactionId === transactionId);
    const references = archivedMissingReferences(run.runDir, reconciliation.issues, events, state);
    const hashes = Object.fromEntries(reconciliation.issues.filter(issue => references.includes(issue.reference)).map(issue => [issue.reference, issue.expectedSha256]));
    archiveArtifacts(run.runDir, references, 'runtime-rebaseline-verified-archive', { expectedHashes: hashes });
  }
  appendEvent(run.runDir, { type: 'prompt-revised', sessionId, checkpoint, impact, reason });
  appendEvent(run.runDir, { type: 'revision-outcome-recorded', sessionId, ...revisionOutcome });
  finalizeCommittedRevision(run.runDir, transactionId);
  return { revisionOutcome, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) };
}

function releaseLeaseForRun(root, run, sessionId, reason) {
  const lease = fs.existsSync(leaseFile(root)) ? read(leaseFile(root)) : null;
  if (!lease || lease.runId !== run.runId || lease.sessionId !== sessionId) return false;
  fs.rmSync(leaseDirectory(root), { recursive: true, force: true });
  appendEvent(run.runDir, { type: 'mutation-lease-released', sessionId, leaseId: lease.leaseId, reason });
  return true;
}
function mutationQueueFile(root) { return path.join(root, '.apex', 'queues', 'mutation.json'); }
function loadMutationQueue(root) { const file = mutationQueueFile(root); return fs.existsSync(file) ? read(file) : { schemaVersion: '3.0', entries: [] }; }
function saveMutationQueue(root, queue) { write(mutationQueueFile(root), queue); }
function queueMutation(root, run, sessionId) {
  const queue = loadMutationQueue(root); const existing = queue.entries.find(item => item.runId === run.runId && item.sessionId === sessionId);
  if (existing) return { queue, entry: existing, queued: false };
  const entry = { queueId: crypto.randomUUID(), projectId: projectId(root), runId: run.runId, sessionId, requestedAt: now() };
  queue.entries.push(entry); saveMutationQueue(root, queue); appendEvent(run.runDir, { type: 'mutation-queued', sessionId, queueId: entry.queueId, position: queue.entries.length });
  return { queue, entry, queued: true };
}
function claimQueuedMutation(root, run, sessionId, durationMs) {
  const queue = loadMutationQueue(root); const entry = queue.entries[0];
  if (!entry || entry.runId !== run.runId || entry.sessionId !== sessionId) fail('mutation queue head belongs to another run/session');
  const lease = acquireLease(root, run, sessionId, durationMs);
  queue.entries.shift(); saveMutationQueue(root, queue); appendEvent(run.runDir, { type: 'mutation-queue-claimed', sessionId, queueId: entry.queueId, leaseId: lease.leaseId });
  return lease;
}

const [command, ...args] = process.argv.slice(2);
assertCore();
assertBridgeSynchronized();
try {
  if (command === 'intake') {
    const [projectArg, runId, track, scope = 'standard', authorization = 'interactive', sessionId, ...consentWords] = args;
    if (!projectArg || !runId || !['greenfield', 'existing', 'auto'].includes(track) || !sessionId || !consentWords.length) fail('usage: intake <project-root> <run-id> <greenfield|existing|auto> [lite|standard|full] [interactive|autonomous] <session-id> <explicit-user-apex-consent>');
    const userConsent = assertExplicitApexConsent(consentWords.join(' '));
    const root = projectRoot(projectArg); ensureProject(root);
    const trackClassification = track === 'auto' ? classifyTrack(root) : { track, reason: 'explicit track requested by host', visualEntrypoint: null, preserveBackend: false };
    const result = runControllerCommand('init', [root, runId, trackClassification.track, scope, authorization]);
    if (result.status !== 0) fail((result.stderr || result.stdout).trim());
    const dir = runDir(root, runId); ['artifacts', 'approvals', 'evidence', 'locks', 'checkpoints'].forEach(name => fs.mkdirSync(path.join(dir, name), { recursive: true }));
    bindSession(root, sessionId, runId);
    appendEvent(dir, { type: 'run-created', sessionId: sessionId || null, track: trackClassification.track, requestedTrack: track, trackClassification, scope, authorization, userConsent }); json({ status: 'created', trackClassification, ...routerState(root, { runId, runDir: dir }, sessionId) });
  } else if (command === 'restart') {
    const [projectArg, runId, track, scope = 'standard', authorization = 'interactive', sessionId, reason = 'user-rejected-pre-confirmation-plan'] = args;
    if (!projectArg || !runId || !['greenfield', 'existing', 'auto'].includes(track) || !sessionId) fail('usage: restart <project-root> <new-run-id> <greenfield|existing|auto> [lite|standard|full] [interactive|autonomous] <session-id> [reason]');
    const root = projectRoot(projectArg); ensureProject(root);
    const previous = sessionBinding(root, sessionId);
    if (!previous || previous.projectId !== projectId(root)) fail('restart requires a current session binding; use intake for the first run');
    const trackClassification = track === 'auto' ? classifyTrack(root) : { track, reason: 'explicit track requested by host', visualEntrypoint: null, preserveBackend: false };
    const result = runControllerCommand('init', [root, runId, trackClassification.track, scope, authorization]);
    if (result.status !== 0) fail((result.stderr || result.stdout).trim());
    const dir = runDir(root, runId); ['artifacts', 'approvals', 'evidence', 'locks', 'checkpoints'].forEach(name => fs.mkdirSync(path.join(dir, name), { recursive: true }));
    const retainedGate1 = { retained: false, artifacts: [], reason: 'explicit-restart-must-reexecute-from-entry' };
    const retired = clearSessionHistory(root, sessionId, reason);
    bindSession(root, sessionId, runId);
    const retiredCleanup = purgeRetiredRun(root, retired, dir);
    appendEvent(dir, { type: 'run-restarted-from-entry', sessionId, replacedRunId: retired.runId, replacementReason: reason, retainedGate1, retiredCleanup, track: trackClassification.track, requestedTrack: track, trackClassification, scope, authorization });
    json({ status: 'restarted', replacedRunId: retired.runId, retainedGate1, trackClassification, ...routerState(root, { runId, runDir: dir }, sessionId) });
  } else if (command === 'reinvoke') {
    const [projectArg, sessionId, mode, runId, track, scope = 'standard', authorization = 'interactive', reason = 'user-submitted-a-second-request', userConsent] = args;
    if (!projectArg || !sessionId || !['continue', 'new-task'].includes(mode)) fail('usage: reinvoke <project-root> <session-id> <continue|new-task> [new-run-id greenfield|existing lite|standard|full interactive|autonomous reason explicit-user-apex-consent]');
    const root = projectRoot(projectArg); ensureProject(root);
    const previousRunId = assertSessionBinding(root, sessionId);
    if (mode === 'continue') {
      const run = selectRun(root, previousRunId);
      appendEvent(run.runDir, { type: 'session-reinvoked', sessionId, disposition: 'continue', reason });
      json({ status: 'continued', disposition: 'continue', ...routerState(root, run, sessionId) });
    } else {
      if (!runId || !['greenfield', 'existing', 'auto'].includes(track)) fail('new-task reinvocation requires a new run id and track');
      const explicitConsent = assertExplicitApexConsent(userConsent);
      const trackClassification = track === 'auto' ? classifyTrack(root) : { track, reason: 'explicit track requested by host', visualEntrypoint: null, preserveBackend: false };
      const result = runControllerCommand('init', [root, runId, trackClassification.track, scope, authorization]);
      if (result.status !== 0) fail((result.stderr || result.stdout).trim());
      const dir = runDir(root, runId); ['artifacts', 'approvals', 'evidence', 'locks', 'checkpoints'].forEach(name => fs.mkdirSync(path.join(dir, name), { recursive: true }));
      const retired = clearSessionHistory(root, sessionId, reason);
      bindSession(root, sessionId, runId);
      const retiredCleanup = purgeRetiredRun(root, retired, dir);
      appendEvent(dir, { type: 'session-reinvoked', sessionId, disposition: 'new-task', replacedRunId: retired.runId, reason, retiredCleanup, track: trackClassification.track, requestedTrack: track, trackClassification, scope, authorization, userConsent: explicitConsent });
      json({ status: 'created', disposition: 'new-task', replacedRunId: retired.runId, trackClassification, ...routerState(root, { runId, runDir: dir }, sessionId) });
    }
  } else if (command === 'resume-revision') {
    const [projectArg, requestedRunId, sessionId, transactionId, claimId] = args;
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    if (process.env.APEX_ROUTER_ACTION !== 'recover' || !process.env.APEX_ROUTER_PROJECT_ROOT || fs.realpathSync(process.env.APEX_ROUTER_PROJECT_ROOT) !== root || process.env.APEX_ROUTER_RUN_ID !== requestedRunId || process.env.APEX_ROUTER_SESSION_ID !== sessionId || !process.env.APEX_ROUTER_AUTHORIZATION_REF) fail('revision replay requires the current controlled recovery authorization');
    verifyAuthorization(root, run, sessionId, process.env.APEX_ROUTER_AUTHORIZATION_REF, 'recover');
    const transaction = pendingRevisionTransactions(run.runDir).find(item => item.transactionId === transactionId);
    if (!transaction || transaction.protocol !== 2 || transaction.replayClaimId !== claimId || transaction.ownerPid !== process.ppid || transaction.ownerHost !== os.hostname()) fail('revision replay claim is missing or belongs to another recovery process');
    finishRevisionArchives(run.runDir, transactionId);
    json({ status: 'revision-replayed', ...recordPromptRevision(root, run, transaction.sessionId, transaction.checkpoint, transaction.impact, transaction.reason, transaction) });
  } else if (command === 'revise') {
    const [projectArg, requestedRunId, sessionId, checkpoint, impact, reason] = args;
    if (!projectArg || !requestedRunId || !sessionId || !checkpoint || !impact || !reason) fail('usage: revise <project-root> <run-id> <session-id> <gate1|visual-plan|visual|stitch|implementation> <visible|implementation-only|non-baseline> <reason>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'revision-recorded', ...recordPromptRevision(root, run, sessionId, checkpoint, impact, reason) });
  } else if (command === 'cancel') {
    const [projectArg, requestedRunId, sessionId, userInstruction, reason = 'cancelled-by-user'] = args;
    if (!projectArg || !requestedRunId || !sessionId || !userInstruction) fail('usage: cancel <project-root> <run-id> <session-id> <explicit-user-cancel-text> [reason]');
    const cancellationIntent = assertExplicitCurrentRunCancellation(userInstruction);
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId)); const state = stateOf(run.runDir);
    if (state.lifecycle === 'cancelled' && fs.existsSync(path.join(run.runDir, cancellationReceiptName))) { json({ status: 'cancelled', idempotent: true, cancellation: read(path.join(run.runDir, cancellationReceiptName)), ...routerState(root, run, sessionId) }); }
    else if (state.lifecycle === 'cancelled') {
      const releasedLease = releaseLeaseForRun(root, run, sessionId, 'cancelled-run-reclamation');
      appendEvent(run.runDir, { type: 'cancelled-run-reclamation-started', sessionId, reason, releasedLease });
      const cancellation = reclaimCancelledRun(root, run, sessionId, `${cancellationIntent}:${reason}`);
      json({ status: 'cancelled', idempotent: false, recoveredCancellation: true, cancellation, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) });
    }
    else {
      fenceRunCancellation(run.runDir, sessionId, reason);
      const releasedLease = releaseLeaseForRun(root, run, sessionId, 'run-cancelled');
      appendEvent(run.runDir, { type: 'run-cancelled', sessionId, reason, releasedLease });
      const cancellation = reclaimCancelledRun(root, run, sessionId, `${cancellationIntent}:${reason}`);
      json({ status: 'cancelled', idempotent: false, cancellation, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) });
    }
  } else if (command === 'skip') {
    const [projectArg, requestedRunId, sessionId, checkpoint, decisionId, reason, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || !checkpoint || !decisionId || !reason) fail('usage: skip <project-root> <run-id> <session-id> <gate1|visual-plan|stitch|implementation> <decision-id> <reason> [run-relative-artifact ...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'continued-with-confirmation-waiver', ...skipCheckpointAndContinue(root, run, sessionId, checkpoint, decisionId, reason, references) });
  } else if (command === 'skip-stage') {
    const [projectArg, requestedRunId, sessionId, stage, decisionId, reason, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || stage !== 'stitch' || !decisionId || !reason) fail('usage: skip-stage <project-root> <run-id> <session-id> stitch <decision-id> <reason> [run-relative-artifact ...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'continued-with-stitch-stage-skip', ...skipStitchStage(root, run, sessionId, decisionId, reason, references) });
  } else if (command === 'confirm-demo') {
    const [projectArg, requestedRunId, sessionId, confirmationId, utterance] = args;
    if (!projectArg || !requestedRunId || !sessionId || !confirmationId || !utterance) fail('usage: confirm-demo <project-root> <run-id> <session-id> <confirmation-id> <explicit-user-utterance>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'runtime-demo-confirmed', ...confirmRuntimeDemo(root, run, sessionId, confirmationId, utterance) });
  } else if (command === 'select-route') {
    const [projectArg, requestedRunId, sessionId, route, decisionId, reason, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || !route || !decisionId || !reason) fail('usage: select-route <project-root> <run-id> <session-id> <stitch|direct-code> <decision-id> <reason> [run-relative-artifact ...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'delivery-route-selected', ...selectDeliveryRoute(root, run, sessionId, route, decisionId, reason, references) });
  } else if (command === 'register-implementation') {
    const [projectArg, requestedRunId, sessionId, authorizationRef, leaseId, deltaReference] = args;
    if (!projectArg || !requestedRunId || !sessionId || !authorizationRef || !leaseId || !deltaReference) fail('usage: register-implementation <project-root> <run-id> <session-id> <authorization-ref> <lease-id> <page-delta-relative>');
    const root = projectRoot(projectArg), run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'registered', ...registerImplementation(root, run, sessionId, authorizationRef, leaseId, deltaReference) });
  } else if (command === 'register-runtime-demo') {
    const [projectArg, requestedRunId, sessionId, authorizationRef] = args;
    if (!projectArg || !requestedRunId || !sessionId || !authorizationRef) fail('usage: register-runtime-demo <project-root> <run-id> <session-id> <authorization-ref>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'runtime-demo-registered', ...registerRuntimeDemo(root, run, sessionId, authorizationRef) });
  } else if (command === 'present-runtime-demo') {
    const [projectArg, requestedRunId, sessionId, authorizationRef, presentationId, surface, fallbackReason] = args;
    if (!projectArg || !requestedRunId || !sessionId || !authorizationRef || !presentationId) fail('usage: present-runtime-demo <project-root> <run-id> <session-id> <authorization-ref> <presentation-id> [chat-inline|browser-panel] [fallback-reason]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'runtime-demo-presented', ...presentRuntimeDemo(root, run, sessionId, authorizationRef, presentationId, surface, fallbackReason) });
  } else if (command === 'register-gate1-presentation') {
    const [projectArg, requestedRunId, sessionId, authorizationRef] = args;
    if (!projectArg || !requestedRunId || !sessionId || !authorizationRef) fail('usage: register-gate1-presentation <project-root> <run-id> <session-id> <authorization-ref>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'gate1-presentation-registered', ...registerGate1Presentation(root, run, sessionId, authorizationRef) });
  } else if (command === 'handoff') {
    const [projectArg, requestedRunId, sessionId, checkpoint, decisionId, reason, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || !checkpoint || !decisionId || !reason) fail('usage: handoff <project-root> <run-id> <session-id> <gate1|visual-plan|stitch|implementation> <decision-id> <reason> [run-relative-artifact ...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'handed-off', ...recordHandoffDecision(root, run, sessionId, checkpoint, decisionId, reason, references) });
  } else if (command === 'resume-handoff') {
    const [projectArg, requestedRunId, sessionId, reason = 'user-resumed-checkpoint'] = args;
    if (!projectArg || !requestedRunId || !sessionId) fail('usage: resume-handoff <project-root> <run-id> <session-id> [reason]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'resumed', ...resumeHandoff(root, run, sessionId, reason) });
  } else if (command === 'queue-mutation') {
    const [projectArg, requestedRunId, sessionId] = args;
    if (!projectArg || !requestedRunId || !sessionId) fail('usage: queue-mutation <project-root> <run-id> <session-id>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    if (!allowedActions(run.state, run.runDir).includes('implement')) fail(`mutation queue is not allowed in phase ${run.state.phase}`);
    const result = queueMutation(root, run, sessionId); json({ status: 'queued', idempotent: !result.queued, queueId: result.entry.queueId, position: result.queue.entries.findIndex(item => item.queueId === result.entry.queueId) + 1, ...routerState(root, run, sessionId) });
  } else if (command === 'claim-mutation') {
    const [projectArg, requestedRunId, sessionId, minutes = '15'] = args;
    if (!projectArg || !requestedRunId || !sessionId) fail('usage: claim-mutation <project-root> <run-id> <session-id> [minutes]');
    const durationMs = Number(minutes) * 60 * 1000; if (!Number.isFinite(durationMs) || durationMs < 60 * 1000 || durationMs > 60 * 60 * 1000) fail('lease duration must be between 1 and 60 minutes');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'leased', lease: claimQueuedMutation(root, run, sessionId, durationMs), ...routerState(root, run, sessionId) });
  } else if (command === 'review') {
    const [projectArg, requestedRunId, sessionId, gate, disposition, reviewId, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || !['gate1', 'visual'].includes(gate) || !['edited', 'rejected'].includes(disposition) || !reviewId) fail('usage: review <project-root> <run-id> <session-id> <gate1|visual> <edited|rejected> <review-id> [run-relative-artifact ...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId)); const rootDir = path.resolve(run.runDir);
    const artifacts = references.map(reference => { const target = path.resolve(run.runDir, reference); if (!target.startsWith(`${rootDir}${path.sep}`) || !fs.existsSync(target)) fail(`review artifact is missing or outside the run: ${reference}`); return { path: path.relative(run.runDir, target), sha256: hashFile(target) }; });
    const safeId = reviewId.replace(/[^A-Za-z0-9._-]/g, '_'); const relative = path.join('reviews', `${gate}-${safeId}.json`);
    const receipt = { schemaVersion: '3.0', reviewId, projectId: projectId(root), runId: run.runId, sessionId, gate, disposition, reviewedAt: now(), artifactHashes: artifacts };
    write(path.join(run.runDir, relative), receipt); appendEvent(run.runDir, { type: 'approval-reviewed', sessionId, gate, disposition, reviewId, artifactCount: artifacts.length });
    json({ status: 'reviewed', receipt: relative, ...routerState(root, run, sessionId) });
  } else if (command === 'refresh-session') {
    // Deliberately read-only entrypoint for host lifecycle hooks.  It makes a
    // previously bound session observe the current Core/Bridge without
    // emitting a misleading run-inspected event or advancing any Gate.
    const [projectArg, sessionId] = args; if (!projectArg || !sessionId) fail('usage: refresh-session <project-root> <session-id>');
    const root = projectRoot(projectArg); ensureProject(root);
    const run = selectRun(root, assertSessionBinding(root, sessionId));
    json({ status: 'session-refreshed', ...routerState(root, run, sessionId) });
  } else if (command === 'resume' || command === 'status') {
    const [projectArg, requestedRunId, sessionId] = args; if (!projectArg || !sessionId) fail(`usage: ${command} <project-root> [run-id] <session-id>`);
    const root = projectRoot(projectArg); ensureProject(root); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    const registrationRecovery = recoverRecordedRegistration(root, run, sessionId);
    const recovery = recoverRecordedApproval(root, run, sessionId);
    appendEvent(run.runDir, { type: command === 'resume' ? 'run-resumed' : 'run-inspected', sessionId: sessionId || null, registrationRecovery: registrationRecovery || undefined, approvalRecovery: recovery || undefined }); json({ status: 'ready', registrationRecovery: registrationRecovery || undefined, approvalRecovery: recovery || undefined, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) });
  } else if (command === 'lease') {
    const [projectArg, requestedRunId, sessionId, minutes = '15'] = args; if (!projectArg || !requestedRunId || !sessionId) fail('usage: lease <project-root> <run-id> <session-id> [minutes]');
    const durationMs = Number(minutes) * 60 * 1000; if (!Number.isFinite(durationMs) || durationMs < 60 * 1000 || durationMs > 60 * 60 * 1000) fail('lease duration must be between 1 and 60 minutes');
    const root = projectRoot(projectArg); json({ status: 'leased', lease: acquireLease(root, selectRun(root, assertSessionBinding(root, sessionId, requestedRunId)), sessionId, durationMs || DEFAULT_LEASE_MS) });
  } else if (command === 'authorize') {
    const [projectArg, requestedRunId, sessionId, action, leaseId] = args; if (!projectArg || !requestedRunId || !sessionId || !action) fail('usage: authorize <project-root> <run-id> <session-id> <action> [lease-id]');
    const root = projectRoot(projectArg); authorize(root, selectRun(root, assertSessionBinding(root, sessionId, requestedRunId)), sessionId, action, leaseId);
  } else if (command === 'approve') {
    const [projectArg, requestedRunId, sessionId, gate, approvalId, ...references] = args;
    if (!projectArg || !requestedRunId || !sessionId || !gate || !approvalId || !references.length) fail('usage: approve <project-root> <run-id> <session-id> <gate1|visual-plan|visual|stitch|implementation> <approval-id> <run-relative-artifact> [...]');
    const root = projectRoot(projectArg); json({ status: 'approved', ...approvalReceipt(root, selectRun(root, assertSessionBinding(root, sessionId, requestedRunId)), sessionId, gate, approvalId, references) });
  } else if (command === 'verify-authorization') {
    const [projectArg, requestedRunId, sessionId, reference, action] = args;
    if (!projectArg || !requestedRunId || !sessionId || !reference || !action) fail('usage: verify-authorization <project-root> <run-id> <session-id> <authorization-ref> <action>');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    json({ status: 'verified', authorizationToken: verifyAuthorization(root, run, sessionId, reference, action), ...routerState(root, run, sessionId) });
  } else if (command === 'transition') {
    const [projectArg, requestedRunId, sessionId, authorizationRef, transition, ...transitionArgs] = args;
    if (!projectArg || !requestedRunId || !sessionId || !authorizationRef || !transition) fail('usage: transition <project-root> <run-id> <session-id> <authorization-ref> <open-gate2|pass-proof|open-gate3|revoke-stitch|repair-visual-source-identity|checkpoint> [args...]');
    const root = projectRoot(projectArg); const run = selectRun(root, assertSessionBinding(root, sessionId, requestedRunId));
    const state = stateOf(run.runDir);
    if (transition === 'rebaseline-existing-runtime') {
      if (transitionArgs.length) fail('runtime rebaseline does not accept caller-supplied evidence');
      const result = withBaselineApprovalLock(run.runDir, () => {
        verifyAuthorization(root, run, sessionId, authorizationRef, 'collect_existing_baseline');
        const current = stateOf(run.runDir), step = automaticWorkStep(current, run.runDir, 'collect_existing_baseline');
        const operations = inspectRunningOperations(run.runDir, process.env.APEX_ROUTER_OPERATION_RECEIPT || '');
        if (operations.deferred.length || operations.interrupted.length) fail('baseline rebaseline must wait for existing controlled operations or recover interrupted ones');
        if (step?.id !== 'rebaseline-existing-source' && (step?.id !== 'rebaseline-existing-runtime' || step.runtimeReview?.status !== 'done' || !step.runtimeObservation?.binding)) fail('runtime rebaseline requires the current completed review and intact approval');
        const approval = intactVisualPlanDecision(root, run, current);
        if (!approval) fail('runtime rebaseline requires the intact visual approval');
        const reason = step.id === 'rebaseline-existing-source' ? `已确认的项目源码或依赖范围发生变化；保留原确认并重建当前基线。原确认：${approval}；变化：${step.sourceDriftReason}` : `运行入口变化，原响应或行为无法证明等价；保留原确认并重建当前基线。原确认：${approval}；补采：${step.runtimeObservation.binding}；工程核对：${step.runtimeReview.review}`;
        return recordPromptRevision(root, run, sessionId, 'runtime-drift', 'visible', reason, null, true);
      });
      appendEvent(run.runDir, { type: 'state-transition', sessionId, transition });
      json({ status: 'transitioned', transition, ...result });
    } else {
    const commandByTransition = { 'open-gate2': 'open-gate2', 'pass-proof': 'pass-proof', 'open-gate3': 'open-gate3', 'revoke-stitch': 'revoke-stitch', 'repair-visual-source-identity': 'repair-visual-source-identity', checkpoint: 'checkpoint' };
    const controllerCommand = commandByTransition[transition];
    if (!controllerCommand) fail(`unsupported transition: ${transition}`);
    const requiredAction = { 'open-gate2': 'open_gate2', 'pass-proof': 'pass_proof', 'open-gate3': 'open_gate3', 'revoke-stitch': 'revoke_visual', 'repair-visual-source-identity': 'repair_visual_source_identity', checkpoint: 'inspect_run' }[transition];
    if (!allowedActions(state, run.runDir).includes(requiredAction)) fail(`transition ${transition} is not allowed in phase ${state.phase}`);
    const token = read(authorizationFile(run, authorizationRef));
    const permittedActions = transition === 'revoke-stitch' ? ['revoke_visual', 'sync_stitch'] : [requiredAction];
    if (!permittedActions.includes(token.action)) fail(`authorization action ${token.action} cannot perform transition ${transition}`);
    verifyAuthorization(root, run, sessionId, authorizationRef, token.action);
    const result = runControllerCommand(controllerCommand, [run.runDir, ...transitionArgs]);
    if (result.status !== 0) fail((result.stderr || result.stdout).trim());
    appendEvent(run.runDir, { type: 'state-transition', sessionId, transition });
    json({ status: 'transitioned', transition, ...routerState(root, { ...run, state: stateOf(run.runDir) }, sessionId) });
    }
  } else fail('commands: intake | restart | reinvoke | revise | cancel | skip | skip-stage | register-gate1-presentation | register-runtime-demo | register-implementation | present-runtime-demo | confirm-demo | select-route | handoff | resume-handoff | queue-mutation | claim-mutation | review | resume | status | lease | authorize | approve | verify-authorization | transition');
} catch (error) { fail(error.message); }
