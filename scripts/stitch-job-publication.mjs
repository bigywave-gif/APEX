import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { appendLedgerEvent, archiveSupersededArtifactVersions, readRunStateForUpdate } from './run-ledger.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { ledgerBoundOutput } from './verification-policy.mjs';

const hash = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const limit = 1024 * 1024;
function local(root, reference) {
  if (typeof reference !== 'string' || !reference || path.isAbsolute(reference)) throw new Error('invalid Stitch publication path');
  const file = fs.realpathSync(path.resolve(root, reference));
  if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('Stitch publication path escapes Run');
  return file;
}
function pending(root) {
  const ledger = local(root, 'run-ledger.sqlite'), db = new DatabaseSync(ledger, { readOnly: true });
  try {
    const rows = db.prepare("SELECT event_type, payload_json FROM events WHERE event_type IN ('stitch-job-publication-prepared', 'stitch-job-publication-finished') ORDER BY id").all();
    const entries = new Map();
    for (const row of rows) { const event = JSON.parse(row.payload_json); if (row.event_type.endsWith('prepared')) entries.set(event.operationRef, event); else entries.delete(event.operationRef); }
    if (entries.size > 100) throw new Error('too many pending Stitch publications');
    return [...entries.values()];
  } finally { db.close(); }
}
function receiptFor(root, event) {
  if (!/^operations\/[a-f0-9-]{36}\.json$/.test(event.operationRef || '')) throw new Error('invalid Stitch operation reference');
  const receipt = JSON.parse(fs.readFileSync(local(root, event.operationRef), 'utf8'));
  if (receipt.action !== 'observe_stitch' || receipt.script !== 'stitch-sync.mjs' || receipt.authorizationRef !== event.operationRef.replace(/^operations\//, 'authorizations/')) throw new Error('Stitch operation does not match publication');
  return receipt;
}
function bytesAt(file) { const stat = fs.statSync(file); if (stat.size > limit) throw new Error('Stitch job exceeds publication limit'); return fs.readFileSync(file); }
function atomicWrite(file, bytes) { const temporary = `${file}.${crypto.randomUUID()}.tmp`; try { fs.writeFileSync(temporary, bytes, { flag: 'wx' }); fs.renameSync(temporary, file); } finally { if (fs.existsSync(temporary)) fs.rmSync(temporary); } }
export function stitchJobPublicationInputs(runDir) {
  try {
    const root = fs.realpathSync(runDir), entries = pending(root);
    return { status: entries.length ? 'pending' : 'none', pending: entries.map(event => {
      let current = 'unavailable', receipt = 'unavailable';
      try { current = hash(bytesAt(local(root, event.reference))); } catch {}
      try { receipt = hash(bytesAt(local(root, event.operationRef))); } catch {}
      return { operation: event.operationRef, oldHash: event.oldHash, newHash: event.newHash, current, receipt };
    }) };
  } catch { return { status: 'unverified' }; }
}
export function publishStitchJob(runDir, file, job) {
  return withBaselineApprovalLock(runDir, () => {
    const root = fs.realpathSync(runDir), actual = fs.realpathSync(file), reference = path.relative(root, actual), operationRef = process.env.APEX_ROUTER_OPERATION_RECEIPT;
    if (local(root, reference) !== actual || pending(root).length) throw new Error('Stitch publication requires a local job and no pending publication');
    const receipt = receiptFor(root, { operationRef });
    const state = readRunStateForUpdate(root).state;
    const stateHash = crypto.createHash('sha256').update(fs.readFileSync(local(root, 'state.json'))).digest('hex');
    if (state.lifecycle === 'cancelled' || stateHash !== receipt.stateHash) throw new Error('Run changed or was cancelled before Stitch publication');
    const old = bytesAt(actual), next = Buffer.from(`${JSON.stringify(job, null, 2)}\n`);
    if (next.length > limit || receipt.status !== 'running' || receipt.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF || receipt.inputFileHashes?.[reference] !== hash(old)) throw new Error('Stitch job changed since its authorized operation began');
    const event = { type: 'stitch-job-publication-prepared', operationRef, reference, oldHash: hash(old), newHash: hash(next), oldBytes: old.toString('base64') };
    appendLedgerEvent(root, event);
    atomicWrite(actual, next);
  });
}
function finish(root, event, outcome) { appendLedgerEvent(root, { type: 'stitch-job-publication-finished', operationRef: event.operationRef, outcome, reference: event.reference, oldHash: event.oldHash, newHash: event.newHash }); }
function apply(root, event, receipt) {
  const file = local(root, event.reference), current = hash(bytesAt(file));
  const old = Buffer.from(event.oldBytes || '', 'base64');
  if (old.length > limit || hash(old) !== event.oldHash || !/^sha256:[a-f0-9]{64}$/.test(event.newHash || '')) throw new Error('invalid Stitch publication evidence');
  if (receipt.status === 'succeeded' && receipt.outputFileHashes?.[event.reference] === event.newHash && current === event.newHash && ledgerBoundOutput(root, receipt, event.reference, event.newHash, true)) { finish(root, event, 'committed'); return 'committed'; }
  if (!['failed', 'interrupted'].includes(receipt.status) || receipt.timedOut || receipt.ledgerIntegrity === 'unverified') throw new Error('Stitch operation outcome is not safely recoverable');
  if (receipt.inputFileHashes?.[event.reference] !== event.oldHash || ![event.oldHash, event.newHash].includes(current)) throw new Error('Stitch job or authorized input changed; preserve evidence');
  if (current !== event.oldHash) atomicWrite(file, old);
  archiveSupersededArtifactVersions(root, event.reference, event.oldHash, 'stitch-job-publication-interrupted');
  finish(root, event, 'restored'); return 'restored';
}
export function completeStitchJobPublication(runDir, receipt) {
  if (receipt?.status !== 'succeeded' || receipt.action !== 'observe_stitch' || receipt.script !== 'stitch-sync.mjs') return;
  return withBaselineApprovalLock(runDir, () => { const root = fs.realpathSync(runDir); for (const event of pending(root)) if (event.operationRef === receipt.authorizationRef.replace(/^authorizations\//, 'operations/')) apply(root, event, receiptFor(root, event)); });
}
export function recoverStitchJobPublications(runDir) {
  return withBaselineApprovalLock(runDir, () => { const root = fs.realpathSync(runDir), restored = [], committed = [], unresolved = [];
    for (const event of pending(root)) try { const outcome = apply(root, event, receiptFor(root, event)); ({ restored, committed })[outcome].push(event.operationRef); } catch (error) { unresolved.push({ operation: event.operationRef, reason: error.message }); }
    return { restored, committed, unresolved };
  });
}
