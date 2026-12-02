import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const actions = { gate1: 'analyze_requirement', visual: 'plan_visual', implementation: 'compile_visual_bundle' };
function gone(pid) {
  try { process.kill(pid, 0); return false; } catch (error) { return error.code === 'ESRCH'; }
}
// The read-only load has no external writes, but delivery to the host may be
// unknown. Only a verified dead local gateway and process group can be retried;
// the retry is separately reserved and must never claim the old load succeeded.
export function recoveredOptionalSkillReceipt(runDir, reference, expected = null) {
  try {
    if (process.platform === 'win32' || typeof reference !== 'string' || !/^operations\/[a-zA-Z0-9-]+\.json$/.test(reference)) return null;
    const root = fs.realpathSync(runDir), operations = fs.realpathSync(path.join(root, 'operations')), file = fs.realpathSync(path.resolve(root, reference));
    if (!file.startsWith(`${operations}${path.sep}`) || !fs.statSync(file).isFile()) return null;
    const receipt = JSON.parse(fs.readFileSync(file, 'utf8')), context = receipt.optionalSkillContext, local = receipt.localProcess, owner = receipt.owner;
    if (receipt.status !== 'interrupted' || receipt.recovery?.kind !== 'local-gateway-exited' || receipt.script !== 'agent-runtime.mjs' || !context || actions[context.stage] !== receipt.action || typeof context.jobId !== 'string' || !context.jobId || !Number.isSafeInteger(context.attempt) || context.attempt < 1 || typeof context.name !== 'string' || !context.name || !/^sha256:[a-f0-9]{64}$/.test(context.expectedSha256 || '') || owner?.host !== os.hostname() || !Number.isSafeInteger(owner.pid) || owner.pid <= 0 || local?.platform !== process.platform || !Number.isSafeInteger(local.pid) || local.pid <= 0 || local.processGroup !== local.pid) return null;
    if (expected && ['jobId', 'stage', 'attempt', 'name', 'expectedSha256'].some(key => expected[key] !== context[key])) return null;
    if (!gone(owner.pid) || !gone(-local.processGroup)) return null;
    return { reference, context };
  } catch { return null; }
}
export function recoveredOptionalSkillReceipts(runDir, expected) {
  try {
    const directory = path.join(runDir, 'operations');
    return fs.readdirSync(directory).filter(name => /^[a-zA-Z0-9-]+\.json$/.test(name)).map(name => recoveredOptionalSkillReceipt(runDir, `operations/${name}`, expected)).filter(Boolean).map(item => item.reference).sort();
  } catch { return []; }
}
