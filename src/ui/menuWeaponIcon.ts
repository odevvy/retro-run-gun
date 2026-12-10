import Phaser from 'phaser';
import type { WeaponId } from '../weapons';

export const MENU_WEAPON_ICON_W = 12;
export const MENU_WEAPON_ICON_H = 7;

/** Side-view gun for the upgrade menu header, centered in MENU_WEAPON_ICON_W×H. */
export function drawMenuWeaponIcon(
  g: Phaser.GameObjects.Graphics,
  weaponId: WeaponId,
  x: number,
  y: number,
): void {
  const ox = x + Math.floor((MENU_WEAPON_ICON_W - 10) / 2);
  const oy = y + Math.floor((MENU_WEAPON_ICON_H - 6) / 2);
  switch (weaponId) {
    case 'deagle':
      g.fillStyle(0x5a626c, 1);
      g.fillRect(ox, oy + 2, 8, 2);
      g.fillStyle(0x8b929a, 1);
      g.fillRect(ox, oy + 1, 7, 1);
      g.fillStyle(0x4a525c, 1);
      g.fillRect(ox + 1, oy + 4, 2, 1);
      break;
    case 'ak47':
      g.fillStyle(0x6b4424, 1);
      g.fillRect(ox, oy + 3, 3, 2);
      g.fillStyle(0x2c332c, 1);
      g.fillRect(ox + 2, oy + 2, 6, 2);
      g.fillStyle(0x141816, 1);
      g.fillRect(ox + 7, oy + 2, 4, 1);
      g.fillStyle(0xc4a05a, 1);
      g.fillRect(ox + 4, oy + 4, 2, 1);
      break;
    case 'minigun':
      g.fillStyle(0x8a6a28, 1);
      g.fillRect(ox, oy + 4, 4, 2);
      g.fillStyle(0x3a4044, 1);
      g.fillRect(ox + 3, oy + 2, 7, 3);
      g.fillStyle(0x1c2024, 1);
      g.fillRect(ox + 9, oy + 2, 5, 1);
      g.fillRect(ox + 9, oy + 4, 5, 1);
      break;
    default:
      break;
  }
}