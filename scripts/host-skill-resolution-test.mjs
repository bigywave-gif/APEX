import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveHostSkill } from './host-skill-resolution.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-host-skill-resolution-'));
try {
  const home = path.join(root, '.codex'), first = path.join(home, 'skills/taste-skill/SKILL.md'), alias = path.join(home, 'skills/design-taste-frontend/SKILL.md');
  const hash = content => `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`, skill = { name: 'taste-skill', aliases: ['design-taste-frontend'], contentHash: hash('locked') };
  assert.equal(resolveHostSkill(skill, home, root), null);
  fs.mkdirSync(path.dirname(first), { recursive: true }); fs.writeFileSync(first, 'different');
  assert.equal(resolveHostSkill(skill, home, root).path, first, 'an unmatched version remains available for diagnostics');
  fs.mkdirSync(path.dirname(alias), { recursive: true }); fs.writeFileSync(alias, 'locked');
  assert.equal(resolveHostSkill(skill, home, root).path, alias, 'the locked alias must win over an earlier unmatched version');
  assert.equal(fs.readFileSync(first, 'utf8'), 'different', 'resolution must not modify another installed version');
  fs.writeFileSync(first, 'locked'); assert.equal(resolveHostSkill(skill, home, root).path, first, 'candidate priority is deterministic when multiple files match');
  const custom = path.join(root, 'custom', 'codex'), shared = path.join(root, '.agents/skills/design-taste-frontend/SKILL.md');
  fs.mkdirSync(path.dirname(shared), { recursive: true }); fs.writeFileSync(shared, 'locked');
  assert.equal(resolveHostSkill(skill, custom, root).path, shared, 'a custom CODEX_HOME can still discover the user-wide agent Skill');
  console.log(JSON.stringify({ status: 'passed', coverage: 'locked aliases selected consistently without overwriting installed versions' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
