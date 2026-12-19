// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { displaySql } from './highlight';
import { MAX_HIGHLIGHTS, type SqlHighlightRange } from './types';

it('preserves the exact SQL, including Unicode and whitespace, and renders HTML as text', () => {
  const target = document.createElement('code');
  const prefix = '/* 日本語🌸 */\n\t';
  const literal = "'<img src=x onerror=alert(1)>'";
  const text = prefix + 'SELECT ' + literal + ';\n';
  const offset = prefix.length;
  displaySql(target, text, [
    [offset, offset + 6, 'keyword'],
    [offset + 7, offset + 7 + literal.length, 'string'],
  ]);
  expect(target.textContent).toBe(text);
  expect(target.querySelector('img')).toBeNull();
  expect([...target.children].map(el => [el.getAttribute('data-token'), el.textContent])).toEqual([
    ['keyword', 'SELECT'],
    ['string', literal],
  ]);
});

it('replaces earlier highlighting with plain text on missing or invalid ranges', () => {
  const target = document.createElement('code');
  const invalid: (SqlHighlightRange[] | null)[] = [
    null, [], [[-1, 1, 'number']], [[0, 0, 'number']], [[0, 4, 'number']],
    [[0.5, 1, 'number']], [[0, 2, 'number'], [1, 3, 'number']],
  ];
  for (const ranges of invalid) {
    displaySql(target, 'NULL', [[0, 4, 'null']]);
    displaySql(target, '123', ranges);
    expect(target.textContent).toBe('123');
    expect(target.childElementCount).toBe(0);
  }
});

it('renders up to the range limit and falls back to the full text above it', () => {
  const target = document.createElement('code');
  const ranges = Array.from({ length: MAX_HIGHLIGHTS + 1 }, (_, i): SqlHighlightRange => [i, i + 1, 'number']);
  const text = '1'.repeat(ranges.length);
  displaySql(target, text, ranges.slice(0, MAX_HIGHLIGHTS));
  expect(target.childElementCount).toBe(MAX_HIGHLIGHTS);
  displaySql(target, text, ranges);
  expect(target.childElementCount).toBe(0);
  expect(target.textContent).toBe(text);
});

it('keeps the SQL available if DOM rendering fails', () => {
  const target = document.createElement('code');
  const replace = vi.spyOn(target, 'replaceChildren').mockImplementationOnce(() => {
    throw new Error('render failed');
  });
  displaySql(target, 'SELECT', [[0, 6, 'keyword']]);
  expect(replace).toHaveBeenCalledOnce();
  expect(target.textContent).toBe('SELECT');
  expect(target.childElementCount).toBe(0);
});
