import { MAX_HIGHLIGHTS, type SqlHighlightRange } from './types';

export function displaySql(
  target: HTMLElement,
  text: string,
  ranges: readonly SqlHighlightRange[] | null,
): void {
  try {
    const fragment = ranges?.length && ranges.length <= MAX_HIGHLIGHTS ? buildFragment(text, ranges) : null;
    if (fragment) target.replaceChildren(fragment);
    else target.textContent = text;
  } catch {
    // A rendering failure must leave the SQL available for manual copying.
    target.textContent = text;
  }
}

function buildFragment(text: string, ranges: readonly SqlHighlightRange[]) {
  // Slice the original output so whitespace and quoted HTML stay literal.
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const [start, end, kind] of ranges) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < cursor || end <= start || end > text.length) {
      return null;
    }
    if (cursor < start) fragment.append(text.slice(cursor, start));
    const span = document.createElement('span');
    span.dataset.token = kind;
    span.textContent = text.slice(start, end);
    fragment.append(span);
    cursor = end;
  }
  if (cursor < text.length) fragment.append(text.slice(cursor));
  return fragment;
}
