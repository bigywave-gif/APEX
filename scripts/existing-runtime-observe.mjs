#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { canonicalApexRoot } from './apex-paths.mjs';
import { declaredRuntimeSnapshotValid, declaredRuntimeWatchCurrent } from './existing-runtime-watch.mjs';
import { compareExistingRuntimeCaptures } from './existing-runtime-comparison.mjs';

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(process.argv[2] || '.');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = file => `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;
const fail = reason => { throw new Error(`Existing runtime observation failed: ${reason}`); };
try {
  if (fs.realpathSync(core) !== fs.realpathSync(canonicalApexRoot)) fail('not the canonical Core');
  requireRouterAction(dir, 'collect_existing_baseline');
  const state = read(path.join(dir, 'state.json'));
  if (state.track !== 'existing' || !state.locks?.visualPlanApproved) fail('an approved Existing visual plan is required');
  const root = fs.realpathSync(dir), local = ref => {
    if (typeof ref !== 'string' || !ref || path.isAbsolute(ref)) fail('invalid Run-local artifact');
    const file = fs.realpathSync(path.resolve(root, ref));
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) fail('artifact escapes the Run');
    return file;
  };
  const baselineFile = local(state.artifacts.existingBaseline), baselineHash = hash(baselineFile), baseline = read(baselineFile);
  const originalRef = baseline.displayEvidence?.path, originalFile = local(originalRef), originalHash = hash(originalFile);
  if (baseline.displayEvidence?.hash !== originalHash) fail('original baseline capture was changed');
  const original = read(originalFile), snapshot = original.sourceSnapshot;
  if (original.kind !== 'existing' || original.status !== 'passed' || !Array.isArray(original.evidence) || !original.evidence.length || !snapshot?.runtimeWatch) fail('original watched capture is unavailable');
  if (snapshot.runtimeSourceSnapshotProtocol === '1.0' && !declaredRuntimeSnapshotValid(root, snapshot.runtimeWatch, snapshot.runtimeSourceSnapshot)) fail('original declared source snapshot is invalid');
  const referenceFile = local(state.artifacts.codeReference), referenceHash = hash(referenceFile), reference = read(referenceFile);
  if (snapshot.codeReference !== state.artifacts.codeReference || snapshot.codeReferenceSha256 !== referenceHash || snapshot.sourceTreeHash !== reference.sourceTreeHash) fail('original capture does not bind the current code reference');
  if (declaredRuntimeWatchCurrent(reference.projectRoot, reference, snapshot.runtimeWatch).ready) fail('declared runtime observation has not changed');
  const token = path.basename(process.env.APEX_ROUTER_AUTHORIZATION_REF || '', '.json');
  if (!/^[a-f0-9-]{36}$/.test(token)) fail('invalid authorization identity');
  const evidenceDirectory = fs.realpathSync(path.join(root, 'evidence'));
  if (!evidenceDirectory.startsWith(`${root}${path.sep}`)) fail('evidence directory escapes the Run');
  const observationDirectory = path.join(evidenceDirectory, 'existing-runtime-observation');
  fs.mkdirSync(observationDirectory, { recursive: true });
  const realObservationDirectory = fs.realpathSync(observationDirectory);
  if (!realObservationDirectory.startsWith(`${evidenceDirectory}${path.sep}`)) fail('observation directory escapes the Run');
  const output = path.join(realObservationDirectory, token);
  fs.mkdirSync(output);
  if (!fs.realpathSync(output).startsWith(`${realObservationDirectory}${path.sep}`)) fail('observation output escapes the Run');
  let origin;
  const screens = original.evidence.map(item => {
    const match = /^(\d+)x(\d+)$/.exec(item.viewport || ''), url = new URL(item.url);
    if (!match || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || typeof item.route !== 'string' || !item.route.startsWith('/') || item.route.startsWith('//')) fail('invalid original route or viewport');
    origin ||= url.origin;
    if (url.origin !== origin || new URL(item.route, `${origin}/`).href !== url.href) fail('original screen origins or routes disagree');
    for (const [ref, expected] of [[item.screenshot, item.screenshotSha256], [item.domHtml, item.domSha256]]) if (hash(local(ref)) !== expected) fail('original screen evidence changed');
    return { id: item.id, route: item.route, width: Number(match[1]), height: Number(match[2]) };
  });
  const spec = path.join(output, 'browser-spec.json'); fs.writeFileSync(spec, `${JSON.stringify({ screens }, null, 2)}\n`, { flag: 'wx' });
  const captureResult = spawnSync(process.execPath, [path.join(core, 'scripts', 'browser-capture.mjs'), 'capture', dir, `${origin}/`, spec], { env: process.env, encoding: 'utf8', timeout: 600000, maxBuffer: 8 * 1024 * 1024 });
  if (captureResult.status !== 0) fail(`browser observation failed: ${(captureResult.stderr || captureResult.stdout || captureResult.error?.message || '').slice(-1200)}`);
  const captureFile = path.join(output, 'capture.json'), capture = read(captureFile);
  if (capture.kind !== 'existing-runtime-observation' || capture.status !== 'passed' || !declaredRuntimeWatchCurrent(reference.projectRoot, reference, capture.sourceSnapshot?.runtimeWatch).ready) fail('current browser observation is invalid or stale');
  if (hash(baselineFile) !== baselineHash || hash(originalFile) !== originalHash || hash(referenceFile) !== referenceHash) fail('original baseline or code reference changed during observation');
  for (const item of original.evidence) for (const [ref, expected] of [[item.screenshot, item.screenshotSha256], [item.domHtml, item.domSha256]]) if (hash(local(ref)) !== expected) fail('original screen evidence changed during observation');
  const comparison = path.join(output, 'comparison.json');
  fs.writeFileSync(comparison, `${JSON.stringify(compareExistingRuntimeCaptures(original, capture), null, 2)}\n`, { flag: 'wx' });
  const binding = path.join(output, 'binding.json');
  fs.writeFileSync(binding, `${JSON.stringify({ schemaVersion: '1.0', type: 'existing-runtime-observation', status: 'observed', runId: state.runId, baseline: { path: state.artifacts.existingBaseline, sha256: baselineHash }, originalCapture: { path: originalRef, sha256: originalHash }, currentCapture: { path: path.relative(root, captureFile), sha256: hash(captureFile) }, comparison: { path: path.relative(root, comparison), sha256: hash(comparison) }, runtimeWatch: capture.sourceSnapshot.runtimeWatch, limitation: 'observation only; listener identity, resource equivalence and approval validity are not established' }, null, 2)}\n`, { flag: 'wx' });
  console.log(JSON.stringify({ status: 'observed', binding, capture: captureFile, comparison }));
} catch (error) { console.error(error.message); process.exitCode = 1; }
