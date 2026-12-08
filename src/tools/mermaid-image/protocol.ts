import { canvasDimensions, maxInputLength, maxSvgLength } from './logic';
import type { Dimensions } from './logic';

export interface Rendered extends Dimensions {
  svg: string;
}

export const renderErrors = ['empty', 'long', 'fence', 'type', 'unsupported', 'edges', 'syntax', 'dimensions', 'svg', 'renderer'] as const;
export type RenderError = typeof renderErrors[number];

export interface RenderRequest {
  type: 'mermaid-render';
  id: number;
  source: string;
}

type RenderReply = { type: 'mermaid-result'; id: number } & (
  { result: Rendered } | { error: RenderError; line?: unknown }
);

function record(data: unknown): data is Record<string, unknown> {
  return typeof data === 'object' && data !== null;
}

function validId(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

export function isSourceLine(line: unknown, lineCount: number): line is number {
  return validId(line) && line <= lineCount;
}

export function isRenderRequest(data: unknown): data is RenderRequest {
  return record(data) && data.type === 'mermaid-render' && validId(data.id) &&
    typeof data.source === 'string' && data.source.length <= maxInputLength;
}

export function isRenderReply(data: unknown): data is RenderReply {
  if (!record(data) || data.type !== 'mermaid-result' || !validId(data.id)) return false;
  if ('error' in data) return !('result' in data) && renderErrors.some((key) => data.error === key);
  const { result } = data;
  if (!record(result) || typeof result.svg !== 'string' || !result.svg.startsWith('<svg ') ||
      result.svg.length > maxSvgLength || typeof result.width !== 'number' || typeof result.height !== 'number') {
    return false;
  }
  try {
    canvasDimensions(result.width, result.height, 1);
    return true;
  } catch {
    return false;
  }
}
