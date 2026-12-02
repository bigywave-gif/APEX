import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
// A declaration is a drift signal, never proof of the actual listener,
// served response or complete server-side dependency graph.
export function declaredRuntimeWatch(projectRoot, reference) {
  if (!Array.isArray(reference?.unresolvedResources) || !reference.unresolvedResources.length) return null;
  let packageSha256;
  const unverified = reason => ({ protocol: '1.0', status: 'unverified', reason, ...(packageSha256 ? { packageSha256 } : {}), limitation: 'listener identity, served responses and transitive dependencies are not established' });
  try {
    const root = fs.realpathSync(projectRoot), manifestFile = path.join(root, 'package.json');
    if (!fs.existsSync(manifestFile) || fs.statSync(manifestFile).size > 2 * 1024 * 1024) return unverified('project-manifest-unavailable');
    const realManifest = fs.realpathSync(manifestFile);
    if (!realManifest.startsWith(`${root}${path.sep}`) || !fs.statSync(realManifest).isFile()) return unverified('project-manifest-outside-project');
    const manifestBytes = fs.readFileSync(realManifest);
    packageSha256 = hash(manifestBytes);
    const start = JSON.parse(manifestBytes).scripts?.start;
    if (typeof start !== 'string' || !start || start.length > 8192) return unverified('start-command-unavailable');
    const candidates = new Set();
    for (const part of start.split(/&&|\|\||[;\n]/)) {
      const match = /^\s*(?:[A-Za-z_][A-Za-z0-9_]*=[A-Za-z0-9_./-]+\s+)*(?:node|nodejs)\s+(?:--[A-Za-z0-9_-]+(?:=[A-Za-z0-9_./-]+)?\s+)*([A-Za-z0-9_./-]+\.(?:cjs|mjs|js))\s*$/.exec(part);
      if (match) candidates.add(match[1]);
    }
    if (candidates.size !== 1) return unverified('no-unique-literal-node-entry');
    const entry = [...candidates][0], file = path.resolve(root, entry);
    if (!file.startsWith(`${root}${path.sep}`)) return unverified('declared-entry-outside-project');
    const real = fs.realpathSync(file), stat = fs.statSync(real);
    if (!real.startsWith(`${root}${path.sep}`) || !stat.isFile() || stat.size > 16 * 1024 * 1024) return unverified('declared-entry-unavailable-or-oversized');
    return { protocol: '1.0', status: 'observed-declaration', entry: path.relative(root, file).split(path.sep).join('/'), sha256: hash(fs.readFileSync(real)), packageSha256, limitation: 'declared-entry-only; listener identity, served responses and transitive dependencies are not established' };
  } catch { return unverified('declared-entry-unreadable'); }
}

export function declaredRuntimeWatchCurrent(projectRoot, reference, recorded) {
  if (recorded === undefined) return { ready: true, status: 'historical-not-recorded' };
  let current = declaredRuntimeWatch(projectRoot, reference);
  // Historical captures did not record a manifest fingerprint for uncertain
  // declarations. Do not turn an upgrade alone into a source-change claim.
  if (recorded?.status === 'unverified' && !Object.hasOwn(recorded, 'packageSha256') && current?.status === 'unverified') {
    current = { ...current }; delete current.packageSha256;
  }
  if (JSON.stringify(current) !== JSON.stringify(recorded)) return { ready: false, status: 'changed', reason: 'declared runtime entry observation changed after browser capture' };
  return { ready: true, status: recorded?.status || 'not-required' };
}

// Preserve the exact declared entry used at capture time. It is an input for
// later reconciliation, not proof of the listener or of response equivalence.
export function snapshotDeclaredRuntimeEntry(runDir, projectRoot, observation) {
  if (observation?.status !== 'observed-declaration') return null;
  const root = fs.realpathSync(projectRoot), entry = path.resolve(root, observation.entry);
  const real = fs.realpathSync(entry);
  const stat = fs.statSync(real);
  if (!entry.startsWith(`${root}${path.sep}`) || !real.startsWith(`${root}${path.sep}`) || !stat.isFile()) throw new Error('declared runtime entry is outside the project');
  if (stat.size > 16 * 1024 * 1024) throw new Error('declared runtime entry is oversized');
  const bytes = fs.readFileSync(real);
  if (bytes.length > 16 * 1024 * 1024 || hash(bytes) !== observation.sha256) throw new Error('declared runtime entry changed before its snapshot');
  const runRoot = fs.realpathSync(runDir), evidence = path.join(runRoot, 'evidence');
  fs.mkdirSync(evidence, { recursive: true });
  const realEvidence = fs.realpathSync(evidence);
  if (!realEvidence.startsWith(`${runRoot}${path.sep}`)) throw new Error('runtime snapshot directory is outside the Run');
  const directory = path.join(realEvidence, 'existing-runtime-source');
  fs.mkdirSync(directory, { recursive: true });
  const realDirectory = fs.realpathSync(directory);
  if (!realDirectory.startsWith(`${runRoot}${path.sep}`)) throw new Error('runtime snapshot directory is outside the Run');
  const file = path.join(realDirectory, `${observation.sha256.slice(7)}.source`);
  try { fs.writeFileSync(file, bytes, { flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const actual = fs.realpathSync(file);
    if (!actual.startsWith(`${realDirectory}${path.sep}`) || !fs.statSync(actual).isFile() || hash(fs.readFileSync(actual)) !== observation.sha256) throw new Error('immutable runtime snapshot is invalid');
  }
  return { path: path.relative(runRoot, file), sha256: observation.sha256 };
}

export function declaredRuntimeSnapshotValid(runDir, observation, snapshot) {
  if (observation?.status !== 'observed-declaration') return snapshot === undefined || snapshot === null;
  try {
    if (typeof snapshot?.path !== 'string' || path.isAbsolute(snapshot.path) || snapshot.sha256 !== observation.sha256) return false;
    const root = fs.realpathSync(runDir), directory = fs.realpathSync(path.join(root, 'evidence', 'existing-runtime-source'));
    const file = fs.realpathSync(path.resolve(root, snapshot.path));
    return directory.startsWith(`${root}${path.sep}`) && file.startsWith(`${directory}${path.sep}`) && fs.statSync(file).isFile() && fs.statSync(file).size <= 16 * 1024 * 1024 && hash(fs.readFileSync(file)) === observation.sha256;
  } catch { return false; }
}
