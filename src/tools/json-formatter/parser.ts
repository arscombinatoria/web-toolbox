import type { JsonDiagnostic } from './types';

export function diagnostic(input: string, offset: number, code: string, message: string): JsonDiagnostic {
  let line = 1,
    column = 1;
  for (let i = 0; i < offset; i++) {
    const c = input[i];
    if (c === '\r' || c === '\n') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      line++;
      column = 1;
    } else {
      if (input.codePointAt(i)! > 65535) i++;
      column++;
    }
  }
  return { line, column, offset, code, message };
}

export class InvalidJson extends Error {
  readonly detail: JsonDiagnostic;
  constructor(detail: JsonDiagnostic) {
    super(detail.message);
    this.detail = detail;
  }
}

// Keep the original spelling of every scalar, including escapes and large numbers.
export class Reader {
  readonly input: string;
  offset = 0;
  private number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  constructor(input: string) {
    this.input = input;
  }
  fail(code: string, message: string, at = this.offset): never {
    throw new InvalidJson(diagnostic(this.input, at, code, message));
  }
  peek() {
    while (this.offset < this.input.length && /[ \t\r\n]/.test(this.input[this.offset]!)) this.offset++;
    return this.input[this.offset];
  }
  take(c: string) {
    if (this.peek() !== c) return false;
    this.offset++;
    return true;
  }
  string() {
    const start = this.offset++;
    while (this.offset < this.input.length) {
      const c = this.input[this.offset++]!;
      if (c === '"') return this.input.slice(start, this.offset);
      if (c < ' ')
        this.fail('INVALID_STRING', '文字列内の制御文字はエスケープしてください。', this.offset - 1);
      if (c === '\\') {
        const escape = this.input[this.offset++];
        if (escape === 'u' && /^[\da-fA-F]{4}$/.test(this.input.slice(this.offset, this.offset + 4)))
          this.offset += 4;
        else if (!escape || !'"\\/bfnrt'.includes(escape))
          this.fail('INVALID_ESCAPE', 'エスケープ文字が不正です。', this.offset - 2);
      }
    }
    return this.fail('INVALID_STRING', '文字列が正しく閉じられていません。');
  }
  scalar() {
    const c = this.peek();
    if (!c) return this.fail('UNEXPECTED_END', 'JSONが途中で終了しています。');
    if (c === '"') return this.string();
    if (/[-0-9]/.test(c)) {
      this.number.lastIndex = this.offset;
      const match = this.number.exec(this.input);
      if (!match || /[.eE0-9]/.test(this.input[this.number.lastIndex] ?? ''))
        return this.fail('INVALID_NUMBER', '数値の形式が不正です。');
      this.offset = this.number.lastIndex;
      return match[0];
    }
    for (const word of ['true', 'false', 'null']) {
      if (this.input.startsWith(word, this.offset)) {
        this.offset += word.length;
        return word;
      }
    }
    return this.fail('UNEXPECTED_TOKEN', '使用できない文字があります。');
  }
}
