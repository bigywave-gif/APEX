#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { apexRoot, canonicalApexRoot } from './apex-paths.mjs';
import { requireRouterAction } from './apex-runtime-guard.mjs';
import { agentRuntimeStatus, readRunState, renewAgentJobLease } from './run-ledger.mjs';
import { requiredTasteLoadCurrent } from './required-visual-skill.mjs';
import { existingRoleContext } from './existing-role-context.mjs';
import { assertDesignCatalogBindings, searchDesignCatalog } from './design-catalog.mjs';

const [command, runArg, jobId, leaseToken, domain, query, originalIntent, ...extra] = process.argv.slice(2);
const hash = value => `sha256:${crypto.createHash('sha256').update(value).digest('hex')}`;
try {
  if (command !== 'query' || !runArg || !jobId || !leaseToken || !domain || !query || extra.length || (originalIntent !== undefined && (!originalIntent.trim() || originalIntent.length > 256 || /[\u0000-\u001f]/.test(originalIntent)))) throw new Error('usage: query <run-dir> <job-id> <lease-token> <domain> <query> [original-intent]');
  if (fs.realpathSync(apexRoot) !== fs.realpathSync(canonicalApexRoot)) throw new Error('not the canonical Core');
  const requestedRun = path.resolve(runArg); requireRouterAction(requestedRun, 'plan_visual');
  const runDir = fs.realpathSync(requestedRun);
  const job = agentRuntimeStatus(runDir, jobId).jobs[0];
  if (!job || job.stage !== 'visual' || job.agentId !== 'ui-designer' || job.status !== 'running') throw new Error('design catalog requires the current designer job');
  renewAgentJobLease(runDir, jobId, leaseToken);
  assertDesignCatalogBindings(runDir, job);
  if (!job.payload?.tasteSkill || !requiredTasteLoadCurrent(runDir, jobId, job.attempt, leaseToken, job.payload.tasteSkill)) throw new Error('design catalog requires the current controlled taste-skill load');
  if (job.payload?.existingContext && JSON.stringify(existingRoleContext(runDir, readRunState(runDir))) !== JSON.stringify(job.payload.existingContext)) throw new Error('design catalog Existing context changed');
  let catalog;
  try { catalog = searchDesignCatalog(domain, query); }
  catch (error) {
    await new Promise(resolve => process.stdout.write(`${JSON.stringify({ status: 'unavailable', domain, reason: String(error.message || error).slice(0, 500), note: 'Use another applicable source or repair this optional catalog; no catalog results were loaded.' })}\n`, resolve));
    process.exit(0);
  }
  if (!catalog.results.length) {
    await new Promise(resolve => process.stdout.write(`${JSON.stringify({ status: 'no-results', domain, count: 0, note: 'No candidates found. The catalog is indexed primarily in English; derive concise English keywords from the product intent or use another source. Do not claim that a catalog candidate was applied.' })}\n`, resolve));
    process.exit(0);
  }
  if (originalIntent !== undefined) catalog.originalIntent = originalIntent;
  renewAgentJobLease(runDir, jobId, leaseToken);
  assertDesignCatalogBindings(runDir, job);
  const data = { schemaVersion: '1.0', jobId, attempt: job.attempt, leaseTokenHash: hash(leaseToken), contextHash: hash(JSON.stringify(job.payload?.inputBindings)), requestId: crypto.randomUUID(), catalog };
  const content = `${JSON.stringify(data, null, 2)}\n`, sha256 = hash(content);
  if (Buffer.byteLength(content) > 20 * 1024) throw new Error('design catalog result exceeds the 20 KiB limit');
  let directory = runDir;
  for (const part of ['evidence', 'design-catalog']) {
    directory = path.join(directory, part); const stat = fs.lstatSync(directory, { throwIfNoEntry: false });
    if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) throw new Error('design catalog output directory is unsafe');
    if (!stat) fs.mkdirSync(directory);
    if (!fs.realpathSync(directory).startsWith(`${runDir}${path.sep}`)) throw new Error('design catalog output escapes the Run');
  }
  const reference = `evidence/design-catalog/${sha256.slice(7)}.json`, output = path.join(runDir, reference);
  fs.writeFileSync(output, content, { flag: 'wx' });
  console.log(JSON.stringify({ status: 'ready-to-load', reference, output, sha256, count: catalog.results.length, domain, sourceCommit: catalog.source.commit, note: 'Load the bound result through agent-runtime skill before sending it to the designer.' }));
} catch (error) { console.error(`Design catalog query failed: ${error.message}`); process.exitCode = 1; }
