// Motion may cite only Skills the current designer actually applied.
export function validateMotionSkills(confirmationModel, applied, selected) {
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length || selected.some(name => typeof name !== 'string' || !name)) throw new Error('motion design Skills must be a nonempty list without duplicates');
  if (confirmationModel === 'two-confirmations') {
    if (!Array.isArray(applied) || !applied.includes('taste-skill') || selected.some(name => !applied.includes(name))) throw new Error('motion design Skills must be applied by the current designer and backed by the mandatory taste-skill');
  } else if (!selected.includes('ui-ux-pro-max-skill')) throw new Error('legacy motion selection requires ui-ux-pro-max-skill');
  return true;
}
