import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { currentImportInspection, literalImportMatches } from './existing-import-inspection.mjs';
import { controlledOutput } from './verification-policy.mjs';
import { agentRuntimeStatus } from './run-ledger.mjs';

const hash = value => `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;
export const PREBASELINE_REVIEWER_ID = 'prebaseline-codebase-onboarding-engineer';
export const PREBASELINE_BATCH_MAX_ITEMS = 50;
export const PREBASELINE_BATCH_MAX_BYTES = 64 * 1024;
export const PREBASELINE_SITE_LIMIT = 20;

// Partition a frozen inspection without changing its ordering or dropping any
// reference. The inspection hash and scope travel with every batch; a later
// execution must still revalidate the source and ledger binding before use.
export function partitionPrebaselineReviewContext(context) {
  if (!context || typeof context.inspection !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(context.inspectionSha256 || '') || !Array.isArray(context.unresolvedImports) || !context.unresolvedImports.length || context.unresolvedImports.length > 10000) throw new Error('prebaseline batch input is invalid');
  const entries = context.unresolvedImports;
  const identities = new Set();
  for (const entry of entries) {
    if (typeof entry?.source !== 'string' || typeof entry?.reference !== 'string') throw new Error('prebaseline batch reference identity is invalid');
    const key = JSON.stringify([entry.source, entry.reference]);
    if (identities.has(key)) throw new Error('prebaseline batch input contains duplicate references');
    identities.add(key);
  }
  const shared = { inspection: context.inspection, inspectionSha256: context.inspectionSha256, scope: context.scope, requirementRevision: context.requirementRevision, siteReviewPolicy: context.siteReviewPolicy };
  const groups = [];
  let group = [];
  // Reserve space for the maximum possible batch index and count, so filling
  // a group never relies on knowing how many later groups will be needed.
  const fits = items => items.length <= PREBASELINE_BATCH_MAX_ITEMS && Buffer.byteLength(JSON.stringify({ ...shared, batch: { index: 10000, count: 10000, totalReferences: entries.length }, unresolvedImports: items })) <= PREBASELINE_BATCH_MAX_BYTES;
  for (const entry of entries) {
    if (fits([...group, entry])) { group.push(entry); continue; }
    if (!group.length || !fits([entry])) throw new Error('a single prebaseline reference exceeds the bounded batch context');
    groups.push(group); group = [entry];
  }
  if (group.length) groups.push(group);
  return groups.map((items, index) => ({ ...shared, batch: { index: index + 1, count: groups.length, totalReferences: entries.length }, unresolvedImports: items }));
}
export function inspectionBoundaryState(runDir) {
  const directory = path.join(runDir, 'inspections');
  try {
    const stat = fs.lstatSync(directory);
    if (stat.isSymbolicLink()) return { kind: 'symlink', target: fs.readlinkSync(directory) };
    if (!stat.isDirectory()) return { kind: 'non-directory' };
    return { kind: 'directory', links: fs.readdirSync(directory, { withFileTypes: true }).filter(item => item.isSymbolicLink()).map(item => [item.name, fs.readlinkSync(path.join(directory, item.name))]).sort((a, b) => a[0].localeCompare(b[0])) };
  } catch (error) { return { kind: error.code === 'ENOENT' ? 'absent' : `unavailable:${error.code || 'unknown'}` }; }
}

// A bounded projection is the Agent's context; the full inspection stays
// hash-bound in the ledger and is revalidated before accepting any advisory.
function prebaselineReviewSource(runDir, projectRoot, reference) {
  const current = currentImportInspection(runDir, projectRoot, reference);
  if (current.status !== 'current-unverified') throw new Error(`prebaseline import inspection is not current: ${current.reason || current.status}`);
  const root = fs.realpathSync(runDir), file = fs.realpathSync(path.resolve(root, reference));
  if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile() || fs.statSync(file).size > 4 * 1024 * 1024) throw new Error('prebaseline inspection is outside the Run or exceeds its size limit');
  const bytes = fs.readFileSync(file), digest = hash(bytes);
  if (path.basename(file) !== `imports-${digest.slice('sha256:'.length)}.json`) throw new Error('prebaseline inspection content identity changed');
  const inspection = JSON.parse(bytes.toString('utf8'));
  if (!inspection.unresolvedImports.length) throw new Error('prebaseline import review is not needed when no unresolved references were detected');
  const project = fs.realpathSync(projectRoot), hashes = new Map(inspection.sourceObservations.map(item => [item.path, item.sha256])), bySource = new Map();
  const unresolvedImports = inspection.unresolvedImports.map(entry => {
    if (!bySource.has(entry.source)) {
      if (typeof entry.source !== 'string' || path.isAbsolute(entry.source)) throw new Error('prebaseline source path is invalid');
      const file = path.resolve(project, entry.source), real = fs.realpathSync(file);
      if (!file.startsWith(`${project}${path.sep}`) || !real.startsWith(`${project}${path.sep}`) || !fs.statSync(real).isFile()) throw new Error('prebaseline source is outside the project');
      const bytes = fs.readFileSync(real);
      if (hash(bytes) !== hashes.get(entry.source)) throw new Error('prebaseline source changed after inspection');
      const grouped = new Map();
      for (const match of literalImportMatches(entry.source, bytes.toString('utf8'))) {
        if (!match.codePosition) continue;
        const sites = grouped.get(match.reference) || [];
        sites.push({ codeStart: match.codeStart, referenceStart: match.referenceStart, referenceEnd: match.referenceEnd }); grouped.set(match.reference, sites);
      }
      for (const sites of grouped.values()) sites.sort((a, b) => a.codeStart - b.codeStart);
      bySource.set(entry.source, grouped);
    }
    const sites = bySource.get(entry.source).get(entry.reference) || [];
    if (!sites.length) throw new Error('prebaseline inspection reference has no current import occurrence');
    return { ...entry, occurrences: { total: sites.length, omitted: Math.max(0, sites.length - PREBASELINE_SITE_LIMIT), sites: sites.slice(0, PREBASELINE_SITE_LIMIT), offsetEncoding: 'utf16-code-units' } };
  });
  const context = { inspection: reference, inspectionSha256: digest, scope: inspection.scope, requirementRevision: inspection.requirementRevision, siteReviewPolicy: '可选或遮蔽候选须在 reviewedSites 逐个提交所有位置（包括省略位置）的 codeStart、decision、rationale、sourceExcerpt；任一位置待修复或未核实，不得整体标为候选。该判断不授权例外。', unresolvedImports };
  return { inspection, context };
}

export function prebaselineReviewBatchPlan(runDir, projectRoot, reference) {
  const { inspection, context } = prebaselineReviewSource(runDir, projectRoot, reference);
  return { inspection, batches: partitionPrebaselineReviewContext(context) };
}

export function prebaselineReviewContext(runDir, projectRoot, reference) {
  const { inspection, context } = prebaselineReviewSource(runDir, projectRoot, reference);
  if (inspection.unresolvedImports.length > PREBASELINE_BATCH_MAX_ITEMS) throw new Error('prebaseline import review exceeds 50 references; bounded batching is required');
  if (Buffer.byteLength(JSON.stringify(context)) > PREBASELINE_BATCH_MAX_BYTES) throw new Error('prebaseline import review context exceeds 64 KiB; bounded batching is required');
  return { inspection, context };
}

function validateReviews(runDir, projectRoot, reference, reviews, prepared = null, batchIndex = null) {
  const { inspection, context } = prepared || prebaselineReviewContext(runDir, projectRoot, reference);
  if (prepared) {
    const root = fs.realpathSync(runDir);
    if (typeof reference !== 'string' || !reference || path.isAbsolute(reference)) throw new Error('prebaseline inspection reference is invalid');
    const file = fs.realpathSync(path.resolve(root, reference));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile() || fs.statSync(file).size > 4 * 1024 * 1024) throw new Error('prebaseline inspection is outside the Run or exceeds its size limit');
    const bytes = fs.readFileSync(file);
    if (prepared.context?.inspection !== reference || prepared.context.inspectionSha256 !== hash(bytes) || JSON.stringify(JSON.parse(bytes.toString('utf8'))) !== JSON.stringify(inspection)) throw new Error('prepared prebaseline inspection no longer matches its source');
  }
  const entries = batchIndex === null ? context.unresolvedImports : partitionPrebaselineReviewContext(context)[batchIndex - 1]?.unresolvedImports;
  if (!entries) throw new Error('prebaseline batch index is invalid');
  if (!Array.isArray(reviews) || reviews.length !== entries.length) throw new Error('the analyst must review each unresolved import exactly once');
  const sourceHashes = new Map(inspection.sourceObservations.map(item => [item.path, item.sha256]));
  const expected = new Set(entries.map(item => JSON.stringify([item.source, item.reference]))), seen = new Set();
  if (expected.size !== entries.length) throw new Error('inspection has duplicate unresolved import identities');
  const project = fs.realpathSync(projectRoot), sourceContents = new Map(), sourceMatches = new Map();
  for (const item of reviews) {
    const key = JSON.stringify([item?.source, item?.reference]);
    if (!expected.has(key) || seen.has(key)) throw new Error('import review has an unknown or duplicate reference');
    seen.add(key);
    if (!['optional-candidate', 'shadowed-candidate', 'requires-resolution', 'unverified'].includes(item.decision) || typeof item.rationale !== 'string' || item.rationale.trim().length < 24 || item.rationale.length > 4000 || typeof item.sourceExcerpt !== 'string' || item.sourceExcerpt.trim().length < 8 || item.sourceExcerpt.length > 2000) throw new Error('import review requires a bounded decision, rationale and source excerpt');
    if (typeof item.source !== 'string' || path.isAbsolute(item.source)) throw new Error('import review source is invalid');
    if (!sourceContents.has(item.source)) {
      const file = path.resolve(project, item.source), real = fs.realpathSync(file);
      if (!file.startsWith(`${project}${path.sep}`) || !real.startsWith(`${project}${path.sep}`) || !fs.statSync(real).isFile()) throw new Error('import review source is outside the project');
      const bytes = fs.readFileSync(real);
      if (hash(bytes) !== sourceHashes.get(item.source)) throw new Error('import review source changed after inspection');
      sourceContents.set(item.source, bytes.toString('utf8'));
      sourceMatches.set(item.source, literalImportMatches(item.source, bytes.toString('utf8')));
    }
    if (!sourceContents.get(item.source).includes(item.sourceExcerpt)) throw new Error('import review excerpt is not present in the inspected source');
    if (!item.sourceExcerpt.includes(item.reference)) throw new Error('import review excerpt must contain the reviewed reference');
    const source = sourceContents.get(item.source);
    if (!sourceMatches.get(item.source).some(match => {
      if (!match.codePosition || match.reference !== item.reference) return false;
      const start = source.lastIndexOf(item.sourceExcerpt, match.referenceStart);
      return start >= 0 && start + item.sourceExcerpt.length >= match.referenceEnd;
    })) throw new Error('import review excerpt must contain an inspected import occurrence');
    if (['optional-candidate', 'shadowed-candidate'].includes(item.decision)) {
      const matches = sourceMatches.get(item.source).filter(match => match.codePosition && match.reference === item.reference);
      if (!Array.isArray(item.reviewedSites) || item.reviewedSites.length !== matches.length) throw new Error('candidate review must cover each import occurrence exactly once');
      const remaining = new Map(matches.map(match => [match.codeStart, match]));
      for (const site of item.reviewedSites) {
        const match = remaining.get(site?.codeStart);
        if (!match || !['optional-candidate', 'shadowed-candidate'].includes(site.decision) || typeof site.rationale !== 'string' || site.rationale.trim().length < 24 || site.rationale.length > 4000 || typeof site.sourceExcerpt !== 'string' || site.sourceExcerpt.trim().length < 8 || site.sourceExcerpt.length > 2000 || !site.sourceExcerpt.includes(item.reference)) throw new Error('candidate site review is missing, duplicated or unverified');
        const start = source.lastIndexOf(site.sourceExcerpt, match.referenceStart);
        if (start < 0 || start + site.sourceExcerpt.length < match.referenceEnd) throw new Error('candidate site excerpt does not cover its import occurrence');
        remaining.delete(site.codeStart);
      }
    }
  }
  const currentInspection = currentImportInspection(runDir, projectRoot, reference);
  if (currentInspection.status !== 'current-unverified') throw new Error(`prebaseline import inspection changed during review validation: ${currentInspection.reason || currentInspection.status}`);
  return { status: 'professional-judgment-unverified', reviewedCount: seen.size, permitsBaseline: false };
}

export function validatePrebaselineImportReviews(runDir, projectRoot, reference, reviews, prepared = null) {
  return validateReviews(runDir, projectRoot, reference, reviews, prepared);
}

// This checks content against the recomputed plan, not job completion. A
// caller must separately prove each result's controlled receipt and lease.
export function validatePrebaselineBatchReviews(runDir, projectRoot, reference, batchIndex, reviews) {
  if (!Number.isSafeInteger(batchIndex) || batchIndex < 1) throw new Error('prebaseline batch index is invalid');
  const prepared = prebaselineReviewSource(runDir, projectRoot, reference);
  return validateReviews(runDir, projectRoot, reference, reviews, prepared, batchIndex);
}

function validatePrebaselineReviewCoveragePrepared(runDir, projectRoot, reference, results, prepared) {
  const batches = partitionPrebaselineReviewContext(prepared.context);
  if (!Array.isArray(results) || results.length !== batches.length) throw new Error('prebaseline review results do not cover every batch');
  const indexes = new Set(), allReviews = [];
  for (const result of results) {
    if (!Number.isSafeInteger(result?.batchIndex) || result.batchIndex < 1 || result.batchIndex > batches.length || indexes.has(result.batchIndex)) throw new Error('prebaseline review results contain an invalid or duplicate batch');
    indexes.add(result.batchIndex);
    const expected = new Set(batches[result.batchIndex - 1].unresolvedImports.map(item => JSON.stringify([item.source, item.reference])));
    if (!Array.isArray(result.reviews) || result.reviews.length !== expected.size) throw new Error('the analyst must review each unresolved import exactly once');
    for (const review of result.reviews) if (!expected.delete(JSON.stringify([review?.source, review?.reference]))) throw new Error('import review has an unknown or duplicate reference');
    allReviews.push(...result.reviews);
  }
  validateReviews(runDir, projectRoot, reference, allReviews, prepared);
  return { status: 'professional-judgment-unverified', reviewedCount: prepared.inspection.unresolvedImports.length, batchCount: batches.length, permitsBaseline: false, controlledExecution: 'not-verified' };
}
export function validatePrebaselineReviewCoverage(runDir, projectRoot, reference, results) {
  return validatePrebaselineReviewCoveragePrepared(runDir, projectRoot, reference, results, prebaselineReviewSource(runDir, projectRoot, reference));
}

// Call only after validating every controlled role result and its coverage.
// Candidate decisions require independent proof and never authorize a baseline.
export function summarizePrebaselineReviews(results, limit = 10) {
  if (!Array.isArray(results) || !Number.isSafeInteger(limit) || limit < 1 || limit > 20) throw new Error('invalid prebaseline summary input');
  const counts = { 'optional-candidate': 0, 'shadowed-candidate': 0, 'requires-resolution': 0, unverified: 0 }, samples = [], seen = new Set();
  for (const batch of results) {
    if (!Array.isArray(batch?.reviews)) throw new Error('prebaseline summary is missing reviews');
    for (const review of batch.reviews) {
      const key = JSON.stringify([review?.source, review?.reference]);
      if (typeof review?.source !== 'string' || !review.source || typeof review.reference !== 'string' || !review.reference || !Object.hasOwn(counts, review.decision) || typeof review.rationale !== 'string' || seen.has(key)) throw new Error('invalid or duplicate prebaseline review');
      seen.add(key); counts[review.decision]++;
      if (samples.length < limit) samples.push({ source: review.source.slice(0, 256), sourceTruncated: review.source.length > 256, reference: review.reference.slice(0, 256), referenceTruncated: review.reference.length > 256, decision: review.decision, rationale: review.rationale.slice(0, 240), rationaleTruncated: review.rationale.length > 240 });
    }
  }
  return { status: 'reviewed-not-authorized', permitsBaseline: false, reviewedCount: seen.size, counts, candidatesRequiringIndependentProof: counts['optional-candidate'] + counts['shadowed-candidate'], mustResolveOrInvestigate: counts['requires-resolution'] + counts.unverified, samples, omittedCount: Math.max(0, seen.size - samples.length), fullEvidence: 'controlled-prebaseline-advisory-artifacts' };
}

// Recheck the durable job/output identities after a browser observation. This
// binds the observation to the same reviewed inputs without resending them.
export function prebaselineObservationBinding(runDir, projectRoot, inspectionRef, { includePlan = false } = {}) {
  const prepared = prebaselineReviewSource(runDir, projectRoot, inspectionRef);
  const root = fs.realpathSync(runDir), inspectionFile = fs.realpathSync(path.resolve(root, inspectionRef));
  if (!inspectionFile.startsWith(`${root}${path.sep}`)) throw new Error('inspection is outside the Run');
  const selectionRef = 'advisories/prebaseline/selection.json';
  if (!controlledOutput(root, selectionRef, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) throw new Error('prebaseline selection is not controlled');
  const selection = JSON.parse(fs.readFileSync(path.join(root, selectionRef), 'utf8'));
  if (!Array.isArray(selection.selectedRoles) || !selection.selectedRoles.length || selection.selectedRoles.length > 10000) throw new Error('invalid prebaseline roles');
  const inspectionHash = hash(fs.readFileSync(inspectionFile));
  const input = selection.inputBindings?.find(item => item.artifact === 'unresolvedImportInspection');
  const registry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../registry/agency-role-registry.json');
  if (input?.path !== inspectionRef || input.sha256 !== inspectionHash || selection.registry?.sha256 !== hash(fs.readFileSync(registry))) throw new Error('prebaseline selection binding is stale');
  const batched = selection.selectedRoles[0].startsWith(`${PREBASELINE_REVIEWER_ID}-batch-`);
  if (!batched && (prepared.inspection.unresolvedImports.length > PREBASELINE_BATCH_MAX_ITEMS || Buffer.byteLength(JSON.stringify(prepared.context)) > PREBASELINE_BATCH_MAX_BYTES)) throw new Error('prebaseline review context requires bounded batching');
  const contexts = batched ? partitionPrebaselineReviewContext(prepared.context) : [prepared.context];
  const expectedRoles = batched ? contexts.map(item => `${PREBASELINE_REVIEWER_ID}-batch-${item.batch.index}`) : [PREBASELINE_REVIEWER_ID];
  if (JSON.stringify(selection.selectedRoles) !== JSON.stringify(expectedRoles) || Object.keys(selection.agentJobs || {}).length !== expectedRoles.length) throw new Error('prebaseline role binding does not match the review plan');
  const jobs = new Map(agentRuntimeStatus(root).jobs.map(job => [job.jobId, job]));
  const reviews = [];
  const outputs = selection.selectedRoles.map((roleId, index) => {
    if (!/^[a-z0-9-]+$/.test(roleId)) throw new Error('invalid prebaseline role identity');
    const job = jobs.get(selection.agentJobs?.[roleId]), ref = `advisories/prebaseline/${roleId}.json`, file = fs.realpathSync(path.resolve(root, ref));
    if (!file.startsWith(`${root}${path.sep}`) || job?.stage !== 'prebaseline' || job.status !== 'succeeded' || job.result?.advisory !== ref || job.result.sha256 !== hash(fs.readFileSync(file))) throw new Error(`prebaseline role output is stale or uncontrolled: job or artifact binding is invalid (${roleId})`);
    if (!controlledOutput(root, ref, ['role-advisory.mjs'], [], ['collect_existing_baseline'])) throw new Error(`prebaseline role output is stale or uncontrolled: controlled receipt or ledger binding is unavailable (${roleId})`);
    if (job.agentId !== roleId || job.payload?.roleId !== roleId || job.payload?.reviewPolicy !== 'judgment-only-no-baseline-exception' || JSON.stringify(job.payload?.inputBindings) !== JSON.stringify(selection.inputBindings) || JSON.stringify(job.payload?.reviewContext) !== JSON.stringify(contexts[index])) throw new Error('prebaseline job policy or context binding changed');
    reviews.push({ batchIndex: index + 1, reviews: JSON.parse(fs.readFileSync(file, 'utf8')).importReviews });
    return { roleId, ref, sha256: job.result.sha256 };
  });
  if (batched) validatePrebaselineReviewCoveragePrepared(root, projectRoot, inspectionRef, reviews, prepared);
  else validateReviews(root, projectRoot, inspectionRef, reviews[0].reviews, prepared);
  const binding = { inspection: inspectionRef, inspectionSha256: inspectionHash, selectionSha256: hash(fs.readFileSync(path.join(root, selectionRef))), roleOutputsSha256: hash(JSON.stringify(outputs)), roleCount: outputs.length };
  return includePlan ? { binding, plan: { inspection: prepared.inspection, batches: batched ? contexts : partitionPrebaselineReviewContext(prepared.context) } } : binding;
}

// A compact handoff identifies the existing evidence without granting an exception.
export function prebaselineIndependentReviewInputs(binding, runtime, build, review) {
  if (!binding || !/^inspections\/imports-[a-f0-9]{64}\.json$/.test(binding.inspection || '') || !['inspectionSha256', 'selectionSha256', 'roleOutputsSha256'].every(key => /^sha256:[a-f0-9]{64}$/.test(binding[key] || '')) || !Number.isSafeInteger(binding.roleCount) || binding.roleCount < 1) return null;
  if (!review || review.status !== 'reviewed-not-authorized' || review.permitsBaseline !== false || !Number.isSafeInteger(review.reviewedCount) || review.reviewedCount < 1 || review.candidatesRequiringIndependentProof !== review.reviewedCount || review.mustResolveOrInvestigate !== 0) return null;
  if (!runtime || runtime.status !== 'observed-not-authorized' || runtime.serviceOwnership !== 'project-cwd-observed' || runtime.serviceCurrent !== 'verified' || runtime.needsReobservation || !Number.isSafeInteger(runtime.routeCount) || runtime.routeCount < 1 || !Number.isSafeInteger(runtime.sourceCount) || runtime.sourceCount < 1 || ['incompleteRoutes', 'unobservedSources', 'ambiguousSources', 'failedResources', 'pageErrors', 'consoleErrors', 'blockedRequests'].some(key => runtime[key] !== 0)) return null;
  if (!build || build.status !== 'observed-not-authorized' || build.buildStatus !== 'passed' || build.dependencyStatus !== 'unchanged-root-only' || build.needsReobservation) return null;
  if (!/^evidence\/prebaseline-runtime\/[a-f0-9-]{36}\.json$/.test(runtime.reference || '') || !/^evidence\/prebaseline-build\/[a-f0-9-]{36}\.json$/.test(build.reference || '') || ![runtime.sha256, build.sha256].every(value => /^sha256:[a-f0-9]{64}$/.test(value || ''))) return null;
  const evidence = { inspection: binding.inspection, inspectionSha256: binding.inspectionSha256, selection: 'advisories/prebaseline/selection.json', selectionSha256: binding.selectionSha256, roleOutputsSha256: binding.roleOutputsSha256, roleCount: binding.roleCount, runtime: { reference: runtime.reference, sha256: runtime.sha256 }, build: { reference: build.reference, sha256: build.sha256 } };
  return { status: 'ready-for-independent-review', evidence, sha256: hash(JSON.stringify(evidence)), permitsBaseline: false, limitations: ['runtime-observation-does-not-cover-all-interactions', 'dependency-root-state-does-not-cover-nested-content', 'successful-build-does-not-prove-optional-import-safety'] };
}
