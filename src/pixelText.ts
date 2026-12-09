import Phaser from 'phaser';

/**
 * 3×5 pixel glyphs. Each row is three bits, high bit on the left.
 * Characters used by the HUD, the game-over card, and the level-clear card.
 */
const FONT: Record<string, readonly number[]> = {
  '0': [0b111, 0b101, 0b101, 0b101, 0b111],
  '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b111, 0b001, 0b111, 0b100, 0b111],
  '3': [0b111, 0b001, 0b111, 0b001, 0b111],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001],
  '5': [0b111, 0b100, 0b111, 0b001, 0b111],
  '6': [0b111, 0b100, 0b111, 0b101, 0b111],
  '7': [0b111, 0b001, 0b010, 0b010, 0b010],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111],
  '9': [0b111, 0b101, 0b111, 0b001, 0b111],
  '/': [0b001, 0b001, 0b010, 0b100, 0b100],
  $: [0b111, 0b101, 0b111, 0b100, 0b111],
  ':': [0b000, 0b010, 0b000, 0b010, 0b000],
  W: [0b101, 0b101, 0b101, 0b101, 0b111],
  F: [0b111, 0b100, 0b110, 0b100, 0b100],
  A: [0b010, 0b101, 0b111, 0b101, 0b101],
  B: [0b110, 0b101, 0b110, 0b101, 0b110],
  C: [0b111, 0b100, 0b100, 0b100, 0b111],
  D: [0b110, 0b101, 0b101, 0b101, 0b110],
  E: [0b111, 0b100, 0b110, 0b100, 0b111],
  G: [0b111, 0b100, 0b101, 0b101, 0b111],
  I: [0b111, 0b010, 0b010, 0b010, 0b111],
  K: [0b101, 0b101, 0b110, 0b101, 0b101],
  L: [0b100, 0b100, 0b100, 0b100, 0b111],
  M: [0b101, 0b111, 0b111, 0b101, 0b101],
  N: [0b101, 0b111, 0b101, 0b101, 0b101],
  O: [0b111, 0b101, 0b101, 0b101, 0b111],
  P: [0b110, 0b101, 0b110, 0b100, 0b100],
  R: [0b110, 0b101, 0b110, 0b101, 0b101],
  S: [0b111, 0b100, 0b111, 0b001, 0b111],
  T: [0b111, 0b010, 0b010, 0b010, 0b010],
  U: [0b101, 0b101, 0b101, 0b101, 0b111],
  V: [0b101, 0b101, 0b101, 0b101, 0b010],
  Y: [0b101, 0b101, 0b010, 0b010, 0b010],
  ' ': [0b000, 0b000, 0b000, 0b000, 0b000],
  a: [0b010, 0b001, 0b111, 0b101, 0b111],
  b: [0b100, 0b100, 0b110, 0b101, 0b110],
  e: [0b000, 0b111, 0b100, 0b111, 0b111],
  i: [0b010, 0b000, 0b010, 0b010, 0b010],
  k: [0b101, 0b110, 0b100, 0b110, 0b101],
  l: [0b100, 0b100, 0b100, 0b100, 0b111],
  o: [0b000, 0b111, 0b101, 0b101, 0b111],
  p: [0b110, 0b101, 0b110, 0b100, 0b100],
  s: [0b011, 0b100, 0b110, 0b001, 0b110],
  t: [0b010, 0b111, 0b010, 0b010, 0b011],
  u: [0b000, 0b101, 0b101, 0b101, 0b111],
};

const GLYPH_W = 3;
const GLYPH_ADVANCE = 4;

/** Width of a string in game pixels, including the gap after the last glyph. */
export function pixelTextWidth(text: string): number {
  return text.length * GLYPH_ADVANCE;
}

function stamp(
  g: Phaser.GameObjects.Graphics,
  text: string,
  x: number,
  y: number,
  color: number,
): void {
  g.fillStyle(color, 1);
  let cursor = x;
  for (const char of text) {
    const rows = FONT[char];
    if (!rows) {
      cursor += GLYPH_ADVANCE;
      continue;
    }
    for (let row = 0; row < rows.length; row += 1) {
      const bits = rows[row] ?? 0;
      for (let col = 0; col < GLYPH_W; col += 1) {
        if ((bits & (1 << (GLYPH_W - 1 - col))) !== 0) {
          g.fillRect(cursor + col, y + row, 1, 1);
        }
      }
    }
    cursor += GLYPH_ADVANCE;
  }
}

/** Draws pixel text with a one-pixel shadow. Coordinates are in game pixels. */
export function drawPixelText(
  g: Phaser.GameObjects.Graphics,
  text: string,
  x: number,
  y: number,
  color: number,
): void {
  stamp(g, text, x + 1, y + 1, 0x0e1016);
  stamp(g, text, x, y, color);
}
