import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Only the short publication/approval critical sections hold this lock.
// SQLite releases it if a process exits, including after a crash.
export function withBaselineApprovalLock(runDir, callback) {
  const root = fs.realpathSync(runDir), file = path.join(root, 'baseline-approval-lock.sqlite');
  if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('baseline approval lock must not be a symlink');
  const database = new DatabaseSync(file);
  let acquired = false;
  try {
    database.exec('PRAGMA busy_timeout = 30000; BEGIN IMMEDIATE');
    acquired = true;
    return callback();
  } finally {
    if (acquired) database.exec('ROLLBACK');
    database.close();
  }
}
