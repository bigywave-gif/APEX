import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prebaselineDependencyState } from './prebaseline-build-dependency-state.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-dependency-state-'));
try {
  assert.deepEqual(prebaselineDependencyState(root), { kind: 'absent' });
  const modules = path.join(root, 'node_modules'); fs.mkdirSync(modules);
  const initial = prebaselineDependencyState(root); assert.equal(initial.kind, 'directory');
  fs.mkdirSync(path.join(modules, 'module'));
  const installed = prebaselineDependencyState(root); assert.notDeepEqual(installed, initial);
  fs.writeFileSync(path.join(modules, 'module', 'index.js'), 'nested');
  assert.deepEqual(prebaselineDependencyState(root), installed, 'root metadata does not claim to cover nested content');
  fs.rmSync(modules, { recursive: true }); fs.writeFileSync(modules, 'not a directory');
  assert.equal(prebaselineDependencyState(root), null);
  if (process.platform !== 'win32') {
    fs.rmSync(modules); fs.symlinkSync(os.tmpdir(), modules, 'dir');
    assert.equal(prebaselineDependencyState(root), null, 'external dependency trees are not trusted');
  }
  console.log(JSON.stringify({ status: 'passed', scope: 'dependency root absence, installation, nested-content limit, non-directory and external link' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
