import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// The shared advisory manifest also changes when later stages finish. Bind
// the Gate 1 presentation to its own immutable summary, not that manifest.
function roleSummaryCurrent(state, runDir, stage, source) {
  if (!state.roleChain?.enabled) return true;
  const current = state.artifacts?.roleDecisionSummaries?.[stage];
  if (!current || source?.path !== current || typeof source.sha256 !== 'string') return false;
  try {
    const root = fs.realpathSync(runDir);
    const file = fs.realpathSync(path.resolve(root, current));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) return false;
    return source.sha256 === `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;
  } catch { return false; }
}

export const gate1RoleSummaryCurrent = (state, runDir, manifest) => roleSummaryCurrent(state, runDir, 'gate1', manifest.sources?.roleDecisionSummary);
export const visualRoleSummaryCurrent = (state, runDir, manifest) => roleSummaryCurrent(state, runDir, 'visual', { path: manifest.roleDecisionSummary, sha256: manifest.roleDecisionSummarySha256 });

export function roleInputReference(state, artifact) {
  return artifact === 'gate1RoleDecisionSummary' ? state.artifacts?.roleDecisionSummaries?.gate1 : state.artifacts?.[artifact];
}

const productInputs = ['gate1Presentation', 'gate1RoleDecisionSummary', 'gate1PresentationRegistration'];

export function registeredProductInputs(state, runDir, { includeContent = false } = {}) {
  if (state.roleChain?.confirmationModel !== 'two-confirmations') return [];
  const artifacts = state.artifacts || {};
  // Already-passed runs predating product registration retain their original bindings.
  if (state.gates?.gate1?.status === 'passed' && !artifacts.gate1Presentation && !artifacts.gate1PresentationManifest && !artifacts.gate1PresentationRegistration) return [];
  const root = fs.realpathSync(runDir);
  function readArtifact(artifact) {
    const reference = roleInputReference(state, artifact);
    if (!reference || typeof reference !== 'string' || path.isAbsolute(reference)) throw Error(`missing Run-local ${artifact}`);
    const file = fs.realpathSync(path.resolve(root, reference));
    if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile()) throw Error(`invalid Run-local ${artifact}`);
    const bytes = fs.readFileSync(file);
    return { bytes, binding: { artifact, path: reference, sha256: `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}` } };
  }
  const [plan, summary, registration, manifest] = [...productInputs, 'gate1PresentationManifest'].map(readArtifact);
  const receipt = JSON.parse(registration.bytes), document = JSON.parse(manifest.bytes);
  const matches = (reference, { binding }) => reference?.path === binding.path && reference.sha256 === binding.sha256;
  if (receipt.type !== 'gate1-presentation-registration' || receipt.schemaVersion !== '3.0' || receipt.runId !== state.runId ||
      !matches(receipt.presentation, plan) || !matches(receipt.manifest, manifest) ||
      document.presentation !== plan.binding.path || document.presentationSha256 !== plan.binding.sha256 ||
      !matches(document.sources?.roleDecisionSummary, summary)) throw Error('registered product presentation or Gate 1 role summary is stale');
  if (includeContent) return [{...plan.binding, content:plan.bytes.toString('utf8')}, {...summary.binding, content:summary.bytes.toString('utf8')}, registration.binding];
  return [plan.binding, summary.binding, registration.binding];
}

export function assertVisualProductInputs(state, runDir, bindings, { acceptApprovedLegacy = false, includeContent = false } = {}) {
  if (state.roleChain?.confirmationModel !== 'two-confirmations') return [];
  const actual = (bindings || []).filter(binding => productInputs.includes(binding.artifact));
  if (acceptApprovedLegacy && state.locks?.visualPlanApproved && !actual.length) return [];
  const expected = registeredProductInputs(state, runDir, { includeContent });
  if (expected.length !== actual.length || !expected.every(wanted => actual.some(binding => binding.artifact === wanted.artifact && binding.path === wanted.path && binding.sha256 === wanted.sha256))) throw Error('visual role job does not bind the current registered product handoff');
  return expected;
}

export function visualProductInputsCurrent(...args) {
  try { assertVisualProductInputs(...args); return true; } catch { return false; }
}

export function approvedRoleSummariesCurrent(state, runDir) {
  for (const [name, check] of [['gate1PresentationManifest', gate1RoleSummaryCurrent], ['visualPlanPresentationManifest', visualRoleSummaryCurrent]]) {
    const reference = state.artifacts?.[name];
    if (!reference) continue;
    try {
      const root = fs.realpathSync(runDir), file = fs.realpathSync(path.resolve(root, reference));
      if (!file.startsWith(`${root}${path.sep}`) || !check(state, runDir, JSON.parse(fs.readFileSync(file, 'utf8')))) return false;
    } catch { return false; }
  }
  return true;
}
