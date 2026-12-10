// @ts-nocheck
import { emptyUpgrades, weaponName } from '../../upgrades';
import type { PlayScene } from '../PlayScene';
import { drawPlayUpgradeMenu, upgradeMenuRows } from './upgradeMenu';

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

export function measureUpgradeMenuInk(scene: PlayScene): NonNullable<PlayScene['lastUpgradeMenuInkMetrics']> {
  return (
    scene.lastUpgradeMenuInkMetrics ?? {
      deagleIconCenterY: 0,
      deagleNameInkCenterY: 0,
      deagleIconDeltaY: 0,
      selectedRow: null,
    }
  );
}

/** Every upgrade row: highlight bar must hug Silkscreen ink (±0px). */
export function validateUpgradeMenuRowHighlightInk(scene: PlayScene): string[] {
  if (!scene.menuOpen) {
    return ['upgrade menu must be open'];
  }
  const rows = upgradeMenuRows(scene);
  const savedCursor = scene.menuCursor;
  const savedScroll = scene.menuScrollY;
  const errors: string[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    scene.menuCursor = i;
    drawPlayUpgradeMenu(scene);
    const sel = scene.lastUpgradeMenuInkMetrics?.selectedRow;
    if (!sel) {
      errors.push(`row ${i}: missing selected-row ink metrics`);
      continue;
    }
    if (sel.gapTop !== 0 || sel.gapBottom !== 0) {
      errors.push(
        `${sel.label}: highlight gapTop=${sel.gapTop} gapBottom=${sel.gapBottom}`,
      );
    }
  }
  scene.menuCursor = savedCursor;
  scene.menuScrollY = savedScroll;
  drawPlayUpgradeMenu(scene);
  return errors;
}

export function measureUpgradeMenuRowHighlightGaps(
  scene: PlayScene,
): { label: string; gapTop: number; gapBottom: number }[] {
  if (!scene.menuOpen) {
    return [];
  }
  const rows = upgradeMenuRows(scene);
  const savedCursor = scene.menuCursor;
  const savedScroll = scene.menuScrollY;
  const out: { label: string; gapTop: number; gapBottom: number }[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    scene.menuCursor = i;
    drawPlayUpgradeMenu(scene);
    const sel = scene.lastUpgradeMenuInkMetrics?.selectedRow;
    out.push({
      label: sel?.label ?? `row${i}`,
      gapTop: sel?.gapTop ?? -1,
      gapBottom: sel?.gapBottom ?? -1,
    });
  }
  scene.menuCursor = savedCursor;
  scene.menuScrollY = savedScroll;
  drawPlayUpgradeMenu(scene);
  return out;
}

export function validateUpgradeMenuDeagleIconInk(scene: PlayScene): string[] {
  const m = scene.lastUpgradeMenuInkMetrics;
  if (!m) {
    return ['upgrade menu ink metrics missing'];
  }
  if (Math.abs(m.deagleIconDeltaY) > 0.01) {
    return [
      `DEAGLE icon centerY ${m.deagleIconCenterY} vs name ink centerY ${m.deagleNameInkCenterY} (delta ${m.deagleIconDeltaY})`,
    ];
  }
  return [];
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