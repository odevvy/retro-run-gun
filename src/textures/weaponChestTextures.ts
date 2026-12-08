import Phaser from 'phaser';

/** Weapon pickup sprites: 12×8, one solid shape (no internal transparent rows). */
const CHEST_W = 12;
const CHEST_H = 8;

const CHEST_BASE: Record<string, number> = {
  L: 0xb07840,
  H: 0x7a4f28,
  B: 0x3f2816,
  D: 0x1a1008,
  G: 0xf2d56b,
};

const AK_CHEST_PIXELS = [
  'LLLLLLLLLLLL',
  'YYYLLGGLLLLL',
  'LLLLLLGGLLLL',
  'HHHHHHHHHHHH',
  'BBBBBBBBBBBB',
  'DDDDDDDDDDDD',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
] as const;

const MINI_CHEST_PIXELS = [
  'LLLLLLLLLLLL',
  'LLSSLLGGLLLL',
  'LLLLLLGGLLLL',
  'HHHHHHHHHHHH',
  'BBBBBBBBBBBB',
  'DDDDDDDDDDDD',
  'BBBBBBBBBBBB',
  'BBBBBBBBBBBB',
] as const;

function stampNearest(textures: Phaser.Textures.TextureManager, key: string): void {
  if (!textures.exists(key)) {
    return;
  }
  textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
}

function blitChest(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Record<string, number>,
): void {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x += 1) {
      const color = palette[row[x] ?? ''];
      if (color === undefined) {
        continue;
      }
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function addChestTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  rows: readonly string[],
  palette: Record<string, number>,
): void {
  const canvas = document.createElement('canvas');
  canvas.width = CHEST_W;
  canvas.height = CHEST_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create chest pickup canvas');
  }
  ctx.imageSmoothingEnabled = false;
  blitChest(ctx, rows, palette);
  if (textures.exists(key)) {
    textures.remove(key);
  }
  textures.addCanvas(key, canvas);
  stampNearest(textures, key);
}

export function registerWeaponChestTextures(
  textures: Phaser.Textures.TextureManager,
): void {
  addChestTexture(textures, 'pick-ak', AK_CHEST_PIXELS, {
    ...CHEST_BASE,
    Y: 0xf2c14a,
  });
  addChestTexture(textures, 'pick-mini', MINI_CHEST_PIXELS, {
    ...CHEST_BASE,
    S: 0xd0dce8,
  });
}