import assert from 'node:assert/strict';
import vm from 'node:vm';
import { observeRuntimeResourceEntries, runtimeResourceObservationCode } from './existing-runtime-resource-observation.mjs';
const entries = new Map([
  ['http://127.0.0.1:3000/loaded.css', [{ responseStatus: 200 }]],
  ['http://127.0.0.1:3000/failed.js', [{ responseStatus: 404 }]],
  ['http://127.0.0.1:3000/unknown.js', [{ responseStatus: 0 }]],
  ['http://127.0.0.1:3000/many.js', Array.from({ length: 101 }, () => ({ responseStatus: 200 }))]
]);
const context = vm.createContext({ URL, location: { href: 'http://127.0.0.1:3000/', origin: 'http://127.0.0.1:3000' }, performance: { getEntriesByName: name => entries.get(name) || [] } });
const observe = vm.runInContext(`(${observeRuntimeResourceEntries.toString()})`, context);
const result = observe(['/loaded.css', '/failed.js', '/unknown.js', '/many.js', '/absent.svg', 'https://outside.invalid/x']);
assert.deepEqual(Array.from(result, item => item.status), ['loaded', 'failed', 'unverified', 'unverified', 'not-observed', 'unverified']);
assert.equal(result[3].truncated, true); assert.equal(result[3].responseStatuses.length, 100);
const source = runtimeResourceObservationCode(['/loaded.css']);
const callable = vm.runInContext(`(${source})`, context);
const browserEquivalent = JSON.parse(await callable({ evaluate: async (fn, refs) => fn(refs) }));
assert.equal(browserEquivalent[0].status, 'loaded');
console.log(JSON.stringify({ status: 'passed', coverage: 'bounded existing-resource timing observations without network requests' }));
