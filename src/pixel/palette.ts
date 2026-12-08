/** Shared 16-bit jungle ops palette. `.` is transparent when stamping. */
const HEX: Record<string, number> = {
  k: 0x1a1824,
  n: 0x2c3544,
  b: 0x4a5a6a,
  s: 0xc49a6c,
  t: 0x8a6848,
  r: 0xc43c34,
  o: 0x4a5a32,
  g: 0x6a9a48,
  w: 0x8a6a44,
  m: 0x9aa4ac,
  y: 0xd4aa44,
  h: 0xe8dcc8,
  d: 0x3a2818,
  a: 0xa08050,
  e: 0x5a6834,
  i: 0x6a7480,
  p: 0x8fce62,
  u: 0x4d6b38,
  c: 0x7ee0f2,
};

export function paletteColor(ch: string): number | null {
  if (ch === '.') {
    return null;
  }
  const color = HEX[ch];
  return color === undefined ? null : color;
}

export const SKY_TOP = 0x5a7a94;
export const SKY_BOT = 0x9ab4c4;