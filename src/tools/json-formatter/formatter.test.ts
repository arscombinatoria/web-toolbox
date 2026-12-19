import { expect, it } from 'vitest';
import { formatJson, inputLimit, measure } from './formatter';
const pretty = { mode: 'pretty', indent: 2, sortKeys: false } as const;
const compact = { ...pretty, mode: 'minify' } as const;
it('元の字句と重複キーを維持し、明示時だけ安定ソートする', () => {
  const raw = '[{"z":9007199254740993,"a":1.00,"\\u0061":-0,"a":1e+10,"__proto__":"\\u3042 😀"}]';
  const result = formatJson(raw, pretty);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.warnings[0]?.message).toContain('2件');
  expect(formatJson(result.output, pretty)).toMatchObject({ output: result.output });
  expect(formatJson(result.output, compact)).toMatchObject({ output: raw });
  expect(formatJson(raw, { ...compact, sortKeys: true })).toMatchObject({
    output: '[{"__proto__":"\\u3042 😀","a":1.00,"\\u0061":-0,"a":1e+10,"z":9007199254740993}]',
  });
});
it('改行、タブ、空の配列とオブジェクト', () => {
  for (const indent of [2, 4, 'tab'] as const) {
    const pad = indent === 'tab' ? '\t' : ' '.repeat(indent);
    expect(formatJson('[{},[]]', { ...pretty, indent })).toMatchObject({
      output: '[\n' + pad + '{},\n' + pad + '[]\n]',
    });
  }
  expect(measure('あ😀')).toEqual({ characters: 2, bytes: 7 });
});
it('UTF-8入力・階層・出力の制限', () => {
  for (const extra of [-1, 0, 1]) {
    expect(formatJson(' '.repeat(inputLimit - 1 + extra) + '0', pretty).ok).toBe(extra <= 0);
    const n = 256 + extra;
    expect(formatJson('['.repeat(n) + ']'.repeat(n), pretty).ok).toBe(extra <= 0);
  }
  const deep = '['.repeat(256) + '0,'.repeat(21000) + '0' + ']'.repeat(256);
  expect(formatJson(deep, pretty)).toMatchObject({ error: { code: 'OUTPUT_TOO_LARGE' } });
  expect(formatJson(deep, compact).ok).toBe(true);
});

it('整形で増える改行と字下げを含めて10 MiBまで許可する', () => {
  const prefix = '['.repeat(256) + '0,'.repeat(20000) + '"';
  const suffix = '"' + ']'.repeat(256);
  const base = formatJson(prefix + suffix, pretty);
  if (!base.ok) throw new Error(base.error.message);
  const space = 10 * 1024 * 1024 - base.output.length;
  for (const extra of [-1, 0, 1]) {
    const result = formatJson(prefix + 'x'.repeat(space + extra) + suffix, pretty);
    expect(result.ok).toBe(extra <= 0);
  }
});
