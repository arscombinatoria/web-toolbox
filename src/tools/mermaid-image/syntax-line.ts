import type { MermaidError } from 'mermaid';
import { sourceLineCount } from './logic';
import { isSourceLine } from './protocol';

export function syntaxLine(
  { line, offset, length }: Partial<Pick<MermaidError, 'line' | 'offset' | 'length'>>,
  { source, lineOffset }: { source: string; lineOffset: number },
  inputLineCount: number,
): number | undefined {
  // A zero-width diagnostic at EOF has no source token to highlight.
  if (offset === undefined || length === undefined ||
      !Number.isInteger(offset) || offset < 0 || !Number.isInteger(length) || length <= 0 ||
      offset + length > source.length || !isSourceLine(line, sourceLineCount(source)) ||
      sourceLineCount(source.slice(0, offset)) !== line) return;

  const inputLine = line + lineOffset;
  return isSourceLine(inputLine, inputLineCount) ? inputLine : undefined;
}
