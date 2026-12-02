import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentRuntimeStatus } from './run-ledger.mjs';
import { currentImportInspection, unresolvedSnapshot } from './existing-import-inspection.mjs';
import { controlledOutput } from './verification-policy.mjs';
import { prebaselineIndependentReviewBatchContext, validatePrebaselineIndependentReview } from './prebaseline-independent-review-context.mjs';
import { prebaselineDependencyState } from './prebaseline-build-dependency-state.mjs';

const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
export function assertRecordedCodeReference(runDir, reference) {
  const root = fs.realpathSync(runDir), dir = path.join(root, 'operations');
  if (!fs.existsSync(dir)) return;
  const realDir = fs.realpathSync(dir);
  if (!realDir.startsWith(`${root}${path.sep}`)) throw new Error('operation receipts are outside the Run');
  const recorded = fs.readdirSync(dir).filter(name => name.endsWith('.json')).some(name => {
    try {
      const file = fs.realpathSync(path.join(dir, name));
      if (!file.startsWith(`${realDir}${path.sep}`)) return false;
      const receipt = JSON.parse(fs.readFileSync(file, 'utf8'));
      return receipt.status === 'succeeded' && receipt.action === 'collect_existing_baseline' && receipt.script === 'existing-code-reference.mjs' && typeof receipt.outputFileHashes?.[reference] === 'string';
    } catch { return false; }
  });
  if (recorded && !controlledOutput(root, reference, ['existing-code-reference.mjs'], [], ['collect_existing_baseline']) && !controlledOutput(root, reference, ['apex-recover.mjs'], [], ['recover'])) throw new Error('recorded code reference changed after capture');
}
function artifact(root, ref) {
  if (typeof ref !== 'string' || !ref || path.isAbsolute(ref)) throw new Error('reviewed import evidence path is invalid');
  const file = fs.realpathSync(path.resolve(root, ref));
  const stat = fs.statSync(file);
  if (!file.startsWith(`${root}${path.sep}`) || !stat.isFile() || stat.size > 16 * 1024 * 1024) throw new Error('reviewed import evidence is outside the Run or too large');
  const bytes = fs.readFileSync(file);
  return { bytes, sha256: hash(bytes), value: JSON.parse(bytes.toString('utf8')) };
}

// Only the current Router-authorized evidence can be frozen; the exception is
// scoped to the reviewed occurrences, not a claim of complete runtime coverage.
export function collectReviewedImportExceptions(runDir, projectRoot, inputs) {
  const root = fs.realpathSync(runDir), project = fs.realpathSync(projectRoot), evidence = inputs?.evidence;
  const inspection = evidence && currentImportInspection(root, project, evidence.inspection);
  if (inspection?.status !== 'current-unverified' || !inspection.unresolvedCount) throw new Error('reviewed import inspection is stale');
  const inspected = artifact(root, evidence.inspection);
  if (inspected.sha256 !== evidence.inspectionSha256) throw new Error('reviewed import inspection hash changed');
  const bindings = new Map();
  function bind(ref, expected) {
    const item = artifact(root, ref);
    if (expected && item.sha256 !== expected) throw new Error('reviewed import evidence changed');
    if (bindings.has(ref) && bindings.get(ref) !== item.sha256) throw new Error('reviewed import evidence has inconsistent hashes');
    bindings.set(ref, item.sha256);
    return item.value;
  }
  bind(evidence.inspection, evidence.inspectionSha256);
  const jobs = agentRuntimeStatus(root).jobs, token = inputs.sha256.slice(7, 27);
  const registryHash = hash(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../registry/agency-role-registry.json')));
  let supported = 0;
  for (let index = 1; index <= evidence.roleCount; index++) {
    const context = prebaselineIndependentReviewBatchContext(root, project, inputs, index);
    const selectionRef = `advisories/prebaseline-independent/${token}/${index}.json`, selection = bind(selectionRef);
    const job = jobs.find(item => item.jobId === selection.jobId);
    if (!controlledOutput(root, selectionRef, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline']) || selection.stage !== 'prebaseline-independent' || selection.batchIndex !== index || selection.inputsSha256 !== inputs.sha256 || selection.contextHash !== hash(JSON.stringify(context)) || selection.registrySha256 !== registryHash || !job || job.status !== 'succeeded' || job.stage !== selection.stage || job.agentId !== selection.agentId || job.payload?.registrySha256 !== registryHash || job.payload?.reviewPolicy !== 'independent-judgment-no-baseline-exception' || JSON.stringify(selection.inputBindings) !== JSON.stringify(context.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(context)) throw new Error('reviewed import selection or job is invalid');
    for (const item of context.inputBindings) bind(item.path, item.sha256);
    if (!/^sha256:[a-f0-9]{64}$/.test(job.result?.sha256 || '')) throw new Error('reviewed import result hash is missing');
    const ref = `advisories/prebaseline-independent/${selection.agentId}.json`, advisory = bind(ref, job.result.sha256);
    if (job.result?.advisory !== ref || !controlledOutput(root, ref, ['prebaseline-independent-review.mjs'], [], ['collect_existing_baseline'])) throw new Error('reviewed import result is uncontrolled');
    const verdict = validatePrebaselineIndependentReview(root, project, inputs, index, advisory.review, context);
    if (advisory.roleId !== selection.agentId || advisory.stage !== selection.stage || advisory.status !== verdict.status || advisory.inputsSha256 !== verdict.inputsSha256 || advisory.supportedSites !== verdict.supportedSites || advisory.unresolvedSites !== 0 || verdict.unresolvedSites !== 0 || advisory.permitsBaseline !== false || JSON.stringify(advisory.inputBindings) !== JSON.stringify(context.inputBindings)) throw new Error('reviewed import decision is incomplete');
    supported += verdict.supportedSites;
  }
  if (!supported) throw new Error('reviewed import decision contains no supported sites');
  const build = artifact(root, evidence.build.reference).value, dependencyState = prebaselineDependencyState(project);
  if (!dependencyState || JSON.stringify(build.dependencyState) !== JSON.stringify(dependencyState)) throw new Error('reviewed import build dependency state changed');
  return { schemaVersion: '1.0', inspection: evidence.inspection, inputsSha256: inputs.sha256, supportedSites: supported, imports: inspected.value.unresolvedImports, evidence: [...bindings].map(([reference, sha256]) => ({ reference, sha256 })), dependencyState, limitations: inputs.limitations };
}

// Subsequent checks retain evidence identity and invalidate newly appearing
// candidates; approved implementation targets use their frozen source copies.
export function validateReviewedImportExceptions(runDir, projectRoot, reference, allowedChanges = new Set(), { implementationAllowed = false } = {}) {
  const exception = reference.reviewedImportExceptions;
  if (!exception) return;
  const root = fs.realpathSync(runDir), project = fs.realpathSync(projectRoot);
  if (exception.schemaVersion !== '1.0' || !Array.isArray(exception.imports) || !exception.imports.length || !Array.isArray(exception.evidence) || !exception.evidence.length || !(allowedChanges instanceof Set)) throw new Error('reviewed import exception is invalid');
  if (!exception.dependencyState) throw new Error('reviewed import build dependency state is missing');
  if (!implementationAllowed && JSON.stringify(prebaselineDependencyState(project)) !== JSON.stringify(exception.dependencyState)) throw new Error('reviewed import build dependency state changed');
  const seen = new Set();
  for (const item of exception.evidence) {
    if (seen.has(item.reference) || artifact(root, item.reference).sha256 !== item.sha256) throw new Error('reviewed import evidence changed');
    seen.add(item.reference);
  }
  const inspection = artifact(root, exception.inspection);
  if (!seen.has(exception.inspection) || JSON.stringify(inspection.value.unresolvedImports) !== JSON.stringify(exception.imports)) throw new Error('reviewed import inspection does not match the exception');
  const requests = exception.imports.map(item => ({ source: item.source, reference: item.reference, candidates: item.candidates.map(candidate => candidate.path) }));
  const current = unresolvedSnapshot(project, requests);
  for (let index = 0; index < exception.imports.length; index++) {
    const before = exception.imports[index], after = current[index];
    if (!allowedChanges.has(before.source) && before.sourceState !== after.sourceState) throw new Error('reviewed import source changed');
    if (before.candidates.some((candidate, i) => !allowedChanges.has(candidate.path) && candidate.state !== after.candidates[i].state)) throw new Error('reviewed import candidate changed');
  }
  for (const item of exception.imports.filter(item => allowedChanges.has(item.source))) {
    const frozen = reference.files.find(file => file.path === item.source);
    const copy = frozen && fs.realpathSync(path.resolve(root, frozen.copyPath));
    if (!frozen || !copy.startsWith(`${root}${path.sep}`) || frozen.sha256 !== `sha256:${String(item.sourceState).replace(/^file:/, '')}` || hash(fs.readFileSync(copy)) !== frozen.sha256) throw new Error('reviewed import original source is unavailable');
  }
}

export function assertReviewedImportBuildEvidence(projectRoot, reference, plan, verification) {
  if (!reference.reviewedImportExceptions) return;
  const checks = (plan?.categories?.runtime || []).filter(check => check.id === 'package-build' && check.type === 'command' && check.command === 'npm run build');
  const builds = (verification?.runtime || []).filter(item => item.id === 'package-build');
  const binding = verification?.reviewedImportBuild, dependency = prebaselineDependencyState(projectRoot);
  const manifest = fs.readFileSync(path.join(projectRoot, 'package.json'));
  if (checks.length !== 1 || builds.length !== 1 || builds[0].status !== 'passed' || builds[0].exitCode !== 0 || !binding?.before || !binding.after || !dependency || JSON.stringify(binding.before) !== JSON.stringify(binding.after) || JSON.stringify(binding.after) !== JSON.stringify(dependency) || binding.manifestSha256 !== hash(manifest)) throw new Error('reviewed import exceptions require a current successful final build');
}
