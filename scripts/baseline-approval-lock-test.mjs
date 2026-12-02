import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withBaselineApprovalLock } from './baseline-approval-lock.mjs';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-baseline-lock-'));
const moduleUrl = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'baseline-approval-lock.mjs')).href;
const startHolder = ms => spawn(process.execPath, ['--input-type=module', '-e', `import {withBaselineApprovalLock} from ${JSON.stringify(moduleUrl)}; withBaselineApprovalLock(process.argv[1],()=>{console.log('locked');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,${ms})});`, root], { stdio: ['ignore','pipe','pipe'] });
const ready = child => new Promise((resolve,reject) => { child.stdout.once('data',resolve); child.once('error',reject); child.once('exit',code=>reject(new Error(`holder exited: ${code}`))); });
let holder;
try {
  holder=startHolder(1200);await ready(holder);const started=Date.now();assert.equal(withBaselineApprovalLock(root,()=>42),42);assert.ok(Date.now()-started>=600,'another process must wait for the critical section');
  holder=startHolder(30000);await ready(holder);const exited=new Promise(resolve=>holder.once('exit',resolve));holder.kill('SIGKILL');await exited;assert.equal(withBaselineApprovalLock(root,()=>true),true,'a crashed owner must release the lock');
  const unsafe=path.join(root,'unsafe');fs.mkdirSync(unsafe);fs.symlinkSync('/tmp',path.join(unsafe,'baseline-approval-lock.sqlite'));assert.throws(()=>withBaselineApprovalLock(unsafe,()=>{}),/symlink/);
  console.log(JSON.stringify({status:'passed',coverage:'cross-process serialization, crash release and symlink rejection'}));
} finally { if(holder)holder.kill('SIGKILL');fs.rmSync(root,{recursive:true,force:true}); }
