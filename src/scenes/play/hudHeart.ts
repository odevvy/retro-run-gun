import Phaser from 'phaser';

/** Symmetric HUD heart sprite size (game pixels). */
export const HEART_SPRITE_W = 7;
export const HEART_SPRITE_H = 6;

const HEART_ROWS: readonly string[] = [
  '.##.##.',
  '#######',
  '#######',
  '.#####.',
  '..###..',
  '...#...',
];

function heartFill(filled: boolean, flash: boolean, filledPix: boolean): number {
  if (!filledPix) {
    return 0;
  }
  if (flash && filled) {
    return 0xffffff;
  }
  if (flash && !filled) {
    return 0x8fce62;
  }
  return filled ? 0xe23d3d : 0x3a2c32;
}

export function drawHudHeart(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  filled: boolean,
  flash = false,
): void {
  for (let row = 0; row < HEART_ROWS.length; row += 1) {
    const line = HEART_ROWS[row] ?? '';
    for (let col = 0; col < HEART_SPRITE_W; col += 1) {
      if (line[col] !== '#') {
        continue;
      }
      const color = heartFill(filled, flash, true);
      gfx.fillStyle(color, 1);
      gfx.fillRect(x + col, y + row, 1, 1);
    }
  }
}

/** Opaque mask rows for mirror proof (`.` transparent, `#` ink). */
export function hudHeartMaskRows(): readonly string[] {
  return HEART_ROWS;
}

export function heartMaskMirrorOk(rows: readonly string[]): boolean {
  for (const row of rows) {
    const rev = row.split('').reverse().join('');
    if (row !== rev) {
      return false;
    }
  }
  return true;
}

export function heartMaskPng16xDataUrl(filled = true): string {
  const scale = 16;
  const off = document.createElement('canvas');
  off.width = HEART_SPRITE_W * scale;
  off.height = HEART_SPRITE_H * scale;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return '';
  }
  ctx.imageSmoothingEnabled = false;
  const color = filled ? '#e23d3d' : '#3a2c32';
  for (let row = 0; row < HEART_ROWS.length; row += 1) {
    const line = HEART_ROWS[row] ?? '';
    for (let col = 0; col < HEART_SPRITE_W; col += 1) {
      if (line[col] !== '#') {
        continue;
      }
      ctx.fillStyle = color;
      ctx.fillRect(col * scale, row * scale, scale, scale);
    }
  }
  return off.toDataURL('image/png');
}