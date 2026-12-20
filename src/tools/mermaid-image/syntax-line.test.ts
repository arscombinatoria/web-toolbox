// @vitest-environment node
import mermaid, { MermaidError } from 'mermaid';
import { expect, it } from 'vitest';
import { prepareInputWithLineOffset, sourceLineCount } from './logic';
import { isSourceLine } from './protocol';
import { syntaxLine } from './syntax-line';

const source = 'flowchart TD\n A --> B\n C @@@ D\n B --> E';

it.each([
  [source, 3],
  [' \n\n' + source + '\n\n', 5],
  ['\n~~~mermaid\n \n' + source + '\n~~~\n', 6],
  ['\r\n```mermaid\r\n\r\n' + source.replaceAll('\n', '\r\n') + '\r\n```', 6],
  ['\r\r' + source.replaceAll('\n', '\r'), 5],
  ['flowchart TD\n %% comment\n C @@@ D\n B --> E', 3],
  ['sequenceDiagram\nA->>B: test\nblarg\nB->>A: reply', 3],
  ['flowchart TD\n A[未完了', 2],
  ['sequenceDiagram\n A->>B: test\n loop example\n B->>A: reply', 3],
  ['sequenceDiagram\n A->>B: test\n participant', undefined],
])('Mermaid の構文エラーを入力欄の元の行番号に対応づける: %s', async (raw, expected) => {
  const input = prepareInputWithLineOffset(raw);
  const error = await mermaid.render('diagram', input.source).catch((failure: unknown) => failure);
  if (!(error instanceof MermaidError)) throw new Error('Expected MermaidError');
  expect(error.code).toBe('SYNTAX');
  expect(syntaxLine(error, input, sourceLineCount(raw))).toBe(expected);
});

it.each([
  { line: undefined }, { line: 2 }, { line: 2.5 }, { line: 5 },
  { offset: undefined }, { offset: -1 }, { offset: 1.5 }, { offset: source.length },
  { length: undefined }, { length: 0 }, { length: -1 }, { length: 0.5 }, { length: source.length },
])('位置が欠落・不整合・EOF の場合は行番号を返さない', (fields) => {
  const position = { line: 3, offset: 28, length: 1, ...fields };
  expect(syntaxLine(position, prepareInputWithLineOffset(source), 4)).toBeUndefined();
});

it('補正後の行が入力範囲外なら案内しない', () => {
  expect(syntaxLine({ line: 3, offset: 28, length: 1 }, prepareInputWithLineOffset(source), 2)).toBeUndefined();
});

it.each([0, -1, 2.5, NaN, Infinity, 5, '3', null, undefined])('メッセージの行番号を検証する', (line) => {
  expect(isSourceLine(line, 4)).toBe(false);
  expect(isSourceLine(4, 4)).toBe(true);
});

it('150 接続は描画し、151 接続は maxEdges として拒否する', async () => {
  mermaid.initialize({ maxEdges: 150 });
  const edges = Array.from({ length: 150 }, (_, i) => `A${i} --> A${i + 1}`).join('\n');
  const source = 'flowchart TD\n' + edges;
  await expect(mermaid.render('diagram', source)).resolves.toHaveProperty('svg');
  await expect(mermaid.render('diagram', source + '\nA150 --> A151')).rejects.toMatchObject({
    code: 'LIMIT', limit: 'maxEdges',
  });
});
