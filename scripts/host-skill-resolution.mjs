import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function readRegularHostSkill(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error('host skill is not a regular file');
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

// Prefer the locked copy across known aliases without replacing another
// installed version. If none matches, return the first for diagnostics.
export function resolveHostSkill(skill, home, userHome = os.homedir()) {
  const candidates = [...new Set([skill.name, ...(skill.aliases || [])].flatMap(name => [path.join(home, 'skills', name, 'SKILL.md'), path.join(path.dirname(home), '.agents', 'skills', name, 'SKILL.md'), path.join(userHome, '.agents', 'skills', name, 'SKILL.md')]))];
  const found = candidates.flatMap(file => {
    try { return [{ path: file, sha256: `sha256:${crypto.createHash('sha256').update(readRegularHostSkill(file)).digest('hex')}` }]; } catch { return []; }
  });
  return found.find(item => skill.contentHash && item.sha256 === skill.contentHash) || found[0] || null;
}
