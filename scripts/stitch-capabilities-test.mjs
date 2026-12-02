#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stitchImageCapabilities } from './stitch-capabilities.mjs';

const textOnly = stitchImageCapabilities([{ name: 'upload_design_md', description: 'Upload a DESIGN.md file.' }, { name: 'download_file', description: 'Download an image or HTML.' }]);
assert.equal(textOnly.imageReferenceInput, null, 'lack of a name match does not prove the server lacks a suitable input schema');
assert.equal(textOnly.nativeImageSubmissionAvailable, false);
assert.equal(textOnly.fallback, 'stitch-ui-automation');
const possible = stitchImageCapabilities([{ name: 'upload_image', description: 'Upload an image.' }]);
assert.deepEqual(possible.imageTools, ['upload_image']);
assert.equal(possible.imageReferenceInput, null, 'a name match does not establish the remote input contract');
assert.equal(possible.detection, 'candidate-only');
assert.equal(possible.nativeImageSubmissionAvailable, false, 'a matching name does not implement or validate an MCP upload adapter');
assert.equal(possible.fallback, 'stitch-ui-automation');
assert.throws(() => stitchImageCapabilities(null), /must be an array/);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex stitch capabilities '));
try {
  const source = path.dirname(fileURLToPath(import.meta.url)), home = path.join(root, 'home'), scripts = path.join(home, 'apex', 'APEX', 'scripts');
  fs.mkdirSync(path.dirname(scripts), { recursive: true }); fs.cpSync(source, scripts, { recursive: true });
  const preload = path.join(root, 'mock-fetch.cjs');
  fs.writeFileSync(preload, `global.fetch=async()=>({ok:true,json:async()=>({result:process.env.MOCK_STITCH_LIST==='invalid'?{}:{tools:process.env.MOCK_STITCH_LIST==='candidate'?[{name:'upload_image'}]:[]}})});`);
  const run = mode => spawnSync(process.execPath, [path.join(scripts, 'stitch-sync.mjs'), 'capabilities'], { encoding: 'utf8', env: { ...process.env, CODEX_HOME: home, STITCH_API_KEY: 'fixture', MOCK_STITCH_LIST: mode, NODE_OPTIONS: [process.env.NODE_OPTIONS, '--require=' + JSON.stringify(preload)].filter(Boolean).join(' ') }, timeout: 30000 });
  const current = run('empty'); assert.equal(current.status, 0, current.stderr); assert.equal(JSON.parse(current.stdout).fallback, 'stitch-ui-automation');
  const candidate = run('candidate'); assert.equal(candidate.status, 0, candidate.stderr); const reported = JSON.parse(candidate.stdout); assert.equal(reported.imageReferenceInput, null); assert.equal(reported.nativeImageSubmissionAvailable, false); assert.equal(reported.fallback, 'stitch-ui-automation');
  const invalid = run('invalid'); assert.notEqual(invalid.status, 0); assert.match(invalid.stderr, /tool list.*unverified/);
} finally { fs.rmSync(root, { recursive: true, force: true }); }
console.log(JSON.stringify({ status: 'passed', scope: 'image-tool discovery does not claim an unimplemented native submission adapter' }));
