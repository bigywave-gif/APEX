import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { initializeLedger, recordArtifact } from './run-ledger.mjs';
import { assertReviewedImportBuildEvidence } from './reviewed-import-exceptions.mjs';

// Isolate the gateway stub; the ledger, declared npm build and orchestrator are real.
const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-final-build-'));
const home = path.join(temp, 'home'), core = path.join(home, 'apex', 'APEX');
const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
try {
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(source, core, { recursive: true, filter: file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file)) });
  fs.writeFileSync(path.join(core, 'scripts/apex-runtime-guard.mjs'), 'export function requireRouterAction() { return {}; }\nexport function requireRouterProject() {}\n');
  for (const scenario of ['passed', 'missing', 'failed', 'dependency-drift']) {
    const includeBuild = scenario !== 'missing', project = path.join(temp, scenario), run = path.join(project, '.apex/runs/fixture');
    fs.mkdirSync(path.join(run, 'operations'), { recursive: true });
    const manifest = { scripts: { build: 'node build.cjs' } };
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(project, 'build.cjs'), `require('node:fs').writeFileSync('build-ran', 'yes');${scenario === 'failed' ? 'process.exit(7);' : scenario === 'dependency-drift' ? "require('node:fs').mkdirSync('node_modules');" : ''}\n`);
    const build = { id: 'package-build', type: 'command', command: 'npm run build', timeoutMs: 30000 };
    const plan = { categories: { runtime: includeBuild ? [build] : [] } };
    const inventory = { scripts: manifest.scripts, testCommands: [{ ...build, purpose: 'build' }] };
    const reference = { reviewedImportExceptions: {}, unresolvedResources: [] };
    const state = { runId: 'fixture', revision: 1, track: 'existing', roleChain: { confirmationModel: 'two-confirmations' }, gates: { gate3: { status: 'pending' } }, artifacts: { verificationPlan: 'plan.json', verificationInventory: 'inventory.json', codeReference: 'code-reference.json', existingBaseline: 'existing-baseline.json', deliveryContract: 'delivery-contract.json' } };
    const put = (name, value) => fs.writeFileSync(path.join(run, name), JSON.stringify(value));
    put('state.json', state); put('plan.json', plan); put('inventory.json', inventory); put('code-reference.json', reference); put('existing-baseline.json', { codeReference: {} }); put('delivery-contract.json', { verificationRequirements: [] });
    initializeLedger(run, state, 'fixture');
    for (const [name, script] of [['plan.json', 'verification-planner.mjs'], ['inventory.json', 'project-intake.mjs']]) {
      const receipt = { status: 'succeeded', action: 'verify', script, authorizationRef: `authorizations/${name}`, operationKey: `fixture-${name}`, outputFileHashes: { [name]: hash(fs.readFileSync(path.join(run, name))) } };
      put(`operations/${name}`, receipt);
      recordArtifact(run, { artifactId: `fixture-${name}`, reference: name, sha256: receipt.outputFileHashes[name], metadata: { action: receipt.action, script, authorizationRef: receipt.authorizationRef, operationKey: receipt.operationKey } });
    }
    const result = spawnSync(process.execPath, [path.join(core, 'scripts/verification-orchestrator.mjs'), 'run', run, path.join(run, 'plan.json'), project], { encoding: 'utf8', timeout: 60000, env: { ...process.env, CODEX_HOME: home, APEX_ROUTER_PROJECT_ROOT: project } });
    const output = JSON.parse(fs.readFileSync(path.join(run, 'verification-bundle.json')));
    if (scenario === 'passed') {
      assert.equal(result.status, 0, result.stderr || result.stdout);
      assert.equal(fs.readFileSync(path.join(project, 'build-ran'), 'utf8'), 'yes');
      assert.equal(output.runtime.find(item => item.id === 'package-build')?.status, 'passed');
      assertReviewedImportBuildEvidence(project, reference, plan, output);
      fs.mkdirSync(path.join(project, 'node_modules'));
      assert.throws(() => assertReviewedImportBuildEvidence(project, reference, plan, output), /final build/);
    } else if (scenario === 'missing') {
      assert.notEqual(result.status, 0);
      assert.ok(output.unverified.some(item => item.id === 'reviewed-import-build'));
      assert.equal(fs.existsSync(path.join(project, 'build-ran')), false);
    } else if (scenario === 'failed') {
      assert.notEqual(result.status, 0);
      assert.equal(output.runtime.find(item => item.id === 'package-build')?.status, 'failed');
      assert.ok(output.unverified.some(item => item.id === 'reviewed-import-build-state'));
      assert.throws(() => assertReviewedImportBuildEvidence(project, reference, plan, output), /final build/);
    } else {
      assert.notEqual(result.status, 0);
      assert.equal(output.runtime.find(item => item.id === 'package-build')?.status, 'passed');
      assert.ok(output.unverified.some(item => item.id === 'reviewed-import-build-state'));
      assert.throws(() => assertReviewedImportBuildEvidence(project, reference, plan, output), /final build/);
    }
  }
  console.log(JSON.stringify({ status: 'passed', scope: 'actual declared build and verification bundle; Router authorization stubbed in isolated copy' }));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
