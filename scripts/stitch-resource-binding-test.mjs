#!/usr/bin/env node
import assert from 'node:assert/strict';
import { hasNamedStitchFile, stitchFileResources } from './stitch-resource-binding.mjs';
const selected = { name: 'projects/a/screens/s', htmlCode: { name: 'projects/a/files/html' }, screenshot: { name: 'projects/a/files/image' } };
assert.deepEqual(stitchFileResources(selected, 'projects/a', 's'), { html: 'projects/a/files/html', screenshot: 'projects/a/files/image' });
assert.equal(stitchFileResources({ ...selected, htmlCode: undefined }, 'a', 's'), null);
assert.equal(hasNamedStitchFile({ ...selected, htmlCode: undefined }), true);
assert.equal(hasNamedStitchFile({ name: selected.name }), false);
assert.throws(() => stitchFileResources({ ...selected, name: 'projects/b/screens/s' }, 'a', 's'), /metadata differs/);
assert.throws(() => stitchFileResources({ ...selected, name: 'projects/a/screens/other' }, 'a', 's'), /metadata differs/);
assert.throws(() => stitchFileResources({ ...selected, htmlCode: { name: 'projects/b/files/html' } }, 'a', 's'), /differs from the selected project/);
assert.throws(() => stitchFileResources({ ...selected, screenshot: { name: 'projects/a/files/../../image' } }, 'a', 's'), /differs from the selected project/);
assert.throws(() => stitchFileResources({ ...selected, htmlCode: undefined, screenshot: { name: 'projects/b/files/image' } }, 'a', 's'), /differs from the selected project/, 'partial metadata must not bypass a contradictory resource');
console.log(JSON.stringify({ status: 'passed', scope: 'Stitch Screen and named export resources are bound to the selected project' }));
