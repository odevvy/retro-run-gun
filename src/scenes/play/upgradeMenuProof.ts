// @ts-nocheck
import { emptyUpgrades, weaponName } from '../../upgrades';
import type { PlayScene } from '../PlayScene';
import { upgradeMenuRows } from './upgradeMenu';

const MIN_MENU_PAD = 4;

function boxFromText(node: Phaser.GameObjects.BitmapText): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const b = node.getBounds();
  return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
}

export function validateUpgradeMenuLayout(scene: PlayScene): string[] {
  const errors: string[] = [];
  const layout = scene.lastUpgradeMenuLayout;
  if (!layout) {
    return ['upgrade menu layout metrics missing (menu not drawn?)'];
  }
  const innerLeft = layout.panelX + 1;
  const innerRight = layout.panelX + layout.panelW - 1;
  const innerTop = layout.panelY + 1;
  const innerBottom = layout.innerBottom;

  for (const child of scene.menuLabels.list) {
    if (!(child instanceof Phaser.GameObjects.BitmapText)) {
      continue;
    }
    const b = boxFromText(child);
    if (b.left < innerLeft + MIN_MENU_PAD) {
      errors.push(`menu text "${child.text}" left ${b.left} < ${innerLeft + MIN_MENU_PAD}`);
    }
    if (b.right > innerRight - MIN_MENU_PAD) {
      errors.push(`menu text "${child.text}" right ${b.right} > ${innerRight - MIN_MENU_PAD}`);
    }
    if (b.top < innerTop + MIN_MENU_PAD) {
      errors.push(`menu text "${child.text}" top ${b.top} < ${innerTop + MIN_MENU_PAD}`);
    }
    if (b.bottom > innerBottom - MIN_MENU_PAD) {
      errors.push(
        `menu text "${child.text}" bottom ${b.bottom} > innerBottom ${innerBottom - MIN_MENU_PAD}`,
      );
    }
  }

  return errors;
}

export function validateUpgradeMenuOwnedWeapons(scene: PlayScene): string[] {
  scene.syncOwnedWeapons();
  const owned = scene.listOwnedWeaponIds();
  const errors: string[] = [];
  for (const id of owned) {
    const header = weaponName(id);
    const found = scene.menuLabels.list.some(
      (c) => c instanceof Phaser.GameObjects.BitmapText && c.text === header,
    );
    if (!found) {
      errors.push(`owned weapon ${id} missing section header "${header}" in menu`);
    }
  }
  if (owned.includes('ak47') && upgradeMenuRows(scene).every((r) => r.weaponId !== 'ak47')) {
    errors.push('AK47 in carry but no AK47 upgrade rows');
  }
  return errors;
}

export function grantAk47ForMenuProof(scene: PlayScene): void {
  const stats = scene.weaponStats('ak47');
  scene.carry.set('ak47', { mag: stats.magSize, reserve: stats.reserve });
  if (!scene.upgrades.has('ak47')) {
    scene.upgrades.set('ak47', emptyUpgrades());
  }
  scene.syncOwnedWeapons();
  scene.equip('ak47');
}