export interface FormatOptions {
  mode: 'pretty' | 'minify';
  indent: 2 | 4 | 'tab';
  sortKeys: boolean;
}
export interface TextStats {
  characters: number;
  bytes: number;
}
export interface JsonDiagnostic {
  code: string;
  message: string;
  offset: number;
  line: number;
  column: number;
}
export type FormatResult =
  | { ok: true; output: string; stats: TextStats; warnings: JsonDiagnostic[] }
  | { ok: false; error: JsonDiagnostic };
export interface FormatRequest {
  requestId: number;
  input: string;
  options: FormatOptions;
}
export interface FormatResponse {
  requestId: number;
  inputStats: TextStats;
  result: FormatResult | null;
}
