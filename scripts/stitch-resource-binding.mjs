// Screen exports are accepted only from the selected Stitch project. Missing
// resource names remain incomplete; a contradictory named resource is not a
// cue to fall back to a different URL.
const projectKey = value => typeof value === 'string' ? value.replace(/^projects\//, '') : '';
export function hasNamedStitchFile(metadata) {
  const screen = metadata?.screen || metadata || {};
  return (screen.htmlCode || screen.html_code)?.name !== undefined || screen.screenshot?.name !== undefined;
}
export function stitchFileResources(metadata, project, screenId) {
  const screen = metadata?.screen || metadata || {}, projectId = projectKey(project);
  if (!/^[A-Za-z0-9_-]+$/.test(projectId) || !/^[A-Za-z0-9_-]+$/.test(screenId || '')) throw new Error('invalid selected Stitch project or Screen');
  if (screen.name !== undefined && screen.name !== `projects/${projectId}/screens/${screenId}`) throw new Error('Stitch Screen metadata differs from the selected project or Screen');
  const html = screen.htmlCode || screen.html_code, image = screen.screenshot;
  const resource = item => {
    if (item?.name === undefined) return null;
    const match = /^projects\/([A-Za-z0-9_-]+)\/files\/([A-Za-z0-9_-]+)$/.exec(item.name);
    if (!match || match[1] !== projectId) throw new Error('Stitch file resource differs from the selected project');
    return item.name;
  };
  const htmlName = resource(html), imageName = resource(image);
  return htmlName && imageName ? { html: htmlName, screenshot: imageName } : null;
}
