import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// This module handles local bytes only. Callers must authenticate the manifest,
// operation receipt, and run state before using any restoration result.
const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const maxFileBytes = 16 * 1024 * 1024;
function rootPath(root, relative, allowMissing = false) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative) || relative.includes('\\')) throw new Error('invalid bundle target');
  const target = path.resolve(root, relative), parent = fs.realpathSync(path.dirname(target));
  if (!target.startsWith(`${root}${path.sep}`) || (parent !== root && !parent.startsWith(`${root}${path.sep}`))) throw new Error('bundle target escapes the Run');
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) { if (allowMissing) return target; throw new Error('bundle target is missing'); }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size > maxFileBytes) throw new Error('bundle target is unsafe or oversized');
  if (!fs.realpathSync(target).startsWith(`${root}${path.sep}`)) throw new Error('bundle target escapes the Run');
  return target;
}
function bytesAt(file) {
  const stat = fs.lstatSync(file); if (stat.isSymbolicLink() || !stat.isFile() || stat.size > maxFileBytes) throw new Error('bundle object is unsafe or oversized');
  return fs.readFileSync(file);
}
function bundleDirectory(root, reference) {
  if (typeof reference !== 'string' || path.isAbsolute(reference)) throw new Error('invalid bundle directory');
  const dir = fs.realpathSync(path.resolve(root, reference));
  if (!dir.startsWith(`${root}${path.sep}`) || !fs.statSync(dir).isDirectory()) throw new Error('bundle directory escapes the Run');
  return dir;
}
export function preparePublicationBundle(runDir, directoryRef, outputs) {
  const root = fs.realpathSync(runDir), dir = bundleDirectory(root, directoryRef);
  if (!Array.isArray(outputs) || !outputs.length || outputs.length > 16) throw new Error('bundle requires 1 to 16 outputs');
  const seen = new Set(), entries = [];
  for (let index = 0; index < outputs.length; index++) {
    const { reference, content } = outputs[index];
    if (seen.has(reference) || !Buffer.isBuffer(content) || content.length > maxFileBytes) throw new Error('duplicate or invalid bundle output');
    seen.add(reference);
    const file = rootPath(root, reference, true), stat = fs.lstatSync(file, { throwIfNoEntry: false });
    const old = stat ? bytesAt(file) : null;
    if (old) fs.writeFileSync(path.join(dir, `old-${index}.bin`), old, { flag: 'wx' });
    fs.writeFileSync(path.join(dir, `new-${index}.bin`), content, { flag: 'wx' });
    entries.push({ reference, oldHash: old ? hash(old) : null, newHash: hash(content), oldObject: old ? `old-${index}.bin` : null, newObject: `new-${index}.bin` });
  }
  const manifest = { schemaVersion: '1.0', entries };
  fs.writeFileSync(path.join(dir, 'bundle.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  return manifest;
}
export function inspectPublicationBundle(runDir, directoryRef, expectedManifestHash) {
  const root = fs.realpathSync(runDir), dir = bundleDirectory(root, directoryRef), manifestBytes = bytesAt(path.join(dir, 'bundle.json'));
  if (hash(manifestBytes) !== expectedManifestHash) throw new Error('bundle manifest changed');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest.schemaVersion !== '1.0' || !Array.isArray(manifest.entries) || !manifest.entries.length || manifest.entries.length > 16) throw new Error('invalid bundle manifest');
  const seen = new Set();
  const entries = manifest.entries.map((entry, index) => {
    if (seen.has(entry.reference) || entry.newObject !== `new-${index}.bin` || entry.oldObject !== (entry.oldHash ? `old-${index}.bin` : null) || !/^sha256:[a-f0-9]{64}$/.test(entry.newHash || '') || (entry.oldHash !== null && !/^sha256:[a-f0-9]{64}$/.test(entry.oldHash || ''))) throw new Error('invalid bundle entry');
    seen.add(entry.reference);
    const target = rootPath(root, entry.reference, true), stat = fs.lstatSync(target, { throwIfNoEntry: false }), currentHash = stat ? hash(bytesAt(target)) : null;
    if (currentHash !== entry.oldHash && currentHash !== entry.newHash) throw new Error(`bundle target changed independently: ${entry.reference}`);
    const newBytes = bytesAt(path.join(dir, entry.newObject)); if (hash(newBytes) !== entry.newHash) throw new Error('new bundle object changed');
    let oldBytes = null;
    if (entry.oldHash) { oldBytes = bytesAt(path.join(dir, entry.oldObject)); if (hash(oldBytes) !== entry.oldHash) throw new Error('old bundle object changed'); }
    return { ...entry, target, currentHash, oldBytes };
  });
  return { manifest, entries };
}
export function restorePublicationBundle(runDir, directoryRef, expectedManifestHash) {
  const { entries } = inspectPublicationBundle(runDir, directoryRef, expectedManifestHash);
  for (const [index, entry] of entries.entries()) {
    if (entry.currentHash === entry.oldHash) continue;
    // Refuse a concurrent edit detected after the initial all-file preflight.
    if (hash(bytesAt(entry.target)) !== entry.currentHash) throw new Error(`bundle target changed during restoration: ${entry.reference}`);
    if (entry.oldHash === null) fs.unlinkSync(entry.target);
    else {
      const temporary = path.join(path.dirname(entry.target), `.apex-restore-${crypto.randomUUID()}-${index}.tmp`);
      fs.writeFileSync(temporary, entry.oldBytes, { flag: 'wx' }); fs.renameSync(temporary, entry.target);
    }
  }
  return { status: 'restored', count: entries.length };
}
export function publicationBundleHash(bytes) { return hash(bytes); }
