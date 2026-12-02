#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-install-retry-'));
const source = path.join(root, 'source'), home = path.join(root, 'user'), codexHome = path.join(home, '.codex'), installed = path.join(codexHome, 'apex/APEX');
const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
const env = { ...process.env, HOME: home, CODEX_HOME: codexHome };
const install = () => spawnSync(process.execPath, [path.join(source, 'scripts/install.mjs')], { env, encoding: 'utf8', timeout: 120000 });
try {
  fs.mkdirSync(home, { recursive: true }); fs.cpSync(candidate, source, { recursive: true, filter });
  let symlinkSupported = true;
  try { fs.symlinkSync('README.md', path.join(source, 'readme-link.md')); } catch (error) { if (process.platform === 'win32' && ['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) symlinkSupported = false; else throw error; }
  const first = install(); assert.equal(first.status, 2, first.stderr || first.stdout);
  assert.equal(JSON.parse(first.stdout).preflight, 'blocked');
  if (symlinkSupported) {
    assert.equal(fs.readlinkSync(path.join(installed, 'readme-link.md')), 'README.md', 'installed relative links must stay relative to the installed copy');
    assert.equal(fs.realpathSync(path.join(installed, 'readme-link.md')), fs.realpathSync(path.join(installed, 'README.md')));
  }
  const originalMarker = fs.readFileSync(path.join(installed, '.apex-install.json'), 'utf8');
  const second = install(); assert.equal(second.status, 2, second.stderr || second.stdout);
  assert.equal(JSON.parse(second.stdout).resumed, true);
  assert.equal(fs.readFileSync(path.join(installed, '.apex-install.json'), 'utf8'), originalMarker);
  const hooks = JSON.parse(fs.readFileSync(path.join(codexHome, 'hooks.json'), 'utf8'));
  for (const event of ['Stop', 'PreToolUse']) assert.equal(hooks.hooks[event].flatMap(group => group.hooks || []).filter(hook => /codex-(stop-continuation|pretool-session-refresh)\.mjs/.test(hook.command || '')).length, 1);
  const sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  const required = JSON.parse(fs.readFileSync(path.join(source, 'registry/host-skill-dependencies.json'))).skills.filter(skill => skill.required);
  const available = required.map(skill => ({ skill, file: path.join(sourceHome, 'skills', skill.name, 'SKILL.md') }));
  const canVerifyReady = available.every(({ skill, file }) => fs.existsSync(file) && `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}` === skill.contentHash);
  if (canVerifyReady) {
    for (const { skill, file } of available) { const dest = path.join(codexHome, 'skills', skill.name); fs.mkdirSync(dest, { recursive: true }); fs.copyFileSync(file, path.join(dest, 'SKILL.md')); }
    const ready = install(); assert.equal(ready.status, 0, ready.stderr || ready.stdout); assert.equal(JSON.parse(ready.stdout).resumed, true); assert.equal(JSON.parse(ready.stdout).preflight, 'ready');
  }
  const interruptedHome = path.join(root, 'interrupted-user'), interruptedCodex = path.join(interruptedHome, '.codex'), signalFile = path.join(root, 'copy-started'), hook = path.join(root, 'pause-copy.cjs');
  fs.mkdirSync(interruptedHome, { recursive: true });
  fs.writeFileSync(hook, "const fs=require('fs');const cp=fs.cpSync;fs.cpSync=function(...args){if(process.env.APEX_TEST_COPY_SIGNAL && String(args[1]).includes('.staging-')){fs.writeFileSync(process.env.APEX_TEST_COPY_SIGNAL,'started');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30000)}return cp.apply(this,args)};");
  const interruptedEnv = { ...env, HOME: interruptedHome, CODEX_HOME: interruptedCodex, NODE_OPTIONS: `--require=${hook}`, APEX_TEST_COPY_SIGNAL: signalFile };
  const child = spawn(process.execPath, [path.join(source, 'scripts/install.mjs')], { env: interruptedEnv, stdio: 'ignore' });
  const closed = new Promise(resolve => child.once('close', resolve));
  const deadline = Date.now() + 15000;
  while (!fs.existsSync(signalFile) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  if (!fs.existsSync(signalFile)) { child.kill('SIGKILL'); await closed; throw new Error('copy interruption fixture did not start'); }
  child.kill('SIGKILL'); await closed;
  assert.equal(fs.existsSync(path.join(interruptedCodex, 'apex/APEX')), false, 'an interrupted copy must not publish a partial target');
  const recovered = spawnSync(process.execPath, [path.join(source, 'scripts/install.mjs')], { env: { ...env, HOME: interruptedHome, CODEX_HOME: interruptedCodex }, encoding: 'utf8', timeout: 120000 });
  assert.equal(recovered.status, 2, recovered.stderr || recovered.stdout);
  assert.equal(JSON.parse(recovered.stdout).installed, true);
  const hookHome = path.join(root, 'hook-failure-user'), hookCodex = path.join(hookHome, '.codex'), failHook = path.join(root, 'fail-hook-install.cjs');
  fs.mkdirSync(hookHome, { recursive: true });
  fs.writeFileSync(failHook, "const c=require('child_process');const run=c.spawnSync;c.spawnSync=function(command,args,...rest){if(args.some(x=>String(x).endsWith('install-codex-stop-hook.mjs')))return {status:1,stdout:'',stderr:'fixture hook failure'};return run.call(this,command,args,...rest)};");
  const failedHook = spawnSync(process.execPath, [path.join(source, 'scripts/install.mjs')], { env: { ...env, HOME: hookHome, CODEX_HOME: hookCodex, NODE_OPTIONS: `--require=${failHook}` }, encoding: 'utf8', timeout: 120000 });
  assert.equal(failedHook.status, 1); assert.match(failedHook.stderr, /fixture hook failure/);
  assert.ok(fs.existsSync(path.join(hookCodex, 'apex/APEX/.apex-install.json')), 'completed copy must be identifiable before hook installation');
  const resumedHook = spawnSync(process.execPath, [path.join(source, 'scripts/install.mjs')], { env: { ...env, HOME: hookHome, CODEX_HOME: hookCodex }, encoding: 'utf8', timeout: 120000 });
  assert.equal(resumedHook.status, 2, resumedHook.stderr || resumedHook.stdout); assert.equal(JSON.parse(resumedHook.stdout).resumed, true);
  const sourceFile = path.join(source, 'scripts/preflight.mjs'), installedFile = path.join(installed, 'scripts/preflight.mjs');
  const sourceBytes = fs.readFileSync(sourceFile), installedBytes = fs.readFileSync(installedFile);
  fs.appendFileSync(sourceFile, '\n// source changed\n');
  const changedSource = install(); assert.equal(changedSource.status, 1); assert.match(changedSource.stderr, /target is not empty or differs/);
  assert.deepEqual(fs.readFileSync(installedFile), installedBytes);
  fs.writeFileSync(sourceFile, sourceBytes); fs.appendFileSync(installedFile, '\n// installed changed\n');
  const changedInstalled = install(); assert.equal(changedInstalled.status, 1); assert.match(changedInstalled.stderr, /target is not empty or differs/);
  assert.notDeepEqual(fs.readFileSync(installedFile), installedBytes, 'retry must not overwrite an existing modification');
  if (symlinkSupported) {
    fs.renameSync(source, `${source}-moved`);
    assert.equal(fs.realpathSync(path.join(installed, 'readme-link.md')), fs.realpathSync(path.join(installed, 'README.md')), 'installed link must remain valid after source moves');
  }
  console.log(JSON.stringify({ status: 'passed', readyAfterDependenciesVerified: canVerifyReady, symlinkVerified: symlinkSupported, coverage: 'interrupted copy, failed hook and blocked preflight recover without duplicate hooks or overwriting changed source or target' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
