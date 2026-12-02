import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { appendLedgerEvent, archiveSupersededArtifactVersions, readRunStateForUpdate } from './run-ledger.mjs';
import { ledgerBoundOutput } from './verification-policy.mjs';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
import { inspectPublicationBundle, preparePublicationBundle, restorePublicationBundle } from './publication-bundle.mjs';

const targets = ['code-reference.json', 'page-skeleton.json'];
const digest = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const read = file => { if (fs.statSync(file).size > 16 * 1024 * 1024) throw new Error('reference publication metadata is oversized'); return JSON.parse(fs.readFileSync(file, 'utf8')); };
function local(root, ref) { if (typeof ref !== 'string' || !ref || path.isAbsolute(ref)) throw new Error('invalid reference publication path'); const file = fs.realpathSync(path.resolve(root, ref)); if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('reference publication path escapes Run'); return file; }
function eventExists(root, type, predicate) { const db = new DatabaseSync(local(root, 'run-ledger.sqlite'), { readOnly: true }); try { return db.prepare('SELECT payload_json FROM events WHERE event_type = ? ORDER BY id DESC LIMIT 5000').all(type).some(row => { try { return predicate(JSON.parse(row.payload_json)); } catch { return false; } }); } finally { db.close(); } }
function priorReceipt(root, hashes, required = null) {
  const names = required ? [path.basename(required)] : fs.readdirSync(path.join(root, 'operations')).filter(name => /^[a-f0-9-]{36}\.json$/.test(name));
  if (names.length > 10000) return null;
  for (const name of names) try {
    const ref = path.join('operations', name); if (!/^[a-f0-9-]{36}\.json$/.test(name) || (required && ref !== required)) continue;
    const receipt = read(local(root, ref)); let validRecovery = false;
    try { const out = JSON.parse(receipt.stdout); validRecovery = receipt.action === 'recover' && receipt.script === 'apex-recover.mjs' && out.status === 'reference-forward-recovered' && out.referencePublicationRecovery?.forwarded?.some(item => targets.every(target => item.hashes?.[target] === hashes[target])); } catch {}
    if (receipt.status === 'succeeded' && ((receipt.action === 'collect_existing_baseline' && receipt.script === 'existing-code-reference.mjs') || validRecovery) && targets.every(target => receipt.outputFileHashes?.[target] === hashes[target] && ledgerBoundOutput(root, receipt, target, hashes[target], true))) return ref;
  } catch {}
  return null;
}
function baseDirectory(root, create = false) {
  const cache = path.join(root, 'cache'); if (create) fs.mkdirSync(cache, { recursive: true });
  if (!fs.existsSync(cache)) return null; const realCache = fs.realpathSync(cache); if (!realCache.startsWith(`${root}${path.sep}`)) throw new Error('reference cache escapes Run');
  const base = path.join(realCache, 'reference-publications'); if (create) fs.mkdirSync(base, { recursive: true });
  if (!fs.existsSync(base)) return null; const real = fs.realpathSync(base); if (!real.startsWith(`${realCache}${path.sep}`)) throw new Error('reference journal escapes cache'); return real;
}
function pendingEntries(base) { const candidates = fs.readdirSync(base, { withFileTypes: true }).filter(item => /^[a-f0-9-]{36}$/.test(item.name)); if (candidates.some(item => !item.isDirectory())) throw new Error('unsafe reference publication entry'); const entries = candidates.filter(item => !['completed.json', 'restored.json', 'abandoned.json'].some(name => fs.existsSync(path.join(base, item.name, name)))); if (entries.length > 100) throw new Error('too many pending reference publications'); return entries; }
function finish(dir, outcome, markerName = 'prepared.json') { const base = fs.realpathSync(path.dirname(dir)), actual = fs.realpathSync(dir), token = path.basename(dir); if (!actual.startsWith(`${base}${path.sep}`) || !/^[a-f0-9-]{36}$/.test(token) || !['completed', 'restored', 'abandoned'].includes(outcome) || !['prepared.json', 'orphan.json'].includes(markerName)) throw new Error('invalid reference journal'); fs.renameSync(path.join(actual, markerName), path.join(actual, `${outcome}.json`)); if (markerName === 'prepared.json') { try { const manifest = read(path.join(actual, 'bundle.json')); for (const [index, item] of (manifest.entries || []).entries()) for (const [name, expected] of [[`old-${index}.bin`, item.oldHash], [`new-${index}.bin`, item.newHash]]) if (expected) { const file = path.join(actual, name), stat = fs.lstatSync(file, { throwIfNoEntry: false }); if (stat?.isFile() && !stat.isSymbolicLink() && stat.size <= 16 * 1024 * 1024 && digest(fs.readFileSync(file)) === expected) fs.rmSync(file); } } catch { /* Preserve unverified cache objects. */ } } const archive = path.join(base, 'archive'); fs.mkdirSync(archive, { recursive: true }); const real = fs.realpathSync(archive); if (!real.startsWith(`${base}${path.sep}`)) throw new Error('reference journal archive escapes Run'); fs.renameSync(actual, path.join(real, token)); }
function markerBound(root, file, marker) { const sha = digest(fs.readFileSync(file)); return eventExists(root, 'reference-publication-prepared', event => event.operationRef === marker.operationRef && event.markerSha256 === sha); }
function committed(root, file, marker, stateHash) { const sha = digest(fs.readFileSync(file)); return eventExists(root, 'reference-publication-committed', event => event.operationRef === marker.operationRef && event.markerSha256 === sha && event.stateHash === stateHash && JSON.stringify(event.newHashes) === JSON.stringify(marker.newHashes)); }
function rollbackCommitted(root, file, marker, stateHash, kind = 'restored') { const sha = digest(fs.readFileSync(file)); return eventExists(root, 'run-recovered', event => event.stateHash === stateHash && event.referencePublicationRecovery?.[kind]?.some(item => item.operation === marker.operationRef && item.markerSha256 === sha)); }
export function referencePublicationState(runDir) {
  try { const root = fs.realpathSync(runDir), base = baseDirectory(root); return { status: base && pendingEntries(base).length ? 'pending' : 'none' }; }
  catch { return { status: 'unverified' }; }
}
export function referencePublicationInputs(runDir) {
  try { const root = fs.realpathSync(runDir), base = baseDirectory(root); if (!base) return { status: 'none' }; const entries = pendingEntries(base), pending = entries.map(entry => { const dir = path.join(base, entry.name), files = ['prepared.json', 'orphan.json', 'bundle.json', 'old-0.bin', 'old-1.bin', 'new-0.bin', 'new-1.bin'].map(name => { try { const file = local(root, path.relative(root, path.join(dir, name))); return fs.statSync(file).size > 16 * 1024 * 1024 ? 'oversized' : digest(fs.readFileSync(file)); } catch { return 'unavailable'; } }); const current = targets.map(name => { try { const file = local(root, name), size = fs.statSync(file).size; return size > 16 * 1024 * 1024 ? `oversized:${size}` : digest(fs.readFileSync(file)); } catch { return 'unavailable'; } }); let receipt; try { const file = local(root, path.join('operations', `${entry.name}.json`)), size = fs.statSync(file).size; receipt = size > 16 * 1024 * 1024 ? `oversized:${size}` : digest(fs.readFileSync(file)); } catch { receipt = 'unavailable'; } return { operation: entry.name, files, current, receipt }; }); return { status: pending.length ? 'pending' : 'none', pending }; } catch { return { status: 'unverified' }; }
}
export function prepareReferencePublication(runDir, expectedStateHash, referenceBytes, skeletonBytes) {
  const root = fs.realpathSync(runDir), operationRef = process.env.APEX_ROUTER_OPERATION_RECEIPT, operation = read(local(root, operationRef)), token = path.basename(operation.authorizationRef || '', '.json');
  const fileHash = crypto.createHash('sha256').update(fs.readFileSync(local(root, 'state.json'))).digest('hex');
  if (operation.status !== 'running' || operation.action !== 'collect_existing_baseline' || operation.script !== 'existing-code-reference.mjs' || operation.stateHash !== fileHash || operation.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF || operationRef !== path.join('operations', `${token}.json`) || !/^[a-f0-9-]{36}$/.test(token)) throw new Error('reference publication requires its running operation');
  const old = targets.map(target => { if (!fs.existsSync(path.join(root, target))) return null; const file = local(root, target); if (fs.statSync(file).size > 16 * 1024 * 1024) throw new Error('previous reference artifact is oversized'); return digest(fs.readFileSync(file)); });
  if (old.some(Boolean) && !old.every(Boolean)) throw new Error('previous reference bundle is incomplete');
  const hashes = Object.fromEntries(targets.map((target, index) => [target, old[index]])), previousReceipt = old[0] ? priorReceipt(root, hashes) : null;
  if (old[0] && !previousReceipt) throw new Error('previous reference bundle has no ledger-bound receipt');
  const base = baseDirectory(root, true), dir = path.join(base, token); fs.mkdirSync(dir);
  const bundle = preparePublicationBundle(root, path.relative(root, dir), [{ reference: targets[0], content: referenceBytes }, { reference: targets[1], content: skeletonBytes }]);
  const marker = { schemaVersion: '1.0', type: 'reference-publication', operationRef, expectedStateHash, authorizedStateFileHash: fileHash, previousReceipt, oldHashes: hashes, newHashes: Object.fromEntries(bundle.entries.map(item => [item.reference, item.newHash])), bundleSha256: digest(fs.readFileSync(path.join(dir, 'bundle.json'))) };
  const file = path.join(dir, 'prepared.json'), stagedMarker = path.join(dir, 'prepared.pending'); fs.writeFileSync(stagedMarker, `${JSON.stringify(marker, null, 2)}\n`, { flag: 'wx' }); fs.renameSync(stagedMarker, file); appendLedgerEvent(root, { type: 'reference-publication-prepared', operationRef, markerSha256: digest(fs.readFileSync(file)) }); return path.relative(root, dir);
}
export function referencePublicationCommitEvent(runDir, publication, state) { const root = fs.realpathSync(runDir), file = local(root, path.join(publication, 'prepared.json')), marker = read(file); if (!markerBound(root, file, marker)) throw new Error('reference publication marker is not ledger-bound'); return { type: 'reference-publication-committed', operationRef: marker.operationRef, markerSha256: digest(fs.readFileSync(file)), newHashes: marker.newHashes, stateHash: digest(Buffer.from(JSON.stringify(state))) }; }
function observeOrphan(root, dir, token) {
  const operationRef = path.join('operations', `${token}.json`), operation = read(local(root, operationRef));
  if ((!['failed', 'interrupted'].includes(operation.status) || (operation.status === 'failed' && (operation.timedOut || operation.ledgerIntegrity === 'unverified'))) || operation.action !== 'collect_existing_baseline' || operation.script !== 'existing-code-reference.mjs') throw new Error('orphan reference operation is not finished');
  const current = readRunStateForUpdate(root), rawStateHash = crypto.createHash('sha256').update(fs.readFileSync(local(root, 'state.json'))).digest('hex');
  const hashes = Object.fromEntries(targets.map(target => { if (!fs.existsSync(path.join(root, target))) return [target, null]; const file = local(root, target); if (fs.statSync(file).size > 16 * 1024 * 1024) throw new Error('orphan reference artifact is oversized'); return [target, digest(fs.readFileSync(file))]; }));
  if (Boolean(hashes[targets[0]]) !== Boolean(hashes[targets[1]])) throw new Error('orphan reference targets are incomplete');
  const orphanPath = path.join(dir, 'orphan.json'); let orphan;
  if (fs.existsSync(orphanPath)) orphan = read(local(root, path.relative(root, orphanPath)));
  else {
    if (rawStateHash !== operation.stateHash) throw new Error('run state changed before orphan inspection');
    const previousReceipt = hashes[targets[0]] ? priorReceipt(root, hashes) : null;
    if (hashes[targets[0]] && !previousReceipt) throw new Error('orphan reference targets lack a ledger-bound prior receipt');
    orphan = { schemaVersion: '1.0', type: 'reference-orphan', operationRef, expectedStateHash: current.expectedStateHash, authorizedStateFileHash: operation.stateHash, oldHashes: hashes, previousReceipt };
    fs.writeFileSync(orphanPath, `${JSON.stringify(orphan, null, 2)}\n`, { flag: 'wx' });
  }
  const file = local(root, path.relative(root, orphanPath));
  if (orphan.schemaVersion !== '1.0' || orphan.type !== 'reference-orphan' || orphan.operationRef !== operationRef || orphan.authorizedStateFileHash !== operation.stateHash || JSON.stringify(orphan.oldHashes) !== JSON.stringify(hashes) || (hashes[targets[0]] ? !priorReceipt(root, hashes, orphan.previousReceipt) : orphan.previousReceipt !== null) || (current.expectedStateHash !== orphan.expectedStateHash && !rollbackCommitted(root, file, orphan, current.expectedStateHash, 'abandoned'))) throw new Error('orphan reference evidence changed');
  return { operation: operationRef, markerSha256: digest(fs.readFileSync(file)), orphan: true };
}
export function recoverReferencePublications(runDir) {
 return withBaselineApprovalLock(runDir, () => { const root = fs.realpathSync(runDir), base = baseDirectory(root); if (!base) return { restored: [], forwarded: [], abandoned: [], unresolved: [] }; const restored = [], forwarded = [], abandoned = [], unresolved = [];
  for (const entry of pendingEntries(base)) try {
   const dir = fs.realpathSync(path.join(base, entry.name)); if (!dir.startsWith(`${base}${path.sep}`)) throw new Error('reference journal escapes Run');
   if (!fs.existsSync(path.join(dir, 'prepared.json'))) { abandoned.push(observeOrphan(root, dir, entry.name)); continue; }
   const file = local(root, path.relative(root, path.join(dir, 'prepared.json'))), marker = read(file);
   if (marker.type !== 'reference-publication' || marker.schemaVersion !== '1.0' || marker.operationRef !== path.join('operations', `${entry.name}.json`)) throw new Error('reference marker is invalid');
   const operation = read(local(root, marker.operationRef)), bundle = inspectPublicationBundle(root, path.relative(root, dir), marker.bundleSha256);
   if (JSON.stringify(bundle.entries.map(item => item.reference)) !== JSON.stringify(targets) || targets.some(target => bundle.entries.find(item => item.reference === target)?.oldHash !== marker.oldHashes?.[target] || bundle.entries.find(item => item.reference === target)?.newHash !== marker.newHashes?.[target])) throw new Error('reference bundle does not match its marker');
   if (!markerBound(root, file, marker)) {
     const current = readRunStateForUpdate(root), oldValid = marker.oldHashes[targets[0]] === null ? marker.previousReceipt === null && targets.every(target => marker.oldHashes[target] === null) : Boolean(priorReceipt(root, marker.oldHashes, marker.previousReceipt));
     if ((!['failed', 'interrupted'].includes(operation.status) || (operation.status === 'failed' && (operation.timedOut || operation.ledgerIntegrity === 'unverified'))) || operation.action !== 'collect_existing_baseline' || operation.script !== 'existing-code-reference.mjs' || operation.stateHash !== marker.authorizedStateFileHash || !oldValid || bundle.entries.some(item => item.currentHash !== item.oldHash) || (current.expectedStateHash !== marker.expectedStateHash && !rollbackCommitted(root, file, marker, current.expectedStateHash, 'abandoned'))) throw new Error('reference marker is not ledger-bound');
     abandoned.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(file)) }); continue;
   }
   if (operation.status === 'succeeded' && operation.action === 'collect_existing_baseline' && operation.script === 'existing-code-reference.mjs' && targets.every(target => operation.outputFileHashes?.[target] === marker.newHashes[target] && ledgerBoundOutput(root, operation, target, marker.newHashes[target], true) && bundle.entries.find(item => item.reference === target).currentHash === marker.newHashes[target])) { finish(dir, 'completed'); continue; }
   if ((!['failed', 'interrupted'].includes(operation.status) || (operation.status === 'failed' && (operation.timedOut || operation.ledgerIntegrity === 'unverified'))) || operation.action !== 'collect_existing_baseline' || operation.script !== 'existing-code-reference.mjs' || operation.stateHash !== marker.authorizedStateFileHash) throw new Error('reference operation is not a finished failed or interrupted capture');
   const current = readRunStateForUpdate(root), oldValid = marker.oldHashes[targets[0]] === null ? marker.previousReceipt === null && targets.every(target => marker.oldHashes[target] === null) : Boolean(priorReceipt(root, marker.oldHashes, marker.previousReceipt));
   if (current.expectedStateHash !== marker.expectedStateHash) {
     if (committed(root, file, marker, current.expectedStateHash) && current.state.artifacts?.codeReference === targets[0] && current.state.artifacts?.pageSkeleton === targets[1] && targets.every(target => bundle.entries.find(item => item.reference === target).currentHash === marker.newHashes[target])) { for (const target of targets) archiveSupersededArtifactVersions(root, target, marker.newHashes[target], 'reference-publication-committed-before-interruption'); forwarded.push({ operation: marker.operationRef, paths: targets.map(target => path.join(root, target)), hashes: marker.newHashes }); continue; }
     if (!oldValid || !rollbackCommitted(root, file, marker, current.expectedStateHash) || bundle.entries.some(item => item.currentHash !== item.oldHash)) throw new Error('run state advanced; reference outcome needs reconciliation');
   } else { if (!oldValid) throw new Error('previous reference bundle lacks its ledger-bound receipt'); restorePublicationBundle(root, path.relative(root, dir), marker.bundleSha256); }
   restored.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(file)) });
  } catch (error) { unresolved.push({ operation: path.join('operations', `${entry.name}.json`), reason: error.message }); }
  return { restored, forwarded, abandoned, unresolved };
 });
}
export function completeReferencePublication(runDir, receipt) {
 if (receipt?.status !== 'succeeded' || !((receipt.action === 'collect_existing_baseline' && receipt.script === 'existing-code-reference.mjs') || (receipt.action === 'recover' && receipt.script === 'apex-recover.mjs'))) return;
 return withBaselineApprovalLock(runDir, () => {
  const root = fs.realpathSync(runDir), base = baseDirectory(root); if (!base) return;
  let response = null; if (receipt.action === 'recover') try { response = JSON.parse(receipt.stdout); } catch { return; }
  for (const entry of pendingEntries(base)) {
   const dir = fs.realpathSync(path.join(base, entry.name)); if (!dir.startsWith(`${base}${path.sep}`)) throw new Error('reference journal escapes Run');
   if (!fs.existsSync(path.join(dir, 'prepared.json'))) {
    if (receipt.action !== 'recover' || !fs.existsSync(path.join(dir, 'orphan.json'))) continue;
    const file = local(root, path.relative(root, path.join(dir, 'orphan.json'))), marker = read(file), current = readRunStateForUpdate(root);
    const record = response?.referencePublicationRecovery?.abandoned?.find(item => item.orphan === true && item.operation === marker.operationRef && item.markerSha256 === digest(fs.readFileSync(file)));
    const hashes = Object.fromEntries(targets.map(target => { try { return [target, digest(fs.readFileSync(local(root, target)))]; } catch { return [target, null]; } }));
    if (record && rollbackCommitted(root, file, marker, current.expectedStateHash, 'abandoned') && JSON.stringify(hashes) === JSON.stringify(marker.oldHashes) && (hashes[targets[0]] === null ? marker.previousReceipt === null : priorReceipt(root, hashes, marker.previousReceipt))) finish(dir, 'abandoned', 'orphan.json');
    continue;
   }
   const file = local(root, path.relative(root, path.join(dir, 'prepared.json'))), marker = read(file);
   const bundle = inspectPublicationBundle(root, path.relative(root, dir), marker.bundleSha256), current = readRunStateForUpdate(root);
   if (receipt.action === 'collect_existing_baseline') {
    if (!markerBound(root, file, marker)) continue;
    if (marker.operationRef !== path.join('operations', `${path.basename(receipt.authorizationRef, '.json')}.json`)) continue;
    if (!targets.every(target => receipt.outputFileHashes?.[target] === marker.newHashes[target] && bundle.entries.find(item => item.reference === target)?.currentHash === marker.newHashes[target])) throw new Error('completed reference publication differs from its receipt');
    finish(dir, 'completed'); continue;
   }
   if (response?.referencePublicationRecovery?.forwarded?.some(item => item.operation === marker.operationRef) && markerBound(root, file, marker) && committed(root, file, marker, current.expectedStateHash) && targets.every(target => receipt.outputFileHashes?.[target] === marker.newHashes[target] && ledgerBoundOutput(root, receipt, target, marker.newHashes[target], true) && bundle.entries.find(item => item.reference === target)?.currentHash === marker.newHashes[target])) { finish(dir, 'completed'); continue; }
   for (const kind of ['restored', 'abandoned']) if (response?.referencePublicationRecovery?.[kind]?.some(item => item.operation === marker.operationRef && item.markerSha256 === digest(fs.readFileSync(file))) && (kind === 'abandoned' || markerBound(root, file, marker)) && rollbackCommitted(root, file, marker, current.expectedStateHash, kind) && bundle.entries.every(item => item.currentHash === item.oldHash) && (marker.oldHashes[targets[0]] === null || priorReceipt(root, marker.oldHashes, marker.previousReceipt))) { finish(dir, 'restored'); break; }
  }
 });
}
