#!/usr/bin/env node
import { canonicalApexRoot } from './apex-paths.mjs';
/** Freezes the pre-image visual, motion, and dependency plan for user review. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { assertAffectedOnlyPresentation } from './scope-boundary.mjs';
import { assertExistingPlanScope, assertSitewideNarrativeCoverage } from './scope-boundary.mjs';
import { commitRunState, readRunStateForUpdate } from './run-ledger.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { supportedVisualSkillNames } from './required-visual-skill.mjs';
import { assertVisualCapabilityEvidence, assertVisualSkillDecisions } from './design-capability-contract.mjs';
import { assertDesignContractCurrent } from './design-contract-evidence.mjs';

const apexRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function die(message) { console.error(`Visual execution plan failed: ${message}`); process.exit(1); }
function read(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { die(`${file}: ${error.message}`); } }
function write(file, value) { fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function sha256(file) { return `sha256:${crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`; }
function roleVisualSummary(state, runDir) {
  if (!state.roleChain?.enabled) return null;
  const reference = state.artifacts?.roleDecisionSummaries?.visual;
  const file = reference && path.resolve(runDir, reference);
  if (!file || !file.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(file)) die('visual planning requires the current controlled visual role decision summary');
  // The advisory summary is also a standalone document.  Keep its content in
  // the visual plan, but remove its document-level title so it remains nested
  // under section 9 instead of restarting the page hierarchy.
  return fs.readFileSync(file, 'utf8').trim().replace(/^# [^\n]+\n+/, '');
}
const labels = {
  track: '场景轨道', deliveryNarrative: '方案决策叙事', userNeedFit: '用户需求适配', informationArchitecture: '信息架构', grid: '栅格与布局', responsive: '响应式合同', styleDirection: '风格方向', colors: '颜色系统', typography: '字体与字号', effects: '边框、圆角、阴影与特效', designContract: '设计规范依据', components: '组件与状态', contentHierarchy: '内容层级', dataExpression: '数据表达', iconSystem: '图标系统', chartSystem: '图表系统', selectedResources: '选定素材', motion: '动效方案', threeD: '3D 方案', reducedMotion: '减少动效降级', performanceRisks: '性能与风险', responsiveContract: '响应式合同', loadingEmptyErrorPermissionStates: '加载、空、错误与权限状态', sourceSelections: '真实来源选择', dependencies: '最小依赖计划', libraryComparisons: '候选库比较', alternatives: '备选与拒绝理由', aestheticAssessment: '整体审美与一致性判断', industryBenchmark: '行业基准', trackNarrative: '轨道专属落地说明', responsiveAcceptance: '响应式验收', risks: '风险', status: '状态'
};
function scalar(value) { return typeof value === 'string' ? value : value === null ? '不适用' : String(value); }
function readable(value, depth = 0) {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (!value.length) return `${pad}- 无（已明确为不适用）\n`;
    return value.map(item => {
      if (item && typeof item === 'object') return `${pad}-\n${readable(item, depth + 1)}`;
      return `${pad}- ${scalar(item)}\n`;
    }).join('');
  }
  if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => {
    const title = labels[key] || key;
    if (item && typeof item === 'object') return `${pad}- **${title}**\n${readable(item, depth + 1)}`;
    return `${pad}- **${title}**：${scalar(item)}\n`;
  }).join('');
  return `${pad}- ${scalar(value)}\n`;
}
function block(value) { return `\n${readable(value)}\n`; }
function renderVisualPresentation(plan, track, roleSummary = null) {
  const selected = plan.sourceSelections.map(item => ({ id: item.id, visualNodes: item.visualNodes, kind: item.kind, sourceType: item.sourceType, sourceId: item.sourceId, resourceId: item.resourceId, version: item.version, materialization: item.materialization, parameters: item.parameters }));
  const states = plan.content.states;
  const responsive = plan.layout.responsive;
  const narrative = track === 'existing' ? plan.deliveryNarrative.changes : plan.deliveryNarrative.selections;
  return [
    '# APEX 完整视觉实施方案',
    '',
    '> **你当前确认的是页面将如何被设计和实现。** 请重点检查页面结构、整体风格、真实库来源、关键交互与动效是否符合预期。确认后 APEX 会自动生成可访问的运行时 Demo；如果你提出修改，APEX 会留在本阶段修订方案，不会进入 Demo。',
    '',
    '下面是由已通过 APEX 校验的视觉执行计划自动编译的完整方案。正文采用可读说明与清单；内部哈希仅保存在审计清单中，不要求用户阅读。',
    '',
    '## 1. 目标与范围', block({ track, ...(track === 'existing' ? { scopeControl: { mode: plan.scopeControl.mode, affectedVisualNodes: plan.scopeControl.affectedVisualNodes, affectedRuntimeTargets: plan.scopeControl.affectedRuntimeTargets, presentationPolicy: plan.scopeControl.presentationPolicy, implementationPolicy: plan.scopeControl.implementationPolicy }, existingPageSkeleton: plan.existingPageSkeleton, note: plan.scopeControl.mode === 'sitewide' ? '结合现有网站说明各页面现状、问题、改法、目标效果及需保留的功能和内容；未授权区域继续受保护。' : '未列入本次变更闭包的内容沿用已冻结 Existing 基线，不重新罗列、不重新设计、不再次确认。' } : {}), deliveryNarrative: plan.deliveryNarrative, userNeedFit: plan.selectionAnalysis.userNeedFit }),
    '## 2. 信息架构与布局', block({ informationArchitecture: plan.layout.informationArchitecture, grid: plan.layout.grid, responsive }),
    '## 3. 视觉 Token', block(track === 'existing' ? { tokenPolicy: plan.scopeControl.tokenPolicy, tokenDeltas: plan.scopeControl.tokenDeltas, unchangedSummary: plan.scopeControl.unchangedSummary, designContract: plan.selectionAnalysis.designContract } : { styleDirection: plan.visualSystem.styleDirection, colors: plan.visualSystem.colors, typography: plan.visualSystem.typography, effects: plan.visualSystem.effects, designContract: plan.selectionAnalysis.designContract }),
    '## 4. 组件与交互', block({ components: plan.components, contentHierarchy: plan.content.hierarchy, dataExpression: plan.content.dataExpression, componentAndContentSources: selected.filter(item => ['component', 'content'].includes(item.kind)) }),
    '## 5. 图标、图表与素材', block({ iconSystem: plan.visualSystem.iconSystem || null, chartSystem: plan.visualSystem.chartSystem || null, selectedResources: selected.filter(item => ['icon', 'chart', 'asset', 'diagram'].includes(item.kind)), sourcePolicy: '未列出的独立图标、图表和素材未在本方案中选定；新增来源需先更新视觉方案。' }),
    '## 6. 动效与可访问性', block({ motion: plan.motion, threeD: plan.threeD || [], reducedMotion: plan.motion.map(item => ({ id: item.id, reducedMotion: item.reducedMotion })), performanceRisks: plan.risks }),
    '## 7. 响应式与状态', block({ responsiveContract: responsive, loadingEmptyErrorPermissionStates: states }),
    '## 8. 真实来源与物化', block({ sourceSelections: selected, dependencies: plan.dependencies }),
    '## 9. 候选比较与取舍', block({ libraryComparisons: plan.selectionAnalysis.libraryComparisons, alternatives: plan.selectionAnalysis.alternatives, aestheticAssessment: plan.selectionAnalysis.aestheticAssessment, industryBenchmark: plan.selectionAnalysis.industryBenchmark }),
    ...(roleSummary ? ['### 内部专业协作摘要', roleSummary] : []),
    '## 10. 实施影响与验收', block({ trackNarrative: narrative, dependencies: plan.dependencies, responsiveAcceptance: responsive.acceptance, risks: plan.risks, status: plan.status }),
    ''
  ].join('\n');
}
function validateIndustryBenchmark(plan) {
  const assessment = plan?.selectionAnalysis?.industryBenchmark;
  const registry = read(path.join(apexRoot, 'registry', 'industry-design-benchmarks.json'));
  const benchmark = (registry.benchmarks || []).find(item => item.id === assessment?.id);
  const scores = new Map((assessment?.scores || []).map(item => [item.criterion, item]));
  if (!benchmark || benchmark.criteria.some(id => !Number.isInteger(scores.get(id)?.score) || scores.get(id).score < 0 || scores.get(id).score > 5 || !Array.isArray(scores.get(id).sourceSelectionIds) || !scores.get(id).sourceSelectionIds.length || !scores.get(id).rationale)) die('visual plan must score every industry criterion from 0 to 5 with selected-source evidence and rationale');
  const average = benchmark.criteria.reduce((sum, id) => sum + scores.get(id).score, 0) / benchmark.criteria.length;
  if (average < 4) die(`industry benchmark ${benchmark.id} score ${average.toFixed(2)} is below the required 4.00`);
}
function validateResponsive(contract) {
  if (!contract || !contract.contractId || !Array.isArray(contract.viewports) || !Array.isArray(contract.reflowRules) || contract.reflowRules.length < 3 || !contract.overflowPolicy?.noUnintendedHorizontalOverflow || !Array.isArray(contract.overflowPolicy.exceptions) || !contract.typographyScale || !contract.mediaBehavior || !Array.isArray(contract.acceptance) || contract.acceptance.length < 3) die('responsive contract must define viewports, reflow, overflow, type, media, and acceptance');
  const classes = new Set(contract.viewports.map(item => item.class));
  if (!['mobile', 'tablet', 'desktop'].every(item => classes.has(item)) || contract.viewports.some(item => !Number.isInteger(item.minWidth) || !Number.isInteger(item.maxWidth) || item.minWidth > item.maxWidth || !item.layoutMode)) die('responsive contract must cover mobile, tablet, desktop with valid ranges and layout modes');
}
const [command, runArg, inputArg] = process.argv.slice(2);
if (fs.realpathSync(apexRoot) !== fs.realpathSync(canonicalApexRoot)) die(`APEX must run from canonical root: ${canonicalApexRoot}`);
if (command !== 'compile' || !runArg || !inputArg) die('usage: compile <run-dir> <visual-execution-plan.json>');
const runDir = path.resolve(runArg); try { requireRouterAction(runDir, 'plan_visual'); } catch (error) { die(error.message); }
const { state, expectedStateHash } = readRunStateForUpdate(runDir);
if ((state.gates?.gate1?.status !== 'passed' && state.roleChain?.confirmationModel !== 'two-confirmations') || state.locks?.visualPlanApproved) die('a current product plan must be available before visual planning');
const plan = read(path.resolve(inputArg));
if (state.roleChain?.enabled && state.roleChain?.confirmationModel === 'two-confirmations') {
  const checked = spawnSync(process.execPath, [path.join(apexRoot, 'scripts', 'apex-validate.mjs'), 'visual-role-stage', runDir], { encoding: 'utf8' });
  if (checked.status !== 0) die(`visual role stage is incomplete or stale: ${(checked.stderr || checked.error?.message || '').trim()}`);
}
const roleSummary = roleVisualSummary(state, runDir);
validateIndustryBenchmark(plan);
for (const key of ['layout', 'visualSystem', 'content']) if (!plan[key] || typeof plan[key] !== 'object') die(`plan misses ${key}`);
const narrative = plan.deliveryNarrative;
if (!narrative || (state.track === 'greenfield' && (narrative.mode !== 'greenfield-selection' || !Array.isArray(narrative.selections) || !narrative.selections.length || narrative.selections.some(item => !item?.category || !Array.isArray(item.sourceSelectionIds) || !item.sourceSelectionIds.length || !item.selectionBasis))) || (state.track === 'existing' && (narrative.mode !== 'existing-iteration' || !Array.isArray(narrative.changes) || !narrative.changes.length || narrative.changes.some(item => !item?.scope || !item.currentIssue || !item.change || !item.why || !Array.isArray(item.sourceSelectionIds) || !item.sourceSelectionIds.length || !item.resolvedOutcome)))) die(state.track === 'existing' ? 'existing iteration plan must state what changes, the current issue, why, selected sources, and resolved outcome' : 'greenfield plan must state selected sources and the basis for each selection');
validateResponsive(plan.layout.responsive);
if (state.track === 'existing') {
  const scopeRef = state.artifacts?.changeScope;
  const scopeFile = scopeRef && path.resolve(runDir, scopeRef);
  if (!scopeFile || !scopeFile.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(scopeFile)) die('Existing visual planning requires a frozen change-scope.json');
  const frozenScope = read(scopeFile);
  try { assertExistingPlanScope(plan, frozenScope, sha256(scopeFile)); if (state.roleChain?.confirmationModel === 'two-confirmations') assertSitewideNarrativeCoverage(narrative, frozenScope); } catch (error) { die(error.message); }
  const skeletonRef = state.artifacts?.pageSkeleton;
  const skeletonFile = skeletonRef && path.resolve(runDir, skeletonRef);
  if (!skeletonFile || !skeletonFile.startsWith(`${runDir}${path.sep}`) || !fs.existsSync(skeletonFile)) die('Existing visual planning requires a frozen page-skeleton.json');
  const skeleton = read(skeletonFile);
  const selectedVisualNodes = new Set((plan.sourceSelections || []).flatMap(selection => selection.visualNodes || []));
  const mappings = plan.existingPageSkeleton?.mappings || [];
  const mappingByVisualNode = new Map(mappings.map(mapping => [mapping?.visualNode, mapping?.nodeId]));
  const knownNodeIds = new Set((skeleton.nodes || []).map(node => node.id));
  if (!plan.existingPageSkeleton || plan.existingPageSkeleton.sourceTreeHash !== skeleton.sourceTreeHash || plan.existingPageSkeleton.skeletonHash !== skeleton.skeletonHash || mappingByVisualNode.size !== selectedVisualNodes.size || [...selectedVisualNodes].some(node => !mappingByVisualNode.has(node)) || [...mappingByVisualNode.entries()].some(([node, nodeId]) => !selectedVisualNodes.has(node) || !knownNodeIds.has(nodeId))) die('Existing visual plan must bind every selected visual node exactly once to a current frozen page-skeleton node');
}
if (!Array.isArray(plan.components) || !plan.components.length || !Array.isArray(plan.motion) || !Array.isArray(plan.dependencies) || !plan.selectionAnalysis || !Array.isArray(plan.sourceSelections) || plan.sourceSelections.length < 3 || plan.status !== 'ready-for-user-confirmation') die('plan must include components, motion, dependencies, requirement-driven selection analysis, concrete source selections, and ready-for-user-confirmation status');
const supportedDesignCapabilities = supportedVisualSkillNames;
const analysis = plan.selectionAnalysis; const aestheticSkills = new Set(['ui-ux-pro-max-skill', 'impeccable', 'taste-skill']); if (!Array.isArray(analysis.designCapabilities) || analysis.designCapabilities.some(item => typeof item !== 'string' || (state.roleChain?.confirmationModel !== 'two-confirmations' && !supportedDesignCapabilities.has(item))) || (state.roleChain?.confirmationModel === 'two-confirmations' ? !analysis.designCapabilities.includes('taste-skill') : analysis.designCapabilities.length < 2 || !analysis.designCapabilities.includes('google-design-md') || !analysis.designCapabilities.some(item => aestheticSkills.has(item))) || !analysis.designContract?.path || !/^sha256:[a-f0-9]{64}$/.test(analysis.designContract.sha256 || '') || !Array.isArray(analysis.designContract.rules) || analysis.designContract.rules.length < 4 || !analysis.aestheticAssessment?.qualityRationale || !Array.isArray(analysis.aestheticAssessment.coherenceChecks) || analysis.aestheticAssessment.coherenceChecks.length < 5 || !Array.isArray(analysis.aestheticAssessment.rejectedPatterns) || analysis.aestheticAssessment.rejectedPatterns.length < 2 || !Array.isArray(analysis.userNeedFit) || !analysis.userNeedFit.length || analysis.userNeedFit.some(item => !item?.need || !Array.isArray(item.selectedSourceIds) || !item.selectedSourceIds.length || !item.rationale) || !Array.isArray(analysis.alternatives) || !analysis.alternatives.length || analysis.alternatives.some(item => !item?.candidate || !item.decision)) die('selection analysis must bind a hashed design contract, the required design skills for the current model, coherence checks, user-need fit, and considered alternatives');
if (state.roleChain?.confirmationModel === 'two-confirmations') { try { assertDesignContractCurrent(runDir, process.env.APEX_ROUTER_PROJECT_ROOT, analysis.designContract); assertVisualCapabilityEvidence(runDir, analysis.designCapabilities); assertVisualSkillDecisions(runDir, plan); } catch (error) { die(error.message); } }
const selectionIds = new Set(); const selectionKinds = new Set(); const selectionsByVisualNode = new Map(); for (const selection of plan.sourceSelections) { if (!selection?.id || selectionIds.has(selection.id) || !Array.isArray(selection.visualNodes) || !selection.visualNodes.length || !['layout','component','style','icon','font','content','motion','three-d','asset','chart','diagram'].includes(selection.kind) || !['existing-project','approved-candidate','native-web','user-provided'].includes(selection.sourceType) || !selection.sourceId || !selection.resourceId || !selection.version || !['existing-project','inline-transfer','generated-source','runtime-package','native-web'].includes(selection.materialization) || !selection.parameters || typeof selection.parameters !== 'object') die(`invalid concrete source selection: ${selection?.id || '<unknown>'}`); if (selection.sourceType === 'native-web' && selection.materialization !== 'native-web') die(`native-web source selection must use native-web materialization: ${selection.id}`); if (selection.sourceType === 'approved-candidate' && (!selection.parameters.pattern || !selection.parameters.implementation)) die(`library selection must name its exact complete pattern and implementation API: ${selection.id}`); if (['layout', 'style'].includes(selection.kind) && (!selection.parameters.pattern || !Array.isArray(selection.parameters.tokens) || !selection.parameters.tokens.length)) die(`layout or color/style selection must lock a real pattern and token set: ${selection.id}`); if (selection.kind === 'content' && (!selection.parameters.origin || !Array.isArray(selection.parameters.fields) || !selection.parameters.fields.length || !selection.parameters.implementation)) die(`content selection must lock its source-of-truth, concrete fields, and implementation binding: ${selection.id}`); if (selection.kind === 'icon' && (!selection.parameters.iconName || selection.parameters.size === undefined || !selection.parameters.colorToken || !selection.parameters.implementation)) die(`icon selection must lock icon name, size, color token, and implementation API: ${selection.id}`); if (selection.kind === 'chart' && (!selection.parameters.chartType || !selection.parameters.renderer || !selection.parameters.implementation)) die(`chart selection must lock chart type, renderer, and implementation API: ${selection.id}`); if (selection.kind === 'motion' && !selection.parameters.implementation) die(`motion selection must lock an implementation API: ${selection.id}`); if (selection.kind === 'three-d' && (!selection.parameters.proof || !selection.parameters.implementation)) die(`three-d selection must lock its implementation and runtime proof contract: ${selection.id}`); selectionIds.add(selection.id); selectionKinds.add(selection.kind); for (const visualNode of selection.visualNodes) { const kinds = selectionsByVisualNode.get(visualNode) || new Set(); kinds.add(selection.kind); selectionsByVisualNode.set(visualNode, kinds); } }
const comparisonKinds = new Set(['layout', 'style', 'component', ...plan.sourceSelections.filter(selection => ['icon', 'chart', 'motion', 'three-d', 'font'].includes(selection.kind)).map(selection => selection.kind)]);
const comparisons = analysis.libraryComparisons;
if (!Array.isArray(comparisons) || comparisons.length < 3 || comparisons.some(item => !item?.category || !Array.isArray(item.candidates) || item.candidates.length < 2 || item.candidates.filter(candidate => candidate?.decision === 'selected').length !== 1 || item.candidates.some(candidate => !candidate?.sourceId || !candidate.resourceId || !candidate.version || !candidate.platformFit || !candidate.visualFit || !candidate.deliveryFit || !['selected', 'rejected'].includes(candidate.decision)) || !item.decisionRationale)) die('library comparisons must compare at least two concrete candidates and choose exactly one using platform, visual, and delivery fit');
const comparisonByKind = new Map(); for (const comparison of comparisons) { if (comparisonByKind.has(comparison.category)) die(`library comparison category is duplicated: ${comparison.category}`); comparisonByKind.set(comparison.category, comparison); }
for (const kind of comparisonKinds) { const comparison = comparisonByKind.get(kind); const selectedSources = plan.sourceSelections.filter(selection => selection.kind === kind); if (!comparison || !selectedSources.some(selection => comparison.candidates.some(candidate => candidate.decision === 'selected' && candidate.sourceId === selection.sourceId && candidate.resourceId === selection.resourceId && candidate.version === selection.version))) die(`selected ${kind} source must be the selected result of a concrete multi-library comparison`); }
const iconSelections = plan.sourceSelections.filter(selection => selection.kind === 'icon');
if (iconSelections.length) {
  const system = plan.visualSystem.iconSystem;
  if (!system?.sourceSelectionId || !system.family || !system.variant || !Array.isArray(system.sizeScale) || !system.sizeScale.length || !Array.isArray(system.colorTokens) || !system.colorTokens.length) die('icon selections require a complete iconSystem: source, family, variant, size scale, and token colors');
  const selected = plan.sourceSelections.find(selection => selection.id === system.sourceSelectionId);
  if (!selected || selected.kind !== 'icon' || selected.sourceId !== system.family) die('iconSystem must bind the selected icon-library source and family');
  for (const icon of iconSelections) if (icon.sourceId !== system.family || icon.parameters.variant !== system.variant || !system.sizeScale.includes(icon.parameters.size) || !system.colorTokens.includes(icon.parameters.colorToken)) die(`icon selection diverges from the frozen icon visual language: ${icon.id}`);
}
const chartSelections = plan.sourceSelections.filter(selection => selection.kind === 'chart');
if (chartSelections.length) {
  const system = plan.visualSystem.chartSystem;
  const composition = system?.composition;
  if (!system?.sourceSelectionId || !system.themeSourceId || !system.themeId || !Array.isArray(system.paletteTokens) || !system.paletteTokens.length || !system.typographyToken || !system.axisAndGridTreatment || !system.tooltipTreatment || !composition?.layoutSourceSelectionId || !composition?.styleSourceSelectionId || !composition?.containerPattern || !composition?.hierarchy || !Array.isArray(composition?.spacingTokens) || !composition.spacingTokens.length || !Array.isArray(composition?.responsiveReflow) || composition.responsiveReflow.length < 2 || !composition?.emptyStateTreatment) die('chart selections require a complete chartSystem: engine, theme, palette, typography, axis/grid, tooltip, and layout/style composition');
  const selected = plan.sourceSelections.find(selection => selection.id === system.sourceSelectionId);
  if (!selected || selected.kind !== 'chart') die('chartSystem must bind a selected chart engine');
  if (plan.sourceSelections.find(selection => selection.id === composition.layoutSourceSelectionId)?.kind !== 'layout' || plan.sourceSelections.find(selection => selection.id === composition.styleSourceSelectionId)?.kind !== 'style') die('chart composition must bind the confirmed layout and style source selections');
  for (const chart of chartSelections) { const theme = chart.parameters.theme; if (chart.sourceId !== selected.sourceId) die(`chart selection diverges from the frozen chart engine: ${chart.id}`); if (!theme || theme.sourceId !== system.themeSourceId || theme.id !== system.themeId || JSON.stringify(theme.paletteTokens) !== JSON.stringify(system.paletteTokens) || theme.typographyToken !== system.typographyToken || theme.axisAndGridTreatment !== system.axisAndGridTreatment || theme.tooltipTreatment !== system.tooltipTreatment || JSON.stringify(chart.parameters.composition) !== JSON.stringify(composition)) die(`chart selection must lock the frozen chart theme and layout/style composition: ${chart.id}`); }
}
const requiredBindingKinds = ['layout', 'component', 'style', 'font', 'content'];
if (!requiredBindingKinds.every(kind => selectionKinds.has(kind))) die('source selections must explicitly lock layout, component, style, font, and content choices before the effect image is generated');
for (const [visualNode, kinds] of selectionsByVisualNode) {
  const missing = requiredBindingKinds.filter(kind => !kinds.has(kind));
  if (missing.length) die(`visual node ${visualNode} lacks confirmed ${missing.join(', ')} source selections`);
}
for (const score of analysis.industryBenchmark?.scores || []) for (const id of score.sourceSelectionIds || []) if (!selectionIds.has(id)) die(`industry benchmark score refers to an unknown selected source: ${id}`);
for (const fit of analysis.userNeedFit) for (const id of fit.selectedSourceIds) if (!selectionIds.has(id)) die(`selection analysis refers to an unknown source selection: ${id}`);
for (const item of [...(narrative.selections || []), ...(narrative.changes || [])]) for (const id of item.sourceSelectionIds || []) if (!selectionIds.has(id)) die(`delivery narrative refers to an unknown source selection: ${id}`);
// Keep this compiler aligned with the persisted schema and Gate validation.
// A previous version accepted a plan that Gate 1 later rejected because it
// omitted a motion purpose and a dependency provenance source. Validate the
// complete contract before committing any user-facing visual artifacts.
for (const dependency of plan.dependencies) if (!dependency.package || !dependency.version || !dependency.source || !['installed', 'planned', 'not-required'].includes(dependency.status) || typeof dependency.installAfterGate2 !== 'boolean' || (dependency.status === 'planned' && dependency.installAfterGate2 !== true)) die(`invalid dependency plan: ${dependency.package || '<unknown>'}`);
for (const motion of plan.motion) { const selection = selectionIds.has(motion.sourceSelectionId) && plan.sourceSelections.find(item => item.id === motion.sourceSelectionId); if (!motion.id || !motion.purpose || !motion.engine || !motion.sourceId || !motion.sourceSelectionId || !motion.api || !motion.reducedMotion || !selection || selection.kind !== 'motion' || selection.sourceId !== motion.sourceId) die(`motion plan is not bound to an exact selected motion source: ${motion.id || '<unknown>'}`); }
for (const scene of plan.threeD || []) { if (!scene.id || !['three-js', 'babylon-js'].includes(scene.engine) || !['webgl', 'webgpu'].includes(scene.renderer) || !scene.dependency?.package || !scene.dependency?.version || !Array.isArray(scene.assets) || !scene.assets.length || !scene.assets.every(asset => plan.sourceSelections.find(selection => selection.id === asset.sourceSelectionId && selection.kind === 'asset')) || !scene.performanceBudget || !scene.fallback || !scene.reducedMotion) die(`3D plan is not bound to exact selected model, texture, or environment sources: ${scene.id || '<unknown>'}`); const dependency = plan.dependencies.find(item => item.package === scene.dependency.package && item.version === scene.dependency.version); if (!dependency || !['installed', 'planned'].includes(dependency.status)) die(`3D runtime is not declared as an installed or planned dependency: ${scene.id}`); }
const planFile = path.join(runDir, 'visual-execution-plan.json');
const presentationFile = path.join(runDir, 'visual-plan-presentation.md');
const presentation = renderVisualPresentation(plan, state.track, roleSummary);
// Router requires ten distinct substantive sections. Reject an incomplete
// rendering before committing output, rather than repeatedly compiling a
// successful artifact that Router can never present for confirmation.
const headings = ['目标与范围', '信息架构与布局', '视觉 Token', '组件与交互', '图标、图表与素材', '动效与可访问性', '响应式与状态', '真实来源与物化', '候选比较与取舍', '实施影响与验收'].map((title, index) => `## ${index + 1}. ${title}`);
const bodies = headings.map((heading, index) => {
  const start = presentation.indexOf(heading);
  const end = index + 1 < headings.length ? presentation.indexOf(headings[index + 1], start + heading.length) : presentation.length;
  return start >= 0 && end > start ? presentation.slice(start + heading.length, end).trim() : '';
});
if (bodies.some(body => body.replace(/[#*_`>|\-\s]/g, '').length < 40) || new Set(bodies).size !== headings.length) die('visual plan presentation has incomplete or duplicate sections; regenerate the underlying plan with concrete decisions');
let presentationScopeValidation = null;
if (state.track === 'existing') {
  try { presentationScopeValidation = assertAffectedOnlyPresentation(presentation, read(path.resolve(runDir, state.artifacts.changeScope))); }
  catch (error) { die(error.message); }
}
const candidateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-visual-plan-validation-'));
let validationFailure = '';
try {
  const candidate = path.join(candidateDir, 'visual-execution-plan.json');
  write(candidate, plan);
  const validation = spawnSync(process.execPath, [path.join(apexRoot, 'scripts', 'apex-validate.mjs'), 'validate', 'visual-execution-plan.schema.json', candidate], { encoding: 'utf8' });
  if (validation.status !== 0) validationFailure = (validation.stderr || validation.stdout || validation.error?.message || 'validator failed').trim();
} finally { fs.rmSync(candidateDir, { recursive: true, force: true }); }
if (validationFailure) die(`visual plan schema validation failed: ${validationFailure}`);
const manifestFile = path.join(runDir, 'visual-plan-presentation-manifest.json');
withBaselineApprovalLock(runDir, () => {
const current = readRunStateForUpdate(runDir); if (current.state.locks?.visualPlanApproved || current.expectedStateHash !== expectedStateHash) die('run state changed before visual plan publication');
write(planFile, plan);
fs.writeFileSync(presentationFile, presentation);
write(manifestFile, {
  schemaVersion: '3.0',
  kind: 'visual-plan-presentation',
  presentation: 'visual-plan-presentation.md',
  presentationSha256: sha256(presentationFile),
  visualExecutionPlan: 'visual-execution-plan.json',
  visualExecutionPlanSha256: sha256(planFile),
  ...(state.track === 'existing' ? { changeScope: state.artifacts.changeScope, changeScopeSha256: plan.scopeControl.changeScopeHash } : {}),
  ...(presentationScopeValidation ? { presentationScopeValidation } : {}),
  ...(roleSummary ? { roleDecisionSummary: state.artifacts.roleDecisionSummaries.visual, roleDecisionSummarySha256: sha256(path.resolve(runDir, state.artifacts.roleDecisionSummaries.visual)) } : {}),
  requiredSections: ['目标与范围', '信息架构与布局', '视觉 Token', '组件与交互', '图标、图表与素材', '动效与可访问性', '响应式与状态', '真实来源与物化', '候选比较与取舍', '实施影响与验收'],
  status: 'ready-for-user-confirmation'
});
state.artifacts.visualExecutionPlan = 'visual-execution-plan.json';
state.artifacts.visualPlanPresentation = 'visual-plan-presentation.md';
state.artifacts.visualPlanPresentationManifest = 'visual-plan-presentation-manifest.json';
state.revision = Number(state.revision || 0) + 1; state.updatedAt = new Date().toISOString(); commitRunState(runDir, state, { reason: 'visual-plan-recorded', expectedStateHash });
});
console.log(JSON.stringify({ visualExecutionPlan: planFile, visualPlanPresentation: presentationFile, visualPlanPresentationManifest: manifestFile, motions: plan.motion.length, plannedDependencies: plan.dependencies.filter(item => item.status === 'planned').length }));
