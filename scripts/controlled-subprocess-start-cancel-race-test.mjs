import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { initializeLedger, fenceRunCancellation } from './run-ledger.mjs';
for (const mode of ['cancelled', 'unavailable']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-start-cancel-race-'));
  let timer;
  try {
    const state = { runId: 'start-cancel-race', revision: 1, lifecycle: 'active', artifacts: {} };
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state)); initializeLedger(dir, state, 'fixture');
    const marker = path.join(dir, 'target-executed'), ready = path.join(dir, 'bootstrap-ready'), target = path.join(dir, 'target.mjs');
    const ledger = path.join(dir, 'run-ledger.sqlite'), backup = path.join(dir, 'ledger.backup');
    fs.writeFileSync(target, `import fs from 'node:fs';fs.writeFileSync(${JSON.stringify(marker)},'executed')`);
    const sourcePath = fileURLToPath(new URL('./controlled-subprocess.mjs', import.meta.url));
    const source = fs.readFileSync(sourcePath, 'utf8');
    const insertion = 'process.execArgv=[];try{'; assert.equal(source.split(insertion).length, 2);
    const delay = "process.execArgv=[];await import('node:fs').then(m=>m.writeFileSync(process.env.APEX_TEST_START_GATE_READY,'1'));await new Promise(r=>setTimeout(r,700));try{";
    const ledgerUrl = new URL('./run-ledger.mjs', import.meta.url).href;
    const instrumented = path.join(dir, 'instrumented.mjs');
    fs.writeFileSync(instrumented, source.replace(insertion, delay).replace("from './run-ledger.mjs'", `from ${JSON.stringify(ledgerUrl)}`).replace("new URL('./run-ledger.mjs', import.meta.url).href", JSON.stringify(ledgerUrl)));
    const { runControlledSubprocess } = await import(pathToFileURL(instrumented).href);
    let injected = false;
    timer = setInterval(() => { if (!injected && fs.existsSync(ready)) { injected = true; if (mode === 'cancelled') fenceRunCancellation(dir, 'session', 'cancel after startup signal'); else fs.renameSync(ledger, backup); } }, 10);
    const result = await runControlledSubprocess(process.execPath, [target], { env: { ...process.env, APEX_TEST_START_GATE_READY: ready }, runDir: dir, timeoutMs: 5000, pollMs: 2000, startGate: true, onSpawn: () => {} });
    assert.equal(injected, true, 'test must inject after the child receives its start signal');
    if (mode === 'cancelled') assert.equal(result.cancelled, true);
    else { assert.equal(result.error?.code, 'APEX_MONITOR_UNAVAILABLE'); fs.renameSync(backup, ledger); }
    assert.equal(fs.existsSync(marker), false, `target must not execute when cancellation state is ${mode} before import`);
  } finally { if (timer) clearInterval(timer); fs.rmSync(dir, { recursive: true, force: true }); }
}
console.log(JSON.stringify({ status: 'passed', scope: 'cancellation or unavailable ledger after startup signal and before target import' }));
