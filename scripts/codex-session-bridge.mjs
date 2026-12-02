/** Exact, project-local bridge from a Codex host thread to an APEX session alias. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const firstString = (source, keys) => keys.map(key => source?.[key]).find(value => typeof value === 'string' && value.trim()) || null;
const runBoundActions = new Set(['authorize', 'approve', 'revise', 'cancel', 'skip', 'skip-stage', 'confirm-demo', 'register-implementation', 'register-gate1-presentation', 'register-runtime-demo', 'present-runtime-demo', 'select-route', 'transition', 'lease', 'resume-revision', 'handoff', 'resume-handoff', 'queue-mutation', 'claim-mutation', 'review']);
function shellWords(command) {
  const words = []; let current = ''; let quote = null; let escaped = false;
  for (const char of command) {
    if (escaped) { current += char; escaped = false; continue; }
    if (char === '\\') { escaped = true; continue; }
    if (quote) { if (char === quote) quote = null; else current += char; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    // PreToolUse runs before the shell. A multi-command expression may never
    // execute the apparent Router call, and trailing words cannot identify its
    // session reliably. Require a single direct command instead of guessing.
    if (';&|<>\n\r`'.includes(char)) return null;
    if (/\s/.test(char)) { if (current) { words.push(current); current = ''; } continue; }
    current += char;
  }
  if (quote || escaped) return null;
  if (current) words.push(current);
  return words;
}
function invocation(input) {
  // Codex supplies `tool_input.command` for both Bash and other tools such as
  // apply_patch; only Bash actually executes a shell command. Keep untyped
  // legacy payloads compatible, but never infer shell execution for a named
  // non-shell tool.
  const toolName = firstString(input, ['tool_name', 'toolName']);
  if (toolName && toolName !== 'Bash') return null;
  const tool = input?.tool_input ?? input?.toolInput;
  const commands = typeof tool === 'string' ? [tool] : [tool?.cmd, tool?.command].filter(value => typeof value === 'string');
  for (const command of commands) {
    if (!command.includes('apex-router.mjs')) continue;
    const words = shellWords(command); if (!words) continue;
    const at = words.findIndex(word => word.endsWith('apex-router.mjs'));
    let start = 0;
    if (words[start] === 'env') start++;
    while (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[start] || '')) start++;
    // A mention inside echo, search arguments, or an unrelated tool field is
    // not an invocation. Only recognize a direct Node command; unsupported
    // wrappers must not silently replace an established session bridge.
    if (at !== start + 1 || !['node', 'nodejs'].includes(path.basename(words[start] || ''))) continue;
    const commandCwd = tool && typeof tool === 'object' && typeof tool.workdir === 'string' ? tool.workdir : firstString(input, ['cwd', 'workspace_path', 'workspacePath', 'project_root', 'projectRoot']);
    try {
      const expected = fs.realpathSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'apex-router.mjs'));
      if (!commandCwd || fs.realpathSync(path.resolve(commandCwd, words[at])) !== expected) continue;
    } catch { continue; }
    const args = words.slice(at + 1); const action = args[0];
    let projectRoot; let sessionId;
    if (['intake', 'restart'].includes(action)) { projectRoot = args[1]; sessionId = args[6]; }
    else if (action === 'reinvoke' || action === 'refresh-session') { projectRoot = args[1]; sessionId = args[2]; }
    else if (['resume', 'status', 'inspect_run'].includes(action)) { projectRoot = args[1]; sessionId = args.at(-1); }
    else if (runBoundActions.has(action)) { projectRoot = args[1]; sessionId = args[3]; }
    if (projectRoot && sessionId) return { projectRoot, sessionId, action, runId: action === 'resume' && args.length === 3 ? null : (['intake', 'restart', 'resume', 'status', 'inspect_run'].includes(action) || runBoundActions.has(action)) ? args[2] : null };
  }
  return null;
}
export function recordHostSessionBridge(input) {
  const hostSessionId = firstString(input, ['session_id', 'sessionId', 'thread_id', 'threadId']);
  const current = invocation(input);
  if (!hostSessionId || !current) return null;
  const projectRoot = path.resolve(current.projectRoot);
  const previous = sessionBridge(projectRoot, hostSessionId);
  if (previous && previous.apexSessionId !== current.sessionId) {
    // The hook fires before the shell command succeeds. Preserve an existing
    // binding unless the replacement session is already durably registered
    // for the requested Run. A new intake can be bound by the next direct
    // Router call after that intake has actually created its session.
    try {
      const file = path.join(projectRoot, '.apex', 'sessions', `${hash(current.sessionId)}.json`);
      const binding = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (binding.sessionId !== current.sessionId || !binding.runId || binding.lifecycle === 'closed' || (current.runId && binding.runId !== current.runId)) return null;
    } catch { return null; }
  }
  const directory = path.join(projectRoot, '.apex', 'session-bridges');
  fs.mkdirSync(directory, { recursive: true });
  const value = { schemaVersion: '1.0', hostSessionId, apexSessionId: current.sessionId, projectRoot, updatedAt: new Date().toISOString() };
  fs.writeFileSync(path.join(directory, `${hash(hostSessionId)}.json`), `${JSON.stringify(value, null, 2)}\n`);
  return value;
}
export function sessionBridge(projectRoot, hostSessionId) {
  const file = path.join(projectRoot, '.apex', 'session-bridges', `${hash(hostSessionId)}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value.hostSessionId === hostSessionId && value.apexSessionId && path.resolve(value.projectRoot || '') === path.resolve(projectRoot) ? value : null;
  } catch { return null; }
}
