import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { initializeLedger, configureRunTokenBudget, recordArtifact, registerAgent, enqueueAgentJob, claimAgentJob, reserveOptionalSkillLoad, settleAgentJob, completeAgentAdvisory, agentRuntimeStatus } from './run-ledger.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-optional-skill-budget-'));
try {
  const state = { runId: 'optional-skill-budget', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
  fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify(state)); initializeLedger(root, state, 'fixture');
  configureRunTokenBudget(root, { limit: 120, verificationReserve: 20 });
  registerAgent(root, { agentId: 'designer', vocation: 'designer', stage: 'visual' });
  const job = enqueueAgentJob(root, { agentId: 'designer', stage: 'visual', inputHash: 'fixture', payload: { tokenBudget: 40, stageTokenBudget: 60 } });
  const claim = claimAgentJob(root, job.jobId); assert.equal(claim.status, 'running');
  const content = 'x'.repeat(160), skill = { name: 'fixture-design', path: '/fixture/skill.md', sha256: `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`, content };
  const input = { jobId: job.jobId, stage: 'visual', leaseToken: claim.leaseToken, skill, operationReceipt: 'operations/fixture-1.json' };
  const added = reserveOptionalSkillLoad(root, input); assert.equal(added.estimatedTokens, 40); assert.equal(added.reservedTokens, 80);
  const replay = reserveOptionalSkillLoad(root, input); assert.equal(replay.status, 'already-reserved'); assert.equal(replay.reservedTokens, 80);
  assert.throws(() => reserveOptionalSkillLoad(root, { ...input, skill: { ...skill, name: 'different' } }), /already bound/);
  assert.throws(() => reserveOptionalSkillLoad(root, { ...input, operationReceipt: 'operations/retry.json' }), /optional-skill-outcome-unverified/, 'a load with an unknown prior outcome must not be dispatched again');
  fs.mkdirSync(path.join(root, 'operations')); fs.writeFileSync(path.join(root, 'operations/fixture-1.json'), JSON.stringify({ status: 'succeeded', action: 'plan_visual', script: 'agent-runtime.mjs', stdout: '{}' }));
  assert.throws(() => reserveOptionalSkillLoad(root, { ...input, operationReceipt: 'operations/retry.json' }), /optional-skill-outcome-unverified/, 'a corrupted success receipt cannot authorize another load');
  const larger = 'y'.repeat(84), tooLarge = { name: 'extra', path: '/fixture/extra.md', content: larger, sha256: `sha256:${crypto.createHash('sha256').update(larger).digest('hex')}` };
  assert.throws(() => reserveOptionalSkillLoad(root, { ...input, skill: tooLarge, operationReceipt: 'operations/fixture-2.json' }), /optional-skill-budget-insufficient/);
  const before = agentRuntimeStatus(root); assert.equal(before.runBudget.reserved, 80); assert.equal(before.runBudget.remainingVerificationReserve, 20);
  const output = path.join(root, 'advisories/visual/designer.json');
  completeAgentAdvisory(root, job.jobId, { leaseToken: claim.leaseToken, output, content: '{}', inputTokens: 70, outputTokens: 5, limit: 60, metadata: { usageSource: 'provider-reported' } });
  const after = agentRuntimeStatus(root, job.jobId); assert.equal(after.jobs[0].status, 'succeeded'); assert.equal(after.runBudget.used, 75);
  assert.throws(() => reserveOptionalSkillLoad(root, input), /not running/);
  const headroom = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-optional-skill-headroom-'));
  try {
    const headroomState = { runId: 'optional-skill-headroom', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(headroom, 'state.json'), JSON.stringify(headroomState)); initializeLedger(headroom, headroomState, 'fixture');
    configureRunTokenBudget(headroom, { limit: 2500, verificationReserve: 0 });
    registerAgent(headroom, { agentId: 'product-manager', vocation: 'product', stage: 'gate1' });
    const headroomJob = enqueueAgentJob(headroom, { agentId: 'product-manager', stage: 'gate1', inputHash: 'fixture', payload: { roleId: 'product-manager', registrySha256: 'fixture-registry', tokenBudget: 2500, stageTokenBudget: 3000 } });
    const ref = 'advisories/gate1/selection.json', file = path.join(headroom, ref); fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ agentJobs: { 'product-manager': headroomJob.jobId }, registry: { sha256: 'fixture-registry' }, tokenBudget: { inputFloor: 1000, requiredSkillFloor: 0, perRole: { 'product-manager': 2500 } } }));
    recordArtifact(headroom, { artifactId: 'selection', reference: ref, sha256: `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}` });
    const lease = claimAgentJob(headroom, headroomJob.jobId, { claimKey: 'headroom_claim_123456' }); assert.equal(lease.status, 'running');
    const headroomSkill = { ...skill, path: path.join(headroom, 'first.md') }; fs.writeFileSync(headroomSkill.path, headroomSkill.content);
    const firstLoad = reserveOptionalSkillLoad(headroom, { jobId: headroomJob.jobId, stage: 'gate1', leaseToken: lease.leaseToken, skill: headroomSkill, operationReceipt: 'operations/headroom-first.json' });
    assert.equal(firstLoad.estimatedTokens, 40); assert.equal(firstLoad.additionalReserved, 0, 'existing role headroom must be used before adding a reservation');
    const secondText = 'z'.repeat(2400), secondSkill = { name: 'second', path: '/fixture/second.md', content: secondText, sha256: `sha256:${crypto.createHash('sha256').update(secondText).digest('hex')}` };
    const secondLoad = { jobId: headroomJob.jobId, stage: 'gate1', leaseToken: lease.leaseToken, skill: secondSkill, operationReceipt: 'operations/headroom-second.json' };
    const originalSelection = fs.readFileSync(file); fs.appendFileSync(file, ' ');
    assert.throws(() => reserveOptionalSkillLoad(headroom, secondLoad), /optional-skill-budget-insufficient: requested=600/, 'unverified selection must not provide headroom');
    fs.writeFileSync(file, originalSelection);
    const db = new DatabaseSync(path.join(headroom, 'run-ledger.sqlite')); const eventRow = db.prepare("SELECT id,payload_json FROM events WHERE event_type='agent-skill-loaded'").get(); const oldEvent = JSON.parse(eventRow.payload_json); delete oldEvent.estimatedTokens; delete oldEvent.additionalReserved;
    db.prepare('UPDATE events SET payload_json = ? WHERE id = ?').run(JSON.stringify(oldEvent), eventRow.id); db.close();
    fs.appendFileSync(file, ' ');
    assert.throws(() => reserveOptionalSkillLoad(headroom, secondLoad), /historical skill budget baseline cannot be verified/);
    fs.writeFileSync(file, originalSelection);
    fs.renameSync(headroomSkill.path, `${headroomSkill.path}.unavailable`);
    assert.throws(() => reserveOptionalSkillLoad(headroom, secondLoad), /historical skill content cannot be verified/);
    fs.renameSync(`${headroomSkill.path}.unavailable`, headroomSkill.path);
    assert.throws(() => reserveOptionalSkillLoad(headroom, secondLoad), /optional-skill-budget-insufficient: requested=140/);
    configureRunTokenBudget(headroom, { limit: 2640, verificationReserve: 0 });
    const expanded = reserveOptionalSkillLoad(headroom, secondLoad); assert.equal(expanded.additionalReserved, 140); assert.equal(expanded.reservedTokens, 2640);
  } finally { fs.rmSync(headroom, { recursive: true, force: true }); }
  const concurrent = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-optional-skill-concurrent-'));
  try {
    const concurrentState = { runId: 'optional-skill-concurrent', revision: 0, track: 'greenfield', scope: 'standard', gates: {}, artifacts: {} };
    fs.writeFileSync(path.join(concurrent, 'state.json'), JSON.stringify(concurrentState)); initializeLedger(concurrent, concurrentState, 'fixture');
    configureRunTokenBudget(concurrent, { limit: 100, verificationReserve: 10 });
    const attempts = [];
    for (const id of ['first', 'second']) {
      registerAgent(concurrent, { agentId: id, vocation: 'designer', stage: 'visual' });
      const item = enqueueAgentJob(concurrent, { agentId: id, stage: 'visual', inputHash: id, payload: { tokenBudget: 30, stageTokenBudget: 100 } });
      const lease = claimAgentJob(concurrent, item.jobId); assert.equal(lease.status, 'running');
      attempts.push({ jobId: item.jobId, stage: 'visual', leaseToken: lease.leaseToken, skill: { ...skill, content: 'x'.repeat(80), sha256: `sha256:${crypto.createHash('sha256').update('x'.repeat(80)).digest('hex')}` }, operationReceipt: `operations/${id}.json` });
    }
    const moduleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'run-ledger.mjs')).href;
    const code = `import {reserveOptionalSkillLoad} from ${JSON.stringify(moduleUrl)}; try {console.log(JSON.stringify(reserveOptionalSkillLoad(process.argv[1], JSON.parse(process.argv[2]))));} catch(e) {console.error(e.message);process.exitCode=1}`;
    const execute = item => new Promise((resolve, reject) => { const child = spawn(process.execPath, ['--input-type=module', '-e', code, concurrent, JSON.stringify(item)]); let out='', err=''; child.stdout.on('data', x => out += x); child.stderr.on('data', x => err += x); child.once('error', reject); child.once('close', status => resolve({ status, out, err })); });
    const results = await Promise.all(attempts.map(execute));
    assert.equal(results.filter(item => item.status === 0).length, 1, 'concurrent reservations must not oversubscribe');
    assert.match(results.find(item => item.status !== 0).err, /optional-skill-budget-insufficient/);
    const concurrencyBudget = agentRuntimeStatus(concurrent).runBudget;
    assert.equal(concurrencyBudget.reserved, 80); assert.equal(concurrencyBudget.remainingVerificationReserve, 10);
  } finally { fs.rmSync(concurrent, { recursive: true, force: true }); }
  console.log(JSON.stringify({ status: 'passed', scope: 'optional skill reservation, stage extension, idempotency and protected Run budget' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
