// Browser timing is only a bounded observation of requests already made by
// the page. It does not fetch resources or prove their bytes or execution.
export function observeRuntimeResourceEntries(references) {
  return references.map(reference => {
    try {
      const url = new URL(reference, location.href);
      if (url.origin !== location.origin) return { reference, status: 'unverified' };
      const all = performance.getEntriesByName(url.href, 'resource'), entries = all.slice(0, 100);
      const statuses = entries.map(item => item.responseStatus).filter(value => Number.isInteger(value) && value > 0);
      return { reference, status: !all.length ? 'not-observed' : statuses.some(value => value >= 400) ? 'failed' : all.length <= 100 && statuses.length === entries.length && statuses.every(value => value >= 200 && value < 300) ? 'loaded' : 'unverified', responseStatuses: statuses, truncated: all.length > 100 };
    } catch { return { reference, status: 'unverified' }; }
  });
}
export const runtimeResourceObservationCode = references => `async (page) => JSON.stringify(await page.evaluate(${observeRuntimeResourceEntries.toString()}, ${JSON.stringify(references)}))`;
