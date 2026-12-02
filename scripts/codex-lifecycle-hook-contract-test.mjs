#!/usr/bin/env node
/**
 * Verifies lifecycle guards against the payload aliases used by Codex hosts
 * and nested workspace CWDs. Hooks may refresh bindings, but may never move a
 * Gate or mutate formal project files.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sessionBridge } from './codex-session-bridge.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const router = path.join(apexRoot, 'scripts', 'apex-router.mjs');
const preTool = path.join(apexRoot, 'scripts', 'codex-pretool-session-refresh.mjs');
const stop = path.join(apexRoot, 'scripts', 'codex-stop-continuation.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-lifecycle-hook-'));
const nested = path.join(root, 'src', 'features');
const sessionId = 'hook-contract-session';
function execute(file, payload) { return spawnSync(process.execPath, [file], { input: JSON.stringify(payload), encoding: 'utf8', env: process.env, timeout: 15000 }); }
function executeRouter(args) { return spawnSync(process.execPath, [router, ...args], { encoding: 'utf8', env: process.env, timeout: 15000 }); }
try {
  fs.mkdirSync(nested, { recursive: true });
  const intake = executeRouter(['intake', root, 'hook-contract-run', 'greenfield', 'standard', 'interactive', sessionId, '确认调用 APEX']);
  if (intake.status !== 0) throw new Error((intake.stderr || intake.stdout).trim());
  const bindingPath = path.join(root, '.apex', 'sessions', `${crypto.createHash('sha256').update(sessionId).digest('hex')}.json`);
  const binding = JSON.parse(fs.readFileSync(bindingPath, 'utf8'));
  binding.apexVersion = 'stale'; binding.bridgeHash = 'stale'; fs.writeFileSync(bindingPath, `${JSON.stringify(binding, null, 2)}\n`);
  const pre = execute(preTool, { workspacePath: nested, threadId: sessionId });
  if (pre.status !== 0 || pre.stdout.trim() !== '{}') throw new Error(`PreTool refresh guard failed: ${(pre.stderr || pre.stdout).trim()}`);
  const refreshed = JSON.parse(fs.readFileSync(bindingPath, 'utf8'));
  if (refreshed.apexVersion === 'stale' || refreshed.bridgeHash === 'stale') throw new Error('PreTool refresh guard did not refresh a nested bound session');
  const stopping = execute(stop, { project_root: nested, sessionId });
  const decision = JSON.parse(stopping.stdout || '{}');
  if (stopping.status !== 0 || decision.decision !== 'block' || !String(decision.reason || '').includes('APEX 当前自动步骤尚未产生完成回执') || String(decision.reason || '').includes('Current concrete step')) throw new Error(`Stop guard did not block automatic APEX work without leaking a technical command chain: ${(stopping.stderr || stopping.stdout).trim()}`);
  const repeatedStopping = execute(stop, { project_root: nested, sessionId });
  const repeatedDecision = JSON.parse(repeatedStopping.stdout || '{}');
  if (repeatedStopping.status !== 0 || repeatedDecision.decision !== 'block') throw new Error(`Stop guard must keep an unchanged automatic node blocked until it has a Router receipt: ${(repeatedStopping.stderr || repeatedStopping.stdout).trim()}`);
  const thirdStopping = execute(stop, { project_root: nested, sessionId });
  if (JSON.parse(thirdStopping.stdout || '{}').decision !== 'block') throw new Error('third unchanged automatic stop should be recorded');
  const stalled = JSON.parse(executeRouter(['status', root, 'hook-contract-run', sessionId]).stdout);
  if (stalled.executionDirective?.blockingOperation?.category !== 'executor-no-progress') throw new Error('three unchanged stops should yield a bounded no-progress report');
  const runDir = path.join(root, '.apex', 'runs', 'hook-contract-run');
  const controlled = args => {
    const auth = JSON.parse(executeRouter(['authorize', root, 'hook-contract-run', sessionId, 'analyze_requirement']).stdout);
    const result = spawnSync(process.execPath, [path.join(apexRoot, 'scripts', 'apex-action.mjs'), 'run', root, 'hook-contract-run', sessionId, auth.authorizationRef, 'analyze_requirement', 'agent-runtime.mjs', ...args], { encoding: 'utf8', timeout: 30000 });
    if (result.status !== 0) throw new Error(`controlled agent operation failed: ${result.stderr || result.stdout}`);
    return JSON.parse(result.stdout);
  };
  controlled(['register', runDir, 'fixture-agent', 'analyst', 'gate1', '1.0', '{}']);
  controlled(['enqueue', runDir, 'fixture-agent', 'gate1', 'sha256:fixture-input', '{}', '3']);
  const progressed = JSON.parse(executeRouter(['status', root, 'hook-contract-run', sessionId]).stdout);
  if (progressed.executionDirective?.blockingOperation?.category === 'executor-no-progress') throw new Error('a newly queued durable job must clear an obsolete no-progress block even if the Router step remains unchanged');
  const resumed = execute(stop, { project_root: nested, sessionId });
  if (JSON.parse(resumed.stdout || '{}').decision !== 'block') throw new Error('continuation should resume after observed progress');
  const stall = JSON.parse(fs.readFileSync(path.join(runDir, 'hook-continuation-stall.json'), 'utf8'));
  if (stall.attempts !== 1) throw new Error('no-progress count should restart after an observed new operation');
  controlled(['status', runDir]);
  execute(stop, { project_root: nested, sessionId });
  if (JSON.parse(fs.readFileSync(path.join(runDir, 'hook-continuation-stall.json'), 'utf8')).attempts !== 2) throw new Error('a read-only status operation must not reset the no-progress counter');
  fs.rmSync(path.join(runDir, 'hook-continuation-stall.json'));
  const state = JSON.parse(fs.readFileSync(path.join(root, '.apex', 'runs', 'hook-contract-run', 'state.json'), 'utf8'));
  if (state.phase !== 'G-01 PRODUCT') throw new Error('lifecycle hooks must not advance the run state');
  // A failed controlled action is a terminal blocking report, never a reason
  // for the Stop hook to inject the same automatic continuation indefinitely.
  const operations = path.join(root, '.apex', 'runs', 'hook-contract-run', 'operations'); fs.mkdirSync(operations, { recursive: true });
  fs.writeFileSync(path.join(operations, 'policy-failure.json'), JSON.stringify({ schemaVersion: '3.0', action: 'analyze_requirement', script: 'context-compiler.mjs', status: 'failed', startedAt: '9999-09-14T00:00:00.000Z', finishedAt: '9999-09-14T00:00:01.000Z', exitCode: 1, stderr: 'PROJECT_DELETION_POLICY' }) + '\n');
  // Operations-index is only a cache. It may omit stderr/exitCode, but the
  // durable receipt must still classify the real failure correctly.
  fs.writeFileSync(path.join(root, '.apex', 'runs', 'hook-contract-run', 'operations-index.json'), JSON.stringify({ receipts: { 'operations/policy-failure.json': { action: 'analyze_requirement', status: 'failed', finishedAt: '2026-09-14T00:00:01.000Z' } } }) + '\n');
  const blockedStatus = JSON.parse(executeRouter(['status', root, 'hook-contract-run', sessionId]).stdout);
  if (blockedStatus.terminalResponseContract?.allowed !== true || blockedStatus.terminalResponseContract?.allowedKinds?.[0] !== 'blocking-report' || blockedStatus.terminalResponseContract?.blockingOperation?.category !== 'policy-denied' || blockedStatus.userInteraction?.mode !== 'blocking-report') throw new Error('a failed controlled action must surface one typed blocking report instead of an automatic continuation');
  const failedStop = execute(stop, { project_root: nested, sessionId });
  if (failedStop.status !== 0 || failedStop.stdout.trim() !== '{}') throw new Error(`Stop guard must release a receipt-backed block instead of looping: ${(failedStop.stderr || failedStop.stdout).trim()}`);
  const opaqueAlias = 'codex-root-opaque-session-alias'; const opaqueRun = 'opaque-alias-run'; const hostThread = '019fc7b2-83b9-71b1-a627-05de8967cd64';
  const bridgePre = execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: `node ${router} intake ${root} ${opaqueRun} greenfield standard interactive ${opaqueAlias} "确认调用 APEX"` } });
  if (bridgePre.status !== 0 || bridgePre.stdout.trim() !== '{}') throw new Error(`PreTool bridge registration failed: ${(bridgePre.stderr || bridgePre.stdout).trim()}`);
  const opaqueIntake = executeRouter(['intake', root, opaqueRun, 'greenfield', 'standard', 'interactive', opaqueAlias, '确认调用 APEX']);
  if (opaqueIntake.status !== 0) throw new Error((opaqueIntake.stderr || opaqueIntake.stdout).trim());
  const recoveredStop = execute(stop, { project_root: nested, threadId: hostThread });
  const recoveredDecision = JSON.parse(recoveredStop.stdout || '{}');
  if (recoveredStop.status !== 0 || recoveredDecision.decision !== 'block') throw new Error(`Stop guard did not use exact host bridge: ${(recoveredStop.stderr || recoveredStop.stdout).trim()}`);
  const notInvocation = execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: `echo node ${router} status ${root} ${opaqueRun} unrelated-session` } });
  if (notInvocation.status !== 0 || notInvocation.stdout.trim() !== '{}') throw new Error('non-Router command hook failed');
  if (sessionBridge(root, hostThread)?.apexSessionId !== opaqueAlias) throw new Error('command text that only mentions Router must not replace the existing host bridge');
  execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: 'echo safe', description: `node ${router} status ${root} ${opaqueRun} unrelated-session` } });
  if (sessionBridge(root, hostThread)?.apexSessionId !== opaqueAlias) throw new Error('unrelated tool fields must not replace the existing host bridge');
  execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: `node ${router} status ${root} ${opaqueRun} ${opaqueAlias} && echo unrelated-session` } });
  if (sessionBridge(root, hostThread)?.apexSessionId !== opaqueAlias) throw new Error('a multi-command shell expression must not guess a session from trailing words');
  const fakeRouter = path.join(root, 'apex-router.mjs'); fs.writeFileSync(fakeRouter, '// unrelated script\n');
  execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: `node ${fakeRouter} status ${root} ${opaqueRun} unrelated-session` } });
  if (sessionBridge(root, hostThread)?.apexSessionId !== opaqueAlias) throw new Error('a different script with the same basename must not replace the current bridge');
  execute(preTool, { workspacePath: nested, threadId: hostThread, tool_input: { cmd: `node ${router} status ${root} ${opaqueRun} unrelated-session` } });
  if (sessionBridge(root, hostThread)?.apexSessionId !== opaqueAlias) throw new Error('a not-yet-registered session must not replace the current bridge before the Router command succeeds');
  const hostThread2 = '019fc7b2-83b9-71b1-a627-05de8967cd65';
  execute(preTool, { workspacePath: nested, threadId: hostThread2, tool_input: { command: `env APEX_TEST=1 node "${router}" status "${root}" ${opaqueRun} ${opaqueAlias}` } });
  if (sessionBridge(root, hostThread2)?.apexSessionId !== opaqueAlias) throw new Error('a direct Node command with environment assignment must retain bridge compatibility');
  const sharedPrefix = 'a1b2c3d4';
  for (const suffix of ['1111', '2222']) {
    const alias = `codex-root-${sharedPrefix}-${suffix}-4000-8000-000000000001`;
    const created = executeRouter(['intake', root, `ambiguous-${suffix}`, 'greenfield', 'standard', 'interactive', alias, '确认调用 APEX']);
    if (created.status !== 0) throw new Error(`ambiguous fixture intake failed: ${created.stderr || created.stdout}`);
    if (suffix === '1111' && JSON.parse(execute(stop, { project_root: nested, sessionId: sharedPrefix }).stdout || '{}').decision !== 'block') throw new Error('a unique legacy prefix should still bind its existing Run');
  }
  const stallFiles = ['1111', '2222'].map(suffix => path.join(root, '.apex', 'runs', `ambiguous-${suffix}`, 'hook-continuation-stall.json'));
  const stallBefore = stallFiles.map(file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const ambiguous = execute(stop, { project_root: nested, sessionId: sharedPrefix });
  if (ambiguous.status !== 0 || ambiguous.stdout.trim() !== '{}') throw new Error(`Stop guard must not attach an ambiguous host prefix to an arbitrary run: ${ambiguous.stderr || ambiguous.stdout}`);
  if (JSON.stringify(stallFiles.map(file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)) !== JSON.stringify(stallBefore)) throw new Error('an ambiguous host prefix must not update either Run');
  if (JSON.parse(execute(stop, { project_root: nested, sessionId: `codex-root-${sharedPrefix}-2222-4000-8000-000000000001` }).stdout || '{}').decision !== 'block') throw new Error('an exact session identity must remain usable even when prefixes overlap');
  const registeredAlias = `codex-root-${sharedPrefix}-2222-4000-8000-000000000001`;
  for (const toolName of ['apply_patch', 'mcp__example__tool']) {
    execute(preTool, { workspacePath: nested, threadId: hostThread2, tool_name: toolName, tool_input: { command: `node ${router} status ${root} ambiguous-2222 ${registeredAlias}` } });
    if (sessionBridge(root, hostThread2)?.apexSessionId !== opaqueAlias) throw new Error(`${toolName} must not be treated as a shell invocation`);
  }
  const officialThread = 'official-bash-payload';
  execute(preTool, { cwd: apexRoot, session_id: officialThread, tool_name: 'Bash', tool_input: { command: `node scripts/apex-router.mjs status ${root} ${opaqueRun} ${opaqueAlias}` } });
  if (sessionBridge(root, officialThread)?.apexSessionId !== opaqueAlias) throw new Error('the documented Bash payload and command working directory must establish the bridge');
  execute(preTool, { workspacePath: nested, threadId: hostThread2, tool_input: { cmd: `node ${router} status ${root} wrong-run ${registeredAlias}` } });
  if (sessionBridge(root, hostThread2)?.apexSessionId !== opaqueAlias) throw new Error('a session registered for a different Run must not replace the current bridge');
  execute(preTool, { workspacePath: nested, threadId: hostThread2, tool_input: { cmd: `node ${router} status ${root} ambiguous-2222 ${registeredAlias}` } });
  if (sessionBridge(root, hostThread2)?.apexSessionId !== registeredAlias) throw new Error('a durably registered replacement session must be bindable');
  for (const command of ['resume-revision', 'skip', 'skip-stage', 'confirm-demo', 'register-implementation', 'handoff', 'resume-handoff', 'queue-mutation', 'claim-mutation', 'review', 'lease']) {
    const thread = `host-command-${command}`;
    execute(preTool, { workspacePath: nested, threadId: thread, tool_input: { cmd: `node ${router} ${command} ${root} ${opaqueRun} ${opaqueAlias}` } });
    if (sessionBridge(root, thread)?.apexSessionId !== opaqueAlias) throw new Error(`Router ${command} must preserve its Run/session identity in the host bridge`);
  }
  for (const [command, suffix] of [['reinvoke', 'continue'], ['refresh-session', '']]) {
    const thread = `host-command-${command}`;
    execute(preTool, { workspacePath: nested, threadId: thread, tool_input: { cmd: `node ${router} ${command} ${root} ${opaqueAlias} ${suffix}` } });
    if (sessionBridge(root, thread)?.apexSessionId !== opaqueAlias) throw new Error(`Router ${command} must use its distinct session argument position`);
  }
  const leaseThread = 'host-lease-run-check';
  execute(preTool, { workspacePath: nested, threadId: leaseThread, tool_input: { cmd: `node ${router} status ${root} ${opaqueRun} ${opaqueAlias}` } });
  execute(preTool, { workspacePath: nested, threadId: leaseThread, tool_input: { cmd: `node ${router} lease ${root} wrong-run ${registeredAlias}` } });
  if (sessionBridge(root, leaseThread)?.apexSessionId !== opaqueAlias) throw new Error('lease must not switch to a session belonging to a different Run');
  console.log(JSON.stringify({ status: 'passed', scope: 'continuation, exact host bridge, unique legacy prefix and ambiguous multi-run isolation' }));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
