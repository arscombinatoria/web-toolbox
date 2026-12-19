import { formatJson, inputLimit, measure } from './formatter';
import type { FormatRequest, FormatResponse } from './types';

self.onmessage = ({ data }: MessageEvent<FormatRequest>) => {
  const inputStats = measure(data.input);
  const blank = inputStats.bytes <= inputLimit && /^[ \t\n\r]*$/.test(data.input);
  self.postMessage({
    requestId: data.requestId,
    inputStats,
    result: blank ? null : formatJson(data.input, data.options, inputStats.bytes),
  } satisfies FormatResponse);
};
