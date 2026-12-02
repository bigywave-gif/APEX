import fs from 'node:fs';
import path from 'node:path';

// This detects root-directory replacement or entries changing, not nested contents.
export function prebaselineDependencyState(projectRoot) {
  try {
    const project = fs.realpathSync(projectRoot), entry = path.join(project, 'node_modules');
    let link;
    try { link = fs.lstatSync(entry, { bigint: true }); }
    catch (error) { if (error.code === 'ENOENT') return { kind: 'absent' }; throw error; }
    const target = fs.realpathSync(entry);
    if (!target.startsWith(`${project}${path.sep}`)) return null;
    const stat = fs.statSync(target, { bigint: true });
    if (!stat.isDirectory()) return null;
    const identity = value => ({ dev: String(value.dev), ino: String(value.ino), mtimeNs: String(value.mtimeNs), ctimeNs: String(value.ctimeNs) });
    return { kind: 'directory', link: identity(link), target: identity(stat) };
  } catch { return null; }
}
