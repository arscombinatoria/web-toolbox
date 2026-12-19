import { expect, test } from 'vitest';
import { buildCalendarRows, filterRows, formatJapaneseYear, getCurrentYear, getJapaneseYear, getJapaneseYears } from './logic';

const rows = buildCalendarRows(2026);

test('日本時間の年越しと一覧の両端', () => {
  expect(getCurrentYear(new Date('2025-12-31T14:59:59Z'))).toBe(2025);
  expect(getCurrentYear(new Date('2025-12-31T15:00:00Z'))).toBe(2026);
  expect(rows.map(row => row.westernYear)).toEqual(Array.from({ length: 127 }, (_, i) => 2026 - i));
  expect(rows[0]).toMatchObject({ age: 0, japaneseYears: [{ era: '令和', year: 8 }] });
  expect(rows.at(-1)).toMatchObject({ age: 126, japaneseYears: [{ era: '明治', year: 33 }] });
});

test.each([
  [1912, '明治45年', '大正元年'],
  [1926, '大正15年', '昭和元年'],
  [1989, '昭和64年', '平成元年'],
  [2019, '平成31年', '令和元年'],
] as const)('改元年 %i', (year, first, last) => {
  expect(getJapaneseYears(year).map(formatJapaneseYear)).toEqual([first, last]);
});

test('令和への境界', () => {
  expect(getJapaneseYear(new Date('2019-04-30T14:59:59Z')).era).toBe('平成');
  expect(getJapaneseYear(new Date('2019-04-30T15:00:00Z')).era).toBe('令和');
});

test('検索の正規化、年数の完全一致、元号の併用', () => {
  const search = (query: string, era: string | null = null) =>
    filterRows(rows, { query, era }).map(row => row.westernYear);
  for (const key of ['Ｈ２', 'h2', '平成２年', '平成2', ' １９９０年 ']) expect(search(key)).toEqual([1990]);
  for (const key of ['R1', '令和元年', '平成31']) expect(search(key)).toEqual([2019]);
  for (const key of ['平成32', 'abc', '年', '昭和0']) expect(search(key)).toEqual([]);
  expect(search('あ'.repeat(60000))).toEqual([]);
  expect(search('199')).toHaveLength(10);
  expect(search('　')).toHaveLength(127);
  expect(search('', '昭和')).toHaveLength(64);
  expect(search('平成')).toHaveLength(31);
  expect(search('S64', '平成')).toEqual([1989]);
  expect(search('S64', '令和')).toEqual([]);
});
