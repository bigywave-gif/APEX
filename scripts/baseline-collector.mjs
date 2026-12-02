#!/usr/bin/env node
import { commitRunState, readRunStateForUpdate } from './run-ledger.mjs';
import { canonicalApexRoot } from './apex-paths.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { newlyAvailableResources, resourceCoverage } from './existing-resource-freshness.mjs';
import { declaredRuntimeWatch, declaredRuntimeWatchCurrent, declaredRuntimeSnapshotValid } from './existing-runtime-watch.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const validator = path.join(apexRoot, 'scripts', 'apex-validate.mjs');

function die(message) { console.error(`Baseline capture failed: ${message}`); process.exit(1); }
function read(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { die(`${file}: ${error.message}`); } }
function write(file, value) { fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function assertCanonicalRoot() { if (fs.realpathSync(apexRoot) !== fs.realpathSync(canonicalApexRoot)) die(`APEX must run from canonical root: ${canonicalApexRoot}`); }
function requireProjectFile(projectRoot, reference, label) {
  if (typeof reference !== 'string' || !reference) die(`${label} is missing`);
  const file = path.resolve(projectRoot, reference);
  try {
    const root = fs.realpathSync(projectRoot), realFile = fs.realpathSync(file);
    if (!realFile.startsWith(`${root}${path.sep}`) || !fs.statSync(realFile).isFile()) throw new Error('outside project or not a file');
  } catch { die(`${label} must be an existing file inside the project: ${reference}`); }
}
function hash(content) { return `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`; }
function fingerprint(file) { const stat = fs.statSync(file); return { dev: String(stat.dev), ino: String(stat.ino), size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs }; }
function sameFingerprint(expected, file) { if (!expected || !fs.existsSync(file)) return false; const actual = fingerprint(file); return Object.entries(expected).every(([key, value]) => actual[key] === value); }

const [command, runArg, inputArg, projectArg] = process.argv.slice(2);
assertCanonicalRoot();
if (command !== 'capture' || !runArg || !inputArg) die('usage: capture <run-dir> <baseline-input.json> [project-root]');
const runDir = path.resolve(runArg);
try { requireRouterAction(runDir, 'collect_existing_baseline'); } catch (error) { die(error.message); }
const projectRoot = path.resolve(projectArg || path.join(runDir, '..', '..', '..'));
if (fs.realpathSync(projectRoot) !== fs.realpathSync(process.env.APEX_ROUTER_PROJECT_ROOT || '')) die('baseline must use the Router-authorized project');
const stateFile = path.join(runDir, 'state.json');
const { state, expectedStateHash } = readRunStateForUpdate(runDir);
if (state.track !== 'existing') die('Existing Baseline can only be captured for an existing run');
if (state.locks?.visualPlanApproved) die('approved Existing baseline cannot be overwritten; preserve it and use supplemental evidence');
if (!state.artifacts.codeReference) die('complete code reference is required before Existing Baseline capture');
const codeReferencePath = path.resolve(runDir, state.artifacts.codeReference);
if (!codeReferencePath.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(codeReferencePath)) die('code reference artifact is missing or outside the run');
const codeReference = read(codeReferencePath);
if (codeReference.schemaVersion !== '3.0' || codeReference.complete !== true || !Array.isArray(codeReference.files) || !codeReference.files.length) die('code reference is not a complete source snapshot');
const newResources = newlyAvailableResources(codeReference, projectRoot);
if (newResources.length) die(`project code changed after complete reference capture: previously unavailable resource ${newResources[0]}`);
const integrityIndexFile = path.join(runDir, 'source-integrity-index.json');
const integrity = fs.existsSync(integrityIndexFile) ? read(integrityIndexFile) : { files: [] };
const indexedFiles = new Map((integrity.files || []).map(item => [item.path, item]));
let reusedIntegrityEntries = 0;
for (const item of codeReference.files) {
  const source = path.resolve(projectRoot, item.path || ''); const copy = path.resolve(runDir, item.copyPath || '');
  if (!source.startsWith(`${projectRoot}${path.sep}`) || !copy.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(source) || !fs.existsSync(copy)) die(`complete code reference is missing: ${item.path}`);
  const cached = indexedFiles.get(item.path);
  // Capture may reuse the preceding immutable snapshot when both file-system
  // fingerprints match. Gate 1/2/3 separately perform the authoritative full
  // SHA-256 recomputation before any approval or implementation authority.
  if (cached?.sha256 === item.sha256 && sameFingerprint(cached.sourceFingerprint, source) && sameFingerprint(cached.copyFingerprint, copy)) { reusedIntegrityEntries += 1; continue; }
  if (hash(fs.readFileSync(source)) !== item.sha256 || hash(fs.readFileSync(copy)) !== item.sha256) die(`project code changed after complete reference capture: ${item.path}`);
}
if (!state.artifacts.pageSkeleton) die('page skeleton is required before Existing Baseline capture');
const skeletonPath = path.resolve(runDir, state.artifacts.pageSkeleton);
if (!skeletonPath.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(skeletonPath)) die('page skeleton artifact is missing or outside the run');
const pageSkeleton = read(skeletonPath);
if (pageSkeleton.sourceTreeHash !== codeReference.sourceTreeHash || !pageSkeleton.skeletonHash || !pageSkeleton.nodes?.length) die('page skeleton does not bind the complete scoped code reference');
const displayPath = path.join(runDir, 'evidence', 'existing-browser-capture.json');
if (!fs.existsSync(displayPath)) die('real frontend display evidence is required before Existing Baseline capture');
const display = read(displayPath);
if (display.kind !== 'existing' || display.status !== 'passed' || !Array.isArray(display.evidence) || display.evidence.some(item => item.status !== 'captured' || !item.screenshot || !item.domHtml)) die('real frontend display evidence is incomplete or is not an immutable Existing capture');
const sourceSnapshot = display.sourceSnapshot;
if (!sourceSnapshot || sourceSnapshot.codeReference !== state.artifacts.codeReference || sourceSnapshot.codeReferenceSha256 !== hash(fs.readFileSync(codeReferencePath)) || sourceSnapshot.sourceTreeHash !== codeReference.sourceTreeHash || sourceSnapshot.pageSkeleton !== state.artifacts.pageSkeleton || sourceSnapshot.pageSkeletonSha256 !== hash(fs.readFileSync(skeletonPath)) || sourceSnapshot.pageSkeletonHash !== pageSkeleton.skeletonHash) die('Existing browser display evidence is not bound to the current code reference and page skeleton; recapture it before freezing the baseline');
const runtimeWatch = declaredRuntimeWatchCurrent(projectRoot, codeReference, sourceSnapshot.runtimeWatch);
if (!runtimeWatch.ready) die(`${runtimeWatch.reason}; recapture the Existing browser baseline`);
if (sourceSnapshot.runtimeSourceSnapshotProtocol === '1.0' && !declaredRuntimeSnapshotValid(runDir, sourceSnapshot.runtimeWatch, sourceSnapshot.runtimeSourceSnapshot)) die('declared runtime source snapshot is missing or changed');
const authorizedRuntimeWatch = process.env.APEX_ROUTER_EXISTING_RUNTIME_WATCH_SHA256;
if (authorizedRuntimeWatch !== hash(Buffer.from(JSON.stringify(declaredRuntimeWatch(projectRoot, codeReference))))) die('declared runtime entry changed after action authorization');
const baseline = read(path.resolve(inputArg));
baseline.schemaVersion = '3.0';
baseline.capturedAt = new Date().toISOString();
baseline.codeReference = { path: state.artifacts.codeReference, sourceTreeHash: codeReference.sourceTreeHash, sourceFileCount: codeReference.sourceFileCount, complete: true, pageSkeletonPath: state.artifacts.pageSkeleton, pageSkeletonHash: pageSkeleton.skeletonHash, resourceCoverage: resourceCoverage(codeReference), resourceReviewProtocol: '1.0' };
baseline.displayEvidence = { path: path.relative(runDir, displayPath), hash: hash(fs.readFileSync(displayPath)), capturedRoutes: display.evidence.map(item => item.route) };
for (const screen of baseline.screens || []) {
  requireProjectFile(projectRoot, screen.path, `screen evidence for ${screen.viewport}`);
  const actual = fs.realpathSync(path.resolve(projectRoot, screen.path));
  const captured = display.evidence.find(item => {
    try {
      const file = fs.realpathSync(path.resolve(runDir, item.screenshot));
      return item.viewport === screen.viewport && file.startsWith(`${fs.realpathSync(runDir)}${path.sep}`) && file === actual && item.screenshotSha256 === hash(fs.readFileSync(file));
    } catch { return false; }
  });
  if (!captured) die(`screen evidence must match a current captured screenshot and viewport: ${screen.viewport}`);
}
for (const entry of baseline.codeEntrypoints || []) requireProjectFile(projectRoot, entry, 'code entrypoint');
for (const sample of baseline.apiSamples || []) {
  requireProjectFile(projectRoot, sample.request, `API request sample for ${sample.endpoint}`);
  requireProjectFile(projectRoot, sample.response, `API response sample for ${sample.endpoint}`);
}
if (!baseline.styleBaseline || baseline.styleBaseline.mode !== 'existing-platform' || !Array.isArray(baseline.styleBaseline.sources) || !baseline.styleBaseline.sources.length) die('Existing Baseline must capture a platform style baseline with source files');
for (const source of baseline.styleBaseline.sources) {
  requireProjectFile(projectRoot, source.path, 'style baseline source');
  if (!source.sha256 || hash(fs.readFileSync(path.resolve(projectRoot, source.path))) !== source.sha256) die(`style baseline source hash does not match: ${source.path}`);
}
const output = path.join(runDir, 'existing-baseline.json');
const candidateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-baseline-validation-'));
let validationFailure = '';
try {
  const candidate = path.join(candidateDir, 'existing-baseline.json');
  write(candidate, baseline);
  const result = spawnSync(process.execPath, [validator, 'validate', 'existing-baseline.schema.json', candidate], { encoding: 'utf8' });
  if (result.status !== 0) validationFailure = (result.stderr || result.stdout || result.error?.message || 'validator failed').trim();
} finally { fs.rmSync(candidateDir, { recursive: true, force: true }); }
if (validationFailure) die(validationFailure);
withBaselineApprovalLock(runDir, () => {
const current = readRunStateForUpdate(runDir);
if (current.state.locks?.visualPlanApproved || current.expectedStateHash !== expectedStateHash) die('run state changed before Existing baseline publication');
if (!declaredRuntimeWatchCurrent(projectRoot, codeReference, sourceSnapshot.runtimeWatch).ready || (sourceSnapshot.runtimeSourceSnapshotProtocol === '1.0' && !declaredRuntimeSnapshotValid(runDir, sourceSnapshot.runtimeWatch, sourceSnapshot.runtimeSourceSnapshot)) || authorizedRuntimeWatch !== hash(Buffer.from(JSON.stringify(declaredRuntimeWatch(projectRoot, codeReference))))) die('declared runtime entry or its snapshot changed during baseline capture; recapture before retrying');
write(output, baseline);
state.artifacts.existingBaseline = 'existing-baseline.json';
state.revision = Number(state.revision || 0) + 1;
state.updatedAt = new Date().toISOString();
commitRunState(runDir, state, { reason: 'baseline-collector-state-update', expectedStateHash });
});
console.log(JSON.stringify({ baseline: output, routes: baseline.routes.length, screens: baseline.screens.length, apiSamples: baseline.apiSamples.length, resourceCoverage: baseline.codeReference.resourceCoverage, reusedIntegrityEntries }));
