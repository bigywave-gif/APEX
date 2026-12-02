#!/usr/bin/env node
// Real browser and isolated Core; professional roles and confirmations are fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-runtime-comparison-'));
const home = path.join(temp, 'home'), core = path.join(home, 'apex', 'APEX'), sourceHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
try {
  const filter = file => !['.git', 'node_modules', '.DS_Store'].includes(path.basename(file));
  fs.mkdirSync(path.dirname(core), { recursive: true });
  fs.cpSync(candidate, core, { recursive: true, filter });
  fs.cpSync(path.join(sourceHome, 'skills'), path.join(home, 'skills'), { recursive: true, filter });
  const fixture = path.join(core, 'scripts', 'sitewide-plan-browser-test.mjs');
  if (process.env.APEX_TEST_SOURCE_FULL === '1' && process.env.APEX_TEST_UNVERIFIED_MANIFEST !== '1' && process.env.APEX_TEST_REMOVED_SOURCE !== '1') throw new Error('source delivery requires a source-drift scenario');
  if (process.env.APEX_TEST_RUNTIME_REVIEW_EXHAUST === '1' && process.env.APEX_TEST_RUNTIME_REVIEW_CRASH !== '1') throw new Error('review exhaustion requires review crash injection');
  if ((process.env.APEX_TEST_REBASELINE_FULL === '1' || process.env.APEX_TEST_REBASELINE_CRASH) && process.env.APEX_TEST_RUNTIME_REBASELINE !== '1') throw new Error('rebaseline options require the runtime rebaseline scenario');
  if (process.env.APEX_TEST_REBASELINE_DELIVERY === '1' && (process.env.APEX_TEST_RUNTIME_REBASELINE !== '1' || process.env.APEX_TEST_REBASELINE_FULL !== '1')) throw new Error('rebaseline delivery requires the full rebaseline scenario');
  if (process.env.APEX_TEST_SOURCE_CRASH && process.env.APEX_TEST_UNVERIFIED_MANIFEST !== '1' && process.env.APEX_TEST_REMOVED_SOURCE !== '1') throw new Error('source crash injection requires a source-drift scenario');
  if (process.env.APEX_TEST_SOURCE_CRASH) {
    const router = path.join(core, 'scripts', 'apex-router.mjs'); let code = fs.readFileSync(router, 'utf8');
    const archive = 'fs.renameSync(source, target); moved.push(relative);';
    const commit = "  commitRunState(run.runDir, state, { reason: 'prompt-revision-state', expectedStateHash: initialStateHash, event: { type: 'prompt-revision-state-committed', transactionId, stateHash: sha256Text(JSON.stringify(state)), revision } });";
    const retire = "    archiveArtifacts(run.runDir, references, 'runtime-rebaseline-verified-archive', { expectedHashes: hashes });";
    assert.equal(code.split(archive).length, 2); assert.equal(code.split(commit).length, 2); assert.equal(code.split(retire).length, 2);
    code = code.replace(archive, archive + " if(process.env.APEX_TEST_SOURCE_INJECT==='archive'&&relative==='existing-baseline.json')process.kill(process.pid,'SIGKILL');").replace(commit, commit + " if(process.env.APEX_TEST_SOURCE_INJECT==='commit'&&checkpoint==='runtime-drift')process.kill(process.pid,'SIGKILL');").replace(retire, retire + " if(process.env.APEX_TEST_SOURCE_INJECT==='retire')process.kill(process.pid,'SIGKILL');");
    fs.writeFileSync(router, code);
  }
  if (process.env.APEX_TEST_UNVERIFIED_MANIFEST === '1' || process.env.APEX_TEST_REMOVED_SOURCE === '1') {
    let source = fs.readFileSync(fixture, 'utf8');
    const initial = "scripts:{start:'node server.js'}", change = "fs.writeFileSync(path.join(project,'server.js'),'const route = 2;\\n');";
    assert.equal(source.split(initial).length, 2); assert.equal(source.split(change).length, 2);
    if (process.env.APEX_TEST_SOURCE_FULL === '1') source = source.replaceAll("inputTokens:0,outputTokens:0,usageSource:'unknown'", "inputTokens:100,outputTokens:50,usageSource:'estimated'");
    source = source.replace(initial, "scripts:{start:'node server.js && node side.js'}").replace(change, process.env.APEX_TEST_REMOVED_SOURCE === '1' ? "fs.unlinkSync(path.join(project,'logic.js'));" : "fs.writeFileSync(path.join(project,'package.json'),JSON.stringify({scripts:{start:'node side.js && node server.js'}}));");
    const marker = "assert.equal(changed.executionDirective.currentStep.id,'observe-existing-runtime-drift');";
    assert.equal(source.split(marker).length, 2);
    let scenario = `assert.equal(changed.executionDirective.currentStep.id,'rebaseline-existing-source');
  const beforePlan=fs.readFileSync(path.join(dir,'visual-execution-plan.json')),beforeReference=fs.readFileSync(path.join(dir,'code-reference.json')),beforeIntent=fs.readFileSync(path.join(dir,'intent-brief.json'));
  const oldSnapshot=JSON.parse(beforeReference).files[0],oldCopy=path.join(dir,oldSnapshot.copyPath),oldCopyBytes=fs.readFileSync(oldCopy);fs.appendFileSync(oldCopy,'tamper');const unsafe=route(['status',project,id,session]);assert.notEqual(unsafe.executionDirective.currentStep.id,'rebaseline-existing-source','altered historical snapshot must never authorize automatic rebuild');fs.writeFileSync(oldCopy,oldCopyBytes);assert.equal(route(['status',project,id,session]).executionDirective.currentStep.id,'rebaseline-existing-source');
  const auth=route(['authorize',project,id,session,'collect_existing_baseline']);${process.env.APEX_TEST_SOURCE_CRASH ? "process.env.APEX_TEST_SOURCE_INJECT=process.env.APEX_TEST_SOURCE_CRASH;const interrupted=run('apex-router.mjs',['transition',project,id,session,auth.authorizationRef,'rebaseline-existing-runtime']);delete process.env.APEX_TEST_SOURCE_INJECT;assert.notEqual(interrupted.status,0);assert.equal(interrupted.signal,'SIGKILL','the configured failure point must actually kill the Router process');assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');invoke('recover','apex-recover.mjs',[dir]);const reset={transition:'rebaseline-existing-runtime'};" : "const reset=route(['transition',project,id,session,auth.authorizationRef,'rebaseline-existing-runtime']);"}assert.equal(reset.transition,'rebaseline-existing-runtime');
  for(const [name,bytes] of approvals)assert.deepEqual(fs.readFileSync(path.join(dir,'approvals',name)),bytes);assert.deepEqual(fs.readFileSync(path.join(dir,'intent-brief.json')),beforeIntent);
  const archived=(ref,bytes)=>{const base=path.join(dir,'invalidated');assert.ok(fs.readdirSync(base).some(name=>{const file=path.join(base,name,ref);return fs.existsSync(file)&&fs.readFileSync(file).equals(bytes)}),'historical evidence was not preserved: '+ref)};archived('visual-execution-plan.json',beforePlan);archived('existing-baseline.json',originalBaseline);archived('code-reference.json',beforeReference);archived('evidence/existing-browser-capture.json',originalCapture);
  let next=route(['status',project,id,session]);if(next.nextRequiredAction==='recover'){invoke('recover','apex-recover.mjs',[dir]);next=route(['status',project,id,session]);}assert.equal(next.executionDirective.currentStep.id,'capture-project-inventory');assert.equal(next.userInteraction.confirmation,null);
  ok(action('project-intake.mjs',['scan',dir,project]),'source rebaseline inventory');ok(action('existing-code-reference.mjs',['capture',dir,project,scope]),'source rebaseline reference');ok(action('browser-capture.mjs',['capture',dir,'http://127.0.0.1:'+port+'/',spec]),'source rebaseline browser');
  const fresh=JSON.parse(fs.readFileSync(path.join(dir,'evidence/existing-browser-capture.json'))),input={...baseline,screens:fresh.evidence.map(item=>({viewport:item.viewport,path:path.relative(project,path.join(dir,item.screenshot))}))};ok(action('baseline-collector.mjs',['capture',dir,put('source-rebaseline-input.json',input),project]),'source rebaseline freeze');const scopeAuth=route(['authorize',project,id,session,'record_context']);ok(run('apex-action.mjs',['run',project,id,session,scopeAuth.authorizationRef,'record_context','contract-recorder.mjs','scope',dir,put('source-rebaseline-scope.json',{...closure,protected:{...closure.protected,files:JSON.parse(fs.readFileSync(path.join(dir,'code-reference.json'))).files.filter(item=>!closure.affected.runtimeTargets.includes(item.path)).map(item=>({path:item.path,sha256:item.sha256}))}})]),'source rebaseline scope');ok(action('functional-freeze-compiler.mjs',['compile',dir]),'source rebaseline functional freeze');next=route(['status',project,id,session]);assert.equal(next.executionDirective.currentStep.id,'baseline-role-select');assert.equal(next.userInteraction.confirmation,null);
 }
 console.log(JSON.stringify({status:'passed'}));
}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}
`;
    if (process.env.APEX_TEST_REMOVED_SOURCE === '1') {
      const continuation = "  ok(action('project-intake.mjs'";
      assert.equal(scenario.split(continuation).length, 2);
      scenario = scenario.slice(0, scenario.indexOf(continuation)) + " }\n console.log(JSON.stringify({status:'passed'}));\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n";
    }
    if (process.env.APEX_TEST_SOURCE_FULL === '1') {
      const start = " invoke('collect_existing_baseline','role-advisory.mjs',['select',dir,'baseline']);", end = " const ready=route(['status',project,id,session]);", deliveryStart = ' const probe=(selector,value)', deliveryEnd = '\n}finally{';
      for (const text of [start,end,deliveryStart,deliveryEnd]) assert.equal(source.split(text).length,2);
      const replan = source.slice(source.indexOf(start),source.indexOf(end)).replace("path.join(dir,'product-presentation-input.md')","path.join(dir,'inputs','source-rebaseline-epoch','product-presentation-input.md')");
      const delivery = source.slice(source.indexOf(deliveryStart),source.indexOf(deliveryEnd)).replace("implementationAuth.authorizationRef,lease.lease.leaseId,'page-delta.json'","implementationAuth.authorizationRef,lease.lease.leaseId,'inputs/source-rebaseline-epoch/page-delta.json'").replace(' for(const roleId of verifyRoles.selectedRoles)', ` requestCoverage.revisionReviews=fs.readFileSync(path.join(dir,'prompt-revisions.ndjson'),'utf8').trim().split('\\n').map((line,index)=>{const item=JSON.parse(line);return {index,reason:item.reason,verdict:'addressed',rationale:'合成测试模拟核对代码变化重建与当前验收证据。',criterionRefs:['acceptance:0'],evidenceIds:['formal-browser']}});\n for(const roleId of verifyRoles.selectedRoles)`);
      const close = "\n }\n console.log(JSON.stringify({status:'passed'}));";assert.equal(scenario.split(close).length,2);
      scenario = scenario.replace(close, `\n await (async()=>{const put=(name,value)=>{const file=path.join(dir,'inputs','source-rebaseline-epoch',name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value));return file};\n${replan}\n const readyAgain=route(['status',project,id,session]);assert.equal(readyAgain.userInteraction?.confirmation?.label,'确认视觉改造方案');for(const [name,bytes] of approvals)assert.deepEqual(fs.readFileSync(path.join(dir,'approvals',name)),bytes);const approvedAgain=route(['approve',project,id,session,'visual-plan','source-rebaseline-confirmed','visual-execution-plan.json','visual-plan-presentation.md']);assert.equal(approvedAgain.nextRequiredAction,'generate_visual');\n${delivery}\n })();` + close);
    }
    source = source.slice(0, source.indexOf(marker)) + scenario;
    fs.writeFileSync(fixture, source);
  }
  if (process.env.APEX_TEST_RUNTIME_REVIEW_CRASH === '1') {
    const script = path.join(core, 'scripts', 'runtime-drift-review.mjs'); let code = fs.readFileSync(script, 'utf8');
    const selection = "      return { selection: selectionFile, jobId, status: 'queued' };", result = "      console.log(JSON.stringify({ status: 'professional-judgment-unverified', permitsContinuation: false, review: output }));";
    const selectedAgain = "        return { selection: selectionFile, jobId: selection.jobId, status: job.status, idempotent: true };";
    assert.equal(code.split(selection).length, 2); assert.equal(code.split(result).length, 2);
    assert.equal(code.split(selectedAgain).length, 2);
    code = code.replace(selection, "      if(process.env.APEX_TEST_REVIEW_SELECT_CRASH==='1')process.kill(process.pid,'SIGKILL');\n" + selection).replace(selectedAgain, "        if(process.env.APEX_TEST_REVIEW_SELECT_CRASH==='1')process.kill(process.pid,'SIGKILL');\n" + selectedAgain).replace(result, "      if(process.env.APEX_TEST_REVIEW_RECORD_CRASH==='1')process.kill(process.pid,'SIGKILL');\n" + result);
    fs.writeFileSync(script, code);
    let source = fs.readFileSync(fixture, 'utf8');
    const selectCall = "selectedReview=invoke('collect_existing_baseline','runtime-drift-review.mjs',['select',dir,observationRef])";
    const selectReplacement = "selectedReview=(()=>{process.env.APEX_TEST_REVIEW_SELECT_CRASH='1';const failed=action('runtime-drift-review.mjs',['select',dir,observationRef]);delete process.env.APEX_TEST_REVIEW_SELECT_CRASH;assert.notEqual(failed.status,0);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');invoke('recover','apex-recover.mjs',[dir]);const status=route(['status',project,id,session]);assert.equal(status.executionDirective.currentStep.id,'runtime-drift-review-select');assert.equal(status.executionDirective.blockingOperation,null);return invoke('collect_existing_baseline','runtime-drift-review.mjs',['select',dir,observationRef])})()";
    const recordCall = "const reviewed=invoke('collect_existing_baseline','runtime-drift-review.mjs',['record',dir,observationRef,reviewInput]);";
    const recordReplacement = "process.env.APEX_TEST_REVIEW_RECORD_CRASH='1';const failedRecord=action('runtime-drift-review.mjs',['record',dir,observationRef,reviewInput]);delete process.env.APEX_TEST_REVIEW_RECORD_CRASH;assert.notEqual(failedRecord.status,0);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');invoke('recover','apex-recover.mjs',[dir]);const resumed=route(['status',project,id,session]).executionDirective,pending=resumed.currentStep;assert.equal(resumed.blockingOperation,null);assert.equal(pending.id,'runtime-drift-review-record');assert.equal(pending.reviewJob.reconcile,true);const reviewed=invoke('collect_existing_baseline','runtime-drift-review.mjs',['record',dir,observationRef,path.join(dir,pending.reviewJob.review)]);assert.equal(reviewed.idempotent,true);";
    assert.equal(source.split(selectCall).length, 2); assert.equal(source.split(recordCall).length, 2);
    if (process.env.APEX_TEST_RUNTIME_REVIEW_EXHAUST === '1') {
      const marker = '  const observationRef=path.relative(fs.realpathSync(dir),observation.binding),selectedReview=';
      assert.equal(source.split(marker).length, 2);
      const scenario = "  const observationRef=path.relative(fs.realpathSync(dir),observation.binding);for(let i=0;i<3;i++){process.env.APEX_TEST_REVIEW_SELECT_CRASH='1';const failed=action('runtime-drift-review.mjs',['select',dir,observationRef]);delete process.env.APEX_TEST_REVIEW_SELECT_CRASH;assert.notEqual(failed.status,0);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');invoke('recover','apex-recover.mjs',[dir]);}const blocked=route(['status',project,id,session]).executionDirective.blockingOperation;assert.equal(blocked.category,'runtime-review-interrupted');assert.equal(blocked.runtimeReviewInterruptedAttempts,3);const stopped=action('runtime-drift-review.mjs',['select',dir,observationRef]);assert.notEqual(stopped.status,0);assert.match(stopped.stderr,/interrupted three times/);fs.writeFileSync(path.join(project,'server.js'),'const route = 101;\\n');const changedStatus=route(['status',project,id,session]).executionDirective;assert.equal(changedStatus.currentStep.id,'observe-existing-runtime-drift');assert.equal(changedStatus.blockingOperation,null);\n";
      source = source.slice(0, source.indexOf(marker)) + scenario + " }\n console.log(JSON.stringify({status:'passed'}));\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n";
    } else source = source.replace(selectCall, selectReplacement).replace(recordCall, recordReplacement);
    fs.writeFileSync(fixture, source);
  }
  if (process.env.APEX_TEST_RUNTIME_REVIEW_STALE === '1') {
    const source = fs.readFileSync(fixture, 'utf8'), marker = "  const claim=invoke('collect_existing_baseline','agent-runtime.mjs',['claim',dir,selectedReview.jobId,'runtime-drift-review','runtime_drift_fixture_claim']);";
    assert.equal(source.split(marker).length, 2);
    const scenario = "  const serverEntry=path.join(project,'server.js'),priorEntry=fs.readFileSync(serverEntry);fs.writeFileSync(serverEntry,'const route = 999;\\n');const staleClaim=action('agent-runtime.mjs',['claim',dir,selectedReview.jobId,'runtime-drift-review','stale_runtime_claim']);assert.notEqual(staleClaim.status,0);assert.match(staleClaim.stderr,/no longer matches current drift/);fs.writeFileSync(serverEntry,priorEntry);const resumed=route(['status',project,id,session]);assert.equal(resumed.executionDirective.currentStep.id,'runtime-drift-review-record');assert.equal(resumed.executionDirective.blockingOperation,null);\n";
    fs.writeFileSync(fixture, source.replace(marker, scenario + marker));
  }
  if (process.env.APEX_TEST_RUNTIME_REBASELINE === '1') {
    let source = fs.readFileSync(fixture, 'utf8');
    if (process.env.APEX_TEST_REBASELINE_FULL === '1') source = source.replaceAll("inputTokens:0,outputTokens:0,usageSource:'unknown'", "inputTokens:100,outputTokens:50,usageSource:'estimated'");
    const marker = "assert.equal(reviewedStatus.executionDirective.currentStep.runtimeReview.decision,'unverified');";
    assert.equal(source.split(marker).length, 2);
    if (process.env.APEX_TEST_REBASELINE_CRASH) {
      const router = path.join(core, 'scripts', 'apex-router.mjs'); let routerSource = fs.readFileSync(router, 'utf8');
      const archive = 'fs.renameSync(source, target); moved.push(relative);';
      const commit = "  commitRunState(run.runDir, state, { reason: 'prompt-revision-state', expectedStateHash: initialStateHash, event: { type: 'prompt-revision-state-committed', transactionId, stateHash: sha256Text(JSON.stringify(state)), revision } });";
      assert.equal(routerSource.split(archive).length, 2); assert.equal(routerSource.split(commit).length, 2);
      routerSource = routerSource.replace(archive, archive + " if(process.env.APEX_TEST_REBASELINE_INJECT==='archive'&&relative==='existing-baseline.json')process.kill(process.pid,'SIGKILL');").replace(commit, commit + " if(process.env.APEX_TEST_REBASELINE_INJECT==='commit'&&checkpoint==='runtime-drift')process.kill(process.pid,'SIGKILL');");
      fs.writeFileSync(router, routerSource);
    }
    const transition = process.env.APEX_TEST_REBASELINE_CRASH
      ? "process.env.APEX_TEST_REBASELINE_INJECT=process.env.APEX_TEST_REBASELINE_CRASH;const interrupted=run('apex-router.mjs',['transition',project,id,session,auth.authorizationRef,'rebaseline-existing-runtime']);delete process.env.APEX_TEST_REBASELINE_INJECT;assert.notEqual(interrupted.status,0);assert.equal(route(['status',project,id,session]).nextRequiredAction,'recover');invoke('recover','apex-recover.mjs',[dir]);const reset={transition:'rebaseline-existing-runtime'};"
      : "const reset=route(['transition',project,id,session,auth.authorizationRef,'rebaseline-existing-runtime']);";
    const scenario = `
  const beforePlan=fs.readFileSync(path.join(dir,'visual-execution-plan.json')),beforeIntent=fs.readFileSync(path.join(dir,'intent-brief.json')),beforeDelivery=fs.readFileSync(path.join(dir,'delivery-contract.json'));
  const auth=route(['authorize',project,id,session,'collect_existing_baseline']);
  ${transition}assert.equal(reset.transition,'rebaseline-existing-runtime');
  const state=JSON.parse(fs.readFileSync(path.join(dir,'state.json')));assert.equal(state.locks.visualPlanApproved,false);assert.equal(state.gates.gate1.status,'pending');assert.equal(state.artifacts.intentBrief,'intent-brief.json');assert.equal(state.artifacts.deliveryContract,'delivery-contract.json');assert.deepEqual(fs.readFileSync(path.join(dir,'intent-brief.json')),beforeIntent);assert.deepEqual(fs.readFileSync(path.join(dir,'delivery-contract.json')),beforeDelivery);
  for(const [name,bytes] of approvals)assert.deepEqual(fs.readFileSync(path.join(dir,'approvals',name)),bytes);
  const archived=(ref,bytes)=>{const base=path.join(dir,'invalidated');const copies=fs.readdirSync(base).map(name=>path.join(base,name,ref)).filter(file=>fs.existsSync(file));assert.ok(copies.some(file=>fs.readFileSync(file).equals(bytes)),'historical evidence was not preserved: '+ref)};
  archived('visual-execution-plan.json',beforePlan);archived('existing-baseline.json',originalBaseline);archived('code-reference.json',originalReference);archived('evidence/existing-browser-capture.json',originalCapture);assert.ok(fs.existsSync(observation.binding));assert.ok(fs.existsSync(reviewed.review));
  let next=route(['status',project,id,session]);if(next.nextRequiredAction==='recover'){invoke('recover','apex-recover.mjs',[dir]);next=route(['status',project,id,session]);}assert.equal(next.nextRequiredAction,'collect_existing_baseline');assert.equal(next.executionDirective.currentStep.id,'capture-project-inventory');assert.equal(next.userInteraction.confirmation,null);
  ok(action('project-intake.mjs',['scan',dir,project]),'rebaseline inventory');ok(action('existing-code-reference.mjs',['capture',dir,project,scope]),'rebaseline reference');ok(action('browser-capture.mjs',['capture',dir,'http://127.0.0.1:'+port+'/',spec]),'rebaseline browser');
  const freshCapture=JSON.parse(fs.readFileSync(path.join(dir,'evidence/existing-browser-capture.json'))),freshBaseline={...baseline,screens:freshCapture.evidence.map(item=>({viewport:item.viewport,path:path.relative(project,path.join(dir,item.screenshot))}))};
  ok(action('baseline-collector.mjs',['capture',dir,put('rebaseline-input.json',freshBaseline),project]),'rebaseline freeze');const scopeAuthorization=route(['authorize',project,id,session,'record_context']);ok(run('apex-action.mjs',['run',project,id,session,scopeAuthorization.authorizationRef,'record_context','contract-recorder.mjs','scope',dir,put('rebaseline-scope-input.json',closure)]),'rebaseline scope');ok(action('functional-freeze-compiler.mjs',['compile',dir]),'rebaseline functional freeze');next=route(['status',project,id,session]);assert.equal(next.executionDirective.currentStep.id,'baseline-role-select');assert.equal(next.userInteraction.confirmation,null);
`;
    let fullReplan = '';
    if (process.env.APEX_TEST_REBASELINE_FULL === '1') {
      const start = " invoke('collect_existing_baseline','role-advisory.mjs',['select',dir,'baseline']);", end = " const ready=route(['status',project,id,session]);";
      assert.equal(source.split(start).length, 2); assert.equal(source.split(end).length, 2);
      let delivery = '';
      if (process.env.APEX_TEST_REBASELINE_DELIVERY === '1') {
        const deliveryStart = ' const probe=(selector,value)', deliveryEnd = '\n}finally{';
        assert.equal(source.split(deliveryStart).length, 2); assert.equal(source.split(deliveryEnd).length, 2);
        delivery = source.slice(source.indexOf(deliveryStart), source.indexOf(deliveryEnd)).replace("implementationAuth.authorizationRef,lease.lease.leaseId,'page-delta.json'","implementationAuth.authorizationRef,lease.lease.leaseId,'inputs/rebaseline-epoch/page-delta.json'").replace(
          ' for(const roleId of verifyRoles.selectedRoles)',
          ` requestCoverage.revisionReviews=fs.readFileSync(path.join(dir,'prompt-revisions.ndjson'),'utf8').trim().split('\\n').map((line,index)=>{const item=JSON.parse(line);return {index,reason:item.reason,verdict:'addressed',rationale:'合成测试模拟核对运行证据重建与当前验收证据。',criterionRefs:['acceptance:0'],evidenceIds:['formal-browser']}});\n for(const roleId of verifyRoles.selectedRoles)`
        );
      }
      fullReplan = `\n await (async()=>{\n const put=(name,value)=>{const file=path.join(dir,'inputs','rebaseline-epoch',name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value));return file};\n${source.slice(source.indexOf(start), source.indexOf(end)).replace("path.join(dir,'product-presentation-input.md')","path.join(dir,'inputs','rebaseline-epoch','product-presentation-input.md')")}\n const readyAgain=route(['status',project,id,session]);assert.equal(readyAgain.userInteraction?.confirmation?.label,'确认视觉改造方案');assert.equal(readyAgain.nextRequiredAction,null);for(const [name,bytes] of approvals)assert.deepEqual(fs.readFileSync(path.join(dir,'approvals',name)),bytes);\n ${delivery ? "const approvedAgain=route(['approve',project,id,session,'visual-plan','rebaseline-visual-confirmed','visual-execution-plan.json','visual-plan-presentation.md']);assert.equal(approvedAgain.nextRequiredAction,'generate_visual');" + delivery : ''}\n })();\n`;
    }
    fs.writeFileSync(fixture, source.slice(0, source.indexOf(marker) + marker.length) + scenario + fullReplan + "\n }\n console.log(JSON.stringify({status:'passed'}));\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n");
  }
  if (process.env.APEX_TEST_RUNTIME_REVIEW_ONLY === '1' && process.env.APEX_TEST_RUNTIME_REVIEW_EXHAUST !== '1' && process.env.APEX_TEST_RUNTIME_REBASELINE !== '1') {
    const source = fs.readFileSync(fixture, 'utf8'), marker = "assert.equal(reviewedStatus.executionDirective.currentStep.runtimeReview.decision,'unverified');";
    assert.equal(source.split(marker).length, 2);
    fs.writeFileSync(fixture, source.slice(0, source.indexOf(marker) + marker.length) + "\n }\n console.log(JSON.stringify({status:'passed'}));\n}finally{if(server)server.kill('SIGTERM');if(runtimePid){try{process.kill(runtimePid,'SIGTERM')}catch{}}fs.rmSync(project,{recursive:true,force:true})}\n");
  }
  const result = spawnSync(process.execPath, [fixture], { env: { ...process.env, CODEX_HOME: home, APEX_TEST_RUNTIME_DRIFT: '1', APEX_TEST_RUNTIME_RESTART: '0' }, encoding: 'utf8', timeout: 900000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, (result.stderr || result.stdout || result.error?.message || '').slice(-4000));
  console.log(JSON.stringify({ status: 'passed', coverage: process.env.APEX_TEST_SOURCE_CRASH ? 'approved source drift recovers interrupted archive or state commit without losing the original approval' : process.env.APEX_TEST_SOURCE_FULL === '1' ? 'approved source change through new visual confirmation, Demo, implementation and simulated-role Gate 3' : process.env.APEX_TEST_REMOVED_SOURCE === '1' ? 'removed approved source preserves original evidence and starts controlled rebuild' : process.env.APEX_TEST_UNVERIFIED_MANIFEST === '1' ? 'approved configuration drift preserves historical evidence and rebuilds the baseline' : process.env.APEX_TEST_REBASELINE_DELIVERY === '1' ? 'runtime drift rebaseline through new visual confirmation, interactive Demo, direct-code implementation and simulated-role Gate 3' : process.env.APEX_TEST_REBASELINE_FULL === '1' ? 'runtime drift rebaseline through new visual confirmation' : process.env.APEX_TEST_RUNTIME_REBASELINE === '1' ? 'runtime drift preserves historical approval and evidence before a fresh baseline' : process.env.APEX_TEST_RUNTIME_REVIEW_STALE === '1' ? 'stale engineering review claim rejected and restored source resumes' : process.env.APEX_TEST_RUNTIME_REVIEW_EXHAUST === '1' ? 'repeated identical review crashes stop after three attempts' : process.env.APEX_TEST_RUNTIME_REVIEW_CRASH === '1' ? 'interrupted role selection and completed review reconcile without duplicate dispatch' : process.env.APEX_TEST_RUNTIME_REVIEW_ONLY === '1' ? 'approved Existing capture, role dispatch, evidence binding, lease and simulated engineering review' : 'approved Existing capture, bounded drift comparison, tamper rejection and simulated-role end-to-end flow' }));
} finally { fs.rmSync(temp, { recursive: true, force: true }); }
