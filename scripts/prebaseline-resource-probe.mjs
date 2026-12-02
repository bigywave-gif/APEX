import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Read-only, bounded signal for re-observation; HEAD never proves that a GET
// works or that the dependency is optional. Unknown responses stay unknown.
export async function probeFailedResources(originValue, paths) {
  let origin;
  try { origin = new URL(originValue); } catch { throw new Error('invalid resource probe origin'); }
  if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) throw new Error('resource probe requires a loopback HTTP origin');
  if (!Array.isArray(paths) || paths.length > 3 || new Set(paths).size !== paths.length) throw new Error('invalid resource probe paths');
  const targets = paths.map(value => {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || value.length > 1024) throw new Error('invalid resource probe path');
    const url = new URL(value, origin);
    if (url.origin !== origin.origin || url.search || url.hash) throw new Error('resource probe path must stay on the origin');
    return { path: value, url: url.href };
  });
  return Promise.all(targets.map(async target => {
    try { const response = await fetch(target.url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(800) }); return { path: target.path, status: response.status }; }
    catch { return { path: target.path, status: null }; }
  }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const input = fs.readFileSync(0, 'utf8'); if (Buffer.byteLength(input) > 8192) throw new Error('resource probe input is too large');
    const value = JSON.parse(input); console.log(JSON.stringify(await probeFailedResources(value.origin, value.paths)));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
