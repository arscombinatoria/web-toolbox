export const dialects = {
  sql: '標準SQL', mysql: 'MySQL', postgresql: 'PostgreSQL', sqlite: 'SQLite',
  transactsql: 'SQL Server', plsql: 'Oracle', bigquery: 'BigQuery', mariadb: 'MariaDB',
};

export interface FormatSettings {
  dialect: keyof typeof dialects;
  keywordCase: 'upper' | 'lower' | 'preserve';
  indent: 'space2' | 'space4' | 'tab';
  linesBetweenQueries: 0 | 1 | 2;
}

export const defaults: Readonly<FormatSettings> = {
  dialect: 'sql', keywordCase: 'upper', indent: 'space2', linesBetweenQueries: 1,
};

export interface FormatRequest {
  requestId: number;
  sql: string;
  settings: FormatSettings;
}

export const MAX_HIGHLIGHTS = 5000;

export type SqlTokenKind = 'keyword' | 'function' | 'string' | 'number' | 'boolean' | 'null' | 'comment';

// UTF-16 offsets into the unmodified formatter output, with an exclusive end.
export type SqlHighlightRange = readonly [start: number, end: number, kind: SqlTokenKind];

export type WorkerResponse =
  | { type: 'format'; requestId: number; ok: true; output: string }
  | { type: 'format'; requestId: number; ok: false; error: 'FORMAT_ERROR' | 'INTERNAL_ERROR' }
  | { type: 'highlight'; requestId: number; ranges: SqlHighlightRange[] | null };
