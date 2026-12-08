import { expect, it } from 'vitest';
import { prepareInputWithLineOffset, sourceLineCount } from './logic';
import { isSourceLine } from './protocol';
import { syntaxLine } from './syntax-line';

const source = 'flowchart TD\n A --> B\n C @@@ D\n B --> E';
const hash = { line: 2, loc: { first_line: 3, last_line: 3 }, token: 'SPACE', text: ' ' };
const parserError = (fields: Record<string, unknown> = {}) =>
  Object.assign(new Error('Parse error on line 3:\nprivate source'), { hash: { ...hash, ...fields } });

it.each([
  [source, 3],
  [' \n\n' + source + '\n\n', 5],
  ['\n~~~mermaid\n \n' + source + '\n~~~\n', 6],
  ['\r\n```mermaid\r\n\r\n' + source.replaceAll('\n', '\r\n') + '\r\n```', 6],
  ['\r\r' + source.replaceAll('\n', '\r'), 5],
])('入力欄の元の行番号に対応づける', (raw, expected) => {
  expect(syntaxLine(parserError(), prepareInputWithLineOffset(raw), sourceLineCount(raw))).toBe(expected);
});

it('改行を先に数えるシーケンス図の位置を扱う', () => {
  const input = prepareInputWithLineOffset('sequenceDiagram\nA->>B: test\nblarg\nB->>A: reply');
  expect(syntaxLine(parserError({ line: 3, token: 'NEWLINE', text: '\n' }), input, 4)).toBe(3);
});

it.each([
  new Error('Parse error on line 3:\nno location'),
  { hash },
  parserError({ loc: undefined }),
  parserError({ line: 3 }),
  parserError({ line: 2.5 }),
  parserError({ loc: { first_line: 2, last_line: 3 } }),
  parserError({ loc: { first_line: 3, last_line: 4 } }),
  parserError({ token: 1, text: '' }),
  Object.assign(new Error('Lexical error on line 3.'), { hash }),
])('位置が欠落・不整合・EOF の場合は行番号を返さない', (error) => {
  expect(syntaxLine(error, prepareInputWithLineOffset(source), 4)).toBeUndefined();
});

it('コメント除去、追加された末尾の改行、入力外の位置は案内しない', () => {
  expect(syntaxLine(parserError(), prepareInputWithLineOffset('%% comment\n' + source), 5)).toBeUndefined();
  expect(syntaxLine(parserError({ line: 3, token: 'NEWLINE', text: '\n' }),
    prepareInputWithLineOffset('sequenceDiagram\nA->>B: test\nblarg'), 3)).toBeUndefined();
  expect(syntaxLine(parserError(), prepareInputWithLineOffset(source), 2)).toBeUndefined();
  expect(syntaxLine(parserError(), prepareInputWithLineOffset('flowchart TD\n A --> B'), 3)).toBeUndefined();
});

it.each([0, -1, 2.5, NaN, Infinity, 5, '3', null, undefined])('メッセージの行番号を検証する', (line) => {
  expect(isSourceLine(line, 4)).toBe(false);
  expect(isSourceLine(4, 4)).toBe(true);
});
