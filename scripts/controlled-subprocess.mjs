import { spawn } from 'node:child_process';
import { runCancellationRequested } from './run-ledger.mjs';

// Local child processes are isolated so cancellation can stop their process
// group without signalling unrelated sessions. Remote effects remain unknown.
export function runControlledSubprocess(command, args, { env, runDir, timeoutMs, maxBuffer = 1024 * 1024, pollMs = 500, monitorFailureGraceMs = 5000, onSpawn = null, startGate = false }) {
  return new Promise(resolve => {
    try {
      if (runCancellationRequested(runDir, { busyTimeoutMs: 5000, requireLedger: true })) return resolve({ status: null, signal: null, error: null, stdout: '', stderr: '', cancelled: true });
    } catch (cause) {
      return resolve({ status: null, signal: null, error: Object.assign(new Error(`cancellation monitor unavailable: ${cause.message}`), { code: 'APEX_MONITOR_UNAVAILABLE' }), stdout: '', stderr: '', cancelled: false });
    }
    if (startGate && (command !== process.execPath || !args[0] || args[0].startsWith('-') || typeof onSpawn !== 'function')) return resolve({ status: null, signal: null, error: Object.assign(new Error('startup gate requires a Node script and identity recorder'), { code: 'APEX_START_GATE_INVALID' }), stdout: '', stderr: '', cancelled: false });
    const detached = process.platform !== 'win32';
    const guarded = startGate && detached;
    // A separate process in the worker's group sees owner death even while the
    // worker is blocked in synchronous code. Its live group prevents PID reuse.
    const watchdog = `case "$1" in ''|*[!0-9]*) exit 1;; esac\nprintf R >&3 || exit 1\nif IFS= read -r message <&3 && [ "$message" = D ]; then exit 0; fi\nkill -KILL -- "-$1" 2>/dev/null\nexit 1`;
    const bootstrap = `import {pathToFileURL} from 'node:url';import {spawn} from 'node:child_process';import fs from 'node:fs';const aborted=()=>{if(process.platform!=='win32')try{process.kill(-process.pid,'SIGKILL')}catch{};process.exit(1)};process.once('disconnect',aborted);if(${guarded}){const w=spawn('/bin/sh',['-c',${JSON.stringify(watchdog)},'apex-watchdog',String(process.pid)],{stdio:['ignore','ignore','ignore',4]});w.on('error',()=>process.exit(1));w.unref();fs.closeSync(4)}process.once('message',async value=>{if(value!=='start')return;process.channel?.unref();process.execArgv=[];try{const {runCancellationRequested}=await import(${JSON.stringify(new URL('./run-ledger.mjs', import.meta.url).href)});if(runCancellationRequested(${JSON.stringify(runDir)},{busyTimeoutMs:5000,requireLedger:true}))return;await import(pathToFileURL(process.argv[1]).href)}catch(error){console.error(error);process.exitCode=1}});`;
    const child = spawn(command, startGate ? ['--input-type=module', '-e', bootstrap, ...args] : args, { env, detached, stdio: startGate ? ['ignore', 'pipe', 'pipe', 'ipc', ...(guarded ? ['pipe'] : [])] : ['ignore', 'pipe', 'pipe'] });
    let stdout = Buffer.alloc(0), stderr = Buffer.alloc(0), error = null, cancelled = false, escalation = null, settled = false, monitorFailedAt = null;
    const signal = name => {
      if (!child.pid || settled) return;
      if (!detached && (child.exitCode !== null || child.signalCode !== null)) return;
      try { if (detached) process.kill(-child.pid, name); else child.kill(name); } catch (failure) { if (failure.code !== 'ESRCH') error ||= failure; }
    };
    const stop = () => { signal('SIGTERM'); if (!escalation) escalation = setTimeout(() => signal('SIGKILL'), 2000); };
    let guardTimer = null, guardReady = false;
    const start = () => {
      try {
        if (runCancellationRequested(runDir, { busyTimeoutMs: 5000, requireLedger: true })) { cancelled = true; stop(); }
        else child.send('start', failure => { if (failure) { error ||= failure; stop(); } });
      } catch (cause) { error = Object.assign(new Error(`cancellation monitor unavailable before startup: ${cause.message}`), { code: 'APEX_MONITOR_UNAVAILABLE' }); stop(); }
    };
    if (guarded) {
      const channel = child.stdio[4];
      channel.on('data', data => { if (!guardReady && data.toString() === 'R') { guardReady = true; clearTimeout(guardTimer); if (!error && !cancelled) start(); } });
      channel.on('error', failure => { if (!settled && !cancelled && child.exitCode === null && child.signalCode === null) { error ||= Object.assign(failure, { code: 'APEX_WATCHDOG_UNAVAILABLE' }); signal('SIGKILL'); } });
      channel.on('end', () => { if (!settled && !cancelled && child.exitCode === null && child.signalCode === null) { error ||= Object.assign(new Error('subprocess watchdog disconnected'), { code: 'APEX_WATCHDOG_UNAVAILABLE' }); signal('SIGKILL'); } });
      child.on('exit', (status, signalCode) => { if (!channel.destroyed) channel.end(status === 0 && !signalCode && !error && !cancelled ? 'D\n' : 'K\n'); });
      guardTimer = setTimeout(() => { if (!guardReady) { error ||= Object.assign(new Error('subprocess watchdog did not become ready'), { code: 'APEX_WATCHDOG_UNAVAILABLE' }); stop(); } }, 5000);
    }
    if (child.pid && onSpawn) {
      try { onSpawn({ pid: child.pid, processGroup: detached ? child.pid : null, platform: process.platform }); }
      catch (cause) { error = Object.assign(new Error(`failed to persist subprocess identity: ${cause.message}`), { code: 'APEX_SUBPROCESS_IDENTITY_UNAVAILABLE' }); stop(); }
      if (startGate && !guarded && !error) start();
    }
    const append = (current, chunk) => {
      if (current.length + chunk.length > maxBuffer) { error ||= Object.assign(new Error('controlled subprocess output exceeded maxBuffer'), { code: 'ENOBUFS' }); stop(); return current; }
      return Buffer.concat([current, chunk]);
    };
    child.stdout.on('data', data => { stdout = append(stdout, data); });
    child.stderr.on('data', data => { stderr = append(stderr, data); });
    child.on('error', failure => { error ||= failure; });
    const timeout = setTimeout(() => { error ||= Object.assign(new Error('controlled subprocess timed out'), { code: 'ETIMEDOUT' }); stop(); }, timeoutMs);
    const polling = setInterval(() => {
      try { if (runCancellationRequested(runDir, { busyTimeoutMs: 100, requireLedger: true })) { cancelled = true; stop(); } monitorFailedAt = null; }
      catch (cause) {
        monitorFailedAt ??= Date.now();
        if (Date.now() - monitorFailedAt >= monitorFailureGraceMs) { error ||= Object.assign(new Error(`cancellation monitor unavailable: ${cause.message}`), { code: 'APEX_MONITOR_UNAVAILABLE' }); stop(); }
      }
    }, pollMs);
    child.on('close', (status, signalCode) => {
      if (settled) return; settled = true;
      clearTimeout(timeout); clearTimeout(guardTimer); clearInterval(polling); if (escalation) clearTimeout(escalation);
      if (!error && !cancelled) {
        try { cancelled = runCancellationRequested(runDir, { busyTimeoutMs: 5000, requireLedger: true }); }
        catch (cause) { error = Object.assign(new Error(`cancellation monitor unavailable at completion: ${cause.message}`), { code: 'APEX_MONITOR_UNAVAILABLE' }); }
      }
      resolve({ status, signal: signalCode, error, stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'), cancelled });
    });
  });
}
