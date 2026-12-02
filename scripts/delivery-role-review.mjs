// Professional judgments are bound to current evidence; they do not prove taste objectively.
export function validateDeliveryRoleReview(roleId, review, bindings) {
  const required = roleId === 'ui-designer'
    ? { hierarchy: ['visualSandboxFiles', 'runtimeStateMatrix'], visualConsistency: ['visualSandboxFiles', 'runtimeStateMatrix'], responsiveStates: ['visualSandboxFiles', 'runtimeStateMatrix'] }
    : roleId === 'frontend-engineer'
      ? { sourceParity: ['visualSandboxFiles', 'implementationMap'], runtimeBehavior: ['implementationMap', 'runtimeStateMatrix'], responsiveStates: ['implementationMap', 'runtimeStateMatrix'] }
      : null;
  if (!required) throw new Error(`unsupported delivery review role: ${roleId}`);
  if (!Array.isArray(review) || review.length !== Object.keys(required).length) throw new Error(`${roleId} delivery review must cover every required dimension`);
  const paths = new Map((bindings || []).map(item => [item.artifact, item.path])), seen = new Set();
  for (const item of review) {
    if (!Object.hasOwn(required, item.dimension) || seen.has(item.dimension)) throw new Error(`${roleId} delivery review has a duplicate or unknown dimension`);
    seen.add(item.dimension);
    if (item.verdict !== 'passed' || typeof item.rationale !== 'string' || item.rationale.trim().length < 12 || !Array.isArray(item.evidence)) throw new Error(`${roleId} delivery review must provide a passed judgment and rationale`);
    if (!required[item.dimension].every(artifact => paths.has(artifact) && item.evidence.includes(paths.get(artifact)))) throw new Error(`${roleId} delivery review must cite current ${item.dimension} inputs`);
    if (item.evidence.some(ref => ![...paths.values()].includes(ref))) throw new Error(`${roleId} delivery review contains unbound evidence`);
  }
}
