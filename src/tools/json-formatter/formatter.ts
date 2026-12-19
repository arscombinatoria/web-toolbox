import { Reader, InvalidJson, diagnostic } from './parser';
import type { FormatOptions, FormatResult } from './types';
export const inputLimit = 5 * 1024 * 1024;
const outputLimit = 2 * inputLimit;

export function measure(text: string) {
  let characters = 0,
    bytes = 0;
  for (const c of text) {
    characters++;
    const n = c.codePointAt(0)!;
    bytes += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
  }
  return { characters, bytes };
}

export function formatJson(input: string, options: FormatOptions, bytes = measure(input).bytes): FormatResult {
  const reader = new Reader(input);
  const pretty = options.mode === 'pretty';
  const unit = options.indent === 'tab' ? '\t' : ' '.repeat(options.indent);
  const lines = Array.from({ length: 257 }, (_, i) => (pretty ? '\n' + unit.repeat(i) : ''));
  let firstDuplicate = -1,
    duplicates = 0;
  let size = 0;
  function add(count: number) {
    size += count;
    if (size > outputLimit)
      reader.fail('OUTPUT_TOO_LARGE', '整形結果が10 MiBを超えます。圧縮をお試しください。');
  }
  function value(depth: number): string {
    const open = reader.peek();
    if (open !== '{' && open !== '[') {
      const raw = reader.scalar();
      add(measure(raw).bytes);
      return raw;
    }
    if (depth >= 256) reader.fail('DEPTH_LIMIT', 'JSONの階層が256を超えています。');
    reader.offset++;
    const object = open === '{';
    const close = object ? '}' : ']';
    add(2);
    if (reader.take(close)) return open + close;
    const keys = object ? new Set<string>() : null;
    const sorted = object && options.sortKeys ? ([] as { key: string; text: string }[]) : null;
    const line = lines[depth + 1]!;
    const separator = ',' + line;
    let result = open + line;
    while (true) {
      add(line.length);
      let key = '',
        prefix = '';
      if (keys) {
        if (!reader.peek()) reader.fail('UNEXPECTED_END', 'JSONが途中で終了しています。');
        if (reader.peek() !== '"') reader.fail('EXPECTED_KEY', 'キーをダブルクォートで囲んでください。');
        const at = reader.offset;
        const raw = reader.string();
        key = JSON.parse(raw) as string;
        if (keys.has(key)) {
          if (!duplicates) firstDuplicate = at;
          duplicates++;
        }
        keys.add(key);
        if (!reader.take(':')) reader.fail('EXPECTED_COLON', 'キーの後にコロンが必要です。');
        prefix = raw + (pretty ? ': ' : ':');
        add(measure(raw).bytes + 1 + Number(pretty));
      }
      const text = prefix + value(depth + 1);
      if (sorted) sorted.push({ key, text });
      else result += text;
      if (reader.take(close)) break;
      if (!reader.peek()) reader.fail('UNEXPECTED_END', 'JSONが途中で終了しています。');
      if (!reader.take(',')) reader.fail('EXPECTED_COMMA', '要素の間にカンマが必要です。');
      add(1);
      const comma = reader.offset - 1;
      if (reader.peek() === close) reader.fail('TRAILING_COMMA', '末尾に不要なカンマがあります。', comma);
      if (!sorted) result += separator;
    }
    if (sorted) {
      sorted.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      result += sorted.map((m) => m.text).join(separator);
    }
    add(lines[depth]!.length);
    return result + lines[depth] + close;
  }
  try {
    if (bytes > inputLimit) reader.fail('INPUT_TOO_LARGE', '入力が5 MiBを超えています。');
    const output = value(0);
    if (reader.peek()) reader.fail('EXTRA_CONTENT', 'JSONの末尾に余分な内容があります。');
    const warnings = duplicates
      ? [
          diagnostic(
            input,
            firstDuplicate,
            'DUPLICATE_KEY',
            '重複キーが' + duplicates + '件あります。すべて保持しました。',
          ),
        ]
      : [];
    return { ok: true, output, stats: measure(output), warnings };
  } catch (e) {
    if (e instanceof InvalidJson) return { ok: false, error: e.detail };
    throw e;
  }
}
