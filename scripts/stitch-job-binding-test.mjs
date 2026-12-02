#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertStitchFreezeBinding, assertStitchJobBinding, resolveStitchJobPath } from './stitch-job-binding.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-stitch-job-'));
try {
  const run = path.join(dir, 'run'); fs.mkdirSync(run);
  const jobFile = path.join(run, 'stitch-job.json'); fs.writeFileSync(jobFile, '{}');
  assert.equal(resolveStitchJobPath(run, jobFile), fs.realpathSync(jobFile));
  assert.equal(resolveStitchJobPath(run, path.join(fs.realpathSync(run), 'stitch-job.json')), fs.realpathSync(jobFile), 'equivalent canonical and aliased Run paths must work');
  const outside = path.join(dir, 'outside.json'); fs.writeFileSync(outside, '{}');
  assert.throws(() => resolveStitchJobPath(run, outside), /inside the current Run/);
  if (process.platform !== 'win32') { const link = path.join(run, 'link.json'); fs.symlinkSync(outside, link); assert.throws(() => resolveStitchJobPath(run, link), /Run-local/); }
  const job = { intentId: 'intent', projectId: 'projects/project-a', screenId: 'screen-a', imageHash: 'sha256:image', promptHash: 'sha256:prompt' };
  const intent = { intentId: 'intent', provider: 'stitch', projectId: 'project-a', screenId: 'screen-a', imageHash: job.imageHash, promptHash: job.promptHash, status: 'submitted' };
  assert.equal(assertStitchJobBinding(job, 'project-a', 'screen-a', [intent]).provenance, 'intent-bound');
  assert.throws(() => assertStitchJobBinding(job, 'project-b', 'screen-a', [intent]), /project differs/);
  assert.throws(() => assertStitchJobBinding(job, 'project-a', 'screen-b', [intent]), /Screen differs/);
  assert.throws(() => assertStitchJobBinding({ ...job, projectId: null }, 'project-b', 'screen-a', [intent]), /durable generation intent/);
  assert.throws(() => assertStitchJobBinding({ ...job, imageHash: 'sha256:other' }, 'project-a', 'screen-a', [intent]), /does not match/);
  assert.throws(() => assertStitchJobBinding(job, 'project-a', '../screen', [intent]), /valid resource identifiers/);
  assert.equal(assertStitchJobBinding({ projectId: 'project-a' }, 'project-a', 'screen-a').provenance, 'legacy-unverified');
  const selection = { projectId: 'project-a', approvedScreens: [{ screenId: 'screen-a' }], generationInput: { mode: 'image+text', promptHash: job.promptHash, references: [{ sha256: job.imageHash }] } };
  assert.equal(assertStitchFreezeBinding(job, selection, [intent]).provenance, 'intent-bound');
  assert.throws(() => assertStitchFreezeBinding(job, { ...selection, projectId: 'project-b' }, [intent]), /project differs/);
  assert.throws(() => assertStitchFreezeBinding(job, { ...selection, generationInput: { ...selection.generationInput, promptHash: 'other' } }, [intent]), /prompt differs/);
  assert.throws(() => assertStitchFreezeBinding(job, { ...selection, generationInput: { ...selection.generationInput, references: [] } }, [intent]), /recorded submission image/);
  assert.throws(() => assertStitchFreezeBinding(job, { ...selection, generationInput: { ...selection.generationInput, references: {} } }, [intent]), /recorded submission image/);
  assert.throws(() => assertStitchFreezeBinding(job, { ...selection, generationInput: { ...selection.generationInput, mode: 'text' } }, [intent]), /image submission mode/);
  assert.throws(() => assertStitchFreezeBinding({ ...job, transport: 'stitch-ui-automation' }, selection, [intent]), /transport differs/);
  assert.equal(assertStitchFreezeBinding({ ...job, transport: 'stitch-ui-automation' }, { ...selection, generationInput: { ...selection.generationInput, transport: 'stitch-ui-automation' } }, [intent]).provenance, 'intent-bound');

  console.log(JSON.stringify({ status: 'passed', scope: 'Run-local job path and durable Stitch project, Screen and input identity' }));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
