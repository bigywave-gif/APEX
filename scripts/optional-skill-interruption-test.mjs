import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.platform === 'win32') { console.log(JSON.stringify({ status: 'skipped', reason: 'POSIX process-group recovery required' })); process.exit(0); }
const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-skill-interruption-'));
const home = path.join(root, 'home'), core = path.join(home, 'apex/APEX');
try {
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(source, core, { recursive: true, filter: file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file)) });
  fs.cpSync(path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'skills'), path.join(home, 'skills'), { recursive: true });
  const runtime = path.join(core, 'scripts/agent-runtime.mjs'), original = fs.readFileSync(runtime, 'utf8');
  const marker = '    console.log(JSON.stringify({ status: \'loaded\', jobId, skill, budget }));';
  assert.equal(original.split(marker).length, 2, 'test injection point must be unique');
  fs.writeFileSync(runtime, original.replace(marker, `    if (process.env.APEX_TEST_SKILL_INTERRUPTION_MARKER) { fs.writeFileSync(process.env.APEX_TEST_SKILL_INTERRUPTION_MARKER, 'reserved'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000); }\n${marker}`));
  const fixture = path.join(core, 'scripts/visual-role-skill-integration-test.mjs'), script = fs.readFileSync(fixture, 'utf8');
  const position = "  let loaded;\n";
  assert.equal(script.split(position).length, 2, 'test insertion point must be unique');
  const injection = `  if (process.env.APEX_TEST_SKILL_INTERRUPTION === '1') {
    const marker = path.join(root, 'skill-reserved-marker');
    const ref = authorize();
    const gateway = spawn(process.execPath, [action, 'run', root, 'visual-skill-run', 'visual-skill-session', ref, 'plan_visual', 'agent-runtime.mjs', 'skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, optional.sha256], { env: { ...process.env, APEX_TEST_SKILL_INTERRUPTION_MARKER: marker }, stdio: 'ignore' });
    const completion = new Promise(resolve => gateway.once('exit', (code, signal) => resolve({ code, signal })));
    try {
    const deadline = Date.now() + 30000;
    while (!fs.existsSync(marker) && Date.now() < deadline && gateway.exitCode === null) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(fs.existsSync(marker), 'optional Skill was not reserved before fault injection');
    const before = agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens;
    gateway.kill('SIGKILL'); assert.equal((await completion).signal, 'SIGKILL');
    const waitUntil = Date.now() + 15000; let observation;
    do { observation = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect interrupted skill'); if (observation.nextRequiredAction === 'recover') break; await new Promise(resolve => setTimeout(resolve, 100)); } while (Date.now() < waitUntil);
    assert.equal(observation.nextRequiredAction, 'recover');
    const recovery = expect(run(router, ['authorize', root, 'visual-skill-run', 'visual-skill-session', 'recover']), 'authorize recovery');
    expect(run(action, ['run', root, 'visual-skill-run', 'visual-skill-session', recovery.authorizationRef, 'recover', 'apex-recover.mjs', runDir]), 'recover interrupted skill gateway');
    const after = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect recovered skill');
    assert.equal(after.executionDirective?.blockingOperation, null, 'a recovered optional skill should offer a fenced continuation');
    if (process.env.APEX_TEST_SKILL_RECOVERY_LIMIT === '1') {
      const db = new DatabaseSync(runLedgerPaths(runDir).ledger);
      const row = db.prepare("SELECT * FROM events WHERE event_type = 'agent-visual-skill-loaded' ORDER BY id DESC LIMIT 1").get();
      const event = JSON.parse(row.payload_json), receipt = fs.readFileSync(path.join(runDir, event.operationReceipt));
      for (let i = 0; i < 2; i++) {
        const reference = 'operations/synthetic-interruption-' + i + '.json'; fs.writeFileSync(path.join(runDir, reference), receipt);
        const copy = { ...event, operationReceipt: reference };
        db.prepare('INSERT INTO events (event_type, created_at, payload_json) VALUES (?, ?, ?)').run(row.event_type, row.created_at, JSON.stringify(copy));
      }
      db.close();
      const { reserveOptionalSkillLoad } = await import('./run-ledger.mjs');
      const content = fs.readFileSync(optional.path, 'utf8');
      assert.throws(() => reserveOptionalSkillLoad(runDir, { jobId, stage: 'visual', leaseToken: claimed.leaseToken, skill: { ...optional, content }, operationReceipt: 'operations/limit-check.json' }), /optional-skill-recovery-limit/);
      console.log(JSON.stringify({ status: 'passed', scope: 'ledger enforces recovery limit using synthetic interrupted events' }));
      fs.rmSync(root, { recursive: true, force: true }); process.exit(0);
    }
    const retried = expect(invoke(authorize(), 'agent-runtime.mjs', ['skill', runDir, jobId, 'visual', claimed.leaseToken, optional.name, optional.sha256]), 'retry interrupted optional skill');
    assert.equal(retried.status, 'loaded');
    assert.ok(agentRuntimeStatus(runDir, jobId).jobs[0].reservedTokens >= before, 'uncertain earlier delivery must remain budgeted');
    const final = expect(run(router, ['status', root, 'visual-skill-run', 'visual-skill-session']), 'inspect retry result');
    assert.equal(final.executionDirective?.blockingOperation, null);
    const advisory = { schemaVersion: '1.0', roleId: 'ui-designer', stage: 'visual', adapterVersion: '1.0.0', inputBindings: savedSelection.inputBindings, findings: [{ id: 'fixture', classification: 'fact', statement: 'The recovered skill supports the visual task.', evidence: savedSelection.inputBindings.map(item => item.path) }], recommendations: [{ id: 'choice', choice: 'Use task-oriented hierarchy.', rationale: 'The product task remains clear.', acceptance: ['Task hierarchy is clear.'] }], execution: { inputTokens: 1, outputTokens: 1, usageSource: 'provider-reported', model: 'fixture', sessionId: queued.payload.agentSessionId, skillBindings: queued.payload.skillBindings, leaseToken: claimed.leaseToken, tasteSkillUsage: { sha256: queued.payload.tasteSkill.sha256, appliedRules: ['Use task-oriented hierarchy.'], notApplicableRules: [] }, optionalSkillUsage: [{ name: optional.name, sha256: optional.sha256, decision: 'applied', rationale: 'The task requires clear hierarchy.', appliedRules: ['Check hierarchy and task feedback.'] }] }, status: 'ready' };
    const input = path.join(runDir, 'recovered-skill-advisory.json'); fs.writeFileSync(input, JSON.stringify(advisory));
    expect(invoke(authorize(), 'role-advisory.mjs', ['record', runDir, 'visual', input]), 'complete designer after interrupted skill recovery');
    assert.equal(agentRuntimeStatus(runDir, jobId).jobs[0].status, 'succeeded');
    } finally { if (gateway.exitCode === null && gateway.signalCode === null) gateway.kill('SIGKILL'); }
    console.log(JSON.stringify({ status: 'passed', scope: 'real gateway death after optional skill reservation, fenced recovery, same-role retry and completed designer advisory' }));
    fs.rmSync(root, { recursive: true, force: true });
    process.exit(0);
  }\n`;
  fs.writeFileSync(fixture, script.replace("import { spawnSync } from 'node:child_process';", "import { spawn, spawnSync } from 'node:child_process';").replace(position, `${injection}${position}`));
  const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home, APEX_TEST_SKILL_INTERRUPTION: '1' }, encoding: 'utf8', timeout: 120000 });
  assert.equal(result.status, 0, result.stderr || result.stdout || result.error?.message);
  process.stdout.write(result.stdout);
  const limit = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home, APEX_TEST_SKILL_INTERRUPTION: '1', APEX_TEST_SKILL_RECOVERY_LIMIT: '1' }, encoding: 'utf8', timeout: 120000 });
  assert.equal(limit.status, 0, limit.stderr || limit.stdout || limit.error?.message);
  process.stdout.write(limit.stdout);
} finally { fs.rmSync(root, { recursive: true, force: true }); }
