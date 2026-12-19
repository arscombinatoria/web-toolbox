import { expect, it } from 'vitest';
import { formatJson } from './formatter';
const parse = (s: string) => formatJson(s, { mode: 'pretty', indent: 2, sortKeys: false });
it.each([
  '[1,]',
  '{"a":true,}',
  "{'a':1}",
  'false',
  '0',
  'null',
  '"\\\\\\""',
  '1e-3',
  '{}',
  '["\\u1234"]',
  '"\\u123x"',
  '"\\b\\f\\n\\r\\t\\/"',
  '"\\q"',
  '"\n"',
  '"a',
  '/* */1',
  '01',
  '-.1',
  '1e+',
  '1.',
  'NaN',
  'true false',
  '[1 2]',
  '{"a" 1}',
  '[',
  '{',
  '\u00a01',
  '0x11',
  '',
])('JSON.parseと同じ受理判定 %s', (s) => {
  let valid = true;
  try {
    JSON.parse(s);
  } catch {
    valid = false;
  }
  expect(parse(s).ok).toBe(valid);
});
it('CRLFと絵文字を各1文字とする', () => {
  expect(parse('[\r\n"😀", ]')).toMatchObject({ error: { line: 2, column: 4, code: 'TRAILING_COMMA' } });
});
