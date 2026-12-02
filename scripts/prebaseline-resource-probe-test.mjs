import assert from 'node:assert/strict';
import http from 'node:http';
import { probeFailedResources } from './prebaseline-resource-probe.mjs';

const methods = [], server = http.createServer((request, response) => {
  methods.push(request.method);
  if (request.url === '/slow') return setTimeout(() => response.end(), 1500);
  if (request.url === '/redirect') { response.writeHead(302, { location: 'http://example.invalid/' }); return response.end(); }
  response.writeHead(request.url === '/missing' ? 404 : 200); response.end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  assert.deepEqual(await probeFailedResources(origin, ['/missing', '/ok', '/redirect']), [{ path: '/missing', status: 404 }, { path: '/ok', status: 200 }, { path: '/redirect', status: 302 }]);
  assert.deepEqual(await probeFailedResources(origin, ['/slow']), [{ path: '/slow', status: null }]);
  assert.ok(methods.every(method => method === 'HEAD'));
  await assert.rejects(probeFailedResources('http://example.invalid:80', ['/x']), /loopback/);
  await assert.rejects(probeFailedResources(origin, ['//example.invalid/x']), /path/);
  await assert.rejects(probeFailedResources(origin, ['/a', '/a']), /paths/);
  await assert.rejects(probeFailedResources(origin, ['/a', '/b', '/c', '/d']), /paths/);
  console.log(JSON.stringify({ status: 'passed', scope: 'bounded loopback HEAD signals, no redirects and unknown timeout' }));
} finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
