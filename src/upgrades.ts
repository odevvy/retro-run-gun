import type { WeaponDef, WeaponId } from './weapons';
import { weaponById } from './weapons';

export type UpgradeKind = 'damage' | 'fireRate' | 'mag' | 'reload';

export const UPGRADE_KINDS: readonly UpgradeKind[] = [
  'damage',
  'fireRate',
  'mag',
  'reload',
];

export const UPGRADE_LABEL: Record<UpgradeKind, string> = {
  damage: 'DMG',
  fireRate: 'RATE',
  mag: 'MAG',
  reload: 'RELOAD',
};

export const UPGRADE_DESC: Record<UpgradeKind, string> = {
  damage: 'More damage per bullet',
  fireRate: 'Shoots faster',
  mag: 'Bigger magazine',
  reload: 'Reloads faster',
};

/** Levels bought per gun. All start at 0. */
export type UpgradeLevels = Record<UpgradeKind, number>;

export const MAX_UPGRADE_LEVEL = 3;

export function emptyUpgrades(): UpgradeLevels {
  return { damage: 0, fireRate: 0, mag: 0, reload: 0 };
}

const BASE_COST: Record<UpgradeKind, number> = {
  damage: 40,
  fireRate: 45,
  mag: 50,
  reload: 45,
};

/** Cost to buy `targetLevel` (1-based). Rising: 40, 80, 120 for damage at base 40. */
export function upgradeCost(kind: UpgradeKind, targetLevel: number): number {
  if (targetLevel < 1 || targetLevel > MAX_UPGRADE_LEVEL) {
    return Number.POSITIVE_INFINITY;
  }
  return BASE_COST[kind] * targetLevel;
}

export function upgradeApplies(def: WeaponDef, kind: UpgradeKind): boolean {
  if (kind === 'reload' && def.reloadMs <= 0) {
    return false;
  }
  if (kind === 'mag' && def.magSize <= 0 && def.id !== 'minigun') {
    return false;
  }
  return true;
}

export type EffectiveWeapon = {
  damage: number;
  cooldownMs: number;
  magSize: number;
  reloadMs: number;
  reserve: number;
};

/** Applies owned upgrade levels on top of the base weapon row. */
export function effectiveWeapon(def: WeaponDef, levels: UpgradeLevels): EffectiveWeapon {
  const magStep = def.id === 'ak47' ? 3 : def.id === 'deagle' ? 1 : 50;
  const magSize =
    def.magSize > 0 ? def.magSize + levels.mag * magStep : 0;
  const reserve =
    def.id === 'minigun'
      ? def.reserve + levels.mag * magStep
      : def.reserve;
  const cooldownMs = Math.max(
    40,
    Math.round(def.cooldownMs * 0.85 ** levels.fireRate),
  );
  const reloadMs =
    def.reloadMs > 0
      ? Math.max(200, Math.round(def.reloadMs * 0.8 ** levels.reload))
      : 0;
  return {
    damage: 1 + levels.damage,
    cooldownMs,
    magSize,
    reloadMs,
    reserve,
  };
}

export function levelsFor(
  store: ReadonlyMap<WeaponId, UpgradeLevels>,
  id: WeaponId,
): UpgradeLevels {
  return store.get(id) ?? emptyUpgrades();
}

export function weaponName(id: WeaponId): string {
  return weaponById(id).name;
}