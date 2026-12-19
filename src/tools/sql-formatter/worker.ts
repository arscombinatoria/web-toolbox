import { formatSql } from './logic';
import { tokenizeSql } from './tokenizer';
import type { FormatRequest, SqlHighlightRange, WorkerResponse } from './types';

self.onmessage = ({ data }: MessageEvent<FormatRequest>) => {
  const { requestId, sql, settings } = data;
  let output: string;
  try {
    output = formatSql(sql, settings);
  } catch {
    // 例外にSQL本文が含まれる場合があるため転送しない。
    self.postMessage({ type: 'format', requestId, ok: false, error: 'FORMAT_ERROR' } satisfies WorkerResponse);
    return;
  }
  self.postMessage({ type: 'format', requestId, ok: true, output } satisfies WorkerResponse);

  let ranges: SqlHighlightRange[] | null = null;
  try {
    if (output.length <= 102400 && new TextEncoder().encode(output).length <= 102400) {
      ranges = tokenizeSql(output, settings.dialect);
    }
  } catch {
    // 色分けできない場合も先に返した整形結果をそのまま利用できる。
  }
  self.postMessage({ type: 'highlight', requestId, ranges } satisfies WorkerResponse);
};
