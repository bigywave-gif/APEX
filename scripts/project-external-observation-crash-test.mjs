#!/usr/bin/env node
// Simulate process death after a Run observation is durable but before its
// project-level projection. The fixture never contacts an external service.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-external-crash-'));
try {
  const source = path.dirname(fileURLToPath(import.meta.url)), scripts = path.join(root, 'scripts');
  fs.cpSync(source, scripts, { recursive: true });
  const ledgerFile = path.join(scripts, 'run-ledger.mjs'); let code = fs.readFileSync(ledgerFile, 'utf8');
  const point = '  updateProjectExternalObservation(runDir, event);';
  assert.equal(code.split(point).length, 2);
  code = code.replace(point, "  if (process.env.APEX_TEST_OBSERVATION_CRASH === '1') process.kill(process.pid, 'SIGKILL'); if (process.env.APEX_TEST_OBSERVATION_DELAY === '1') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2500);\n" + point);
  fs.writeFileSync(ledgerFile, code);
  const ledger = await import(pathToFileURL(ledgerFile).href), registry = await import(pathToFileURL(path.join(scripts, 'project-external-registry.mjs')).href);
  const project = path.join(root, 'project'), runs = path.join(project, '.apex', 'runs');
  const makeRun = id => { const dir = path.join(runs, id); fs.mkdirSync(dir, { recursive: true }); ledger.commitRunState(dir, { runId: id, revision: 1, lifecycle: 'active', artifacts: {} }, { reason: 'fixture' }); return dir; };
  const base = { provider: 'stitch', imageHash: 'sha256:fixture-image', promptHash: 'sha256:fixture-prompt', projectId: 'fixture-project' };
  for (const scenario of ['not-submitted', 'ready']) {
    const owner = makeRun(`owner-${scenario}`), next = makeRun(`next-${scenario}`), upload = `upload-${scenario}`;
    const request = { ...base, imageHash: `${base.imageHash}-${scenario}` };
    ledger.recordExternalSubmissionIntent(owner, { ...request, intentId: upload, operation: 'upload' });
    let target = upload;
    if (scenario === 'ready') {
      ledger.recordExternalSubmissionObservation(owner, { intentId: upload, status: 'uploaded' });
      target = `generation-${scenario}`;
      ledger.recordExternalSubmissionIntent(owner, { ...request, intentId: target, uploadIntentId: upload });
      ledger.recordExternalSubmissionObservation(owner, { intentId: upload, status: 'consumed' });
    }
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import {recordExternalSubmissionObservation} from ${JSON.stringify(pathToFileURL(ledgerFile).href)};recordExternalSubmissionObservation(process.argv[1],{intentId:process.argv[2],status:process.argv[3]})`, owner, target, scenario], { encoding: 'utf8', env: { ...process.env, APEX_TEST_OBSERVATION_CRASH: '1' }, timeout: 30000 });
    assert.equal(child.signal, 'SIGKILL', `fixture must die at the actual ledger/project boundary: ${child.stderr}`);
    assert.equal(ledger.externalSubmissionIntents(owner).find(item => item.intentId === target).status, scenario);
    const before = registry.inspectProjectExternalIntents(next); assert.ok(before.reservations.some(item => item.intentId === target), 'stale project reservation must remain before repair');
    ledger.recordExternalSubmissionIntent(next, { ...request, intentId: `new-${scenario}`, operation: 'upload' });
    const after = registry.inspectProjectExternalIntents(next); assert.ok(!after.reservations.some(item => item.intentId === target));
    const db = new DatabaseSync(path.join(project, '.apex', 'external-submissions.sqlite'), { readOnly: true });
    assert.ok(db.prepare('SELECT ledger_event_id FROM reconciliation_events WHERE intent_id=? AND reconciled_status=?').get(target, scenario)?.ledger_event_id > 0); db.close();
  }
  const reordered = makeRun('reordered'), concurrent = { ...base, imageHash: 'sha256:reordered' };
  ledger.recordExternalSubmissionIntent(reordered, { ...concurrent, intentId: 'reordered-generation' });
  const delayed = spawn(process.execPath, ['--input-type=module', '-e', `import {recordExternalSubmissionObservation} from ${JSON.stringify(pathToFileURL(ledgerFile).href)};recordExternalSubmissionObservation(process.argv[1],{intentId:'reordered-generation',status:'submitted'})`, reordered], { env: { ...process.env, APEX_TEST_OBSERVATION_DELAY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = ''; delayed.stderr.on('data', value => stderr += value); const done = new Promise((resolve, reject) => { delayed.on('error', reject); delayed.on('close', (status, signal) => resolve({ status, signal })); });
  const deadline = Date.now() + 10000;
  while (ledger.externalSubmissionIntents(reordered)[0].status !== 'submitted' && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(ledger.externalSubmissionIntents(reordered)[0].status, 'submitted');
  ledger.recordExternalSubmissionObservation(reordered, { intentId: 'reordered-generation', status: 'ready' });
  const completed = await done; assert.equal(completed.status, 0, stderr);
  const db = new DatabaseSync(path.join(project, '.apex', 'external-submissions.sqlite'), { readOnly: true });
  assert.equal(db.prepare("SELECT status FROM submissions WHERE intent_id='reordered-generation'").get().status, 'ready', 'a delayed older projection must not undo a newer committed observation'); db.close();
  console.log(JSON.stringify({ status: 'passed', scope: 'process death and out-of-order projection after Run observation commit; no remote calls' }));
} finally { fs.rmSync(root, { recursive: true, force: true }); }
