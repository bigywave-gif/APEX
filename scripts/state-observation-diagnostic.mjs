// Stable codes help the host distinguish a bad assertion from browser failure.
export function stateObservationDiagnostic(assertion, snapshotOk, probe, observation) {
  if (!assertion) return 'not-requested';
  if (!snapshotOk) return 'snapshot-unavailable';
  if (!probe?.ok) return 'browser-observation-failed';
  if (!observation || observation.name !== assertion.name || observation.selector !== assertion.selector || observation.textIncludes !== assertion.textIncludes || !Number.isSafeInteger(observation.count) || observation.count < 0) return 'invalid-observation';
  if (observation.count !== 1) return 'selector-not-unique';
  if (observation.visible !== true) return 'element-not-visible';
  if (observation.inViewport !== true) return 'element-offscreen';
  if (observation.opaque !== true) return 'element-transparent';
  if (observation.matched !== true) return 'text-mismatch';
  return 'matched';
}
