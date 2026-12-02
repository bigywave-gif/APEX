// Remote observations are read-only but still consume time and network calls.
// A pending result does not authorize a repeated submission.
export function stitchObservationWait(job, now = Date.now()) {
  if (job.nextObservationAt === undefined) return null;
  const due = Date.parse(job.nextObservationAt);
  if (typeof job.nextObservationAt !== 'string' || !Number.isFinite(due)) throw new Error('Stitch observation backoff is invalid; inspect the existing job');
  return due > now ? job.nextObservationAt : null;
}
export function nextStitchObservation(attempts, now = Date.now()) {
  if (!Number.isSafeInteger(attempts) || attempts < 1) throw new Error('Stitch observation attempt count is invalid');
  return new Date(now + Math.min(30000, 2000 * (2 ** Math.min(attempts - 1, 4)))).toISOString();
}
