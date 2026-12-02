import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { accessibleStat, newlyAvailableConfigs, newlyAvailableResources, newlyPreferredImports } from './existing-resource-freshness.mjs';

if (process.platform === 'win32') { console.log(JSON.stringify({ status: 'skipped', reason: 'POSIX directory permissions required' })); process.exit(0); }
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-resource-access-')), locked = path.join(root, 'locked');
try {
  assert.equal(accessibleStat(path.join(root, 'absent')), null);
  fs.writeFileSync(path.join(root, 'plain'), 'fixture');
  assert.equal(accessibleStat(path.join(root, 'plain')).isFile(), true);
  assert.equal(accessibleStat(path.join(root, 'plain', 'child')), null);
  fs.mkdirSync(locked); fs.writeFileSync(path.join(locked, 'missing.js'), 'module.exports = 1'); fs.writeFileSync(path.join(locked, 'image.png'), 'fixture');
  fs.chmodSync(locked, 0);
  let denial; try { fs.statSync(path.join(locked, 'missing.js')); } catch (error) { denial = error; }
  if (!denial || !['EACCES', 'EPERM'].includes(denial.code)) { console.error('directory permissions are not enforced for the test process; access behavior is unverified'); process.exitCode = 2; }
  else {
    assert.throws(() => accessibleStat(path.join(locked, 'image.png')), error => ['EACCES', 'EPERM'].includes(error.code), 'capture must not treat an inaccessible resource as absent');
    assert.throws(() => newlyPreferredImports({ absentImportCandidates: ['locked/missing.js'] }, root), error => ['EACCES', 'EPERM'].includes(error.code), 'an inaccessible import candidate must remain unverified');
    assert.throws(() => newlyAvailableResources({ unresolvedResources: [{ source: 'style.css', reference: './image.png', candidates: ['locked/image.png'] }] }, root), error => ['EACCES', 'EPERM'].includes(error.code), 'an inaccessible resource candidate must remain unverified');
    assert.throws(() => newlyAvailableConfigs({ absentConfigCandidates: ['locked/package.json'] }, root), error => ['EACCES', 'EPERM'].includes(error.code));
    assert.deepEqual(newlyPreferredImports({ absentImportCandidates: ['locked/missing.js'] }, root, new Set(['locked/missing.js'])), []);
    fs.symlinkSync('loop.js', path.join(root, 'loop.js'));
    assert.throws(() => accessibleStat(path.join(root, 'loop.js')), error => error.code === 'ELOOP');
    assert.throws(() => newlyPreferredImports({ absentImportCandidates: ['loop.js'] }, root), error => error.code === 'ELOOP', 'a symlink loop cannot be treated as absence');
    console.log(JSON.stringify({ status: 'passed', scope: 'inaccessible candidate paths cannot masquerade as absent' }));
  }
} finally { fs.chmodSync(locked, 0o700); fs.rmSync(root, { recursive: true, force: true }); }
