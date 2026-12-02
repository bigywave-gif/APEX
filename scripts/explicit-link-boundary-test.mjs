import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-explicit-link-'));
const env = { ...process.env, APEX_TEST_LEGACY_ROLE_CHAIN: '1' };
const run = (script, args) => spawnSync(process.execPath, [path.join(core, 'scripts', script), ...args], { env, encoding: 'utf8', timeout: 30000 });
const route = args => { const r = run('apex-router.mjs', args); assert.equal(r.status, 0, r.stderr || r.stdout); return JSON.parse(r.stdout); };
try {
  for (const mode of ['external', 'internal']) {
    const runId = `link-${mode}`, session = `session-${mode}`, dir = path.join(project, '.apex', 'runs', runId);
    route(['intake', project, runId, 'greenfield', 'standard', 'interactive', session, '确认调用 APEX']);
    const target = path.join(mode === 'external' ? project : dir, `input-${mode}.json`), link = path.join(dir, 'source-link.json');
    const value = `fixture-${mode}-invalid-json`; fs.writeFileSync(target, value); fs.symlinkSync(target, link);
    const auth = route(['authorize', project, runId, session, 'record_context']);
    const result = run('apex-action.mjs', ['run', project, runId, session, auth.authorizationRef, 'record_context', 'contract-recorder.mjs', 'domain', dir, link]);
    assert.notEqual(result.status, 0);
    const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'operations', path.basename(auth.authorizationRef)), 'utf8'));
    const digest = `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;
    if (mode === 'external') { assert.equal(receipt.inputFileHashes['source-link.json'], undefined, 'outside target must not be hashed as Run input'); assert.equal(JSON.stringify(receipt.inputFileHashes).includes(digest), false); assert.equal(JSON.stringify(receipt.runInputHashes).includes(digest), false); }
    else assert.equal(receipt.inputFileHashes['source-link.json'], digest, 'internal target must remain bound to its explicit argument');
  }
  console.log(JSON.stringify({ status: 'passed', scope: 'explicit Run-local symlink input hashes only Run-internal targets' }));
} finally { fs.rmSync(project, { recursive: true, force: true }); }
