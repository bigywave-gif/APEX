import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { searchDesignCatalog, verifyDesignCatalog } from './design-catalog.mjs';

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = verifyDesignCatalog();
assert.equal(catalog.commit, '8dcc92c1970fa40d204dcdcce42bda9862371501');
assert.equal(searchDesignCatalog('style', 'enterprise analytics dashboard').results[0]['Style ID'], 'data-dense-dashboard');
assert.ok(searchDesignCatalog('product', 'education mobile app').results.length);
assert.ok(searchDesignCatalog('ux', 'forms keyboard accessibility').results.length);
for (const args of [['unknown', 'dashboard'], ['style', ''], ['style', 'x'.repeat(257)], ['style', 'line\nbreak']]) assert.throws(() => searchDesignCatalog(...args), /invalid/);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-design-catalog-'));
try {
  if (process.platform !== 'win32') {
    const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim(), bin = path.join(temp, 'bin');
    if (python) {
      fs.mkdirSync(bin); fs.symlinkSync(python, path.join(bin, 'python'));
      const previousPath = process.env.PATH;
      try { process.env.PATH = bin; assert.ok(searchDesignCatalog('style', 'dashboard').results.length, 'Python fallback must work when python3 is absent'); }
      finally { if (previousPath === undefined) delete process.env.PATH; else process.env.PATH = previousPath; }
    }
  }
  fs.mkdirSync(path.join(temp, 'scripts'), { recursive: true });
  for (const name of ['design-catalog.mjs', 'apex-paths.mjs', 'verification-policy.mjs']) fs.copyFileSync(path.join(core, 'scripts', name), path.join(temp, 'scripts', name));
  fs.mkdirSync(path.join(temp, 'skills'), { recursive: true });
  fs.cpSync(path.join(core, 'skills/ui-ux-pro-max-catalog'), path.join(temp, 'skills/ui-ux-pro-max-catalog'), { recursive: true });
  const module = path.join(temp, 'scripts/design-catalog.mjs'), code = `import {verifyDesignCatalog} from ${JSON.stringify(`file://${module}`)};try{verifyDesignCatalog();process.exit(2)}catch{process.exit(0)}`;
  fs.appendFileSync(path.join(temp, 'skills/ui-ux-pro-max-catalog/data/styles.csv'), '\ntampered');
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', code]).status, 0, 'modified catalog data must be rejected');
  fs.copyFileSync(path.join(core, 'skills/ui-ux-pro-max-catalog/data/styles.csv'), path.join(temp, 'skills/ui-ux-pro-max-catalog/data/styles.csv'));
  fs.writeFileSync(path.join(temp, 'skills/ui-ux-pro-max-catalog/scripts/csv.py'), '');
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', code]).status, 0, 'untracked Python modules must be rejected');
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
console.log(JSON.stringify({ status: 'passed', scope: 'pinned catalog search, bounded inputs, changed data and untracked module rejection' }));
