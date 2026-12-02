import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { controlledOutput, declaredVerificationCommand } from './verification-policy.mjs';
import { prebaselineObservationBinding } from './prebaseline-import-review.mjs';
import { prebaselineDependencyState } from './prebaseline-build-dependency-state.mjs';
import { prebaselineSourceCoverage } from './prebaseline-runtime-probe.mjs';
import { observeLocalListener } from './local-listener-observation.mjs';

const digest = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const verifiedContexts = new WeakMap();

// Recompute the evidence at each selection, claim and recording boundary.
export function prebaselineIndependentReviewBatchContext(runDir, projectRoot, inputs, batchIndex) {
  const root = fs.realpathSync(runDir), project = fs.realpathSync(projectRoot), evidence = inputs?.evidence;
  if (inputs?.status !== 'ready-for-independent-review' || inputs.permitsBaseline !== false || !evidence || inputs.sha256 !== digest(JSON.stringify(evidence))) throw new Error('independent review inputs are invalid');
  const local = (ref, expected, max = 4 * 1024 * 1024) => {
    if (typeof ref !== 'string' || !ref || path.isAbsolute(ref)) throw new Error('independent review reference is invalid');
    const file = fs.realpathSync(path.resolve(root, ref));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile() || fs.statSync(file).size > max) throw new Error('independent review reference is unsafe or too large');
    const bytes = fs.readFileSync(file); if (digest(bytes) !== expected) throw new Error('independent review evidence changed');
    return { file, value: JSON.parse(bytes.toString('utf8')) };
  };
  const { binding, plan } = prebaselineObservationBinding(root, project, evidence.inspection, { includePlan: true });
  if (binding.inspectionSha256 !== evidence.inspectionSha256 || binding.selectionSha256 !== evidence.selectionSha256 || binding.roleOutputsSha256 !== evidence.roleOutputsSha256 || binding.roleCount !== evidence.roleCount || evidence.selection !== 'advisories/prebaseline/selection.json') throw new Error('independent review analyst binding changed');
  const selection = local(evidence.selection, evidence.selectionSha256).value;
  const batch = plan.batches[batchIndex - 1];
  if (!Number.isSafeInteger(batchIndex) || batchIndex < 1 || !batch || plan.batches.length !== evidence.roleCount || selection.selectedRoles?.length !== plan.batches.length) throw new Error('independent review batch is invalid');
  const analystId = selection.selectedRoles[batchIndex - 1];
  if (typeof analystId !== 'string' || !/^[a-z0-9-]+$/.test(analystId)) throw new Error('independent review analyst identity is invalid');
  const analystRef = `advisories/prebaseline/${analystId}.json`, analystFile = fs.realpathSync(path.resolve(root, analystRef));
  if (!analystFile.startsWith(`${root}${path.sep}`) || !fs.statSync(analystFile).isFile() || fs.statSync(analystFile).size > 16 * 1024 * 1024 || !controlledOutput(root, analystRef, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) throw new Error('independent review analyst result is uncontrolled or too large');
  const analystBytes = fs.readFileSync(analystFile), analyst = JSON.parse(analystBytes.toString('utf8'));
  const runtime = local(evidence.runtime.reference, evidence.runtime.sha256).value, build = local(evidence.build.reference, evidence.build.sha256).value;
  if (!controlledOutput(root, evidence.runtime.reference, ['prebaseline-import-runtime.mjs'], [], ['collect_existing_baseline']) || !controlledOutput(root, evidence.build.reference, ['prebaseline-import-build.mjs'], [], ['collect_existing_baseline'])) throw new Error('independent review runtime or build is uncontrolled');
  const state = JSON.parse(fs.readFileSync(path.join(root, 'state.json'), 'utf8'));
  if (state.track !== 'existing' || runtime.schemaVersion !== '1.0' || runtime.type !== 'prebaseline-runtime-observation' || runtime.status !== 'observed' || runtime.runId !== state.runId || build.schemaVersion !== '1.0' || build.type !== 'prebaseline-build-observation' || build.status !== 'observed' || build.runId !== state.runId || JSON.stringify(runtime.binding) !== JSON.stringify(binding) || JSON.stringify(build.binding) !== JSON.stringify(binding) || build.runtime?.reference !== evidence.runtime.reference || build.runtime.sha256 !== evidence.runtime.sha256 || build.buildStatus !== 'passed') throw new Error('independent review observations do not match');
  const expectedRoutes = [...new Set(plan.inspection.scope.routes)].sort(), actualRoutes = (runtime.routes || []).map(item => item.route).sort();
  const coverage = Array.isArray(runtime.sources) ? prebaselineSourceCoverage(runtime.sources) : null;
  const expectedSources = [...new Set(plan.inspection.unresolvedImports.map(item => item.source))].sort(), actualSources = (runtime.sources || []).map(item => item.source).sort();
  const sourceHashes = new Map(plan.inspection.sourceObservations.map(item => [item.path, item.sha256]));
  const origin = new URL(runtime.origin), before = runtime.serviceProcesses?.before || runtime.serviceProcess, after = runtime.serviceProcesses?.after || runtime.serviceProcess;
  const current = origin.protocol === 'http:' && origin.hostname === '127.0.0.1' && origin.port && origin.pathname === '/' && !origin.username && !origin.password && !origin.search && !origin.hash ? observeLocalListener(Number(origin.port), project) : null;
  if (!before || !current || runtime.serviceOwnership !== 'project-cwd-observed' || JSON.stringify(before) !== JSON.stringify(after) || JSON.stringify(before) !== JSON.stringify(current) || JSON.stringify(expectedRoutes) !== JSON.stringify(actualRoutes) || JSON.stringify(expectedSources) !== JSON.stringify(actualSources) || runtime.sources.some(item => item.sha256 !== sourceHashes.get(item.source)) || !coverage || coverage.unobservedSources || coverage.ambiguousSources || runtime.routes.some(item => item.status !== 'observed' || item.pageErrors !== 0 || item.consoleErrors !== 0 || !Array.isArray(item.failedResources) || item.failedResources.length || !Array.isArray(item.blockedRequests) || item.blockedRequests.length)) throw new Error('independent review runtime is incomplete or stale');
  const dependency = prebaselineDependencyState(project);
  if (!build.dependencyState || !dependency || JSON.stringify(build.dependencyState) !== JSON.stringify(dependency)) throw new Error('independent review dependency state is unavailable or changed');
  const manifest = fs.realpathSync(path.join(project, 'package.json'));
  if (!manifest.startsWith(`${project}${path.sep}`) || !fs.statSync(manifest).isFile()) throw new Error('independent review build manifest is outside the project');
  const manifestBytes = fs.readFileSync(manifest), inventory = local(build.build.inventory, build.build.inventorySha256).value;
  if (digest(manifestBytes) !== build.build.manifestSha256 || !controlledOutput(root, build.build.inventory, ['project-intake.mjs'], [], ['collect_existing_baseline']) || !declaredVerificationCommand({ id: 'package-build', command: build.build.command }, inventory, JSON.parse(manifestBytes))) throw new Error('independent review build declaration is stale');
  if (!Array.isArray(analyst.importReviews) || analyst.importReviews.length !== batch.unresolvedImports.length) throw new Error('independent review analyst batch is incomplete');
  const expected = new Map(batch.unresolvedImports.map(item => [JSON.stringify([item.source, item.reference]), item]));
  const references = analyst.importReviews.map(item => {
    const key = JSON.stringify([item.source, item.reference]), currentItem = expected.get(key);
    if (!currentItem || !['optional-candidate', 'shadowed-candidate'].includes(item.decision) || !Array.isArray(item.reviewedSites) || item.reviewedSites.length !== currentItem.occurrences.total) throw new Error('independent review analyst conclusion is incomplete');
    expected.delete(key);
    return { source: item.source, reference: item.reference, analystDecision: item.decision, occurrences: item.reviewedSites.length };
  });
  if (expected.size) throw new Error('independent review reference coverage is incomplete');
  const refs = [
    ['unresolvedImportInspection', evidence.inspection, evidence.inspectionSha256], ['analystSelection', evidence.selection, evidence.selectionSha256], ['analystAdvisory', analystRef, digest(analystBytes)],
    ['runtimeObservation', evidence.runtime.reference, evidence.runtime.sha256], ['buildObservation', evidence.build.reference, evidence.build.sha256], ['projectInventory', build.build.inventory, build.build.inventorySha256]
  ].map(([artifact, ref, sha256]) => ({ artifact, path: ref, sha256 }));
  const context = { schemaVersion: '1.0', inputsSha256: inputs.sha256, batch: { index: batchIndex, count: plan.batches.length }, inputBindings: refs, references, limitations: inputs.limitations, permitsBaseline: false };
  if (Buffer.byteLength(JSON.stringify(context)) > 80 * 1024) throw new Error('independent review batch context exceeds 80 KiB');
  verifiedContexts.set(context, digest(JSON.stringify(context)));
  return context;
}

// A second judgment is traceable, but is never sufficient to authorize the baseline.
export function validatePrebaselineIndependentReview(runDir, projectRoot, inputs, batchIndex, result, preparedContext = null) {
  const context = preparedContext || prebaselineIndependentReviewBatchContext(runDir, projectRoot, inputs, batchIndex);
  if (verifiedContexts.get(context) !== digest(JSON.stringify(context)) || context.inputsSha256 !== inputs?.sha256 || context.batch?.index !== batchIndex || context.permitsBaseline !== false) throw new Error('independent review context does not match current inputs');
  if (!result || result.inputsSha256 !== context.inputsSha256 || result.batchIndex !== batchIndex || !Array.isArray(result.items) || result.items.length !== context.references.length || Buffer.byteLength(JSON.stringify(result)) > 4 * 1024 * 1024) throw new Error('independent review result does not cover the bound batch');
  const root = fs.realpathSync(runDir), analystBinding = context.inputBindings.find(item => item.artifact === 'analystAdvisory');
  const analystFile = fs.realpathSync(path.resolve(root, analystBinding.path)), bytes = fs.readFileSync(analystFile);
  if (!analystFile.startsWith(`${root}${path.sep}`) || digest(bytes) !== analystBinding.sha256) throw new Error('independent review analyst evidence changed');
  const original = JSON.parse(bytes.toString('utf8')).importReviews;
  const expected = new Map(original.map(item => [JSON.stringify([item.source, item.reference]), item]));
  const refs = new Set(context.inputBindings.map(item => item.path));
  const required = ['unresolvedImportInspection', 'analystAdvisory', 'runtimeObservation', 'buildObservation'].map(name => context.inputBindings.find(item => item.artifact === name).path);
  let supported = 0, unresolved = 0;
  for (const item of result.items) {
    const key = JSON.stringify([item?.source, item?.reference]), prior = expected.get(key);
    if (!prior || !Array.isArray(item.sites) || item.sites.length !== prior.reviewedSites.length) throw new Error('independent review references or sites are incomplete');
    expected.delete(key);
    const sites = new Map(prior.reviewedSites.map(site => [site.codeStart, site]));
    for (const site of item.sites) {
      const previous = sites.get(site?.codeStart);
      if (!previous || !['supports-candidate', 'requires-resolution', 'unverified'].includes(site.decision) || typeof site.rationale !== 'string' || site.rationale.trim().length < 24 || site.rationale.length > 4000 || !Array.isArray(site.evidence) || new Set(site.evidence).size !== site.evidence.length || site.evidence.some(ref => !refs.has(ref)) || required.some(ref => !site.evidence.includes(ref))) throw new Error('independent review site requires a unique decision and bound evidence');
      if (site.decision === 'supports-candidate' && site.candidate !== previous.decision) throw new Error('independent review candidate differs from the analyst site');
      sites.delete(site.codeStart);
      if (site.decision === 'supports-candidate') supported++; else unresolved++;
    }
  }
  if (expected.size) throw new Error('independent review references are incomplete');
  return { status: 'professional-judgment-unverified', supportedSites: supported, unresolvedSites: unresolved, permitsBaseline: false, inputsSha256: context.inputsSha256 };
}
