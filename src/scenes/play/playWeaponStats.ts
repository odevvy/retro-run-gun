import {
  effectiveWeapon,
  levelsFor,
  type UpgradeLevels,
} from '../../upgrades';
import { weaponById, type WeaponAmmo, type WeaponId } from '../../weapons';

export function playWeaponStats(
  upgrades: Map<WeaponId, UpgradeLevels>,
  id: WeaponId,
) {
  const def = weaponById(id);
  return effectiveWeapon(def, levelsFor(upgrades, id));
}

export function playAmmoLabel(
  weaponId: WeaponId,
  carry: Map<WeaponId, WeaponAmmo>,
  upgrades: Map<WeaponId, UpgradeLevels>,
): string {
  const def = weaponById(weaponId);
  const stats = playWeaponStats(upgrades, weaponId);
  const ammo = carry.get(weaponId);
  if (!ammo) {
    return def.name;
  }
  if (stats.magSize <= 0) {
    return `${def.name} ${ammo.reserve}`;
  }
  if (ammo.reserve === Number.POSITIVE_INFINITY) {
    return `${def.name} ${ammo.mag}/${stats.magSize}`;
  }
  return `${def.name} ${ammo.mag}/${ammo.reserve}`;
}