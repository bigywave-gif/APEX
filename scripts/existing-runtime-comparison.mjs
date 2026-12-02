// This projection helps a reviewer locate changes. Matching observations are
// not proof that the listener, responses, or behavior are equivalent.
export function compareExistingRuntimeCaptures(original, current) {
  if (!Array.isArray(original?.evidence) || !Array.isArray(current?.evidence) || !original.evidence.length || original.evidence.length > 1000 || current.evidence.length !== original.evidence.length) throw new Error('runtime comparison requires matching bounded screen sets');
  const key = item => JSON.stringify([item?.id, item?.route, item?.viewport]);
  const after = new Map();
  for (const item of current.evidence) {
    if (!item?.id || !item?.route || !item?.viewport || after.has(key(item))) throw new Error('runtime comparison has an invalid or duplicate current screen');
    after.set(key(item), item);
  }
  const seen = new Set(), differences = [], totals = { screens: 0, screenshotChanged: 0, domChanged: 0, resourceFailures: 0, resourceUnverified: 0 };
  let differenceCount = 0;
  for (const [index, old] of original.evidence.entries()) {
    const identity = key(old), next = after.get(identity);
    if (!old?.id || !old?.route || !old?.viewport || seen.has(identity) || !next || !old.screenshotSha256 || !old.domSha256 || !next.screenshotSha256 || !next.domSha256) throw new Error('runtime comparison screen identity or hashes are invalid');
    seen.add(identity); totals.screens++;
    const screenshotChanged = old.screenshotSha256 !== next.screenshotSha256, domChanged = old.domSha256 !== next.domSha256;
    if (screenshotChanged) totals.screenshotChanged++;
    if (domChanged) totals.domChanged++;
    const resources = Array.isArray(next.runtimeResourceObservations) ? next.runtimeResourceObservations : [];
    const failures = resources.filter(item => item?.status === 'failed').length;
    const unverified = resources.filter(item => item?.status !== 'failed' && item?.status !== 'loaded').length + (next.runtimeResourceObservationStatus === 'unverified' ? 1 : 0);
    totals.resourceFailures += failures; totals.resourceUnverified += unverified;
    if (screenshotChanged || domChanged || failures || unverified) {
      differenceCount++;
      if (differences.length < 20) differences.push({ screenIndex: index, id: old.id.slice(0, 128), idTruncated: old.id.length > 128, route: old.route.slice(0, 512), routeTruncated: old.route.length > 512, viewport: old.viewport, screenshotChanged, domChanged, resourceFailures: failures, resourceUnverified: unverified });
    }
  }
  return { schemaVersion: '1.0', kind: 'existing-runtime-comparison', status: 'observed-not-equivalence', originalRuntimeWatch: original.sourceSnapshot?.runtimeWatch || null, currentRuntimeWatch: current.sourceSnapshot?.runtimeWatch || null, originalSourceSnapshot: original.sourceSnapshot?.runtimeSourceSnapshot || null, currentSourceSnapshot: current.sourceSnapshot?.runtimeSourceSnapshot || null, totals, differences, differencesTruncated: differenceCount > differences.length, limitations: ['The original response bodies and listener identity are not established.', 'Equal screenshot or DOM hashes do not prove resource or functional equivalence.', 'Resource timing reflects only bounded requests observed in the current capture.'] };
}
