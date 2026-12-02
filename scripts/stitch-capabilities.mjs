// A tool name or description is a discovery hint, not a verified upload
// contract. APEX currently implements confirmed-image submission via the
// guarded Stitch UI bridge, not an arbitrary future native MCP image tool.
export function stitchImageCapabilities(tools) {
  if (!Array.isArray(tools)) throw new Error('Stitch tool list must be an array');
  const candidates = tools.filter(item => {
    const name = String(item?.name || ''), description = String(item?.description || '');
    return /(?:upload|attach|add)[_-]?(?:reference[_-]?)?(?:image|screenshot|wireframe)|(?:reference|source)[_-]?(?:image|screenshot|wireframe)|image[_-]?(?:upload|input|reference)|wireframe[_-]?upload/i.test(`${name} ${description}`);
  }).map(item => item.name).filter(name => typeof name === 'string' && name);
  return {
    imageReferenceInput: null,
    imageTools: candidates,
    detection: candidates.length ? 'candidate-only' : 'no-candidate-detected',
    nativeImageSubmissionAvailable: false,
    fallback: 'stitch-ui-automation'
  };
}
