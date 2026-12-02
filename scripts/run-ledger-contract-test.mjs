#!/usr/bin/env node
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beginRevisionTransaction, claimAgentJob, commitRunState, enqueueAgentJob, initializeLedger, readRunState, reconcileRun, recordArtifact, registerAgent, runLedgerPaths, settleAgentJob } from './run-ledger.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-ledger-'));
try {
  const initial = { runId: 'ledger-test', revision: 1, artifacts: {} };
  commitRunState(root, initial, { reason: 'test-initial', event: { type: 'run-created' }, checkpoint: 'initial' });
  const next = { ...initial, revision: 2, phase: 'G-02' };
  commitRunState(root, next, { reason: 'test-transition', event: { type: 'gate-transition' } });
  const casRoot = path.join(root, 'cas');
  const expected = commitRunState(casRoot, next, { reason: 'cas-initial' }).stateHash;
  const newer = { ...next, revision: 3, phase: 'G-03 concurrent' };
  commitRunState(casRoot, newer, { reason: 'concurrent-writer', expectedStateHash: expected });
  assert.throws(() => commitRunState(casRoot, { ...next, revision: 3, phase: 'stale' }, { expectedStateHash: expected }), /run state changed before atomic commit/);
  assert.deepEqual(readRunState(casRoot), newer, 'stale state must not overwrite the newer durable state');
  assert.throws(() => commitRunState(casRoot, next, { reason: 'historical-snapshot-replay', event: { type: 'must-not-record' }, checkpoint: 'must-not-record' }), /historical state snapshot/, 'reusing an old snapshot must not silently report a successful commit');
  assert.throws(() => initializeLedger(casRoot, next, 'historical-snapshot-import'), /historical state snapshot/, 'ledger initialization must also reject a stale historical state');
  const failedCommitDb = new DatabaseSync(path.join(casRoot, 'run-ledger.sqlite'), { readOnly: true });
  assert.equal(failedCommitDb.prepare("SELECT COUNT(*) AS count FROM events WHERE event_type = 'must-not-record'").get().count, 0);
  assert.equal(failedCommitDb.prepare("SELECT COUNT(*) AS count FROM checkpoints WHERE label = 'must-not-record'").get().count, 0); failedCommitDb.close();
  assert.deepEqual(readRunState(casRoot), newer, 'a rejected historical snapshot must preserve the latest durable state');
  assert.equal(commitRunState(casRoot, newer, { reason: 'idempotent-current-state' }).stateHash, `sha256:${crypto.createHash('sha256').update(JSON.stringify(newer)).digest('hex')}`);
  // Simulate a crash after committing newer state but before its projection.
  // An old projection with a fresh mtime must not be imported as a legacy edit.
  fs.writeFileSync(path.join(casRoot, 'state.json'), JSON.stringify(next));
  assert.deepEqual(readRunState(casRoot), newer, 'previously committed projection must recover the latest durable state');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(casRoot, 'state.json'), 'utf8')), newer, 'recovery must repair the projection');

  const fenceRoot = path.join(root, 'revision-fence');
  commitRunState(fenceRoot, initial, { reason: 'fence-initial' });
  registerAgent(fenceRoot, { agentId: 'engineer', vocation: 'engineering', stage: 'baseline' });
  const firstJob = enqueueAgentJob(fenceRoot, { agentId: 'engineer', stage: 'baseline', inputHash: 'one' });
  const nextJob = enqueueAgentJob(fenceRoot, { agentId: 'engineer', stage: 'baseline', inputHash: 'two' });
  const lease = claimAgentJob(fenceRoot, firstJob.jobId);
  const revision = { transactionId: 'fence-revision', stateRevision: 1, fenceAgentClaims: true };
  assert.throws(() => beginRevisionTransaction(fenceRoot, revision), /wait for active agent jobs/);
  settleAgentJob(fenceRoot, firstJob.jobId, { leaseToken: lease.leaseToken, status: 'succeeded' });
  beginRevisionTransaction(fenceRoot, revision);
  assert.throws(() => claimAgentJob(fenceRoot, nextJob.jobId), /dispatch is fenced/);

  const strictRoot = path.join(root, 'strict'); fs.mkdirSync(strictRoot);
  fs.writeFileSync(path.join(strictRoot, 'state.json'), JSON.stringify(initial)); initializeLedger(strictRoot, initial, 'run-initialized');
  const changedArtifact = { ...initial, artifacts: { visualReference: 'untrusted.json' } };
  fs.writeFileSync(path.join(strictRoot, 'state.json'), JSON.stringify(changedArtifact));
  assert.throws(() => readRunState(strictRoot), /uncommitted state projection differs/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(strictRoot, 'state.json'), 'utf8')), changedArtifact, 'new Run must preserve an uncommitted projection for investigation');

  fs.writeFileSync(path.join(root, 'state.json'), '{broken');
  assert.deepEqual(readRunState(root), next, 'ledger must recover a broken compatibility projection');
  // Older guarded scripts occasionally replaced state.json without advancing
  // revision.  The compatibility layer must import the newer projection
  // rather than resurrect an earlier Gate state from the ledger.
  const legacyProjection = { ...next, artifacts: { legacyOutput: 'legacy-output.json' } };
  fs.writeFileSync(path.join(root, 'state.json'), `${JSON.stringify(legacyProjection, null, 2)}\n`);
  assert.deepEqual(readRunState(root), legacyProjection, 'a newer legacy projection must be imported without revision-based rollback');
  const untrusted = { ...legacyProjection, revision: 3, gates: { gate1: { status: 'passed' } } };
  fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify(untrusted));
  assert.throws(() => readRunState(root), /uncommitted state projection changes protected authority fields: gates/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'state.json'), 'utf8')), untrusted, 'untrusted projection must be preserved for investigation');
  fs.writeFileSync(path.join(root, 'state.json'), JSON.stringify(legacyProjection));
  assert.equal(reconcileRun(root).status, 'consistent');
  fs.writeFileSync(path.join(root, 'artifact.txt'), 'immutable evidence');
  const artifactHash = 'sha256:762eae78c6f230f3e1ebea889e8e57ef06b80a5cf3a062e19a6dd569dbe772f9';
  recordArtifact(root, { artifactId: 'source', reference: 'artifact.txt', sha256: artifactHash });
  recordArtifact(root, { artifactId: 'derived', reference: 'artifact.txt', sha256: artifactHash, parentArtifactIds: ['source'] });
  assert.equal(reconcileRun(root).artifactLineage.edges, 1, 'artifact dependency must be durable');
  assert.equal(reconcileRun(root).status, 'consistent', 'registered evidence must verify before mutation');
  fs.writeFileSync(path.join(root, 'artifact.txt'), 'mutated evidence');
  assert.equal(reconcileRun(root).status, 'repair-required', 'hash drift must block a run');
  assert.ok(fs.existsSync(runLedgerPaths(root).ledger), 'ledger database must exist');
  console.log(JSON.stringify({ status: 'passed', checks: 9 }));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
