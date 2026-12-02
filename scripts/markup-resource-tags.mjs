// Ignore comments and raw-text bodies while retaining resource-bearing tags.
// This is a bounded static scan, not a complete HTML or template parser.
export function* markupResourceTags(content) {
  const tokens = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|title)\b(?:[^"'<>]|"[^"]*"|'[^']*')*\/\s*>|<(script|style|textarea|title)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>[\s\S]*?(?:<\/\2\s*>|$)|<\/?[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
  for (const match of content.matchAll(tokens)) {
    const tag = match[0].match(/^<(link|script|img|source|video|audio)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/i);
    if (tag) yield { type: tag[1].toLowerCase(), tag: tag[0] };
  }
}

export function markupAttribute(tag, name) {
  const opening = /^<[a-z][^\s/>]*/i.exec(tag);
  if (!opening) return null;
  const attributes = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of tag.slice(opening[0].length).matchAll(attributes)) {
    if (match[1].toLowerCase() === name.toLowerCase()) return match[2] ?? match[3] ?? match[4] ?? '';
  }
  return null;
}

// URLs end at ASCII whitespace; commas inside a data URL are not separators.
export function markupSrcset(value) {
  const urls = []; let index = 0;
  while (index < value.length) {
    while (index < value.length && /[\t\n\f\r ,]/.test(value[index])) index++;
    const start = index;
    while (index < value.length && !/[\t\n\f\r ]/.test(value[index])) index++;
    let url = value.slice(start, index);
    if (!url) break;
    if (url.endsWith(',')) { url = url.replace(/,+$/, ''); if (url) urls.push(url); continue; }
    urls.push(url);
    let parentheses = 0;
    while (index < value.length) {
      const char = value[index++];
      if (char === '(') parentheses++;
      else if (char === ')' && parentheses) parentheses--;
      else if (char === ',' && !parentheses) break;
    }
  }
  return urls;
}
