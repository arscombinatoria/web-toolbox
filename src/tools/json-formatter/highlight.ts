// Only validated output reaches this renderer. Never interpolate JSON into HTML.
export function display(target: HTMLElement, text: string, bytes: number) {
  if (bytes > 102400) {
    target.textContent = text;
    return;
  }
  const tokens = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
  const fragment = document.createDocumentFragment();
  let start = 0,
    count = 0;
  for (const match of text.matchAll(tokens)) {
    if (++count > 5000) {
      target.textContent = text;
      return;
    }
    fragment.append(text.slice(start, match.index));
    const raw = match[0];
    start = match.index + raw.length;
    const span = document.createElement('span');
    span.dataset.token = raw.startsWith('"')
      ? text[start] === ':'
        ? 'key'
        : 'string'
      : raw === 'null'
        ? 'null'
        : /^[tf]/.test(raw)
          ? 'boolean'
          : 'number';
    span.textContent = raw;
    fragment.append(span);
  }
  fragment.append(text.slice(start));
  target.replaceChildren(fragment);
}
