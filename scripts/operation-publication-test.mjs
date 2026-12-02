import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspectRunningOperations, publishOperationReceipt } from './operation-recovery.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-operation-publication-'));
try {
  const directory = path.join(root, 'operations'); fs.mkdirSync(directory);
  const file = path.join(directory, 'receipt.json');
  const running = { status: 'running', owner: { pid: process.pid, host: os.hostname() } };
  publishOperationReceipt(file, running, { create: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), running);
  assert.throws(() => publishOperationReceipt(file, { status: 'failed' }, { create: true }), error => error.code === 'EEXIST');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), running);
  assert.equal(inspectRunningOperations(root).deferred[0].reason, 'gateway-live');
  if (process.platform !== 'win32') {
    const source = fs.readFileSync(fileURLToPath(new URL('./operation-recovery.mjs', import.meta.url)), 'utf8');
    for (const [name, original] of [['create', 'fs.linkSync(temporary, file)'], ['finish', 'else fs.renameSync(temporary, file)']]) {
      assert.equal(source.split(original).length, 2);
      const injected = path.join(root, `${name}.mjs`);
      fs.writeFileSync(injected, source.replace(original, name === 'finish' ? "else process.kill(process.pid, 'SIGKILL')" : "process.kill(process.pid, 'SIGKILL')"));
      const target = name === 'create' ? path.join(directory, 'new.json') : file;
      const program = `import {publishOperationReceipt} from ${JSON.stringify(pathToFileURL(injected).href)}; publishOperationReceipt(${JSON.stringify(target)}, {status:'succeeded'}, {create:${name === 'create'}})`;
      const child = spawnSync(process.execPath, ['--input-type=module', '-e', program]);
      assert.equal(child.signal, 'SIGKILL');
      if (name === 'create') assert.equal(fs.existsSync(target), false);
      else assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), running);
      assert.equal(inspectRunningOperations(root).deferred[0].reason, 'gateway-live');
    }
  }
  publishOperationReceipt(file, { status: 'succeeded' });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).status, 'succeeded');
  assert.deepEqual(inspectRunningOperations(root), { interrupted: [], deferred: [] });
  console.log(JSON.stringify({ status: 'passed', scope: 'exclusive initial and atomic final receipt publication', posixCrashChecks: process.platform === 'win32' ? 'not-run' : 'passed' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
