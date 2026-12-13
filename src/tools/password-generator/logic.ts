import { randomBigIntBelow } from './random';

export const defaults = {
  length: 20, count: 1, uppercase: true, lowercase: true, digits: true, symbols: true,
  customSymbols: '!@#$%^&*()-_=+[]{};:,.?', excludeAmbiguous: false, excludedCharacters: '',
};
export type PasswordOptions = Readonly<typeof defaults>;
export type Field = keyof PasswordOptions | 'characterTypes';
type Group = { chars: string; mask: number };
type Issue = { field: Field; message: string };

function validate(o: PasswordOptions) {
  const errors: Issue[] = [];
  const groups: Group[] = [];
  if (!Number.isInteger(o.length) || o.length < 8 || o.length > 128)
    errors.push({ field: 'length', message: '文字数は8〜128の整数で指定してください。' });
  if (!Number.isInteger(o.count) || o.count < 1 || o.count > 100)
    errors.push({ field: 'count', message: '生成件数は1〜100の整数で指定してください。' });
  if (!(o.uppercase || o.lowercase || o.digits || o.symbols))
    errors.push({ field: 'characterTypes', message: '使用する文字を1種類以上選択してください。' });
  if (o.symbols && /[^\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(o.customSymbols))
    errors.push({ field: 'customSymbols', message: '半角記号のみ入力してください。' });
  if (o.symbols && !o.customSymbols)
    errors.push({ field: 'customSymbols', message: '使用する記号を入力してください。' });
  if (/[^!-~]/.test(o.excludedCharacters))
    errors.push({ field: 'excludedCharacters', message: '除外する文字には半角英数字または半角記号を入力してください。' });
  if (errors.length) return { errors, groups };

  const excluded = new Set(o.excludedCharacters + (o.excludeAmbiguous ? '0Oo1Il' : ''));
  const types = [
    [o.uppercase, '英大文字', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    [o.lowercase, '英小文字', 'abcdefghijklmnopqrstuvwxyz'],
    [o.digits, '数字', '0123456789'],
    [o.symbols, '記号', o.customSymbols],
  ] as const;
  types.forEach(([enabled, name, alphabet], i) => {
    if (!enabled) return;
    const chars = [...new Set(alphabet)].filter(c => !excluded.has(c)).join('');
    if (!chars) errors.push({ field: 'excludedCharacters', message: '除外後に使える' + name + 'がありません。' });
    groups.push({ chars, mask: 1 << i });
  });
  return { errors, groups };
}

// rows[r][m] は残り r 文字で未使用の文字種 m をすべて満たす接尾辞の数。
export function createSpace(groups: readonly Group[], length: number) {
  const required = groups.reduce((m, g) => m | g.mask, 0);
  const rows = [Array<bigint>(16).fill(0n)];
  rows[0]![0] = 1n;
  for (let r = 1; r <= length; r++) {
    const prev = rows[r - 1]!;
    rows.push(prev.map((_, m) => groups.reduce((n, g) =>
      n + BigInt(g.chars.length) * prev[m & ~g.mask]!, 0n)));
  }
  const total = rows[length]![required]!;
  function unrank(rank: bigint) {
    if (rank < 0n || rank >= total) throw new RangeError('Invalid rank');
    let mask = required;
    let result = '';
    for (let i = length - 1; i >= 0; i--) {
      for (const group of groups) {
        const next = mask & ~group.mask;
        const suffixes = rows[i]![next]!;
        const size = BigInt(group.chars.length) * suffixes;
        // 各文字種の区間を順に飛ばす。接尾辞が0通りの区間もここで除く。
        if (rank >= size) {
          rank -= size;
          continue;
        }
        result += group.chars[Number(rank / suffixes)];
        rank %= suffixes;
        mask = next;
        break;
      }
    }
    return result;
  }
  return { total, unrank };
}

export function strength(total: bigint) {
  const bits = total.toString(2).length - 1;
  const level = bits >= 100 ? 4 : bits >= 80 ? 3 : bits >= 60 ? 2 : 1;
  return { bits, level, label: ['弱い', '普通', '強い', '非常に強い'][level - 1]! };
}

export function generatePasswords(options: PasswordOptions) {
  const { errors, groups } = validate(options);
  if (errors.length) return { ok: false as const, errors };
  if (!globalThis.crypto?.getRandomValues) throw new Error('Web Crypto unavailable');
  const { total, unrank } = createSpace(groups, options.length);
  const passwords = Array.from({ length: options.count }, () => unrank(randomBigIntBelow(total)));
  return { ok: true as const, passwords, strength: strength(total) };
}
