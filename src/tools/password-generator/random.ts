// 上位の余分なビットを落とし、範囲外の値は剰余を取らずに引き直す。
export function randomBigIntBelow(limit: bigint): bigint {
  if (limit <= 0n) throw new RangeError('Invalid range');
  if (limit === 1n) return 0n;
  const bits = (limit - 1n).toString(2).length;
  const bytes = new Uint8Array(Math.ceil(bits / 8));
  const mask = 255 >>> (bytes.length * 8 - bits);
  for (;;) {
    globalThis.crypto.getRandomValues(bytes);
    bytes[0] = bytes[0]! & mask;
    let value = 0n;
    for (const byte of bytes) value = (value << 8n) | BigInt(byte);
    if (value < limit) return value;
  }
}
