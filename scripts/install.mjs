#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { apexRoot, canonicalApexRoot, codexHome, globalBridge, isCanonicalApexRoot } from './apex-paths.mjs';

function fail(message) { console.error(`APEX install failed: ${message}`); process.exit(1); }
function hash(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function copyTree(source, target) {
  fs.cpSync(source, target, { recursive: true, force: true, verbatimSymlinks: true, filter: value => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(value)) });
}
function sourceTreeMatches(source, target) {
  const ignored = new Set(['.git', 'node_modules', '.DS_Store', '.apex-install.json']);
  const compare = (left, right) => {
    const a = fs.lstatSync(left), b = fs.lstatSync(right);
    if (a.isSymbolicLink() || b.isSymbolicLink()) return a.isSymbolicLink() && b.isSymbolicLink() && fs.readlinkSync(left) === fs.readlinkSync(right);
    if (a.isDirectory() !== b.isDirectory() || a.isFile() !== b.isFile()) return false;
    if (a.isFile()) return hash(left) === hash(right);
    if (!a.isDirectory()) return false;
    const names = dir => fs.readdirSync(dir).filter(name => !ignored.has(name)).sort();
    const leftNames = names(left), rightNames = names(right);
    return JSON.stringify(leftNames) === JSON.stringify(rightNames) && leftNames.every(name => compare(path.join(left, name), path.join(right, name)));
  };
  try { return compare(source, target); } catch { return false; }
}
let resuming = false;
if (!isCanonicalApexRoot()) {
  if (fs.existsSync(canonicalApexRoot) && fs.readdirSync(canonicalApexRoot).length) {
    try {
      const marker = JSON.parse(fs.readFileSync(path.join(canonicalApexRoot, '.apex-install.json'), 'utf8'));
      resuming = marker.schemaVersion === '1.0' && fs.realpathSync(marker.sourceRoot) === fs.realpathSync(apexRoot) && fs.realpathSync(marker.apexRoot) === fs.realpathSync(canonicalApexRoot) && sourceTreeMatches(apexRoot, canonicalApexRoot);
    } catch { resuming = false; }
    if (!resuming) fail(`target is not empty or differs from the original installation source: ${canonicalApexRoot}`);
  }
  fs.mkdirSync(path.dirname(canonicalApexRoot), { recursive: true });
  if (!resuming) {
    // Publish only a complete copy; an interrupted copy cannot occupy the target.
    const staging = fs.mkdtempSync(`${canonicalApexRoot}.staging-`);
    try {
      copyTree(apexRoot, staging);
      const sourceBridge = path.join(staging, 'runtime', 'host-bridges', 'codex-skill', 'SKILL.md');
      fs.writeFileSync(path.join(staging, '.apex-install.json'), `${JSON.stringify({ schemaVersion: '1.0', apexRoot: canonicalApexRoot, installedAt: new Date().toISOString(), sourceRoot: apexRoot, bridgeHash: hash(sourceBridge) }, null, 2)}\n`);
      if (fs.existsSync(canonicalApexRoot)) fs.rmdirSync(canonicalApexRoot);
      fs.renameSync(staging, canonicalApexRoot);
    } catch (error) { fs.rmSync(staging, { recursive: true, force: true }); fail(`cannot publish install copy: ${error.message}`); }
  }
}
const installedRoot = canonicalApexRoot;
const installMarker = path.join(installedRoot, '.apex-install.json');
if (!fs.existsSync(installMarker)) {
  const sourceBridge = path.join(installedRoot, 'runtime', 'host-bridges', 'codex-skill', 'SKILL.md');
  fs.writeFileSync(installMarker, `${JSON.stringify({ schemaVersion: '1.0', apexRoot: installedRoot, installedAt: new Date().toISOString(), sourceRoot: apexRoot, bridgeHash: hash(sourceBridge) }, null, 2)}\n`);
}
const bundledSkill = path.join(installedRoot, 'skills', 'google-design-md');
const bundledTarget = path.join(codexHome, 'skills', 'google-design-md');
if (!fs.existsSync(bundledTarget)) { fs.mkdirSync(path.dirname(bundledTarget), { recursive: true }); copyTree(bundledSkill, bundledTarget); }
const bridgeSource = path.join(installedRoot, 'runtime', 'host-bridges', 'codex-skill', 'SKILL.md');
fs.mkdirSync(path.dirname(globalBridge), { recursive: true });
fs.copyFileSync(bridgeSource, globalBridge);
if (hash(bridgeSource) !== hash(globalBridge)) fail('bridge hash verification failed');
const stopHook = spawnSync(process.execPath, [path.join(installedRoot, 'scripts', 'install-codex-stop-hook.mjs')], { encoding: 'utf8', env: { ...process.env, CODEX_HOME: codexHome } });
if (stopHook.status !== 0) fail(`Stop hook installation failed: ${(stopHook.stderr || stopHook.stdout).trim()}`);
const refreshHook = spawnSync(process.execPath, [path.join(installedRoot, 'scripts', 'install-codex-session-refresh-hook.mjs')], { encoding: 'utf8', env: { ...process.env, CODEX_HOME: codexHome } });
if (refreshHook.status !== 0) fail(`Session refresh hook installation failed: ${(refreshHook.stderr || refreshHook.stdout).trim()}`);
const preflight = spawnSync(process.execPath, [path.join(installedRoot, 'scripts', 'preflight.mjs'), '--json'], { encoding: 'utf8', env: { ...process.env, APEX_ROOT: installedRoot } });
console.log(JSON.stringify({ installed: true, resumed: resuming, apexRoot: installedRoot, bridge: globalBridge, stopHook: (stopHook.stdout || '').trim(), refreshHook: (refreshHook.stdout || '').trim(), preflight: preflight.status === 0 ? 'ready' : 'blocked', detail: (preflight.stdout || preflight.stderr).trim() }, null, 2));
if (preflight.status !== 0) process.exitCode = 2;
