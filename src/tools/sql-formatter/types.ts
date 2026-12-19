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

export type FormatResponse =
  | { requestId: number; ok: true; output: string }
  | { requestId: number; ok: false; error: 'FORMAT_ERROR' | 'INTERNAL_ERROR' };
