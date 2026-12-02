#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveTasteSkill, loadTasteSkill, availableAgentSkills, loadAgentSkill, availableVisualSkills, supportedVisualSkillNames, availableStitchSkills, loadStitchSkill } from './required-visual-skill.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-taste-skill-'));
const originalHome = process.env.HOME;
process.env.HOME = root;
try {
  assert.throws(() => resolveTasteSkill(root), /not installed/);
  const file = path.join(root, 'skills', 'taste-skill', 'SKILL.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '# Taste\nApply only context-appropriate rules.\n');
  const binding = resolveTasteSkill(root);
  assert.match(loadTasteSkill(binding, root).content, /context-appropriate/);
  fs.writeFileSync(file, '# Changed\n');
  assert.throws(() => loadTasteSkill(binding, root), /changed after role selection/);
  for (const directory of ['redesign-skill', 'minimalist-skill', 'brutalist-skill', 'soft-skill', 'gpt-tasteskill', 'image-to-code-skill', 'imagegen-frontend-web', 'imagegen-frontend-mobile', 'framer-motion']) {
    const file = path.join(root, 'skills', directory, 'SKILL.md'); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, '# Fixture skill\n');
  }
  const discovered = availableVisualSkills(root);
  for (const name of ['redesign-existing-projects', 'minimalist-ui', 'industrial-brutalist-ui', 'high-end-visual-design', 'gpt-taste', 'image-to-code', 'imagegen-frontend-web', 'imagegen-frontend-mobile', 'framer-motion']) {
    assert.ok(discovered.some(skill => skill.name === name), `${name} must be discoverable`);
    assert.ok(supportedVisualSkillNames.has(name), `${name} must be accepted by the plan and source manifest`);
  }
  const extraFile = path.join(root, 'skills', 'team-visual', 'SKILL.md');
  fs.mkdirSync(path.dirname(extraFile), { recursive: true });
  fs.writeFileSync(extraFile, '---\nname: team-visual-language\ndescription: Use for product visual design and brand direction.\n---\n# Team design rules\n');
  const extra = availableAgentSkills('visual', 'ui-designer', root).find(item => item.name === 'team-visual-language');
  assert.ok(extra, 'an installed design skill outside the curated catalog must be offered');
  assert.match(loadAgentSkill('visual', 'ui-designer', extra.name, extra.sha256, root).content, /Team design rules/);
  assert.throws(() => loadAgentSkill('visual', 'ux-architect', extra.name, extra.sha256, root), /missing or changed/);
  fs.appendFileSync(extraFile, 'changed'); assert.throws(() => loadAgentSkill('visual', 'ui-designer', extra.name, extra.sha256, root), /missing or changed/);
  const duplicate = path.join(root, 'skills', 'another-visual', 'SKILL.md'); fs.mkdirSync(path.dirname(duplicate), { recursive: true });
  fs.writeFileSync(duplicate, '---\nname: team-visual-language\ndescription: UI design direction.\n---\n# Duplicate\n');
  assert.ok(!availableVisualSkills(root).some(item => item.name === 'team-visual-language'), 'ambiguous names cannot be loaded silently');
  fs.writeFileSync(duplicate, '---\nname: team-visual-language\ndescription: General data processing.\n---\n# Duplicate\n');
  assert.ok(!availableVisualSkills(root).some(item => item.name === 'team-visual-language'), 'a same-named nonvisual skill is still ambiguous');
  for (const name of ['research-intake', 'ponytail', 'react', 'tailwind', 'heroui', 'radix', 'storybook', 'andrej-karpathy-skills']) {
    const skill = path.join(root, 'skills', name, 'SKILL.md'); fs.mkdirSync(path.dirname(skill), { recursive: true }); fs.writeFileSync(skill, `# ${name}\nactual instructions\n`);
  }
  assert.equal(availableStitchSkills(root).length, 0);
  const stitchFile = path.join(root, 'skills', 'stitch-skill', 'SKILL.md'); fs.mkdirSync(path.dirname(stitchFile), { recursive: true }); fs.writeFileSync(stitchFile, '# Stitch adaptation fixture');
  const stitch = availableStitchSkills(root)[0]; assert.equal(stitch.name, 'stitch-design-taste'); assert.match(loadStitchSkill(stitch.name, stitch.sha256, root).content, /Stitch adaptation/);
  fs.writeFileSync(stitchFile, '# Changed'); assert.throws(() => loadStitchSkill(stitch.name, stitch.sha256, root), /missing or changed/);
  const research = availableAgentSkills('gate1', 'product-manager', root).find(item => item.name === 'research-intake');
  const ponytail = availableAgentSkills('implementation', 'frontend-engineer', root).find(item => item.name === 'ponytail');
  assert.match(loadAgentSkill('gate1', 'product-manager', 'research-intake', research.sha256, root).content, /actual instructions/);
  assert.match(loadAgentSkill('implementation', 'frontend-engineer', 'ponytail', ponytail.sha256, root).content, /actual instructions/);
  for (const name of ['react', 'tailwind', 'heroui', 'radix', 'storybook', 'framer-motion', 'andrej-karpathy-skills']) {
    const skill = availableAgentSkills('implementation', 'frontend-engineer', root).find(item => item.name === name);
    assert.ok(skill, `${name} must be discoverable by the frontend role`);
    assert.ok(loadAgentSkill('implementation', 'frontend-engineer', name, skill.sha256, root).content.length);
    assert.throws(() => loadAgentSkill('implementation', 'backend-architect', name, skill.sha256, root), /missing or changed/);
  }
  const uxFile = path.join(root, 'skills', 'ui-ux-pro-max-skill', 'SKILL.md'); fs.mkdirSync(path.dirname(uxFile), { recursive: true });
  fs.writeFileSync(uxFile, '# Local design guidance\nProject-specific instructions are not a searchable style database.\n');
  const ux = availableVisualSkills(root).find(skill => skill.name === 'ui-ux-pro-max-skill');
  assert.ok(ux); assert.match(ux.scope, /实际.*(?:来源|数据库)/, 'skill discovery must not promise an unverified style library');
  const catalog = availableVisualSkills(root).find(skill => skill.name === 'ui-ux-pro-max-catalog');
  assert.ok(catalog && catalog.path !== ux.path, 'the bundled catalog must coexist with the user-installed skill');
  assert.match(loadAgentSkill('visual', 'ui-designer', catalog.name, catalog.sha256, root).content, /固定提交/);
  fs.writeFileSync(uxFile, 'x'.repeat(1024 * 1024));
  assert.ok(availableVisualSkills(root).some(skill => skill.name === 'ui-ux-pro-max-skill'), 'the documented size boundary must remain usable');
  fs.writeFileSync(uxFile, 'x'.repeat(1024 * 1024 + 1));
  assert.ok(!availableVisualSkills(root).some(skill => skill.name === 'ui-ux-pro-max-skill'), 'oversized curated visual skills must not be read or advertised');
  fs.writeFileSync(path.join(root, 'skills', 'ponytail', 'SKILL.md'), 'x'.repeat(1024 * 1024 + 1));
  assert.ok(!availableAgentSkills('implementation', 'frontend-engineer', root).some(skill => skill.name === 'ponytail'), 'oversized role skills must not be read or advertised');
  fs.writeFileSync(stitchFile, 'x'.repeat(1024 * 1024 + 1));
  assert.equal(availableStitchSkills(root).length, 0, 'oversized optional Stitch skills must not be advertised');
  const changing = path.join(root, 'skills', 'google-design-md', 'SKILL.md'); fs.mkdirSync(path.dirname(changing), { recursive: true }); fs.writeFileSync(changing, '# Initial\n');
  const originalRead = fs.readSync; let injected = false;
  try {
    fs.readSync = (...args) => { if (!injected) { injected = true; fs.appendFileSync(changing, 'changed'); } return originalRead(...args); };
    assert.ok(!availableVisualSkills(root).some(skill => skill.name === 'google-design-md'), 'a skill changed during reading must not be advertised');
  } finally { fs.readSync = originalRead; }
  if (process.platform !== 'win32' && fs.constants.O_NONBLOCK) {
    const fifoRoot = fs.mkdtempSync(path.join(root, 'fifo-'));
    for (const name of ['google-design-md', 'ponytail', 'stitch-skill', 'taste-skill']) {
      const file = path.join(fifoRoot, 'skills', name, 'SKILL.md'); fs.mkdirSync(path.dirname(file), { recursive: true });
      assert.equal(spawnSync('mkfifo', [file]).status, 0);
    }
    const dynamicFile = path.join(fifoRoot, 'skills', 'dynamic-race', 'SKILL.md');
    fs.mkdirSync(path.dirname(dynamicFile), { recursive: true }); fs.writeFileSync(dynamicFile, '---\nname: dynamic-race\ndescription: visual design\n---\n');
    const moduleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'required-visual-skill.mjs')).href;
    const hostModuleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'host-skill-resolution.mjs')).href;
    const source = `import fs from 'node:fs'; import {spawnSync} from 'node:child_process'; import {availableVisualSkills,availableAgentSkills,availableStitchSkills} from ${JSON.stringify(moduleUrl)};
      import {readRegularHostSkill,resolveHostSkill} from ${JSON.stringify(hostModuleUrl)};
      const root=${JSON.stringify(fifoRoot)}, target=${JSON.stringify(dynamicFile)}, stat=fs.statSync; let changed=false;
      fs.statSync=(file,...args)=>{const result=stat(file,...args);if(file===target&&!changed){changed=true;fs.unlinkSync(target);if(spawnSync('mkfifo',[target]).status!==0)throw Error('mkfifo failed')}return result};
      if(availableVisualSkills(root).some(s=>['google-design-md','dynamic-race'].includes(s.name))||availableAgentSkills('implementation','frontend-engineer',root).some(s=>s.name==='ponytail')||availableStitchSkills(root).length)process.exit(2);
      if(!changed)process.exit(3);
      if(resolveHostSkill({name:'taste-skill'},root,root)!==null)process.exit(4);
      try{readRegularHostSkill(root+'/skills/taste-skill/SKILL.md');process.exit(5)}catch(error){if(!/not a regular file/.test(error.message))throw error}`;
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', source], { timeout: 5000, encoding: 'utf8' });
    assert.equal(child.status, 0, `non-regular skill files must not hang discovery: ${child.error || child.stderr}`);
  }
  assert.throws(() => loadAgentSkill('gate1', 'backend-architect', 'research-intake', research.sha256, root), /missing or changed/);
  assert.throws(() => loadAgentSkill('implementation', 'frontend-engineer', 'ponytail', 'sha256:wrong', root), /missing or changed/);
  console.log(JSON.stringify({ status: 'passed', scope: 'skill discovery, role restrictions, content hashes and loading' }));
} finally { if (originalHome === undefined) delete process.env.HOME; else process.env.HOME = originalHome; fs.rmSync(root, { recursive: true, force: true }); }
