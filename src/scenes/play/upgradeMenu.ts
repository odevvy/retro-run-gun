// @ts-nocheck
import Phaser from 'phaser';
import { GAME_WIDTH } from '../../constants';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../../gameText';
import { layoutMoneyRowRight } from '../../ui/moneyDisplay';
import {
  ensureMenuWeaponIconTexture,
  menuWeaponIconOpaqueInkRows,
} from '../../ui/menuWeaponIcon';
import {
  UPGRADE_FOOTER_DESC_GAP,
  UPGRADE_FOOTER_PAD,
  UPGRADE_HEADER_H,
  UPGRADE_PANEL_H,
  UPGRADE_PANEL_PAD,
  UPGRADE_PANEL_W,
  UPGRADE_PANEL_X,
  UPGRADE_PANEL_Y,
  UPGRADE_ROW_H,
  UPGRADE_SECTION_GAP,
  UPGRADE_VIEW_TOP_OFFSET,
  upgradeHeaderNameX,
  upgradeMoneyRowRightX,
  upgradePanelInnerBottom,
  upgradeRowTextY,
  upgradeTitleRowTop,
} from '../../ui/upgradeMenuLayout';
import {
  effectiveWeapon,
  levelsFor,
  MAX_UPGRADE_LEVEL,
  upgradeApplies,
  upgradeCost,
  UPGRADE_DESC,
  UPGRADE_KINDS,
  UPGRADE_LABEL,
  weaponName,
  type UpgradeKind,
} from '../../upgrades';
import { weaponById, type WeaponId } from '../../weapons';
import type { PlayScene } from '../PlayScene';

const ROW_HIGHLIGHT_BAR_PAD = 2;
/** Opaque Silkscreen ink rows on the live canvas at 1× (measured; not font bounds). */
const ROW_CANVAS_INK_TOP_OFFSET = 5;
const ROW_CANVAS_INK_BOTTOM_OFFSET = 9;

export function upgradeMenuRows(
  scene: PlayScene,
): { weaponId: WeaponId; kind: UpgradeKind }[] {
  const rows: { weaponId: WeaponId; kind: UpgradeKind }[] = [];
  for (const weaponId of scene.listOwnedWeaponIds()) {
    const def = weaponById(weaponId);
    for (const kind of UPGRADE_KINDS) {
      if (upgradeApplies(def, kind)) {
        rows.push({ weaponId, kind });
      }
    }
  }
  return rows;
}

export function createPlayUpgradeMenu(scene: PlayScene): void {
  scene.menuGfx = scene.add.graphics().setScrollFactor(0).setDepth(28).setVisible(false);
  scene.menuLabels = scene.add.container(0, 0).setScrollFactor(0).setDepth(29).setVisible(false);
}

export function drawPlayUpgradeMenu(scene: PlayScene): void {
  scene.syncOwnedWeapons();
  const g = scene.menuGfx;
  g.clear();
  scene.menuLabels.removeAll(true);
  const panelX = UPGRADE_PANEL_X;
  const panelY = UPGRADE_PANEL_Y;
  const panelW = UPGRADE_PANEL_W;
  const panelH = UPGRADE_PANEL_H;
  g.fillStyle(0xf4f4f4, 1);
  g.fillRect(panelX, panelY, panelW, panelH);
  g.fillStyle(0x0e1016, 1);
  g.fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);

  const titleRow = upgradeTitleRowTop();
  const title = 'UPGRADES';
  scene.menuLabels.add(
    addGameText(
      scene,
      Math.round((GAME_WIDTH - gameTextWidth(scene, title)) / 2),
      titleRow,
      title,
      0x8fce62,
    ),
  );
  layoutMoneyRowRight(
    scene,
    upgradeMoneyRowRightX(),
    titleRow,
    scene.money,
    0xf2c14a,
    g,
    scene.menuLabels,
  );

  const rows = upgradeMenuRows(scene);
  const viewTop = panelY + UPGRADE_VIEW_TOP_OFFSET;
  const hintY = panelY + panelH - UPGRADE_FOOTER_PAD - SILKSCREEN_SIZE;
  const descY = hintY - UPGRADE_FOOTER_DESC_GAP - SILKSCREEN_SIZE;
  const viewBottom = descY - UPGRADE_FOOTER_DESC_GAP;
  const viewH = viewBottom - viewTop;

  const placements = [];
  let y = viewTop;
  for (const weaponId of scene.listOwnedWeaponIds()) {
    const def = weaponById(weaponId);
    const kinds = UPGRADE_KINDS.filter((kind) => upgradeApplies(def, kind));
    if (kinds.length === 0) {
      continue;
    }
    placements.push({ kind: 'header', weaponId, y, index: -1 });
    y += UPGRADE_HEADER_H;
    for (const kind of kinds) {
      const index = rows.findIndex((r) => r.weaponId === weaponId && r.kind === kind);
      placements.push({ kind: 'row', weaponId, upgradeKind: kind, y, index });
      y += UPGRADE_ROW_H;
    }
    y += UPGRADE_SECTION_GAP;
  }
  const contentH = y - viewTop;
  const picked = placements.find((p) => p.kind === 'row' && p.index === scene.menuCursor);
  if (picked) {
    if (picked.y - scene.menuScrollY < viewTop) {
      scene.menuScrollY = picked.y - viewTop;
    }
    if (picked.y + UPGRADE_ROW_H - scene.menuScrollY > viewBottom) {
      scene.menuScrollY = picked.y + UPGRADE_ROW_H - viewBottom;
    }
  }
  scene.menuScrollY = Phaser.Math.Clamp(
    scene.menuScrollY,
    0,
    Math.max(0, contentH - viewH),
  );
  const scroll = scene.menuScrollY;
  let deagleHeaderLineY: number | null = null;
  let deagleIconY: number | null = null;
  let selectedRowLineY: number | null = null;

  for (const slot of placements) {
    const lineY = slot.y - scroll;
    if (slot.kind === 'header') {
      if (lineY + UPGRADE_HEADER_H < viewTop || lineY > viewBottom) {
        continue;
      }
      const nameY = upgradeRowTextY(lineY + Math.floor((UPGRADE_HEADER_H - UPGRADE_ROW_H) / 2));
      const nameX = upgradeHeaderNameX();
      const name = weaponName(slot.weaponId);
      const nameInkTop = nameY + ROW_CANVAS_INK_TOP_OFFSET;
      const nameInkBottom = nameY + ROW_CANVAS_INK_BOTTOM_OFFSET;
      const iconInk = menuWeaponIconOpaqueInkRows(scene, slot.weaponId);
      const nameInkH = nameInkBottom - nameInkTop + 1;
      const iconInkH = iconInk.bottom - iconInk.top + 1;
      const iconY =
        nameInkTop + Math.floor((nameInkH - iconInkH) / 2) - iconInk.top;
      const iconKey = ensureMenuWeaponIconTexture(scene, slot.weaponId);
      scene.menuLabels.add(
        scene.add
          .image(panelX + UPGRADE_PANEL_PAD, iconY, iconKey)
          .setOrigin(0, 0)
          .setScrollFactor(0),
      );
      scene.menuLabels.add(addGameText(scene, nameX, nameY, name, 0x7ee0f2));
      if (slot.weaponId === 'deagle') {
        deagleHeaderLineY = lineY;
        deagleIconY = iconY;
      }
      continue;
    }
    if (lineY + UPGRADE_ROW_H < viewTop || lineY > viewBottom) {
      continue;
    }
    const row = rows[slot.index];
    if (!row) {
      continue;
    }
    const levels = levelsFor(scene.upgrades, row.weaponId);
    const level = levels[row.kind];
    const next = level + 1;
    const cost = upgradeCost(row.kind, next);
    const maxed = level >= MAX_UPGRADE_LEVEL;
    const afford = !maxed && scene.money >= cost;
    const pickedRow = slot.index === scene.menuCursor;
    const label = UPGRADE_LABEL[row.kind];
    const line = `${label} L${level}/${MAX_UPGRADE_LEVEL} ${maxed ? 'MAX' : cost}`;
    const textX = panelX + UPGRADE_PANEL_PAD + 4;
    const textY = upgradeRowTextY(lineY);
    const display = pickedRow ? `> ${line}` : `  ${line}`;
    const color = maxed
      ? 0x5a5a5a
      : pickedRow
        ? 0xf0c14a
        : afford
          ? 0xf4f4f4
          : 0x5a5a5a;
    if (pickedRow && !scene.menuProofHideSelection) {
      const inkTop = textY + ROW_CANVAS_INK_TOP_OFFSET;
      const inkBottom = textY + ROW_CANVAS_INK_BOTTOM_OFFSET;
      const barTop = inkTop - ROW_HIGHLIGHT_BAR_PAD;
      const barW = panelW - UPGRADE_PANEL_PAD * 2 + 8;
      const barH = inkBottom - inkTop + 1 + ROW_HIGHLIGHT_BAR_PAD * 2;
      scene.menuLabels.add(
        scene.add
          .rectangle(panelX + UPGRADE_PANEL_PAD - 4, barTop, barW, barH, 0x2a3142, 1)
          .setOrigin(0, 0)
          .setScrollFactor(0),
      );
      selectedRowLineY = lineY;
    }
    scene.menuLabels.add(addGameText(scene, textX, textY, display, color));
  }

  const selected = rows[scene.menuCursor];
  if (selected) {
    const desc = UPGRADE_DESC[selected.kind];
    scene.menuLabels.add(
      addGameText(scene, panelX + UPGRADE_PANEL_PAD, descY, desc, 0x8aa0b5),
    );
  }

  const hint = 'W/S  J BUY  TAB/U CLOSE';
  scene.menuLabels.add(
    addGameText(
      scene,
      Math.round((GAME_WIDTH - gameTextWidth(scene, hint)) / 2),
      hintY,
      hint,
      0x8aa0b5,
    ),
  );

  scene.lastUpgradeMenuLayout = {
    panelX,
    panelY,
    panelW,
    panelH,
    innerBottom: upgradePanelInnerBottom(),
    minPad: UPGRADE_PANEL_PAD,
  };
  scene.lastUpgradeMenuV15Layout = {
    deagleHeaderLineY,
    deagleIconY,
    selectedRowLineY,
  };
}

export function togglePlayUpgradeMenu(scene: PlayScene): void {
  if (scene.gameOver || scene.levelClear) {
    return;
  }
  scene.menuOpen = !scene.menuOpen;
  if (scene.menuOpen) {
    scene.syncOwnedWeapons();
    scene.menuCursor = 0;
    scene.menuScrollY = 0;
    scene.physics.pause();
    scene.time.timeScale = 0;
    scene.menuGfx.setVisible(true);
    scene.menuLabels.setVisible(true);
    drawPlayUpgradeMenu(scene);
    scene.sfx.play('shopOpen');
    return;
  }
  scene.menuGfx.setVisible(false);
  scene.menuLabels.setVisible(false);
  scene.menuLabels.removeAll(true);
  scene.menuGfx.clear();
  scene.menuScrollY = 0;
  scene.time.timeScale = 1;
  scene.physics.resume();
  scene.sfx.play('shopClose');
}

export function pollPlayUpgradeMenuKeys(scene: PlayScene): void {
  const toggle =
    Phaser.Input.Keyboard.JustDown(scene.keyTab) ||
    Phaser.Input.Keyboard.JustDown(scene.keyU);
  if (toggle) {
    togglePlayUpgradeMenu(scene);
    return;
  }
  if (scene.menuOpen && Phaser.Input.Keyboard.JustDown(scene.keyEsc)) {
    togglePlayUpgradeMenu(scene);
  }
}

export function pollPlayUpgradeMenuBuy(scene: PlayScene): void {
  const rows = upgradeMenuRows(scene);
  if (rows.length === 0) {
    return;
  }
  scene.menuCursor = Phaser.Math.Clamp(scene.menuCursor, 0, rows.length - 1);
  const up =
    Phaser.Input.Keyboard.JustDown(scene.cursors.up) ||
    Phaser.Input.Keyboard.JustDown(scene.keyW);
  const down =
    Phaser.Input.Keyboard.JustDown(scene.cursors.down) ||
    Phaser.Input.Keyboard.JustDown(scene.keyS);
  if (up) {
    scene.menuCursor = (scene.menuCursor - 1 + rows.length) % rows.length;
    drawPlayUpgradeMenu(scene);
  }
  if (down) {
    scene.menuCursor = (scene.menuCursor + 1) % rows.length;
    drawPlayUpgradeMenu(scene);
  }
  const buy =
    Phaser.Input.Keyboard.JustDown(scene.keyJ) ||
    Phaser.Input.Keyboard.JustDown(scene.keyEnter);
  if (buy) {
    tryPlayUpgradeBuy(scene);
  }
}

export function tryPlayUpgradeBuy(scene: PlayScene): void {
  const rows = upgradeMenuRows(scene);
  const row = rows[scene.menuCursor];
  if (!row) {
    return;
  }
  const def = weaponById(row.weaponId);
  const levels = levelsFor(scene.upgrades, row.weaponId);
  const level = levels[row.kind];
  const cost = upgradeCost(row.kind, level + 1);
  if (level >= MAX_UPGRADE_LEVEL || scene.money < cost) {
    scene.sfx.play('shopDeny');
    return;
  }
  const prev = effectiveWeapon(def, levels);
  scene.money -= cost;
  levels[row.kind] = level + 1;
  scene.upgrades.set(row.weaponId, levels);
  const next = effectiveWeapon(def, levels);
  const ammo = scene.carry.get(row.weaponId);
  if (ammo && row.kind === 'mag') {
    if (next.magSize > 0) {
      ammo.mag = Math.min(ammo.mag + (next.magSize - prev.magSize), next.magSize);
    } else {
      ammo.reserve = next.reserve;
    }
  }
  if (ammo && row.kind === 'reload' && scene.weaponId === row.weaponId && scene.reloading) {
    scene.reloadLeft = next.reloadMs;
  }
  scene.sfx.play('shopBuy');
  scene.refreshHud();
  drawPlayUpgradeMenu(scene);
}