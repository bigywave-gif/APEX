import fs from 'node:fs';
import path from 'node:path';

const projectKey = value => typeof value === 'string' ? value.replace(/^projects\//, '') : '';
export function resolveStitchJobPath(runDir, input) {
  const root = fs.realpathSync(runDir), file = path.resolve(input || path.join(runDir, 'stitch-job.json'));
  const parent = fs.realpathSync(path.dirname(file));
  if (parent !== root && !parent.startsWith(`${root}${path.sep}`)) throw new Error('Stitch job must be inside the current Run');
  const real = fs.realpathSync(file);
  if (!real.startsWith(`${root}${path.sep}`) || !fs.statSync(real).isFile()) throw new Error('Stitch job must be a Run-local regular file');
  return real;
}
export function assertStitchJobBinding(job, project, screen, intents = []) {
  const projectId = projectKey(project);
  if (!/^[A-Za-z0-9_-]+$/.test(projectId) || !/^[A-Za-z0-9_-]+$/.test(screen || '')) throw new Error('Stitch project and Screen must be valid resource identifiers');
  if (job.projectId && projectKey(job.projectId) !== projectId) throw new Error('Stitch project differs from the recorded submission');
  if (job.screenId && job.screenId !== screen) throw new Error('Stitch Screen differs from the recorded submission');
  if (!job.intentId) return { provenance: 'legacy-unverified' };
  const intent = intents.find(item => item.intentId === job.intentId);
  if (!intent || intent.provider !== 'stitch' || intent.operation === 'upload' || intent.imageHash !== job.imageHash || intent.promptHash !== job.promptHash) throw new Error('Stitch job does not match its durable generation intent');
  if (intent.projectId && projectKey(intent.projectId) !== projectId) throw new Error('Stitch project differs from the durable generation intent');
  if (intent.screenId && intent.screenId !== screen) throw new Error('Stitch Screen differs from the durable generation intent');
  if (!['submission-uncertain', 'submitted', 'ready'].includes(intent.status)) throw new Error('Stitch generation intent is not observable');
  return { provenance: 'intent-bound' };
}

export function assertStitchFreezeBinding(job, selection, intents = []) {
  if (!Array.isArray(selection?.approvedScreens) || !selection.approvedScreens.some(screen => screen.screenId === job.screenId)) throw new Error('canvas selection does not include the ready Stitch job Screen');
  const provenance = assertStitchJobBinding(job, selection.projectId, job.screenId, intents);
  if (job.promptHash && selection.generationInput?.promptHash !== job.promptHash) throw new Error('Stitch selection prompt differs from the recorded submission');
  if (job.imageHash && (!Array.isArray(selection.generationInput?.references) || !selection.generationInput.references.some(item => item?.sha256 === job.imageHash))) throw new Error('Stitch selection does not contain the recorded submission image');
  if (job.imageHash && selection.generationInput?.mode !== 'image+text') throw new Error('Stitch selection must record the image submission mode');
  if (job.transport && selection.generationInput?.transport !== job.transport) throw new Error('Stitch selection transport differs from the recorded submission');
  return provenance;
}
