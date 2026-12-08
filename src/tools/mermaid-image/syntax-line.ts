import { sourceLineCount } from './logic';
import { isSourceLine } from './protocol';

export function syntaxLine(
  error: unknown,
  { source, lineOffset }: { source: string; lineOffset: number },
  inputLineCount: number,
): number | undefined {
  // Mermaid 12.4.1 can remove whole comment lines before parsing; the flowchart
  // and sequence parsers do not consistently use the same comment-stripped text.
  if (!(error instanceof Error) || !('hash' in error) || /(?:^|[\r\n])\s*%%/.test(source)) return;
  const { hash } = error;
  if (typeof hash !== 'object' || hash === null || !('loc' in hash) || !('line' in hash) ||
      !('token' in hash) || !('text' in hash)) return;
  const { loc, line, token, text } = hash;
  if (typeof loc !== 'object' || loc === null || !('first_line' in loc) || !('last_line' in loc)) return;

  // Jison reports the previous token's location and the current lexer's
  // zero-based line. A sequence NEWLINE token advances the lexer first.
  const headline = /^Parse error on line ([1-9]\d*):\n/.exec(error.message);
  const parserLine = Number(headline?.[1]);
  const parserLineCount = sourceLineCount(source);
  if (!isSourceLine(parserLine, parserLineCount) ||
      loc.first_line !== parserLine || loc.last_line !== parserLine ||
      typeof token !== 'string' || typeof text !== 'string' || text.length === 0) return;
  if (token === 'NEWLINE' && parserLine === parserLineCount) return; // Mermaid appends a newline.
  if (line !== parserLine - 1 && !(token === 'NEWLINE' && text === '\n' && line === parserLine)) return;

  const inputLine = parserLine + lineOffset;
  return isSourceLine(inputLine, inputLineCount) ? inputLine : undefined;
}
