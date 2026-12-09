export const maxInputLength = 12_000;
export const maxEdges = 150;
export const maxSvgLength = 1_000_000;
const maxSide = 4096;
const maxPixels = 8_388_608;

export const messages = {
  empty: 'Mermaid 記法を入力してください。',
  long: '入力は UTF-16 で 12,000 コード単位までです。',
  fence: 'Mermaid コードフェンスは単独で、開始行と終了行を含めて入力してください。',
  type: 'フローチャート（flowchart / graph）またはシーケンス図（sequenceDiagram）を入力してください。',
  unsupported: '設定の上書き、クリック・リンク、改行以外のHTML、非対応のスタイル、画像やアイコンの指定は使用できません。',
  edges: 'フローチャートの接続数は 150 までです。',
  syntax: 'Mermaid の構文を確認してください。',
  dimensions: '図の寸法が上限（1 辺 4,096 px、合計 8,388,608 画素）を超えているか、取得できません。',
  svg: 'SVG の大きさが上限の 100 万コード単位を超えています。',
  renderer: '描画を完了できませんでした。別のツールに移動してから開き直すと再試行できます。',
  png: 'PNG を作成できませんでした。',
} as const;

// Only statically validated presentation values may reach Mermaid's style parser.
function isBasicFlowchartStyle(declarations: string): boolean {
  return declarations.split(',').every((declaration) => {
    const pair = /^([a-z-]+)[\t ]*:[\t ]*([^\r\n]+)$/.exec(declaration.trim());
    if (!pair) return false;
    const [, property, value = ''] = pair;
    if (property === 'stroke-width') {
      return /^(?:0|\d{1,3}(?:\.\d{1,3})?px)$/.test(value);
    }
    return (property === 'fill' || property === 'stroke' || property === 'color') &&
      /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|[a-z]+)$/i.test(value);
  });
}

export function sourceLineCount(text: string): number {
  return (text.match(/\r\n|[\r\n]/g)?.length ?? 0) + 1;
}

export function prepareInput(raw: string): string {
  return prepareInputWithLineOffset(raw).source;
}

export function prepareInputWithLineOffset(raw: string): { source: string; lineOffset: number } {
  if (raw.length > maxInputLength) throw new Error(messages.long);
  const trimmedStart = raw.trimStart();
  let lineOffset = sourceLineCount(raw.slice(0, raw.length - trimmedStart.length)) - 1;
  let source = trimmedStart.trimEnd();
  if (!source) throw new Error(messages.empty);

  if (/^[`~]{3}/.test(source)) {
    const [first, ...lines] = source.split(/\r?\n/);
    const opening = /^(`{3,}|~{3,})[\t ]*mermaid[\t ]*$/i.exec(first ?? '')?.[1];
    if (!opening) throw new Error(messages.fence);
    const closing = new RegExp(`^[\\t ]*${opening[0]}{${opening.length},}[\\t ]*$`);
    const closingIndex = lines.findIndex((line) => closing.test(line));
    if (closingIndex < 0 || closingIndex !== lines.length - 1) throw new Error(messages.fence);
    const body = lines.slice(0, closingIndex).join('\n');
    const bodyStart = body.trimStart();
    lineOffset += sourceLineCount(body.slice(0, body.length - bodyStart.length));
    source = bodyStart.trimEnd();
    if (!source) throw new Error(messages.empty);
  }

  if (/%%\s*\{|^[\t ]*---[\t ]*$/m.test(source)) throw new Error(messages.unsupported);
  const code = source.replace(/^[\t ]*%%[^\r\n]*/gm, '').trim();
  let checked = code;
  if (/^(?:flowchart|graph)(?=\s|;|$)/.test(code)) {
    // Mermaid renders a bare break with SVG text when HTML labels are disabled.
    // Exempt only the exact tag, and only during validation: preserve source and line positions.
    checked = checked.replace(/^[\t ]*(?:classDef|style)[\t ]+[\w-]+[\t ]+([^;\r\n]+);?[\t ]*$/gm,
      (line, declarations: string) => isBasicFlowchartStyle(declarations) ? '' : line);
    checked = checked.replace(/<br[\t ]*\/?>/gi, '');
  }
  if (/(?:^|;)\s*(?:click|links?|properties|details|classDef|style|linkStyle)\s+|@\s*\{|\burl\s*\(|<\s*[!?/a-z]/im.test(checked)) {
    throw new Error(messages.unsupported);
  }
  if (!/^(?:flowchart|graph|sequenceDiagram)(?=\s|;|$)/.test(code)) throw new Error(messages.type);
  return { source, lineOffset };
}

export interface Dimensions {
  width: number;
  height: number;
}

export type Scale = 1 | 2;

export function scaledDimensions(width: number, height: number, scale: Scale): Dimensions {
  return { width: width * scale, height: height * scale };
}

export function canvasDimensions(svgWidth: number, svgHeight: number, scale: Scale): Dimensions {
  const { width, height } = scaledDimensions(svgWidth, svgHeight, scale);
  if (
    !Number.isInteger(width) || !Number.isInteger(height) ||
    width < 1 || height < 1 || width > maxSide || height > maxSide ||
    width * height > maxPixels
  ) {
    throw new Error(messages.dimensions);
  }
  return { width, height };
}

export function readViewBox(viewBox: string | null): Dimensions & { x: number; y: number } {
  const values = viewBox?.trim().split(/\s*,\s*|\s+/);
  if (values?.length !== 4 || !values.every((value) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))) {
    throw new Error(messages.dimensions);
  }
  const [x = NaN, y = NaN, viewWidth = NaN, viewHeight = NaN] = values.map(Number);
  if (![x, y, viewWidth, viewHeight].every(Number.isFinite) || viewWidth <= 0 || viewHeight <= 0) {
    throw new Error(messages.dimensions);
  }
  return { x, y, ...canvasDimensions(Math.ceil(viewWidth), Math.ceil(viewHeight), 1) };
}
