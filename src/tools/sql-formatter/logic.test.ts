import { expect, it } from 'vitest';
import { formatSql } from './logic';
import { defaults } from './types';

for (const [dialect, sql, fragment] of [
  ['sql', 'select "My ID" from Users where id = ?', '"My ID"'],
  ['mysql', 'select `user id` from t limit ?', '`user id`'],
  ['postgresql', 'select $1::text', '$1'],
  ['sqlite', 'select * from t where id = :id', ':id'],
  ['transactsql', 'select top 1 [user id] from t where id = @param', '@param'],
  ['plsql', 'select :name from dual', ':name'],
  ['bigquery', 'select @param from `p.d.t`', '`p.d.t`'],
  ['mariadb', 'select * from t limit ?', '?'],
] as const) {
  it(dialect, () => {
    const settings = { ...defaults, dialect };
    const output = formatSql(sql, settings);
    expect(output).toMatch(/^SELECT/);
    expect(output).toContain(fragment);
    expect(formatSql(output, settings)).toBe(output);
  });
}

it('文字列・コメント・関数・識別子と文の順序を保持する', () => {
  const sql = "select '日本語 🍎;  select', count(MiX) from Users /* keep */; -- note\nselect 2;";
  const output = formatSql(sql, defaults);
  for (const text of ["'日本語 🍎;  select'", 'count(MiX)', 'Users', '/* keep */', '-- note']) {
    expect(output).toContain(text);
  }
  expect(output).toMatch(/SELECT\n  2;$/);
  expect(() => formatSql("select 'oops", defaults)).toThrow();
});

it('インデント・空行・大文字小文字を指定できる', () => {
  const sql = 'Select 1;Select 2;';
  expect(formatSql(sql, defaults)).toBe('SELECT\n  1;\n\nSELECT\n  2;');
  expect(formatSql(sql, { ...defaults, keywordCase: 'lower', indent: 'tab', linesBetweenQueries: 0 }))
    .toBe('select\n\t1;\nselect\n\t2;');
  expect(formatSql(sql, { ...defaults, keywordCase: 'preserve', indent: 'space4', linesBetweenQueries: 2 }))
    .toBe('Select\n    1;\n\n\nSelect\n    2;');
});

it.each([
  'create table t (id int); insert into t values (1); update t set id=2; delete from t;',
  'with x as (select id from t) select case when id=1 then 2 else 3 end from x union all select 4;',
  'select row_number() over (order by t.id) from t join u on t.id=u.id where t.id in (select id from v)',
])('再整形しても変化しない %s', sql => {
  const formatted = formatSql(sql, defaults);
  expect(formatted).not.toBe(sql);
  expect(formatSql(formatted, defaults)).toBe(formatted);
});

for (const dialect of ['sql', 'postgresql'] as const) {
  it(`${dialect}で連続する文字列の改行を保持し、再整形でも変化しない`, () => {
    const settings = { ...defaults, dialect };
    const literals = "'abc'\n  'de''f'\n'g'";
    const output = formatSql(`select ${literals}, 'a', 'b';`, settings);
    expect(output).toContain(literals);
    expect(output).toContain("'a',");
    expect(formatSql(output, settings)).toBe(output);
  });
}
