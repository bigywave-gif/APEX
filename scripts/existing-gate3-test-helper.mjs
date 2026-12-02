// Synthetic role decisions and confirmations; browser observations are real.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { npmCacheRoot } from './apex-paths.mjs';
import { agentRuntimeStatus } from './run-ledger.mjs';
import { deliveryReviewFixture } from './delivery-role-review-test-fixture.mjs';
import { assessResourceVerification } from './existing-resource-runtime.mjs';

export async function finishExistingFixture({ project, id, session, dir, port, responsive, selections, demoContract, plan, intent, formalSpec, resourceMobileNA, invoke, route, put }) {
  const url = `http://127.0.0.1:${port}/`;
  const ranges = responsive.viewports.flatMap(v => [v.minWidth, Math.floor((v.minWidth + v.maxWidth) / 2), v.maxWidth].map(width => ({ id: `${v.class}-${width}`, route: '/', width, height: 900 })));
  const screens = [{ id: 'desktop', route: '/', width: 1440, height: 900 }, { id: 'mobile', route: '/', width: 390, height: 844 }, ...ranges];
  const priorSpec = JSON.parse(fs.readFileSync(formalSpec));
  const templates = (priorSpec.resourceChecks || []).filter(item => item.screenId === 'desktop');
  const exemptions = priorSpec.resourceExemptions || [];
  const resourceChecks = screens.flatMap(screen => resourceMobileNA && screen.width <= 600 ? [] : templates.map(item => ({ ...item, screenId: screen.id })));
  const resourceExemptions = screens.flatMap(screen => resourceMobileNA && screen.width <= 600 ? exemptions.map(item => ({ ...item, screenId: screen.id })) : []);
  const spec = put('formal-range-spec.json', { ...(resourceChecks.length ? { resourceChecks } : {}), ...(resourceExemptions.length ? { resourceExemptions } : {}), requiredSourceSelectionIds: selections.map(item => item.id), formalJourneys: demoContract.journeys.filter(item => item.kind === 'task'), screens });
  invoke('verify', 'browser-capture.mjs', ['capture', dir, url, spec]);
  const capture = JSON.parse(fs.readFileSync(path.join(dir, 'evidence/runtime-browser-capture.json')));
  assert.equal(capture.formalInteractions?.status, 'passed');
  if (templates.length) {
    const resources = assessResourceVerification(dir, JSON.parse(fs.readFileSync(path.join(dir, 'state.json'))));
    assert.ok(['verified-visible-images', 'verified-loaded-resources'].includes(resources.status), JSON.stringify(resources));
    const exemptScreens = [...new Set(resources.exemptions.map(item => item.screenId))].sort();
    assert.deepEqual(exemptScreens, screens.filter(screen => resourceMobileNA && screen.width <= 600).map(screen => screen.id).sort());
  }
  const screenshots = new Map(capture.evidence.map(item => [item.id, item.screenshot]));
  assert.ok(ranges.every(screen => screenshots.has(screen.id)), 'all responsive range screenshots are required');
  const cli = fs.readdirSync(npmCacheRoot).map(name => path.join(npmCacheRoot, name, 'node_modules/@playwright/cli/playwright-cli.js')).find(file => fs.existsSync(file));
  assert.ok(cli, 'installed browser CLI required');
  const browserSession = `existing-measure-${path.basename(project)}`;
  const call = args => spawnSync(process.execPath, [cli, '--session', browserSession, ...args], { cwd: dir, encoding: 'utf8', timeout: 90000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PWTEST_DAEMON_SESSION_DIR: path.join(dir, 'cache/existing-measure') } });
  let observations;
  try {
    const opened = call(['open', url]); if (opened.status !== 0) throw new Error(opened.stderr || opened.stdout);
    const code = `async (page) => { const results=[]; for(const width of ${JSON.stringify(ranges.map(item => item.width))}) { await page.setViewportSize({width,height:900}); results.push(await page.evaluate(width=>{const nodes=[...document.querySelectorAll('h1,button')].filter(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0&&!n.closest('[hidden]')});const rects=nodes.map(n=>n.getBoundingClientRect());return {width,checks:{noHorizontalOverflow:document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,noOverlap:!rects.some((a,i)=>rects.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)),noClipping:rects.every(r=>r.left>=-1&&r.right<=innerWidth+1),textLegible:nodes.every(n=>parseFloat(getComputedStyle(n).fontSize)>=12),proportionsStable:nodes.every(n=>getComputedStyle(n).transform==='none')}}},width));} return JSON.stringify(results) }`;
    const measured = call(['run-code', code]); if (measured.status !== 0) throw new Error(measured.stderr || measured.stdout);
    const match = measured.stdout.match(/### Result\s*\n([\s\S]*?)\n### /); if (!match) throw new Error('browser measurement result missing');
    observations = JSON.parse(match[1]); if (typeof observations === 'string') observations = JSON.parse(observations);
  } finally { call(['close']); }
  assert.equal(observations.length, ranges.length);
  for (const item of observations) assert.ok(Object.values(item.checks).every(Boolean), JSON.stringify(item));
  const visual = JSON.parse(fs.readFileSync(path.join(dir, 'visual-reference.json')));
  const matrix = { schemaVersion: '3.0', baseline: { kind: 'effect-image', imageHash: visual.referenceImage.sha256 }, responsiveContractId: responsive.contractId, viewports: responsive.viewports.map(v => ({ name: v.class, class: v.class, width: v.minWidth, height: 900, screenshot: screenshots.get(`${v.class}-${v.minWidth}`), status: 'passed' })), rangeChecks: ranges.map(item => ({ class: item.id.replace(/-\d+$/, ''), width: item.width, screenshot: screenshots.get(item.id), checks: observations.find(x => x.width === item.width).checks, result: 'passed' })), states: [{ name: 'default', applicable: true, result: 'passed', screenshot: screenshots.get('desktop') }, ...['loading','empty','error','permission-denied'].map(name => ({ name, applicable: false, result: 'not-applicable', reason: '合成静态工作台没有对应业务状态。' }))], interactions: capture.formalInteractions.journeys.map(j => ({ id: j.id, result: 'passed', evidence: j.evidence })), checkedAt: new Date().toISOString(), status: 'passed' };
  invoke('verify', 'stability-evidence.mjs', ['verify', dir, put('existing-matrix-input.json', matrix)]);
  invoke('verify', 'project-intake.mjs', ['scan', dir, project]);
  const verificationPlan = invoke('verify', 'verification-planner.mjs', ['generate', dir]);
  const verification = invoke('verify', 'verification-orchestrator.mjs', ['run', dir, verificationPlan.verificationPlan, project]);
  assert.equal(verification.verificationStatus, 'passed');
  invoke('verify', 'implementation-audit.mjs', ['audit', dir, project]);
  const digest = name => `sha256:${crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, name))).digest('hex')}`;
  const capturePath = 'evidence/runtime-browser-capture.json';
  const receipt = fs.readdirSync(path.join(dir, 'operations')).find(name => { try { const r = JSON.parse(fs.readFileSync(path.join(dir, 'operations', name))); return r.status === 'succeeded' && r.script === 'browser-capture.mjs' && r.outputFileHashes?.[capturePath] === digest(capturePath); } catch { return false; } });
  assert.ok(receipt, 'formal capture must have a successful receipt');
  invoke('record_context', 'evidence-provenance.mjs', ['seal', dir, put('existing-provenance-input.json', { entries: [{ id: 'formal-browser', kind: 'browser', path: capturePath, operationReceipt: `operations/${receipt}`, result: 'passed' }] })]);
  const review = { schemaVersion: '1.0', status: 'ready', assessmentMode: 'evidence-bound-review', visualPlanHash: digest('visual-execution-plan.json'), reviewer: { role: 'design-reviewer', method: 'criterion-by-criterion runtime evidence review' }, observations: plan.selectionAnalysis.industryBenchmark.scores.map(item => ({ criterion: item.criterion, score: 4, result: 'passed', sourceSelectionIds: item.sourceSelectionIds, evidenceIds: ['formal-browser'], finding: '合成夹具模拟复核，仅验证工作流，不代表真实审美评价。' })) };
  invoke('verify', 'industry-benchmark.mjs', ['verify', dir, put('existing-industry-input.json', review)]);
  invoke('verify', 'role-advisory.mjs', ['select', dir, 'verify']);
  const roles = JSON.parse(fs.readFileSync(path.join(dir, 'advisories/verify/selection.json')));
  const productReview = capture.formalInteractions.journeys.map(item => ({ task: item.task, interactionId: item.id, evidence: item.evidence, expectedOutcome: `合成任务 ${item.task} 的状态变化`, observedOutcome: item.steps.map(step => `${step.before} → ${step.after}`).join('；'), rationale: '合成夹具验证任务映射，不代表真实用户验收。', verdict: 'passed' }));
  const requirementReview = ['successCriteria', 'acceptance'].flatMap(source => intent[source].map((criterion, index) => ({ source, index, criterion, verdict: 'passed', productTasks: [], implementationTargets: [], evidenceIds: ['formal-browser'], rationale: '合成测试模拟产品角色对证据的判断。', implementationRationale: '合成测试用浏览器证据验证工作流映射。' })));
  const requestCoverage = { verdict: 'covered', rationale: '合成夹具模拟核对原始需求记录与产品方案的完整性。', unmappedRequirements: [], revisionReviews: [] };
  for (const required of ['product-manager', 'ui-designer', 'frontend-engineer']) assert.ok(roles.selectedRoles.includes(required));
  for (const roleId of roles.selectedRoles) {
    const job = agentRuntimeStatus(dir, roles.agentJobs[roleId]).jobs[0], claim = invoke('verify', 'agent-runtime.mjs', ['claim', dir, job.jobId, 'verify']);
    const advisory = { schemaVersion: '1.0', roleId, stage: 'verify', adapterVersion: '1.0.0', inputBindings: roles.inputBindings, findings: [{ id: `${roleId}-test`, classification: 'fact', statement: '合成夹具产生浏览器交互证据。', evidence: roles.inputBindings.map(item => item.path) }], recommendations: [{ id: `${roleId}-result`, choice: '继续合成交付链路测试。', rationale: '结果只用于测试。', acceptance: ['合成任务有交互证据。'] }], execution: { inputTokens: 0, outputTokens: 0, usageSource: 'unknown', model: 'test-fixture', sessionId: job.payload.agentSessionId, skillBindings: job.payload.skillBindings, leaseToken: claim.leaseToken }, status: 'ready', ...(roleId === 'product-manager' ? { productReview, requirementReview, requestCoverage } : {}), ...(['ui-designer', 'frontend-engineer'].includes(roleId) ? { deliveryReview: deliveryReviewFixture(roleId, roles.inputBindings) } : {}) };
    invoke('verify', 'role-advisory.mjs', ['record', dir, 'verify', put(`existing-role-${roleId}.json`, advisory)]);
  }
  invoke('verify', 'role-advisory.mjs', ['summarize', dir, 'verify']);
  const proof = route(['authorize', project, id, session, 'pass_proof']); route(['transition', project, id, session, proof.authorizationRef, 'pass-proof', 'evidence/implementation-audit.json']);
  const auth = route(['authorize', project, id, session, 'open_gate3']); const complete = route(['transition', project, id, session, auth.authorizationRef, 'open-gate3']);
  assert.equal(complete.gates.gate3, 'passed');
  return { gate3: 'passed', responsiveWidths: ranges.length, finalRoleCount: roles.selectedRoles.length };
}
