import { formatSql } from './logic';
import type { FormatRequest, FormatResponse } from './types';

self.onmessage = ({ data }: MessageEvent<FormatRequest>) => {
  const { requestId, sql, settings } = data;
  let result: FormatResponse;
  try {
    result = { requestId, ok: true, output: formatSql(sql, settings) };
  } catch {
    // 例外にSQL本文が含まれる場合があるため転送しない。
    result = { requestId, ok: false, error: 'FORMAT_ERROR' };
  }
  self.postMessage(result);
};
