import {
  bigquery, formatDialect, mariadb, mysql, plsql, postgresql, sql, sqlite, transactsql,
  type DialectOptions,
} from 'sql-formatter';
import { MAX_HIGHLIGHTS, type FormatSettings, type SqlHighlightRange, type SqlTokenKind } from './types';

type Tokens = Parameters<NonNullable<DialectOptions['tokenizerOptions']['postProcess']>>[0];

const controlWords = new Set([
  'CASE', 'END', 'WHEN', 'ELSE', 'THEN', 'LIMIT', 'BETWEEN', 'AND', 'OR', 'XOR',
]);

function classify(tokens: Tokens, index: number, keywords: Set<string>): SqlTokenKind | undefined {
  const { type, text } = tokens[index]!;
  if (type === 'LINE_COMMENT' || type === 'BLOCK_COMMENT') return 'comment';
  if (type === 'STRING') return 'string';
  if (type === 'NUMBER') return 'number';
  if (type === 'RESERVED_FUNCTION_NAME' && tokens[index + 1]?.raw === '(') return 'function';
  if (tokens[index - 1]?.type === 'PROPERTY_ACCESS_OPERATOR') return;
  if (controlWords.has(type)) return 'keyword';
  if (type !== 'IDENTIFIER' && !type.startsWith('RESERVED_')) return;

  const word = text.toUpperCase();
  if (word === 'TRUE' || word === 'FALSE') return 'boolean';
  if (word === 'NULL') return 'null';
  if (type === 'RESERVED_FUNCTION_NAME' || type === 'IDENTIFIER') {
    return keywords.has(word) ? 'keyword' : undefined;
  }
  return 'keyword';
}

function collect(tokens: Tokens, keywords: Set<string>): SqlHighlightRange[] | null {
  const ranges: SqlHighlightRange[] = [];
  for (const [index, { start, raw }] of tokens.entries()) {
    const kind = classify(tokens, index, keywords);
    if (!kind) continue;
    if (ranges.length === MAX_HIGHLIGHTS) return null;
    ranges.push([start, start + raw.length, kind]);
  }
  return ranges;
}

// sql-formatter は方言オブジェクトをキーにキャッシュするため、入力ごとに方言を生成しない。
function createTokenizer(base: DialectOptions) {
  const options = base.tokenizerOptions;
  const keywords = new Set([
    ...options.reservedKeywords, ...options.reservedDataTypes, 'DATE', 'INTEGER', 'VARCHAR', 'IS', 'NOT',
  ]);
  let ranges: SqlHighlightRange[] | null = null;
  const dialect: DialectOptions = {
    ...base,
    tokenizerOptions: {
      ...options,
      // IS NOT NULL（MySQL の関数名）や ON DELETE SET NULL 等の NULL は独立して着色する。
      reservedKeywordPhrases: options.reservedKeywordPhrases?.filter(phrase => !phrase.endsWith(' NULL')),
      reservedClauses: options.reservedClauses.filter(phrase => !phrase.endsWith(' NULL')),
      reservedFunctionNames: options.reservedFunctionNames.filter(name => !/^IS( |$)/.test(name)),
      postProcess(tokens) {
        ranges = collect(tokens, keywords);
        // 公開フックで字句だけを取り出し、構文解析・再整形には空の入力を渡す。
        return [];
      },
    },
  };
  return (text: string): SqlHighlightRange[] | null => {
    try {
      formatDialect(text, { dialect });
      return ranges;
    } finally {
      ranges = null;
    }
  };
}

const dialects = { sql, mysql, postgresql, sqlite, transactsql, plsql, bigquery, mariadb };
type Dialect = FormatSettings['dialect'];
const tokenizers: Partial<Record<Dialect, ReturnType<typeof createTokenizer>>> = {};

export function tokenizeSql(text: string, dialect: Dialect): SqlHighlightRange[] | null {
  if (typeof dialect !== 'string' || !Object.hasOwn(dialects, dialect)) return null;
  const tokenize = tokenizers[dialect] ??= createTokenizer(dialects[dialect]);
  return tokenize(text);
}
