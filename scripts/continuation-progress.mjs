import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const stages = { analyze_requirement: ['gate1'], collect_existing_baseline: ['prebaseline', 'prebaseline-independent', 'baseline', 'runtime-drift-review'], plan_visual: ['visual'], compile_visual_bundle: ['implementation'], verify: ['verify'] };

// Count durable state, job transitions and verified outputs, not status polls.
export function continuationProgress(runDir, action) {
  const state = fs.readFileSync(path.join(runDir, 'state.json'));
  const ledger = path.join(runDir, 'run-ledger.sqlite');
  let jobs = [], artifacts = [];
  if (fs.existsSync(ledger)) {
    const db = new DatabaseSync(ledger, { readOnly: true });
    try {
      jobs = db.prepare('SELECT job_id, stage, status, attempt, input_hash, result_json FROM agent_jobs ORDER BY job_id').all().filter(row => (stages[action] || []).includes(row.stage));
      const output = db.prepare("SELECT reference, sha256, metadata_json FROM artifacts WHERE status = 'verified' ORDER BY reference, sha256").all();
      artifacts = [...new Set(output.filter(row => { try { return JSON.parse(row.metadata_json).action === action; } catch { return false; } }).map(row => JSON.stringify([row.reference, row.sha256])))].sort();
    } finally { db.close(); }
  }
  return crypto.createHash('sha256').update(state).update('\0').update(JSON.stringify({ jobs, artifacts })).digest('hex');
}
