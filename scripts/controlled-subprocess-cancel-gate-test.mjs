import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initializeLedger, fenceRunCancellation } from './run-ledger.mjs';
import { runControlledSubprocess } from './controlled-subprocess.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-cancel-start-'));
try {
  const state = { runId: 'cancel-start', revision: 1, lifecycle: 'active', artifacts: {} };
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state)); initializeLedger(dir, state, 'fixture');
  const marker = path.join(dir, 'target-executed'), target = path.join(dir, 'target.mjs');
  fs.writeFileSync(target, `import fs from 'node:fs';fs.writeFileSync(${JSON.stringify(marker)},'executed')`);
  const ledger = path.join(dir, 'run-ledger.sqlite'), backup = path.join(dir, 'ledger.backup');
  const unavailable = await runControlledSubprocess(process.execPath, [target], { env: process.env, runDir: dir, timeoutMs: 5000, startGate: true, onSpawn: () => fs.renameSync(ledger, backup) });
  assert.equal(unavailable.error?.code, 'APEX_MONITOR_UNAVAILABLE');
  assert.equal(fs.existsSync(marker), false, 'target must not start if cancellation cannot be checked after identity registration');
  fs.renameSync(backup, ledger);
  const result = await runControlledSubprocess(process.execPath, [target], { env: process.env, runDir: dir, timeoutMs: 5000, startGate: true, onSpawn: () => fenceRunCancellation(dir, 'session', 'cancel during identity registration') });
  assert.equal(result.cancelled, true);
  assert.equal(fs.existsSync(marker), false, 'target must not start after cancellation was durably recorded during identity registration');
  console.log(JSON.stringify({ status: 'passed', scope: 'cancellation during gated identity registration prevents target start' }));
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
