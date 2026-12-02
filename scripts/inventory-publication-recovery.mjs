import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ledgerBoundOutput } from './verification-policy.mjs';
import { appendLedgerEvent, archiveSupersededArtifactVersions, readRunStateForUpdate } from './run-ledger.mjs';
import { DatabaseSync } from 'node:sqlite';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';

const digest = bytes => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const read = file => { if (fs.statSync(file).size > 16 * 1024 * 1024) throw new Error('inventory publication metadata exceeds the size limit'); return JSON.parse(fs.readFileSync(file, 'utf8')); };
const reference = 'project-inventory.json';
function localFile(root, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) throw new Error('invalid inventory publication reference');
  const file = fs.realpathSync(path.resolve(root, relative));
  if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) throw new Error('inventory publication reference escapes the Run');
  return file;
}
function finalizeJournalDirectory(dir, outcome) {
  const base = fs.realpathSync(path.dirname(dir)), token = path.basename(dir), actual = fs.realpathSync(dir);
  if (!/^[a-f0-9-]{36}$/.test(token) || !actual.startsWith(`${base}${path.sep}`) || !['completed', 'restored', 'abandoned'].includes(outcome)) throw new Error('invalid inventory journal finalization');
  const journal = read(path.join(actual, 'prepared.json'));
  fs.renameSync(path.join(actual, 'prepared.json'), path.join(actual, `${outcome}.json`));
  const backup = path.join(actual, 'prior.bin'), stat = fs.lstatSync(backup, { throwIfNoEntry: false });
  if (journal.oldHash && stat?.isFile() && !stat.isSymbolicLink() && stat.size <= 16 * 1024 * 1024 && digest(fs.readFileSync(backup)) === journal.oldHash) fs.rmSync(backup);
  const archive = path.join(base, 'archive'); fs.mkdirSync(archive, { recursive: true });
  const realArchive = fs.realpathSync(archive); if (!realArchive.startsWith(`${base}${path.sep}`)) throw new Error('inventory journal archive escapes its directory');
  fs.renameSync(actual, path.join(realArchive, token));
}
function priorReceipt(root, oldHash, requiredReference = null) {
  const operations = path.join(root, 'operations');
  const names = requiredReference ? [path.basename(requiredReference)] : fs.readdirSync(operations).filter(value => /^[a-f0-9-]{36}\.json$/.test(value));
  if (names.length > 10000) return null;
  for (const name of names) {
    try {
      if (!/^[a-f0-9-]{36}\.json$/.test(name) || (requiredReference && path.join('operations', name) !== requiredReference)) continue;
      const file = localFile(root, path.join('operations', name)), receipt = read(file);
      const recovery = (() => { try { const result = JSON.parse(receipt.stdout); return receipt.action === 'recover' && receipt.script === 'apex-recover.mjs' && result.status === 'inventory-forward-recovered' && result.inventoryPublicationRecovery?.forwarded?.some(item => item.sha256 === oldHash && path.resolve(item.path) === path.join(root, reference)); } catch { return false; } })();
      if (receipt.status === 'succeeded' && ((receipt.action === 'collect_existing_baseline' && receipt.script === 'project-intake.mjs') || recovery) && receipt.outputFileHashes?.[reference] === oldHash && ledgerBoundOutput(root, receipt, reference, oldHash, true)) return path.relative(root, file);
    } catch { /* An untrusted receipt provides no evidence. */ }
  }
  return null;
}
export function inventoryHasTrustedReceipt(runDir) {
  try { const root = fs.realpathSync(runDir), file = localFile(root, reference); if (fs.statSync(file).size > 16 * 1024 * 1024) return false; return Boolean(priorReceipt(root, digest(fs.readFileSync(file)))); }
  catch { return false; }
}
function markerLedgerBound(root, markerPath, marker) {
  const ledger = localFile(root, 'run-ledger.sqlite'), database = new DatabaseSync(ledger, { readOnly: true });
  try {
    const markerHash = digest(fs.readFileSync(markerPath));
    return database.prepare("SELECT payload_json FROM events WHERE event_type = 'inventory-publication-prepared' ORDER BY id DESC LIMIT 5000").all().some(row => {
      try { const event = JSON.parse(row.payload_json); return event.operationRef === marker.operationRef && event.markerSha256 === markerHash; } catch { return false; }
    });
  } finally { database.close(); }
}
function committedPublication(root, markerPath, marker, stateHash) {
  const database = new DatabaseSync(localFile(root, 'run-ledger.sqlite'), { readOnly: true });
  try {
    const markerHash = digest(fs.readFileSync(markerPath));
    return database.prepare("SELECT payload_json FROM events WHERE event_type = 'inventory-publication-committed' ORDER BY id DESC LIMIT 5000").all().some(row => {
      try { const event = JSON.parse(row.payload_json); return event.operationRef === marker.operationRef && event.markerSha256 === markerHash && event.stateHash === stateHash && event.newHash === marker.newHash; } catch { return false; }
    });
  } finally { database.close(); }
}
function committedRollback(root, markerPath, marker, stateHash, kind) {
  const database = new DatabaseSync(localFile(root, 'run-ledger.sqlite'), { readOnly: true });
  try {
    const markerHash = digest(fs.readFileSync(markerPath));
    return database.prepare("SELECT payload_json FROM events WHERE event_type = 'run-recovered' ORDER BY id DESC LIMIT 5000").all().some(row => {
      try { const event = JSON.parse(row.payload_json); return event.stateHash === stateHash && event.inventoryPublicationRecovery?.[kind]?.some(item => item.operation === marker.operationRef && item.markerSha256 === markerHash && item.oldHash === marker.oldHash); } catch { return false; }
    });
  } finally { database.close(); }
}
// Recovery retries must see actual journal/backup changes even though cache is
// excluded from the general action digest. Do not include file contents.
export function inventoryPublicationRecoveryInputs(runDir) {
  try {
    const root = fs.realpathSync(runDir), base = path.join(root, 'cache', 'inventory-publications');
    if (!fs.existsSync(base)) return { status: 'none' };
    const realBase = fs.realpathSync(base); if (!realBase.startsWith(`${root}${path.sep}`)) throw new Error('directory outside Run');
    const entries = fs.readdirSync(realBase, { withFileTypes: true }).filter(item => /^[a-f0-9-]{36}$/.test(item.name));
    if (entries.some(item => !item.isDirectory())) return { status: 'unverified', reason: 'unsafe-publication-entry' };
    const names = entries.filter(item => fs.existsSync(path.join(realBase, item.name, 'prepared.json'))).map(item => item.name).sort();
    const pending = [];
    for (const name of names) {
      const markerPath = path.join(realBase, name, 'prepared.json'); if (!fs.existsSync(markerPath)) continue;
      const safe = file => { try { const resolved = localFile(root, path.relative(root, file)), size = fs.statSync(resolved).size; return size > 16 * 1024 * 1024 ? `oversized:${size}` : digest(fs.readFileSync(resolved)); } catch { return 'unavailable'; } };
      pending.push({ operation: name, marker: safe(markerPath), backup: safe(path.join(realBase, name, 'prior.bin')), receipt: safe(path.join(root, 'operations', `${name}.json`)) });
      if (pending.length > 100) return { status: 'unverified', reason: 'pending-publication-limit' };
    }
    let target = 'missing';
    if (pending.length && fs.existsSync(path.join(root, reference))) { const file = localFile(root, reference), size = fs.statSync(file).size; target = size > 16 * 1024 * 1024 ? `oversized:${size}` : digest(fs.readFileSync(file)); }
    return { status: pending.length ? 'pending' : 'none', pending, ...(pending.length ? { target } : {}) };
  } catch { return { status: 'unverified', reason: 'publication-input-unavailable' }; }
}
// Called inside the approval lock before replacing an existing verified file.
// This journal does not authorize acceptance of a new inventory after a crash.
export function prepareInventoryPublication(runDir, expectedStateHash, nextBytes) {
  const root = fs.realpathSync(runDir), target = path.join(root, reference);
  if (nextBytes.length > 16 * 1024 * 1024) throw new Error('inventory publication exceeds the recovery size limit');
  const priorFile = fs.existsSync(target) ? localFile(root, reference) : null;
  if (priorFile && fs.statSync(priorFile).size > 16 * 1024 * 1024) throw new Error('previous inventory exceeds the recovery size limit');
  const priorBytes = priorFile ? fs.readFileSync(priorFile) : null;
  const oldHash = priorBytes ? digest(priorBytes) : null, previousReceipt = oldHash ? priorReceipt(root, oldHash) : null;
  if (oldHash && !previousReceipt) throw new Error('existing inventory lacks a ledger-bound prior receipt; reconcile it before replacement');
  const operationRef = process.env.APEX_ROUTER_OPERATION_RECEIPT, operation = read(localFile(root, operationRef));
  const authorizedStateFileHash = digest(fs.readFileSync(localFile(root, 'state.json'))).slice('sha256:'.length);
  if (operation.status !== 'running' || operation.action !== 'collect_existing_baseline' || operation.script !== 'project-intake.mjs' || operation.stateHash !== authorizedStateFileHash || operation.authorizationRef !== process.env.APEX_ROUTER_AUTHORIZATION_REF) throw new Error('inventory publication requires its original running operation');
  const token = path.basename(operation.authorizationRef, '.json'); if (!/^[a-f0-9-]{36}$/.test(token) || operationRef !== path.join('operations', `${token}.json`)) throw new Error('invalid inventory publication identity');
  const cache = path.join(root, 'cache'); fs.mkdirSync(cache, { recursive: true }); const realCache = fs.realpathSync(cache);
  if (!realCache.startsWith(`${root}${path.sep}`)) throw new Error('inventory publication cache escapes the Run');
  const base = path.join(realCache, 'inventory-publications'); fs.mkdirSync(base, { recursive: true }); const realBase = fs.realpathSync(base);
  if (!realBase.startsWith(`${realCache}${path.sep}`)) throw new Error('inventory publication directory escapes the Run');
  const dir = path.join(realBase, token); fs.mkdirSync(dir);
  const marker = { schemaVersion: '1.0', type: 'inventory-publication', target: reference, operationRef, previousReceipt, expectedStateHash, authorizedStateFileHash, oldHash, newHash: digest(nextBytes) };
  const markerPath = path.join(dir, 'prepared.json');
  fs.writeFileSync(markerPath, `${JSON.stringify(marker, null, 2)}\n`, { flag: 'wx' });
  appendLedgerEvent(root, { type: 'inventory-publication-prepared', operationRef, markerSha256: digest(fs.readFileSync(markerPath)) });
  if (priorBytes) fs.writeFileSync(path.join(dir, 'prior.bin'), priorBytes, { flag: 'wx' });
  return path.relative(root, dir);
}
export function inventoryPublicationCommitEvent(runDir, publicationDir, state) {
  if (!publicationDir) return null;
  const root = fs.realpathSync(runDir), markerPath = localFile(root, path.join(publicationDir, 'prepared.json')), marker = read(markerPath);
  if (!markerLedgerBound(root, markerPath, marker)) throw new Error('inventory publication marker is not ledger-bound');
  return { type: 'inventory-publication-committed', operationRef: marker.operationRef, markerSha256: digest(fs.readFileSync(markerPath)), newHash: marker.newHash, stateHash: digest(Buffer.from(JSON.stringify(state))) };
}
// Recover only an interrupted pre-commit replacement with exact, independently
// ledger-bound old bytes. Later commits or independently modified files stop.
export function recoverInventoryPublications(runDir) {
  return withBaselineApprovalLock(runDir, () => {
    const root = fs.realpathSync(runDir), base = path.join(root, 'cache', 'inventory-publications');
    if (!fs.existsSync(base)) return { restored: [], forwarded: [], abandoned: [], unresolved: [] };
    const realBase = fs.realpathSync(base); if (!realBase.startsWith(`${root}${path.sep}`)) throw new Error('inventory publication directory escapes the Run');
    const restored = [], forwarded = [], abandoned = [], unresolved = [];
    const candidates = fs.readdirSync(realBase, { withFileTypes: true }).filter(entry => /^[a-f0-9-]{36}$/.test(entry.name));
    if (candidates.some(entry => !entry.isDirectory())) throw new Error('unsafe inventory publication entry');
    const entries = candidates.filter(entry => fs.existsSync(path.join(realBase, entry.name, 'prepared.json')));
    if (entries.length > 100) throw new Error('too many pending inventory publications');
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue;
      const dir = fs.realpathSync(path.join(realBase, entry.name)), markerPath = path.join(dir, 'prepared.json');
      if (!dir.startsWith(`${realBase}${path.sep}`) || !fs.existsSync(markerPath)) continue;
      if (restored.length + forwarded.length + abandoned.length + unresolved.length >= 100) throw new Error('too many pending inventory publications');
      try {
        const markerFile = localFile(root, path.relative(root, markerPath)), marker = read(markerFile);
        if (marker.type !== 'inventory-publication' || marker.schemaVersion !== '1.0' || marker.target !== reference || marker.operationRef !== path.join('operations', `${entry.name}.json`)) throw new Error('invalid publication marker');
        const operation = read(localFile(root, marker.operationRef));
        if (!markerLedgerBound(root, markerFile, marker)) {
          const state = readRunStateForUpdate(root), targetPath = path.join(root, reference);
          const target = fs.existsSync(targetPath) ? localFile(root, reference) : null, targetHash = target ? digest(fs.readFileSync(target)) : null;
          const finished = ['failed', 'interrupted'].includes(operation.status) && !(operation.status === 'failed' && (operation.timedOut || operation.ledgerIntegrity === 'unverified')) && operation.action === 'collect_existing_baseline' && operation.script === 'project-intake.mjs' && operation.stateHash === marker.authorizedStateFileHash;
          const oldTrusted = marker.oldHash === null ? marker.previousReceipt === null && targetHash === null : targetHash === marker.oldHash && Boolean(priorReceipt(root, marker.oldHash, marker.previousReceipt));
          if (!finished || (state.expectedStateHash !== marker.expectedStateHash && !committedRollback(root, markerFile, marker, state.expectedStateHash, 'abandoned')) || !oldTrusted) throw new Error('inventory publication marker is not ledger-bound');
          abandoned.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(markerFile)), oldHash: marker.oldHash }); continue;
        }
        if (operation.status === 'succeeded' && operation.action === 'collect_existing_baseline' && operation.script === 'project-intake.mjs' && operation.outputFileHashes?.[reference] === marker.newHash && ledgerBoundOutput(root, operation, reference, marker.newHash, true) && digest(fs.readFileSync(localFile(root, reference))) === marker.newHash) { finalizeJournalDirectory(dir, 'completed'); continue; }
        if ((!['failed', 'interrupted'].includes(operation.status) || (operation.status === 'failed' && (operation.timedOut || operation.ledgerIntegrity === 'unverified'))) || operation.action !== 'collect_existing_baseline' || operation.script !== 'project-intake.mjs' || operation.stateHash !== marker.authorizedStateFileHash) throw new Error('publication operation is not a finished failed or interrupted scan');
        const current = readRunStateForUpdate(root);
        if (current.expectedStateHash !== marker.expectedStateHash) {
          if (committedPublication(root, markerFile, marker, current.expectedStateHash) && current.state.artifacts?.projectInventory === reference && digest(fs.readFileSync(localFile(root, reference))) === marker.newHash) {
            archiveSupersededArtifactVersions(root, reference, marker.newHash, 'inventory-publication-committed-before-interruption');
            forwarded.push({ operation: marker.operationRef, path: path.join(root, reference), sha256: marker.newHash });
            continue;
          }
          const targetPath = path.join(root, reference), targetHash = fs.existsSync(targetPath) ? digest(fs.readFileSync(localFile(root, reference))) : null;
          const priorTrusted = marker.oldHash === null ? marker.previousReceipt === null && targetHash === null : targetHash === marker.oldHash && Boolean(priorReceipt(root, marker.oldHash, marker.previousReceipt));
          if (!priorTrusted || !committedRollback(root, markerFile, marker, current.expectedStateHash, 'restored')) throw new Error('run state advanced; publication outcome needs reconciliation');
          restored.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(markerFile)), oldHash: marker.oldHash });
          continue;
        }
        const targetPath = path.join(root, reference), target = fs.existsSync(targetPath) ? localFile(root, reference) : null, currentHash = target ? digest(fs.readFileSync(target)) : null;
        if (![marker.oldHash, marker.newHash].includes(currentHash)) throw new Error('inventory was modified independently');
        let backup = null;
        if (marker.oldHash !== null) {
          if (!priorReceipt(root, marker.oldHash, marker.previousReceipt)) throw new Error('previous inventory lacks its ledger-bound receipt');
          if (currentHash !== marker.oldHash) {
            const backupFile = localFile(root, path.relative(root, path.join(dir, 'prior.bin')));
            if (fs.statSync(backupFile).size > 16 * 1024 * 1024) throw new Error('previous inventory backup exceeds the recovery size limit');
            backup = fs.readFileSync(backupFile);
            if (digest(backup) !== marker.oldHash) throw new Error('previous inventory backup changed');
          }
        } else if (marker.previousReceipt !== null) throw new Error('unexpected previous inventory receipt');
        if (currentHash !== marker.oldHash && backup) { const temp = path.join(root, `.inventory-recovery-${entry.name}.tmp`); fs.writeFileSync(temp, backup, { flag: 'wx' }); fs.renameSync(temp, target); }
        else if (currentHash !== null && marker.oldHash === null) fs.unlinkSync(target);
        restored.push({ operation: marker.operationRef, markerSha256: digest(fs.readFileSync(markerFile)), oldHash: marker.oldHash });
      } catch (error) { unresolved.push({ operation: path.join('operations', `${entry.name}.json`), reason: error.message }); }
    }
    return { restored, forwarded, abandoned, unresolved };
  });
}
export function completeInventoryPublication(runDir, receipt) {
  if (receipt?.status !== 'succeeded') return;
  if (!((receipt.action === 'recover' && receipt.script === 'apex-recover.mjs') || (receipt.action === 'collect_existing_baseline' && receipt.script === 'project-intake.mjs'))) return;
  return withBaselineApprovalLock(runDir, () => completeInventoryPublicationLocked(runDir, receipt));
}
function completeInventoryPublicationLocked(runDir, receipt) {
  if (receipt.action === 'recover' && receipt.script === 'apex-recover.mjs') {
    const root = fs.realpathSync(runDir), inputs = inventoryPublicationRecoveryInputs(root);
    if (inputs.status !== 'pending') return;
    let response; try { response = JSON.parse(receipt.stdout); } catch { return; }
    for (const item of inputs.pending) {
      const file = path.join(root, 'cache', 'inventory-publications', item.operation, 'prepared.json');
      const markerFile = localFile(root, path.relative(root, file)), marker = read(markerFile);
      const stateHash = readRunStateForUpdate(root).expectedStateHash;
      if (receipt.outputFileHashes?.[reference] === marker.newHash && markerLedgerBound(root, markerFile, marker) && committedPublication(root, markerFile, marker, stateHash) && ledgerBoundOutput(root, receipt, reference, marker.newHash, true) && digest(fs.readFileSync(localFile(root, reference))) === marker.newHash) {
        finalizeJournalDirectory(path.dirname(markerFile), 'completed'); continue;
      }
      for (const kind of ['restored', 'abandoned']) {
        const record = response.inventoryPublicationRecovery?.[kind]?.find(value => value.operation === marker.operationRef && value.markerSha256 === digest(fs.readFileSync(markerFile)) && value.oldHash === marker.oldHash);
        if (!record || !committedRollback(root, markerFile, marker, stateHash, kind) || (kind === 'restored' && !markerLedgerBound(root, markerFile, marker))) continue;
        const targetPath = path.join(root, reference), targetHash = fs.existsSync(targetPath) ? digest(fs.readFileSync(localFile(root, reference))) : null;
        if (targetHash !== marker.oldHash || (marker.oldHash && !priorReceipt(root, marker.oldHash, marker.previousReceipt))) continue;
        finalizeJournalDirectory(path.dirname(markerFile), kind); break;
      }
    }
    return;
  }
  if (receipt.action !== 'collect_existing_baseline' || receipt.script !== 'project-intake.mjs') return;
  const root = fs.realpathSync(runDir), token = path.basename(receipt.authorizationRef || '', '.json'); if (!/^[a-f0-9-]{36}$/.test(token)) return;
  const file = path.join(root, 'cache', 'inventory-publications', token, 'prepared.json');
  if (!fs.existsSync(file)) return;
  const markerFile = localFile(root, path.relative(root, file)), marker = read(markerFile);
  if (!markerLedgerBound(root, markerFile, marker)) throw new Error('inventory publication marker is not ledger-bound');
  if (marker.operationRef !== path.join('operations', `${token}.json`) || receipt.outputFileHashes?.[reference] !== marker.newHash || digest(fs.readFileSync(localFile(root, reference))) !== marker.newHash) throw new Error('completed inventory publication does not match its receipt');
  finalizeJournalDirectory(path.dirname(file), 'completed');
}
