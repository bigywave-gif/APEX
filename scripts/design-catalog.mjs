import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { apexRoot } from './apex-paths.mjs';
import { controlledOutput } from './verification-policy.mjs';

const root = path.join(apexRoot, 'skills', 'ui-ux-pro-max-catalog');
const manifestHash = 'sha256:118f471ef2eea1e06a725def366f169cf9cd40b940f0f61bfb0e6dc15e9b1bfa';
const commit = '8dcc92c1970fa40d204dcdcce42bda9862371501';
const domains = new Set(['style', 'product', 'landing', 'color', 'typography', 'chart', 'ux']);
const hash = value => `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;

export function assertDesignCatalogBindings(runDir, job) {
  const base = fs.realpathSync(runDir), bindings = job.payload?.inputBindings;
  if (!Array.isArray(bindings) || !bindings.length) throw new Error('design catalog job has no bound inputs');
  const selectionRef = 'advisories/visual/selection.json', selectionFile = fs.realpathSync(path.join(base, selectionRef));
  if (!selectionFile.startsWith(`${base}${path.sep}`) || !controlledOutput(base, selectionRef, ['role-advisory.mjs'], [], ['plan_visual'])) throw new Error('design catalog designer selection is uncontrolled');
  const selection = JSON.parse(fs.readFileSync(selectionFile, 'utf8'));
  const registryHash = hash(fs.readFileSync(path.join(apexRoot, 'registry', 'agency-role-registry.json')));
  if (!selection.selectedRoles?.includes('ui-designer') || selection.agentJobs?.['ui-designer'] !== job.jobId || job.payload?.roleId !== 'ui-designer' || selection.registry?.sha256 !== registryHash || job.payload?.registrySha256 !== registryHash || JSON.stringify(selection.inputBindings) !== JSON.stringify(bindings) || JSON.stringify(selection.tasteSkill) !== JSON.stringify(job.payload?.tasteSkill) || JSON.stringify(selection.existingContext || null) !== JSON.stringify(job.payload?.existingContext || null)) throw new Error('design catalog designer selection changed');
  for (const item of bindings) {
    if (typeof item?.path !== 'string' || path.isAbsolute(item.path) || !/^sha256:[a-f0-9]{64}$/.test(item.sha256 || '')) throw new Error('design catalog job input is invalid');
    const file = fs.realpathSync(path.resolve(base, item.path));
    if (!file.startsWith(`${base}${path.sep}`) || !fs.statSync(file).isFile() || hash(fs.readFileSync(file)) !== item.sha256) throw new Error('design catalog job input changed');
  }
}

export function verifyDesignCatalog() {
  const base = fs.realpathSync(root), core = fs.realpathSync(apexRoot), rootStat = fs.lstatSync(root), manifestFile = path.join(base, 'manifest.json');
  if (!base.startsWith(`${core}${path.sep}`) || !rootStat.isDirectory() || rootStat.isSymbolicLink() || fs.lstatSync(manifestFile).isSymbolicLink()) throw new Error('design catalog path is unsafe');
  const bytes = fs.readFileSync(manifestFile);
  if (hash(bytes) !== manifestHash) throw new Error('design catalog manifest changed');
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.commit !== commit || manifest.license !== 'MIT' || !manifest.files || typeof manifest.files !== 'object') throw new Error('design catalog manifest is invalid');
  const found = [];
  const visit = dir => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, entry.name), relative = path.relative(base, file).split(path.sep).join('/'); if (entry.isSymbolicLink()) throw new Error('design catalog contains a symlink'); if (entry.isDirectory()) visit(file); else if (entry.isFile() && !['manifest.json', 'SKILL.md'].includes(relative)) found.push(relative); else if (!entry.isFile()) throw new Error('design catalog contains a non-file entry'); } };
  visit(base);
  if (JSON.stringify(found.sort()) !== JSON.stringify(Object.keys(manifest.files).sort())) throw new Error('design catalog files changed');
  for (const ref of found) if (hash(fs.readFileSync(path.join(base, ref))).slice(7) !== manifest.files[ref]) throw new Error(`design catalog file changed: ${ref}`);
  return { root: base, commit, manifestSha256: manifestHash };
}

// The catalog is a bounded source of candidates; it does not select a design.
export function searchDesignCatalog(domain, query) {
  if (!domains.has(domain) || typeof query !== 'string' || !query.trim() || query.length > 256 || /[\u0000-\u001f]/.test(query)) throw new Error('design catalog query or domain is invalid');
  const source = verifyDesignCatalog();
  const interpreters = process.platform === 'win32' ? [['py', '-3'], ['python3'], ['python']] : [['python3'], ['python']];
  let result;
  for (const [binary, ...prefix] of interpreters) {
    result = spawnSync(binary, [...prefix, '-I', '-B', path.join(source.root, 'scripts', 'search.py'), '--domain', domain, '--max-results', '3', '--json', '--', query], { cwd: source.root, encoding: 'utf8', timeout: 10000, maxBuffer: 256 * 1024 });
    if (result.error?.code !== 'ENOENT') break;
  }
  if (result.status !== 0) throw new Error(`design catalog search failed: ${(result.stderr || result.error?.message || 'unknown failure').slice(0, 500)}`);
  const data = JSON.parse(result.stdout);
  if (data.domain !== domain || data.query !== query || !Array.isArray(data.results) || data.results.length > 3 || typeof data.file !== 'string' || !/^[a-z0-9-]+\.csv$/.test(data.file)) throw new Error('design catalog returned invalid results');
  if (Buffer.byteLength(result.stdout) > 16 * 1024) throw new Error('design catalog results exceed the 16 KiB limit; refine the query');
  verifyDesignCatalog();
  return { schemaVersion: '1.0', source: { repository: 'https://github.com/nextlevelbuilder/ui-ux-pro-max-skill', ...source, root: undefined, license: 'MIT', dataset: `data/${data.file}` }, domain, query, results: data.results, note: 'Candidate metadata only; the designer must judge relevance and verify actual implementation sources and licenses.' };
}

export function loadDesignCatalogResult(runDir, job, leaseToken, expectedSha256) {
  if (!/^sha256:[a-f0-9]{64}$/.test(expectedSha256 || '') || job?.stage !== 'visual' || job.agentId !== 'ui-designer' || job.status !== 'running') throw new Error('design catalog result requires the current designer job');
  const base = fs.realpathSync(runDir), reference = `evidence/design-catalog/${expectedSha256.slice(7)}.json`, file = fs.realpathSync(path.join(base, reference));
  assertDesignCatalogBindings(base, job);
  if (!file.startsWith(`${base}${path.sep}`) || !fs.statSync(file).isFile() || fs.statSync(file).size > 20 * 1024) throw new Error('design catalog result is unsafe or too large');
  const content = fs.readFileSync(file, 'utf8');
  if (hash(content) !== expectedSha256) throw new Error('design catalog result is stale or uncontrolled');
  const data = JSON.parse(content);
  if (data.jobId !== job.jobId || data.attempt !== job.attempt || data.leaseTokenHash !== hash(leaseToken) || data.contextHash !== hash(JSON.stringify(job.payload?.inputBindings)) || data.catalog?.source?.manifestSha256 !== manifestHash || !controlledOutput(base, reference, ['design-catalog-query.mjs'], [], ['plan_visual'])) throw new Error('design catalog result is stale or uncontrolled');
  verifyDesignCatalog();
  return { name: 'ui-ux-pro-max-catalog', path: file, sha256: expectedSha256, content };
}
