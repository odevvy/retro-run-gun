import Phaser from 'phaser';

/** Weapon pickup sprites: 12×8, one solid shape (no internal transparent rows). */
export const CHEST_W = 12;
export const CHEST_H = 8;

const PALETTE = {
  /** 1px outline */
  O: 0x1a1008,
  /** Lid dome highlight */
  H: 0xd8a050,
  /** Wood face */
  W: 0xb07840,
  /** Horizontal plank groove */
  B: 0x3f2816,
  /** Lid/base seam */
  m: 0x281810,
  /** Iron band */
  M: 0x5a6470,
  /** Bottom metal rim */
  R: 0x6a7484,
  /** Lock clasp */
  G: 0xf2d56b,
  /** Keyhole */
  K: 0x1a1008,
  /** AK trim */
  Y: 0xf2c14a,
  /** Minigun trim */
  S: 0xd0dce8,
  /** Open cavity */
  I: 0x120c08,
} as const;

/** Shared closed body (mirror-symmetric each row). */
const CLOSED_ROWS = [
  'OOWWHHHHWWOO',
  'OWWMWWWWMWWO',
  'OWWMWGGWMWWO',
  'OmmmGKKGmmmO',
  'OWBMWGGWMBWO',
  'OWBMBWWBMBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
] as const;

const AK_CLOSED_ROWS = [
  'OOWWHHHHWWOO',
  'OWYMWWWWMYWO',
  'OWWMWGGWMWWO',
  'OmmmGKKGmmmO',
  'OWBMWGGWMBWO',
  'OWBMBWWBMBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
] as const;

const MINI_CLOSED_ROWS = [
  'OOWWHHHHWWOO',
  'OWSMWWWWMSWO',
  'OWWMWGGWMWWO',
  'OmmmGKKGmmmO',
  'OWBMWGGWMBWO',
  'OWBMBWWBMBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
] as const;

/** Looted: lid swung back, dark cavity (same footprint). */
const OPEN_ROWS = [
  'OOWWHHHHWWOO',
  'OWWWWWWWWWWO',
  'OWWIIIIIIWWO',
  'OWIIIIIIIIWO',
  'OWIIIIIIIIWO',
  'OWBIIIIIIBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
] as const;

const AK_OPEN_ROWS = [
  'OOWWHHHHWWOO',
  'OWYWWWWWWYWO',
  'OWWIIIIIIWWO',
  'OWIIIIIIIIWO',
  'OWIIIIIIIIWO',
  'OWBIIIIIIBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
] as const;

const MINI_OPEN_ROWS = [
  'OOWWHHHHWWOO',
  'OWWSWWWWSWWO',
  'OWWIIIIIIWWO',
  'OWIIIIIIIIWO',
  'OWIIIIIIIIWO',
  'OWBIIIIIIBWO',
  'OWBMBWWBMBWO',
  'ORRRRRRRRRRO',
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
): void {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x] ?? '';
      const color = PALETTE[ch as keyof typeof PALETTE];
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
): void {
  const canvas = document.createElement('canvas');
  canvas.width = CHEST_W;
  canvas.height = CHEST_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not create chest pickup canvas');
  }
  ctx.imageSmoothingEnabled = false;
  blitChest(ctx, rows);
  if (textures.exists(key)) {
    textures.remove(key);
  }
  textures.addCanvas(key, canvas);
  stampNearest(textures, key);
}

/** Proof: each chest row is mirror-symmetric across the vertical midline. */
export function validateWeaponChestSymmetry(
  rows: readonly string[],
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (rows.length !== CHEST_H) {
    errors.push(`expected ${CHEST_H} rows, got ${rows.length}`);
  }
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    if (row.length !== CHEST_W) {
      errors.push(`row ${y}: width ${row.length} !== ${CHEST_W}`);
      continue;
    }
    for (let x = 0; x < CHEST_W / 2; x += 1) {
      const left = row[x];
      const right = row[CHEST_W - 1 - x];
      if (left !== right) {
        errors.push(`row ${y}: x${x}=${left} != x${CHEST_W - 1 - x}=${right}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function validateAllWeaponChestArt(): string[] {
  const sets: readonly (readonly string[])[] = [
    CLOSED_ROWS,
    AK_CLOSED_ROWS,
    MINI_CLOSED_ROWS,
    OPEN_ROWS,
    AK_OPEN_ROWS,
    MINI_OPEN_ROWS,
  ];
  const errors: string[] = [];
  for (const rows of sets) {
    const result = validateWeaponChestSymmetry(rows);
    if (!result.ok) {
      errors.push(...result.errors);
    }
  }
  return errors;
}

export function registerWeaponChestTextures(
  textures: Phaser.Textures.TextureManager,
): void {
  addChestTexture(textures, 'pick-ak', AK_CLOSED_ROWS);
  addChestTexture(textures, 'pick-mini', MINI_CLOSED_ROWS);
  addChestTexture(textures, 'pick-ak-open', AK_OPEN_ROWS);
  addChestTexture(textures, 'pick-mini-open', MINI_OPEN_ROWS);
}