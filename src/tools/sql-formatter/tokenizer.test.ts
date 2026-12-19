import { expect, it } from 'vitest';
import { tokenizeSql } from './tokenizer';
import { dialects, MAX_HIGHLIGHTS, type FormatSettings } from './types';

function tokens(text: string, dialect: FormatSettings['dialect'] = 'sql') {
  return tokenizeSql(text, dialect)?.map(([start, end, kind]) => [text.slice(start, end), kind]);
}

for (const dialect of Object.keys(dialects) as FormatSettings['dialect'][]) {
  it(`${dialect} のキーワード、関数、真偽値、NULLを分類し、識別子を保持する`, () => {
    const text = 'SeLect COUNT(foo), COALESCE(x), 123, t.name, a_true, TRUE, false, NULL ' +
      'FROM users LEFT OUTER JOIN orders ON t.id = 2 WHERE x IS NOT NULL';
    expect(tokens(text, dialect)).toEqual([
      ['SeLect', 'keyword'], ['COUNT', 'function'], ['COALESCE', 'function'], ['123', 'number'],
      ['TRUE', 'boolean'], ['false', 'boolean'], ['NULL', 'null'], ['FROM', 'keyword'],
      ['LEFT OUTER JOIN', 'keyword'], ['ON', 'keyword'], ['2', 'number'], ['WHERE', 'keyword'],
      ['IS', 'keyword'], ['NOT', 'keyword'], ['NULL', 'null'],
    ]);
  });
}

for (const [dialect, identifier, literal, comment] of [
  ['sql', '"FROM"', "'It''s SELECT 🍎'", '-- WHERE 1'],
  ['mysql', '`SELECT`', "'It\\'s SELECT'", '# SELECT'],
  ['postgresql', '"SELECT"', '$tag$WHERE 1$tag$', '/* /* nested */ SELECT */'],
  ['sqlite', '[SELECT]', "'WHERE 1'", '/* SELECT */'],
  ['transactsql', '[SELECT]]1]', "N'SELECT'", '-- SELECT'],
  ['plsql', '"SELECT"', "q'[SELECT '1']'", '-- SELECT'],
  ['bigquery', '`p.SELECT.t`', "R'''SELECT ' WHERE'''", '# SELECT'],
  ['mariadb', '`SELECT`', "'SELECT'", '# SELECT'],
] as const) {
  it(`${dialect} の引用符とコメントの内部を着色しない`, () => {
    expect(tokens(`${identifier}, ${literal} ${comment}\n123`, dialect)).toEqual([
      [literal, 'string'], [comment, 'comment'], ['123', 'number'],
    ]);
  });
}

it('UTF-16の位置で文字列と数値を切り出し、連続呼び出し間で結果を共有しない', () => {
  const first = tokenizeSql("日本語, '🍎'\n3.14e-2", 'sql');
  expect(tokens('user_id, count, select_item, t.from, DATE, INTEGER, VARCHAR')).toEqual([
    ['DATE', 'keyword'], ['INTEGER', 'keyword'], ['VARCHAR', 'keyword'],
  ]);
  expect(first).toEqual([[5, 9, 'string'], [10, 17, 'number']]);
});

it('上限を超えると全文をプレーン表示に戻す', () => {
  const text = '1 '.repeat(MAX_HIGHLIGHTS);
  expect(tokenizeSql(text, 'sql')).toHaveLength(MAX_HIGHLIGHTS);
  expect(tokenizeSql(text + '1', 'sql')).toBeNull();
  expect(tokenizeSql('', 'sql')).toEqual([]);
});

it('複合句末尾の NULL を独立して分類する', () => {
  expect(tokens('ON DELETE SET NULL', 'sql')?.at(-1)).toEqual(['NULL', 'null']);
  expect(tokens('SET NOT NULL', 'postgresql')?.at(-1)).toEqual(['NULL', 'null']);
});

it('スキーマ修飾された関数と同名の列を区別する', () => {
  expect(tokens('SELECT pg_catalog.count(*), t.count FROM t', 'postgresql')).toEqual([
    ['SELECT', 'keyword'], ['count', 'function'], ['FROM', 'keyword'],
  ]);
});

it.each(['constructor', 'toString', '__proto__', 'unknown', ['sql']].map(value => ({ value })))(
  '未登録の方言や文字列以外の値は着色しない ($value)',
  ({ value }) => {
    expect(tokenizeSql('SELECT 1', value as FormatSettings['dialect'])).toBeNull();
  },
);
