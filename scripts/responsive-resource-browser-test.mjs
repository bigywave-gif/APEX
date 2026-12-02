import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { npmCacheRoot } from './apex-paths.mjs';
import { eligibleResourceKinds, resourceImageProbeCode } from './existing-resource-runtime.mjs';

const reference = { unresolvedResources: [
  { source: 'page.html', reference: '/large.png', contexts: ['source-srcset'] },
  { source: 'page.html', reference: '/small.png', contexts: ['img-srcset'] }
] };
const eligible = eligibleResourceKinds(reference);
assert.equal(eligible.get(JSON.stringify(['page.html', '/large.png'])), 'responsive-source');
assert.equal(eligible.get(JSON.stringify(['page.html', '/small.png'])), 'responsive-img');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-responsive-resource-'));
const cli = fs.readdirSync(npmCacheRoot).map(name => path.join(npmCacheRoot, name, 'node_modules/@playwright/cli/playwright-cli.js')).find(fs.existsSync);
if (!cli) throw new Error('installed Playwright CLI is required');
const server = spawn(process.execPath, ['-e', `const http=require('node:http');const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/z9kAAAAASUVORK5CYII=','base64');http.createServer((req,res)=>{if(req.url==='/csp')res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self'");if(req.url.endsWith('.png')){res.setHeader('Content-Type','image/png');return res.end(image)}res.setHeader('Content-Type','text/html');res.end('<picture><source media="(min-width: 600px)" srcset="/large.png 1x"><img id="responsive" width="100" height="100" src="/fallback.png" srcset="/small.png 1x"></picture><img id="unrelated" width="100" height="100" src="/large.png"><picture><source media="(min-width: 600px)" srcset="/shared.png 1x"><img id="shared" width="100" height="100" src="/shared.png" srcset="/shared.png 1x"></picture><picture><source type="image/unsupported" srcset="/same.png 1x"><img id="typed" width="100" height="100" src="/same.png"></picture><picture><source srcset="/broken.png 1q"><img id="invalid" width="100" height="100" src="/broken.png"></picture><picture><source type="image/png" srcset="/unique.png 1x"><img id="typed-supported" width="100" height="100" src="/fallback.png"></picture><picture><source type="image/png" srcset="/ambiguous.png 1x"><img id="typed-ambiguous" width="100" height="100" src="/ambiguous.png"></picture><picture><source type="image/unsupported" srcset="/other.png 1x"><img id="typed-fallback" width="100" height="100" src="/fallback.png" srcset="/unique-fallback.png 1x"></picture>')}).listen(0,'127.0.0.1',function(){console.log(this.address().port)})`], { stdio: ['ignore', 'pipe', 'pipe'] });
const session = `responsive-${path.basename(root)}`;
const call = args => spawnSync(process.execPath, [cli, '--session', session, ...args], { cwd: root, encoding: 'utf8', timeout: 45000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PWTEST_DAEMON_SESSION_DIR: path.join(root, 'daemon') } });
try {
  const port = await new Promise((resolve, reject) => { server.stdout.once('data', data => resolve(Number(String(data).trim()))); server.once('error', reject); server.once('exit', code => reject(new Error(`server exited ${code}`))); });
  const opened = call(['open', `http://127.0.0.1:${port}/`]); assert.equal(opened.status, 0, opened.stderr || opened.stdout);
  const checks = [
    { source: 'page.html', reference: '/large.png', screenId: 'desktop', selector: '#responsive', kind: 'responsive-source' },
    { source: 'page.html', reference: '/small.png', screenId: 'desktop', selector: '#responsive', kind: 'not-applicable', resourceKind: 'responsive-img', rationale: 'The responsive image uses the desktop candidate.' },
    { source: 'page.html', reference: '/large.png', screenId: 'desktop', selector: '#unrelated', kind: 'responsive-source' },
    { source: 'page.html', reference: '/fallback.png', screenId: 'desktop', selector: '#responsive', kind: 'responsive-img' },
    { source: 'page.html', reference: '/large.png', screenId: 'desktop', selector: '#responsive', kind: 'visible-image' },
    { source: 'page.html', reference: '/shared.png', screenId: 'desktop', selector: '#shared', kind: 'responsive-source' },
    { source: 'page.html', reference: '/shared.png', screenId: 'desktop', selector: '#shared', kind: 'responsive-img' },
    { source: 'page.html', reference: '/same.png', screenId: 'desktop', selector: '#typed', kind: 'responsive-source' },
    { source: 'page.html', reference: '/shared.png', screenId: 'desktop', selector: '#shared', kind: 'not-applicable', resourceKind: 'responsive-source', rationale: 'The picture source is not selected on this viewport.' },
    { source: 'page.html', reference: '/broken.png', screenId: 'desktop', selector: '#invalid', kind: 'responsive-source' },
    { source: 'page.html', reference: '/unique.png', screenId: 'desktop', selector: '#typed-supported', kind: 'responsive-source' },
    { source: 'page.html', reference: '/unique-fallback.png', screenId: 'desktop', selector: '#typed-fallback', kind: 'responsive-img' },
    { source: 'page.html', reference: '/ambiguous.png', screenId: 'desktop', selector: '#typed-ambiguous', kind: 'responsive-source' },
    { source: 'page.html', reference: '/same.png', screenId: 'desktop', selector: '#typed', kind: 'not-applicable', resourceKind: 'responsive-source', rationale: 'The browser does not select this unsupported source type.' }
  ];
  const probe = () => { const result = call(['run-code', resourceImageProbeCode(checks)]); assert.equal(result.status, 0, result.stderr || result.stdout); const match = result.stdout.match(/### Result\s*\n([\s\S]*?)\n### /); assert.ok(match, result.stdout); let value = JSON.parse(match[1].trim()); return typeof value === 'string' ? JSON.parse(value) : value; };
  const desktop = probe();
  assert.equal(desktop[0].observationProtocol, 'image-source-selection-v2');
  assert.equal(desktop[12].typeProbes?.['image/png'], 'supported', 'the browser must actually select a detached source of the claimed type');
  assert.equal(desktop[12].typeProbes?.['image/unsupported'], 'unsupported');
  assert.deepEqual(desktop.map(item => [item.kind, item.status]), [['responsive-source', 'passed'], ['not-applicable', 'not-rendered'], ['responsive-source', 'unverified'], ['responsive-img', 'unverified'], ['visible-image', 'unverified'], ['responsive-source', 'passed'], ['responsive-img', 'unverified'], ['responsive-source', 'unverified'], ['not-applicable', 'unverified'], ['responsive-source', 'unverified'], ['responsive-source', 'passed'], ['responsive-img', 'passed'], ['responsive-source', 'passed'], ['not-applicable', 'not-rendered']]);
  const resized = call(['resize', '390', '844']); assert.equal(resized.status, 0, resized.stderr || resized.stdout);
  const mobile = probe();
  assert.equal(mobile[0].status, 'unverified');
  assert.equal(mobile[1].status, 'unverified', 'a selected mobile candidate cannot be exempted');
  assert.equal(mobile[5].status, 'unverified', 'a source with non-matching media must not be treated as selected');
  assert.equal(mobile[6].status, 'passed', 'the image srcset is selected after the picture source stops matching');
  assert.equal(mobile[8].status, 'not-rendered', 'an inactive source can be exempted when its URL is used by the image fallback');
  const csp = call(['goto', `http://127.0.0.1:${port}/csp`]); assert.equal(csp.status, 0, csp.stderr || csp.stdout);
  const restricted = probe();
  assert.equal(restricted[12].typeProbes?.['image/png'], 'unverified', 'a CSP-blocked detached probe cannot establish format support');
  assert.equal(restricted[12].status, 'unverified', 'an ambiguous source stays unverified when its probe is blocked');
  console.log(JSON.stringify({ status: 'passed', scope: 'real browser responsive candidate, other viewport and unrelated-image rejection' }));
} finally { call(['close']); server.kill('SIGTERM'); fs.rmSync(root, { recursive: true, force: true }); }
