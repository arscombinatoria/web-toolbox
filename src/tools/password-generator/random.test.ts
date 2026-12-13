import { expect, it, vi } from 'vitest';
import { randomBigIntBelow } from './random';

it('上位ビットを落として範囲外を棄却する', () => {
  const fill = vi.fn().mockImplementationOnce((a: Uint8Array) => a.fill(255))
    .mockImplementationOnce((a: Uint8Array) => a.fill(0xf9));
  vi.stubGlobal('crypto', { getRandomValues: fill });
  try {
    expect(() => randomBigIntBelow(0n)).toThrow(RangeError);
    expect(randomBigIntBelow(1n)).toBe(0n);
    expect(randomBigIntBelow(10n)).toBe(9n);
    expect(fill).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
