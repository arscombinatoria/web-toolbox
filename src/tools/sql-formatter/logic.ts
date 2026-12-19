import {
  bigquery, formatDialect, mariadb, mysql, plsql, postgresql, sql, sqlite, transactsql,
  type DialectOptions,
} from 'sql-formatter';
import type { FormatSettings } from './types';

// 標準SQLとPostgreSQLでは、改行を挟む文字列は連結される。
// 字句解析済みの文字列だけをまとめ、整形時に改行が空白に変わるのを防ぐ。
function preserveContinuations(dialect: DialectOptions): DialectOptions {
  const options = dialect.tokenizerOptions;
  return {
    ...dialect,
    tokenizerOptions: {
      ...options,
      postProcess(tokens) {
        const result: typeof tokens = [];
        for (const token of options.postProcess?.(tokens) ?? tokens) {
          const previous = result.at(-1);
          const gap = token.precedingWhitespace ?? '';
          if (previous?.type === 'STRING' && token.type === 'STRING' && /[\r\n]/.test(gap)) {
            previous.raw += gap + token.raw;
            previous.text += gap + token.text;
          } else {
            result.push(token);
          }
        }
        return result;
      },
    },
  };
}

const dialects = {
  sql: preserveContinuations(sql), postgresql: preserveContinuations(postgresql),
  mysql, sqlite, transactsql, plsql, bigquery, mariadb,
};

export function formatSql(query: string, settings: FormatSettings): string {
  return formatDialect(query, {
    dialect: dialects[settings.dialect],
    keywordCase: settings.keywordCase,
    tabWidth: settings.indent === 'space4' ? 4 : 2,
    useTabs: settings.indent === 'tab',
    linesBetweenQueries: settings.linesBetweenQueries,
    identifierCase: 'preserve',
    functionCase: 'preserve',
    dataTypeCase: 'preserve',
    indentStyle: 'standard',
    logicalOperatorNewline: 'before',
    denseOperators: false,
    newlineBeforeSemicolon: false,
  });
}
