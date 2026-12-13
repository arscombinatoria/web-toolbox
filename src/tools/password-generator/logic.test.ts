import { expect, it } from 'vitest';
import { createSpace, defaults, generatePasswords, strength } from './logic';

it('小さい集合を全列挙し、有効な文字列と番号が一対一になる', () => {
  const space = createSpace([{ chars: 'AB', mask: 1 }, { chars: '1', mask: 4 }], 3);
  const expected = [...'AB1'].flatMap(a => [...'AB1'].flatMap(b => [...'AB1'].map(c => a + b + c)))
    .filter(s => /[AB]/.test(s) && s.includes('1'));
  expect(space.total).toBe(BigInt(expected.length));
  expect(expected.map((_, i) => space.unrank(BigInt(i)))).toEqual(expected);
  expect(() => space.unrank(space.total)).toThrow(RangeError);
});

it('初期条件の組み合わせ数は包除原理の計算値と一致する', () => {
  const space = createSpace([26, 26, 10, 23].map((n, i) => ({ chars: 'x'.repeat(n), mask: 1 << i })), 20);
  expect(space.total).toBe(354689946188576024249527795829276265600n);
});

it('全15パターンで指定文字種だけを必ず含む', () => {
  for (let mask = 1; mask < 16; mask++) {
    const flags = [1, 2, 4, 8].map(bit => Boolean(mask & bit));
    const result = generatePasswords({ ...defaults, length: 8, uppercase: flags[0]!, lowercase: flags[1]!,
      digits: flags[2]!, symbols: flags[3]!, customSymbols: '!!' });
    if (!result.ok) throw new Error('生成失敗');
    const password = result.passwords[0]!;
    expect(password.length).toBe(8);
    expect([/[A-Z]/, /[a-z]/, /[0-9]/, /!/].map(re => re.test(password))).toEqual(flags);
  }
});

it('最大条件と除外指定', () => {
  const result = generatePasswords({ ...defaults, count: 100, length: 128, excludedCharacters: 'A!A', excludeAmbiguous: true });
  if (!result.ok) throw new Error('生成失敗');
  expect(result.passwords).toHaveLength(100);
  for (const password of result.passwords) expect(password).toMatch(/^[^A!0Oo1Il]{128}$/);
});

it('重複した記号だけでも終了する', () => {
  const result = generatePasswords({ ...defaults, uppercase: false, lowercase: false, digits: false, customSymbols: '!!!', count: 2 });
  expect(result).toMatchObject({ passwords: ['!'.repeat(20), '!'.repeat(20)], strength: { bits: 0 } });
});

it.each([{ length: 7 }, { length: 129 }, { length: 8.5 }, { length: NaN }, { count: 0 }, { count: 101 },
  { uppercase: false, lowercase: false, digits: false, symbols: false },
  { customSymbols: '' }, { customSymbols: 'a' }, { customSymbols: '！' }, { excludedCharacters: ' ' },
  { excludedCharacters: '0123456789' }])('不正条件 %j', changes => {
  expect(generatePasswords({ ...defaults, ...changes }).ok).toBe(false);
});

it.each([60, 80, 100])('強度の境界 %i', bits => {
  const n = 1n << BigInt(bits);
  expect(strength(n - 1n).level).toBe(strength(n).level - 1);
  expect(strength(n - 1n).bits).toBe(bits - 1);
});
