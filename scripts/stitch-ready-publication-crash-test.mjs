#!/usr/bin/env node
// Exercise an interrupted ready publication and recovery using isolated
// simulated Stitch requests. No real external submission occurs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-stitch-ready-crash-'));
try {
  const home = path.join(temp, 'home'), core = path.join(home, 'apex/APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  fs.mkdirSync(path.dirname(core), { recursive: true });
  const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
  fs.cpSync(candidate, core, { recursive: true, filter }); fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const sync = path.join(core, 'scripts/stitch-sync.mjs'); let implementation = fs.readFileSync(sync, 'utf8');
  const point = 'delete job.nextObservationAt; publishStitchJob(runDir, file, job); if (job.intentId)';
  assert.equal(implementation.split(point).length, 2);
  if (process.env.APEX_TEST_CRASH_PHASE === 'after-observation') {
    const after = "at: job.readyAt }); console.log(JSON.stringify({ status: 'ready'";
    assert.equal(implementation.split(after).length, 2);
    implementation = implementation.replace(after, "at: job.readyAt }); if (process.env.APEX_TEST_READY_CRASH === '1') process.kill(process.pid, 'SIGKILL'); console.log(JSON.stringify({ status: 'ready'");
  } else if (!['after-prepare', 'after-output-registration', 'after-receipt'].includes(process.env.APEX_TEST_CRASH_PHASE)) implementation = implementation.replace(point, "delete job.nextObservationAt; publishStitchJob(runDir, file, job); if (process.env.APEX_TEST_READY_CRASH === '1') process.kill(process.pid, 'SIGKILL'); if (job.intentId)");
  fs.writeFileSync(sync, implementation);
  if (process.env.APEX_TEST_CRASH_PHASE === 'recovery-interrupted') {
    const publication = path.join(core, 'scripts/stitch-job-publication.mjs'); let source = fs.readFileSync(publication, 'utf8');
    const marker = '  if (current !== event.oldHash) atomicWrite(file, old);'; assert.equal(source.split(marker).length, 2);
    source = source.replace(marker, marker + "\n  if (process.env.APEX_TEST_RECOVERY_CRASH === '1') process.kill(process.pid, 'SIGKILL');"); fs.writeFileSync(publication, source);
  }
  if (process.env.APEX_TEST_CRASH_PHASE === 'after-prepare') {
    const publication = path.join(core, 'scripts/stitch-job-publication.mjs'); let source = fs.readFileSync(publication, 'utf8');
    const marker = '    appendLedgerEvent(root, event);\n    atomicWrite(actual, next);'; assert.equal(source.split(marker).length, 2);
    source = source.replace(marker, "    appendLedgerEvent(root, event);\n    if (process.env.APEX_TEST_READY_CRASH === '1' && job.status === 'ready') process.kill(process.pid, 'SIGKILL');\n    atomicWrite(actual, next);"); fs.writeFileSync(publication, source);
  }
  if (['after-output-registration', 'after-receipt'].includes(process.env.APEX_TEST_CRASH_PHASE)) {
    const action = path.join(core, 'scripts/apex-action.mjs'); let actionSource = fs.readFileSync(action, 'utf8');
    const crash = "if (process.env.APEX_TEST_READY_CRASH === '1' && action === 'observe_stitch' && script === 'stitch-sync.mjs' && execution.stdout.includes('\"status\":\"ready\"')) process.kill(process.pid, 'SIGKILL');\n";
    const marker = process.env.APEX_TEST_CRASH_PHASE === 'after-receipt' ? 'updateOperationIndex(receiptFile, receipt);\nif (succeeded) try { completeInventoryPublication' : "if (recordLateCancelledOperation(runDirectory, { authorizationRef, action, script, startedAt, finishedAt, exitCode: execution.status, stage: 'receipt-write' }))";
    assert.equal(actionSource.split(marker).length, 2);
    actionSource = process.env.APEX_TEST_CRASH_PHASE === 'after-receipt' ? actionSource.replace(marker, 'updateOperationIndex(receiptFile, receipt);\n' + crash + 'if (succeeded) try { completeInventoryPublication') : actionSource.replace(marker, crash + marker);
    fs.writeFileSync(action, actionSource);
  }
  const test = path.join(core, 'scripts/stitch-submission-contract-test.mjs'); let fixture = fs.readFileSync(test, 'utf8');
  const start = "    const observed=ok(invoke('apex-action.mjs'", end = "    assert.equal(ok(invoke('apex-router.mjs',['status',project,runId,session]),'status after observation').integrity.status,'consistent');";
  assert.equal(fixture.split(start).length, 2); assert.equal(fixture.split(end).length, 2);
  const observed = `    const before=fs.readFileSync(jobFile,'utf8'); const interrupted=invoke('apex-action.mjs',['run',project,runId,session,auth.authorizationRef,'observe_stitch','stitch-sync.mjs','await-screen',dir,jobFile,'1']);assert.notEqual(interrupted.status,0);\n    const outcome=ok(invoke('apex-router.mjs',['status',project,runId,session]),'status after ready interruption');assert.equal(outcome.nextRequiredAction,'recover');\n    if(process.env.APEX_TEST_CRASH_PHASE==='recovery-interrupted'){env.APEX_TEST_RECOVERY_CRASH='1'; const firstRecovery=ok(invoke('apex-router.mjs',['authorize',project,runId,session,'recover']),'authorize interrupted recovery'); const failedRecovery=invoke('apex-action.mjs',['run',project,runId,session,firstRecovery.authorizationRef,'recover','apex-recover.mjs',dir]);assert.notEqual(failedRecovery.status,0);delete env.APEX_TEST_RECOVERY_CRASH;} const recoveryAuth=ok(invoke('apex-router.mjs',['authorize',project,runId,session,'recover']),'authorize recovery'); const recovered=ok(invoke('apex-action.mjs',['run',project,runId,session,recoveryAuth.authorizationRef,'recover','apex-recover.mjs',dir]),'recover interrupted publication'); if(process.env.APEX_TEST_CRASH_PHASE==='after-receipt'){assert.equal(recovered.stitchJobPublicationRecovery.committed.length,1);}else{assert.equal(recovered.stitchJobPublicationRecovery.restored.length,1); assert.equal(fs.readFileSync(jobFile,'utf8'),before);} const after=ok(invoke('apex-router.mjs',['status',project,runId,session]),'status after recovery');assert.equal(after.integrity.status,'consistent'); delete env.APEX_TEST_READY_CRASH; if(process.env.APEX_TEST_CRASH_PHASE!=='after-receipt'){ const retryAuth=ok(invoke('apex-router.mjs',['authorize',project,runId,session,'observe_stitch']),'authorize re-observation'); const retry=ok(invoke('apex-action.mjs',['run',project,runId,session,retryAuth.authorizationRef,'observe_stitch','stitch-sync.mjs','await-screen',dir,jobFile,'1']),'re-observe same screen'); assert.equal(retry.status,'ready'); } assert.equal(externalSubmissionIntents(dir).find(item=>item.intentId===pendingIntent[0].intentId).status,'ready'); const calls=fs.readFileSync(log,'utf8').trim().split('\\n').map(JSON.parse); assert.equal(calls.filter(args=>args.includes('click')&&args.includes('submit')).length,1); console.log(JSON.stringify({recovered:true}));`;
  fixture = fixture.slice(0, fixture.indexOf(start)) + observed + fixture.slice(fixture.indexOf(end) + end.length); fs.writeFileSync(test, fixture);
  const result = spawnSync(process.execPath, [test], { encoding: 'utf8', env: { ...process.env, CODEX_HOME: home, TEST_STITCH_BIND_AND_OBSERVE: '1', APEX_TEST_READY_CRASH: '1' }, timeout: 240000, maxBuffer: 4 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr || result.stdout); assert.match(result.stdout, /"recovered":true/);
  console.log(JSON.stringify({ status: 'passed', scope: process.env.APEX_TEST_CRASH_PHASE || 'after-job-write' }));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
