import fs from 'node:fs';
import path from 'node:path';

// A nested Vite package can serve /src from its own application root.
export function nestedViteSourceCandidate(projectRoot, source, reference) {
  if (typeof source !== 'string' || typeof reference !== 'string' || path.isAbsolute(source) || !/\.html?$/i.test(source)) return null;
  const clean = reference.split(/[?#]/, 1)[0];
  if (!clean.startsWith('/src/') || clean.includes('\\')) return null;
  const root = fs.realpathSync(projectRoot), sourceFile = path.resolve(root, source);
  if (!sourceFile.startsWith(`${root}${path.sep}`)) return null;
  let dir = path.dirname(sourceFile);
  while (dir.startsWith(`${root}${path.sep}`)) {
    const manifest = path.join(dir, 'package.json');
    if (fs.existsSync(manifest)) {
      const readPackage = file => {
        const real = fs.realpathSync(file);
        if (!real.startsWith(`${root}${path.sep}`)) throw new Error('nested package manifest is outside the project');
        return JSON.parse(fs.readFileSync(real, 'utf8'));
      };
      const pkg = readPackage(manifest);
      let vite = Boolean(pkg.dependencies?.vite || pkg.devDependencies?.vite);
      const hasViteScript = Object.values(pkg.scripts || {}).some(value => typeof value === 'string' && /^\s*vite(?:\s|$)/.test(value));
      if (!vite && hasViteScript) {
        let parent = path.dirname(dir);
        while (parent === root || parent.startsWith(`${root}${path.sep}`)) {
          const parentManifest = path.join(parent, 'package.json');
          if (fs.existsSync(parentManifest)) {
            const ancestor = readPackage(parentManifest);
            if (ancestor.dependencies?.vite || ancestor.devDependencies?.vite) { vite = true; break; }
          }
          if (parent === root) break;
          parent = path.dirname(parent);
        }
      }
      if (!vite) return null;
      const candidate = path.resolve(dir, `.${clean}`);
      if (!candidate.startsWith(`${dir}${path.sep}`)) return null;
      return path.relative(root, candidate).split(path.sep).join('/');
    }
    dir = path.dirname(dir);
  }
  return null;
}
