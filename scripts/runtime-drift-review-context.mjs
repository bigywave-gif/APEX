import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { compareExistingRuntimeCaptures } from './existing-runtime-comparison.mjs';
import { declaredRuntimeSnapshotValid, declaredRuntimeWatchCurrent } from './existing-runtime-watch.mjs';
import { controlledOutput } from './verification-policy.mjs';

export const RUNTIME_REVIEW_STAGE = 'runtime-drift-review';
export const RUNTIME_REVIEW_AGENT = 'runtime-drift-codebase-engineer';
const hash = file => `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

// Recompute at selection, claim and recording: a stale review never becomes
// evidence for a different source, capture, visual plan, or user decision.
export function runtimeDriftReviewContext(runDir, bindingRef) {
  const root = fs.realpathSync(runDir), state = read(path.join(root, 'state.json'));
  const local = ref => {
    if (typeof ref !== 'string' || !ref || path.isAbsolute(ref)) throw new Error('invalid runtime review reference');
    const file = fs.realpathSync(path.resolve(root, ref));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('runtime review reference escapes the Run');
    return file;
  };
  if (state.track !== 'existing' || !state.locks?.visualPlanApproved) throw new Error('runtime review requires an approved Existing plan');
  if (!/^evidence\/existing-runtime-observation\/[a-f0-9-]{36}\/binding\.json$/.test(bindingRef || '')) throw new Error('invalid runtime observation binding');
  const bindingFile = local(bindingRef), binding = read(bindingFile);
  if (!controlledOutput(root, bindingRef, ['existing-runtime-observe.mjs'], [], ['collect_existing_baseline']) || binding.type !== 'existing-runtime-observation' || binding.status !== 'observed' || binding.runId !== state.runId) throw new Error('runtime observation is not a controlled current output');
  const baselineFile = local(state.artifacts.existingBaseline), baseline = read(baselineFile), originalFile = local(binding.originalCapture?.path);
  const captureFile = local(binding.currentCapture?.path), comparisonFile = local(binding.comparison?.path), referenceFile = local(state.artifacts.codeReference), planFile = local(state.artifacts.visualExecutionPlan);
  const reference = read(referenceFile), original = read(originalFile), current = read(captureFile), comparison = read(comparisonFile);
  if (binding.baseline?.path !== state.artifacts.existingBaseline || binding.baseline.sha256 !== hash(baselineFile) || baseline.displayEvidence?.path !== binding.originalCapture.path || baseline.displayEvidence.hash !== hash(originalFile) || binding.originalCapture.sha256 !== hash(originalFile) || binding.currentCapture.sha256 !== hash(captureFile) || binding.comparison.sha256 !== hash(comparisonFile)) throw new Error('runtime observation input binding changed');
  for (const ref of [binding.currentCapture.path, binding.comparison.path]) if (!controlledOutput(root, ref, ['existing-runtime-observe.mjs'], [], ['collect_existing_baseline'])) throw new Error('runtime observation artifact lacks a controlled receipt');
  if (original.kind !== 'existing' || original.status !== 'passed' || current.kind !== 'existing-runtime-observation' || current.status !== 'passed' || original.sourceSnapshot?.codeReference !== state.artifacts.codeReference || original.sourceSnapshot?.codeReferenceSha256 !== hash(referenceFile) || original.sourceSnapshot?.sourceTreeHash !== reference.sourceTreeHash) throw new Error('runtime observation code reference is stale');
  if (declaredRuntimeWatchCurrent(reference.projectRoot, reference, original.sourceSnapshot.runtimeWatch).ready || !declaredRuntimeWatchCurrent(reference.projectRoot, reference, current.sourceSnapshot?.runtimeWatch).ready || JSON.stringify(binding.runtimeWatch) !== JSON.stringify(current.sourceSnapshot?.runtimeWatch)) throw new Error('runtime observation no longer matches current drift');
  for (const capture of [original, current]) {
    if (!declaredRuntimeSnapshotValid(root, capture.sourceSnapshot?.runtimeWatch, capture.sourceSnapshot?.runtimeSourceSnapshot)) throw new Error('runtime source snapshot is invalid');
    if (!Array.isArray(capture.evidence) || !capture.evidence.length || capture.evidence.length > 1000) throw new Error('runtime screen evidence is invalid');
    for (const screen of capture.evidence) for (const [ref, digest] of [[screen.screenshot, screen.screenshotSha256], [screen.domHtml, screen.domSha256]]) if (hash(local(ref)) !== digest) throw new Error('runtime screen evidence changed');
  }
  if (JSON.stringify(comparison) !== JSON.stringify(compareExistingRuntimeCaptures(original, current))) throw new Error('runtime comparison no longer matches captures');
  const bindings = [
    ['observationBinding', bindingRef, bindingFile], ['comparison', binding.comparison.path, comparisonFile],
    ['originalCapture', binding.originalCapture.path, originalFile], ['currentCapture', binding.currentCapture.path, captureFile],
    ['existingBaseline', state.artifacts.existingBaseline, baselineFile], ['codeReference', state.artifacts.codeReference, referenceFile], ['visualExecutionPlan', state.artifacts.visualExecutionPlan, planFile]
  ].map(([artifact, ref, file]) => ({ artifact, path: ref, sha256: hash(file) }));
  return { binding: bindingRef, inputBindings: bindings, originalSource: original.sourceSnapshot.runtimeSourceSnapshot, currentSource: current.sourceSnapshot.runtimeSourceSnapshot, totals: comparison.totals, differences: comparison.differences, differencesTruncated: comparison.differencesTruncated, limitations: comparison.limitations };
}

// Professional judgment is preserved as judgment, never as proof that
// unavailable historical responses or functionality are equivalent.
export function validateRuntimeDriftReview(context, review) {
  if (!review || !['material-impact', 'no-material-impact', 'unverified'].includes(review.decision) || typeof review.rationale !== 'string' || review.rationale.trim().length < 24 || review.rationale.length > 4000 || !Array.isArray(review.areas) || review.areas.length !== 4) throw new Error('runtime review requires a bounded overall decision and four area assessments');
  const required = new Set(['source', 'visual', 'function', 'resources']);
  const validRefs = new Set([...context.inputBindings.map(item => item.path), context.originalSource?.path, context.currentSource?.path].filter(Boolean));
  for (const area of review.areas) {
    if (!required.delete(area?.area) || !['changed', 'unchanged', 'unverified'].includes(area.assessment) || typeof area.rationale !== 'string' || area.rationale.trim().length < 16 || area.rationale.length > 3000 || !Array.isArray(area.evidence) || !area.evidence.length || area.evidence.length > 8 || area.evidence.some(ref => !validRefs.has(ref)) || new Set(area.evidence).size !== area.evidence.length) throw new Error('runtime review area needs a unique classification, bounded rationale and bound evidence');
  }
  if (required.size) throw new Error('runtime review does not cover every required area');
  if (review.decision === 'no-material-impact' && review.areas.some(area => area.assessment !== 'unchanged')) throw new Error('no-material-impact conflicts with changed or unverified areas');
  if (review.decision === 'material-impact' && !review.areas.some(area => area.assessment === 'changed')) throw new Error('material-impact requires an identified change');
  return { status: 'professional-judgment-unverified', permitsContinuation: false };
}
