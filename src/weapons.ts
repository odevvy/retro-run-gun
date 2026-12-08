/** Ids used by the inventory, the HUD, and level pickups. */
export type WeaponId = 'deagle' | 'ak47' | 'minigun';

/** Pickups that can be written into a level. The pistol is not one of them. */
export type PickupId = 'ak47' | 'minigun';

export type WeaponAmmo = {
  mag: number;
  /** Rounds outside the magazine. Infinity on the pistol. The minigun belt lives here. */
  reserve: number;
};

/**
 * One row per gun. The pistol row matches the original single-shot feel:
 * 7 rounds, 300 ms between presses, a 1 second reload, no spread.
 */
export type WeaponDef = {
  id: WeaponId;
  /** HUD name. Every letter has a glyph in the pixel font. */
  name: string;
  slot: 1 | 2 | 3;
  /** Held fire repeats. The pistol stays one shot per press. */
  auto: boolean;
  cooldownMs: number;
  /** 0 when the gun has no magazine. */
  magSize: number;
  /** 0 when the gun does not reload. */
  reloadMs: number;
  reserve: number;
  /** Random vertical muzzle offset in pixels. 0 is a straight shot. */
  spreadPx: number;
  /** Hold time before the first round. 0 fires on the press. */
  spinMs: number;
  /** Run-speed scale while rounds are actually leaving the gun. */
  moveScale: number;
  bulletSpeed: number;
  recoilPx: number;
  recoilMs: number;
  /** Sprite center relative to the player center, before facing and recoil. */
  offsetX: number;
  offsetY: number;
  gunW: number;
  gunH: number;
  texture: string;
};

export const WEAPONS: readonly WeaponDef[] = [
  {
    id: 'deagle',
    name: 'DEAGLE',
    slot: 1,
    auto: false,
    cooldownMs: 300,
    magSize: 7,
    reloadMs: 1000,
    reserve: Number.POSITIVE_INFINITY,
    spreadPx: 0,
    spinMs: 0,
    moveScale: 1,
    bulletSpeed: 420,
    recoilPx: 2,
    recoilMs: 80,
    offsetX: 9,
    offsetY: 2,
    gunW: 12,
    gunH: 6,
    texture: 'gun',
  },
  {
    id: 'ak47',
    name: 'AK47',
    slot: 2,
    auto: true,
    cooldownMs: 100,
    magSize: 30,
    reloadMs: 1500,
    reserve: 120,
    spreadPx: 2,
    spinMs: 0,
    moveScale: 1,
    bulletSpeed: 420,
    recoilPx: 1,
    recoilMs: 40,
    offsetX: 11,
    offsetY: 2,
    gunW: 18,
    gunH: 6,
    texture: 'ak47',
  },
  {
    id: 'minigun',
    name: 'MINIGUN',
    slot: 3,
    auto: true,
    cooldownMs: 50,
    magSize: 0,
    reloadMs: 0,
    reserve: 300,
    spreadPx: 0,
    spinMs: 400,
    moveScale: 0.75,
    bulletSpeed: 420,
    recoilPx: 1,
    recoilMs: 30,
    offsetX: 12,
    offsetY: 1,
    gunW: 20,
    gunH: 8,
    texture: 'minigun',
  },
];

export const WEAPON_ORDER: readonly WeaponId[] = ['deagle', 'ak47', 'minigun'];

export function weaponById(id: WeaponId): WeaponDef {
  const found = WEAPONS.find((weapon) => weapon.id === id);
  if (!found) {
    throw new Error(`Unknown weapon ${id}`);
  }
  return found;
}

export function freshAmmo(def: WeaponDef): WeaponAmmo {
  return { mag: def.magSize, reserve: def.reserve };
}

/** Builds a full magazine or belt from upgraded sizes. */
export function ammoFromEffective(magSize: number, reserve: number): WeaponAmmo {
  if (magSize > 0) {
    return { mag: magSize, reserve };
  }
  return { mag: 0, reserve };
}
