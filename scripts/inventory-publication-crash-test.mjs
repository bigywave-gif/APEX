#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-inventory-crash-'));
const home = path.join(temp, 'home'), core = path.join(home, 'apex', 'APEX');
try {
 const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
 fs.mkdirSync(path.dirname(core), { recursive: true }); fs.cpSync(candidate, core, { recursive: true, filter });
 const intake = path.join(core, 'scripts', 'project-intake.mjs'), source = fs.readFileSync(intake, 'utf8'), marker = 'write(output, inventory); const validation';
 assert.equal(source.split(marker).length, 2, 'inventory write injection point must be unique');
 fs.writeFileSync(intake, source.replace(marker, "write(output, inventory); if(process.env.APEX_TEST_CRASH_INTAKE==='1')process.kill(process.pid,'SIGKILL'); const validation"));
 const committedMarker = "commitRunState(runDir, state, { reason: 'project-intake-state-update', expectedStateHash, event: inventoryPublicationCommitEvent(runDir, publication, state) }); console.log";
 const stagedSource = fs.readFileSync(intake, 'utf8'); assert.equal(stagedSource.split(committedMarker).length, 2, 'committed inventory injection point must be unique');
 fs.writeFileSync(intake, stagedSource.replace(committedMarker, committedMarker.replace(' }); console.log', " }); if(process.env.APEX_TEST_CRASH_AFTER_COMMIT==='1')process.kill(process.pid,'SIGKILL'); console.log")));
 const recoveryScript = path.join(core, 'scripts', 'apex-recover.mjs'), recoverySource = fs.readFileSync(recoveryScript, 'utf8'), recoveryMarker = 'if (inventoryPublicationRecovery.forwarded.length) {';
 assert.equal(recoverySource.split(recoveryMarker).length, 2, 'forward recovery injection point must be unique');
 fs.writeFileSync(recoveryScript, recoverySource.replace(recoveryMarker, recoveryMarker + " if(process.env.APEX_TEST_CRASH_RECOVER==='1')process.kill(process.pid,'SIGKILL');"));
 const recoveryCommitMarker = "appendLedgerEvent(runDir, { type: 'recovery-complete'";
 const stagedRecovery = fs.readFileSync(recoveryScript, 'utf8'); assert.equal(stagedRecovery.split(recoveryCommitMarker).length, 2, 'recovery commit injection point must be unique');
 fs.writeFileSync(recoveryScript, stagedRecovery.replace(recoveryCommitMarker, "if(process.env.APEX_TEST_CRASH_RECOVER_AFTER_COMMIT==='1')process.kill(process.pid,'SIGKILL');\n" + recoveryCommitMarker));
 const publicationScript = path.join(core, 'scripts', 'inventory-publication-recovery.mjs'), publicationSource = fs.readFileSync(publicationScript, 'utf8'), eventMarker = "  appendLedgerEvent(root, { type: 'inventory-publication-prepared', operationRef, markerSha256: digest(fs.readFileSync(markerPath)) });";
 assert.equal(publicationSource.split(eventMarker).length, 2, 'prepared event injection point must be unique');
 fs.writeFileSync(publicationScript, publicationSource.replace(eventMarker, "  if(process.env.APEX_TEST_CRASH_BEFORE_EVENT==='1')process.kill(process.pid,'SIGKILL');\n" + eventMarker + "\n  if(process.env.APEX_TEST_CRASH_BEFORE_BACKUP==='1' && priorBytes)process.kill(process.pid,'SIGKILL');"));
 const restoreMarker = "        restored.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(markerFile)), oldHash: marker.oldHash });";
 const stagedPublication = fs.readFileSync(publicationScript, 'utf8'), restorePosition = stagedPublication.lastIndexOf(restoreMarker); assert.ok(restorePosition >= 0, 'restoration injection point must exist');
 fs.writeFileSync(publicationScript, stagedPublication.slice(0, restorePosition) + "        if(process.env.APEX_TEST_CRASH_AFTER_RESTORE==='1')process.kill(process.pid,'SIGKILL');\n" + stagedPublication.slice(restorePosition));
 const fixture = path.join(core, 'scripts', 'existing-runtime-watch-browser-test.mjs'), fixtureSource = fs.readFileSync(fixture, 'utf8');
 const initial = "  ok(action('project-intake.mjs', ['scan', runDir, project]), 'inventory');";
 assert.equal(fixtureSource.split(initial).length, 2, 'initial inventory injection point must be unique');
 const firstCrash = `
 const beforeEvent=process.env.APEX_TEST_FIRST_BEFORE_EVENT==='1',firstPostCommit=process.env.APEX_TEST_FIRST_POST_COMMIT==='1',firstCrashVariable=beforeEvent?'APEX_TEST_CRASH_BEFORE_EVENT':firstPostCommit?'APEX_TEST_CRASH_AFTER_COMMIT':'APEX_TEST_CRASH_INTAKE';process.env[firstCrashVariable]='1';const firstFailure=action('project-intake.mjs',['scan',runDir,project]);delete process.env[firstCrashVariable];assert.notEqual(firstFailure.status,0);assert.equal(fs.existsSync(path.join(runDir,'project-inventory.json')),!beforeEvent);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover','an interrupted first scan must automatically route to recovery');
 if(process.env.APEX_TEST_FIRST_RECOVERY_POST_COMMIT==='1'){const interruptedAuth=route(['authorize',project,id,session,'recover']);process.env.APEX_TEST_CRASH_RECOVER_AFTER_COMMIT='1';const interrupted=run('apex-action.mjs',['run',project,id,session,interruptedAuth.authorizationRef,'recover','apex-recover.mjs',runDir]);delete process.env.APEX_TEST_CRASH_RECOVER_AFTER_COMMIT;assert.notEqual(interrupted.status,0);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');}
 const firstAuth=route(['authorize',project,id,session,'recover']);const firstRecovery=ok(run('apex-action.mjs',['run',project,id,session,firstAuth.authorizationRef,'recover','apex-recover.mjs',runDir]),'first scan recovery');if(firstPostCommit){assert.equal(firstRecovery.inventoryPublicationRecovery.forwarded.length,1);assert.ok(fs.existsSync(path.join(runDir,'project-inventory.json')));}else if(beforeEvent){assert.equal(firstRecovery.inventoryPublicationRecovery.abandoned.length,1);assert.equal(fs.existsSync(path.join(runDir,'project-inventory.json')),false);}else{assert.equal(firstRecovery.inventoryPublicationRecovery.restored.length,1);assert.equal(fs.existsSync(path.join(runDir,'project-inventory.json')),false);}
`;
 const scenario = `
 if(process.env.APEX_TEST_BEFORE_BACKUP==='1'){
  const unchanged=fs.readFileSync(path.join(runDir,'project-inventory.json'));fs.writeFileSync(path.join(project,'before-backup.html'),'<main>temporary route</main>');process.env.APEX_TEST_CRASH_BEFORE_BACKUP='1';const interrupted=action('project-intake.mjs',['scan',runDir,project]);delete process.env.APEX_TEST_CRASH_BEFORE_BACKUP;assert.notEqual(interrupted.status,0);assert.deepEqual(fs.readFileSync(path.join(runDir,'project-inventory.json')),unchanged);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');const auth=route(['authorize',project,id,session,'recover']);const recovered=ok(run('apex-action.mjs',['run',project,id,session,auth.authorizationRef,'recover','apex-recover.mjs',runDir]),'before-backup recovery');assert.equal(recovered.inventoryPublicationRecovery.restored.length,1);fs.unlinkSync(path.join(project,'before-backup.html'));
 }
 const target=path.join(runDir,'project-inventory.json'),prior=fs.readFileSync(target);fs.writeFileSync(path.join(project,'extra.html'),'<main>new route</main>');
 process.env.APEX_TEST_CRASH_INTAKE='1';const failed=action('project-intake.mjs',['scan',runDir,project]);delete process.env.APEX_TEST_CRASH_INTAKE;assert.notEqual(failed.status,0);
 const changed=fs.readFileSync(target);assert.notDeepEqual(changed,prior);assert.equal(route(['status',project,id,session]).integrity.status,'repair-required');
 const base=path.join(runDir,'cache/inventory-publications'),journalEntry=fs.readdirSync(base).find(name=>fs.existsSync(path.join(base,name,'prepared.json')));assert.ok(journalEntry);const marker=path.join(base,journalEntry,'prepared.json'),backup=path.join(base,journalEntry,'prior.bin'),markerBytes=fs.readFileSync(marker),backupBytes=fs.readFileSync(backup);
 const recovery=()=>{const authorization=route(['authorize',project,id,session,'recover']);return run('apex-action.mjs',['run',project,id,session,authorization.authorizationRef,'recover','apex-recover.mjs',runDir]);};
 fs.appendFileSync(marker,' ');let rejected=recovery();assert.notEqual(rejected.status,0);assert.match(rejected.stderr+rejected.stdout,/not ledger-bound/);assert.deepEqual(fs.readFileSync(target),changed);fs.writeFileSync(marker,markerBytes);
 fs.appendFileSync(backup,'tamper');rejected=recovery();assert.notEqual(rejected.status,0);assert.match(rejected.stderr+rejected.stdout,/backup changed/);assert.deepEqual(fs.readFileSync(target),changed);fs.writeFileSync(backup,backupBytes);
 fs.writeFileSync(target,'independent edit');rejected=recovery();assert.notEqual(rejected.status,0);assert.match(rejected.stderr+rejected.stdout,/modified independently/);assert.equal(fs.readFileSync(target,'utf8'),'independent edit');fs.writeFileSync(target,changed);
 const unsafeEntry=path.join(base,'00000000-0000-4000-8000-000000000000');fs.symlinkSync('/tmp',unsafeEntry);rejected=recovery();assert.notEqual(rejected.status,0);assert.match(rejected.stderr+rejected.stdout,/unsafe inventory publication entry/);assert.deepEqual(fs.readFileSync(target),changed);fs.unlinkSync(unsafeEntry);
 if(process.env.APEX_TEST_RESTORE_RETRY==='1'){process.env.APEX_TEST_CRASH_AFTER_RESTORE='1';const interrupted=recovery();delete process.env.APEX_TEST_CRASH_AFTER_RESTORE;assert.notEqual(interrupted.status,0);assert.deepEqual(fs.readFileSync(target),prior);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');}
 if(process.env.APEX_TEST_RECOVERY_POST_COMMIT==='1'){process.env.APEX_TEST_CRASH_RECOVER_AFTER_COMMIT='1';const interrupted=recovery();delete process.env.APEX_TEST_CRASH_RECOVER_AFTER_COMMIT;assert.notEqual(interrupted.status,0);assert.deepEqual(fs.readFileSync(target),prior);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');}
 const restored=ok(recovery(),'recover');assert.deepEqual(fs.readFileSync(target),prior);assert.equal(restored.reconciliation.status,'consistent');assert.equal(restored.inventoryPublicationRecovery.restored.length,1);
 const retry=ok(action('project-intake.mjs',['scan',runDir,project]),'retry changed inventory');assert.notEqual(retry.reused,true);assert.notDeepEqual(fs.readFileSync(target),prior);
 const beforeCommitCrash=fs.readFileSync(target);fs.writeFileSync(path.join(project,'extra2.html'),'<main>another route</main>');process.env.APEX_TEST_CRASH_AFTER_COMMIT='1';const committedFailure=action('project-intake.mjs',['scan',runDir,project]);delete process.env.APEX_TEST_CRASH_AFTER_COMMIT;assert.notEqual(committedFailure.status,0);const committedBytes=fs.readFileSync(target);assert.notDeepEqual(committedBytes,beforeCommitCrash);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');
 if(process.env.APEX_TEST_EXHAUST_RECOVERY==='1'){
  for(let attempt=0;attempt<3;attempt++){process.env.APEX_TEST_CRASH_RECOVER='1';const interrupted=recovery();delete process.env.APEX_TEST_CRASH_RECOVER;assert.notEqual(interrupted.status,0);assert.deepEqual(fs.readFileSync(target),committedBytes);}
  const stopped=recovery();assert.notEqual(stopped.status,0);assert.match(stopped.stderr+stopped.stdout,/interrupted three times|identical controlled operation already failed/);assert.deepEqual(fs.readFileSync(target),committedBytes);
  console.log(JSON.stringify({status:'passed',coverage:'repeated recovery process crashes are bounded without modifying committed inventory'}));
 }else{
 fs.appendFileSync(target,'independent');rejected=recovery();assert.notEqual(rejected.status,0);assert.match(rejected.stderr+rejected.stdout,/run state advanced/);assert.notDeepEqual(fs.readFileSync(target),committedBytes);fs.writeFileSync(target,committedBytes);
 process.env.APEX_TEST_CRASH_RECOVER='1';const failedForward=recovery();delete process.env.APEX_TEST_CRASH_RECOVER;assert.notEqual(failedForward.status,0);assert.deepEqual(fs.readFileSync(target),committedBytes);
 const forwarded=ok(recovery(),'forward recovery after interruption');assert.equal(forwarded.inventoryPublicationRecovery.forwarded.length,1);assert.deepEqual(fs.readFileSync(target),committedBytes);assert.equal(route(['status',project,id,session]).integrity.status,'consistent');
 const unchanged=ok(action('project-intake.mjs',['scan',runDir,project]),'trusted inventory after forward recovery');assert.equal(unchanged.reused,true);
 console.log(JSON.stringify({status:'passed',coverage:'first-scan and pre-commit crash rollback, tamper refusal, post-commit roll-forward and interrupted recovery retry'}));
 }
`;
 fs.writeFileSync(fixture, fixtureSource.slice(0, fixtureSource.indexOf(initial)) + firstCrash + initial + scenario + "\n} finally { if(server)server.kill('SIGTERM');fs.rmSync(project,{recursive:true,force:true}); }\n");
 const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home }, encoding: 'utf8', timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
 if (result.status !== 0) throw new Error(`inventory crash recovery failed: ${(result.stderr || result.stdout || result.error?.message || '').slice(-4000)}`);
 const output = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1)); assert.equal(output.status, 'passed'); console.log(JSON.stringify(output));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
