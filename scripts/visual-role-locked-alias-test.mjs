#!/usr/bin/env node
// The host skill and all workflow changes are confined to a temporary home.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveTasteSkill } from './required-visual-skill.mjs';

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const original = resolveTasteSkill(sourceHome), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-taste-alias-'));
const userHome = path.join(temp, 'user'), home = path.join(temp, 'custom', 'codex'), core = path.join(home, 'apex', 'APEX');
try {
  const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
  fs.mkdirSync(path.dirname(core), { recursive: true }); fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const copiedSkills = path.join(home, 'skills');
  if (fs.lstatSync(copiedSkills).isSymbolicLink() || !fs.realpathSync(copiedSkills).startsWith(`${fs.realpathSync(temp)}${path.sep}`)) throw new Error('copied skill directory must remain inside the temporary fixture');
  const first = path.join(home, 'skills', 'taste-skill', 'SKILL.md'), alias = path.join(userHome, '.agents', 'skills', 'design-taste-frontend', 'SKILL.md');
  fs.rmSync(path.dirname(first), { recursive: true, force: true });
  fs.rmSync(path.join(home, 'skills', 'design-taste-frontend'), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(first), { recursive: true }); fs.mkdirSync(path.dirname(alias), { recursive: true });
  fs.copyFileSync(original.path, alias); fs.writeFileSync(first, '# Different installed version\n');
  const fixture = path.join(core, 'scripts', 'visual-role-skill-integration-test.mjs'), source = fs.readFileSync(fixture, 'utf8'), marker = '  const queued = agentRuntimeStatus(runDir, jobId).jobs[0];';
  assert.equal(source.split(marker).length, 2);
  const selectionMarker = "  const selection = expect(invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']), 'select visual roles');";
  assert.equal(source.split(selectionMarker).length, 2);
  const registryCheck = `  const registryPath = path.join(apexRoot, 'registry/agency-role-registry.json');
  const registryBytes = fs.readFileSync(registryPath);
  try {
    const registry = JSON.parse(registryBytes);
    registry.roles = registry.roles.filter(role => role.id !== 'ui-designer');
    fs.writeFileSync(registryPath, JSON.stringify(registry));
    const missingDesigner = invoke(authorize(), 'role-advisory.mjs', ['select', runDir, 'visual']);
    assert.notEqual(missingDesigner.status, 0);
    assert.match(missingDesigner.stderr, /visual role registry must select the required ui-designer/);
    assert.equal(agentRuntimeStatus(runDir).jobs.length, 0);
  } finally { fs.writeFileSync(registryPath, registryBytes); }
  const raceHook = path.join(root, 'registry-race.cjs');
  fs.writeFileSync(raceHook, "const fs=require('fs');const read=fs.readFileSync;let changed=false;fs.readFileSync=function(p,...args){const result=read.call(this,p,...args);if(!changed&&process.argv[1]?.endsWith('/apex-action.mjs')&&p===process.env.APEX_TEST_REGISTRY_RACE){changed=true;fs.appendFileSync(p,' ')}return result};");
  const raceAuth = authorize(), oldOptions = process.env.NODE_OPTIONS;
  try {
    process.env.NODE_OPTIONS = (oldOptions ? oldOptions + ' ' : '') + '--require=' + raceHook;
    process.env.APEX_TEST_REGISTRY_RACE = registryPath;
    const raced = invoke(raceAuth, 'role-advisory.mjs', ['select', runDir, 'visual']);
    assert.notEqual(raced.status, 0);
    assert.match(raced.stderr, /role registry input files changed before admission/);
    assert.equal(fs.existsSync(path.join(runDir, 'operations', path.basename(raceAuth))), false);
    assert.equal(agentRuntimeStatus(runDir).jobs.length, 0);
  } finally {
    if (oldOptions === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = oldOptions;
    delete process.env.APEX_TEST_REGISTRY_RACE;
    fs.writeFileSync(registryPath, registryBytes);
  }
`;
  fs.writeFileSync(fixture, source.replace(selectionMarker, registryCheck + selectionMarker).replace(marker, `${marker}\n  assert.equal(fs.realpathSync(queued.payload.tasteSkill.path), fs.realpathSync(process.env.APEX_TEST_LOCKED_ALIAS));`));
  const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, HOME: userHome, CODEX_HOME: home, APEX_TEST_LOCKED_ALIAS: alias }, encoding: 'utf8', timeout: 600000, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(result.status, 0, (result.stderr || result.stdout || result.error?.message || '').slice(-2500));
  console.log(JSON.stringify({ status: 'passed', coverage: 'UI designer loads the locked shared alias with custom CODEX_HOME and a different local version' }));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
