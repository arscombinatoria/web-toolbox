import { describe, expect, it } from 'vitest';
import { canvasDimensions, maxInputLength, messages, prepareInput, readViewBox } from './logic';
import { isRenderReply, isRenderRequest } from './protocol';

describe('Mermaid 入力', () => {
  const source = 'flowchart TD\n  A[開始] --> B[完了]';
  it('生の記法と単独のコードフェンスを読む', () => {
    expect(prepareInput(` \n${source}\n`)).toBe(source);
    expect(prepareInput(`\n\`\`\`Mermaid\r\n${source}\r\n\`\`\`\n`)).toBe(source);
    expect(prepareInput(`~~~~ mermaid\n${source}\n~~~~~`)).toBe(source);
    expect(prepareInput('%% comment\nsequenceDiagram\n  A->>B: こんにちは')).toContain('こんにちは');
  });

  it.each(['\`\`\`js\nflowchart TD\n\`\`\`', '~~~mermaid\nflowchart TD\n~~',
    '~~~mermaid\nflowchart TD\n~~~\n追記\n~~~'])('不正なコードフェンスを拒否する: %s', (value) => {
    expect(() => prepareInput(value)).toThrow(messages.fence);
  });

  it.each([
    '---\nconfig: {}\n---\nflowchart TD',
    'flowchart TD\n%%{init: {"htmlLabels":true}}%%',
    'flowchart TD; A-->B; click A "https://example.test/"',
    'flowchart TD\nA@{ img: "https://example.test/" }',
    'flowchart TD\nA["<img src=x>"]',
    'flowchart TD\nclassDef a fill:url(https://example.test/image.svg)',
    'flowchart TD\nstyle A background:red',
    'flowchart TD\nstyle A fill:red; click A "https://example.test/"',
    'flowchart TD\nclassDef a fill:red}path{stroke:blue',
    'flowchart TD\nclassDef a stroke-width:calc(2px)',
    'flowchart TD\nstyle A fill:re<br/>d',
    'flowchart TD\nA["before<br id=x>after"]',
    'flowchart TD\nA["before<br/><img src=x>after"]',
    'sequenceDiagram\nA->>B: a<br/>b',
    'flowchart TD\nlinkStyle 0 stroke:red',
    'sequenceDiagram\nlinks A: {"X":"https://example.test/"}',
  ])('サポート外の機能を拒否する: %s', (value) => {
    expect(() => prepareInput(value)).toThrow(messages.unsupported);
  });

  it('フローチャートの属性なし改行と基本の装飾は、行を変えず描画へ渡す', () => {
    const styled = 'flowchart TD\r\n  A["一<br>二<br/>三<BR />四"] --> B\r\n' +
      '  classDef accent fill:#3b6cb7,stroke:#284b82,stroke-width:1.5px,color:white\r\n' +
      '  class A accent\r\n  style B fill:transparent, stroke:none, stroke-width:0;';
    expect(prepareInput(styled)).toBe(styled);
  });

  it('空、図の種類、UTF-16 コード単位の上限を検証する', () => {
    expect(() => prepareInput('  \n')).toThrow(messages.empty);
    expect(() => prepareInput('~~~mermaid\n   \n~~~')).toThrow(messages.empty);
    expect(() => prepareInput('pie\n  "A": 1')).toThrow(messages.type);
    const exact = source + ' '.repeat(maxInputLength - source.length - 2) + '😀';
    expect(exact).toHaveLength(maxInputLength);
    expect(prepareInput(exact)).toBe(exact);
    expect(() => prepareInput(exact + ' ')).toThrow(messages.long);
  });
});

describe('SVG と PNG の寸法', () => {
  it('viewBox の原点と幅・高さを読み取り、端数を切り上げる', () => {
    expect(readViewBox('-8.5, -2 1.01e2 52.1')).toEqual({ x: -8.5, y: -2, width: 101, height: 53 });
    expect(readViewBox('0 0 .1 .1')).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it.each([null, '', '0 0 0 10', '0 0 -10 10', '0 0 10', '0 0 NaN 10', '0 0 0x10 10',
    '1e999 0 1 1', '0 0 4096.1 1', '0 0 4096 2048.1'])('不正または過大な viewBox を拒否する: %s', (value) => {
    expect(() => readViewBox(value)).toThrow(messages.dimensions);
  });

  it('1×・2× 共に辺と面積の上限を確認する', () => {
    expect(canvasDimensions(4096, 2048, 1)).toEqual({ width: 4096, height: 2048 });
    expect(canvasDimensions(2048, 1024, 2)).toEqual({ width: 4096, height: 2048 });
    expect(() => canvasDimensions(2049, 1, 2)).toThrow(messages.dimensions);
    expect(() => canvasDimensions(2048, 1025, 2)).toThrow(messages.dimensions);
    expect(() => canvasDimensions(4097, 1, 1)).toThrow(messages.dimensions);
    expect(() => canvasDimensions(4096, 2049, 1)).toThrow(messages.dimensions);
    expect(() => canvasDimensions(1.5, 2, 1)).toThrow(messages.dimensions);
  });
});

it('フレーム間通信の識別子・本文の型と範囲を検証する', () => {
  const request = { type: 'mermaid-render', id: 1, source: 'graph TD' };
  expect(isRenderRequest(request)).toBe(true);
  expect(isRenderRequest({ ...request, id: -1 })).toBe(false);
  expect(isRenderRequest({ ...request, source: ' '.repeat(maxInputLength + 1) })).toBe(false);
  const reply = { type: 'mermaid-result', id: 1, result: { svg: '<svg />', width: 16, height: 20 } };
  expect(isRenderReply(reply)).toBe(true);
  expect(isRenderReply({ ...reply, result: { ...reply.result, width: Infinity } })).toBe(false);
  expect(isRenderReply({ ...reply, error: 'syntax' })).toBe(false);
  expect(isRenderReply({ type: 'mermaid-result', id: 1, error: 'syntax' })).toBe(true);
  expect(isRenderReply({ type: 'mermaid-result', id: 1, error: '任意の文字列' })).toBe(false);
});
