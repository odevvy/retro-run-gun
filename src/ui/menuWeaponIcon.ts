import Phaser from 'phaser';
import type { WeaponId } from '../weapons';

/** Tiny side-view gun for the upgrade menu header (drawn in code). */
export function drawMenuWeaponIcon(
  g: Phaser.GameObjects.Graphics,
  weaponId: WeaponId,
  x: number,
  y: number,
): void {
  switch (weaponId) {
    case 'deagle':
      g.fillStyle(0x5a626c, 1);
      g.fillRect(x, y + 2, 8, 2);
      g.fillStyle(0x8b929a, 1);
      g.fillRect(x, y + 1, 7, 1);
      g.fillStyle(0x4a525c, 1);
      g.fillRect(x + 1, y + 4, 2, 1);
      break;
    case 'ak47':
      g.fillStyle(0x6b4424, 1);
      g.fillRect(x, y + 3, 3, 2);
      g.fillStyle(0x2c332c, 1);
      g.fillRect(x + 2, y + 2, 6, 2);
      g.fillStyle(0x141816, 1);
      g.fillRect(x + 7, y + 2, 4, 1);
      g.fillStyle(0xc4a05a, 1);
      g.fillRect(x + 4, y + 4, 2, 1);
      break;
    case 'minigun':
      g.fillStyle(0x8a6a28, 1);
      g.fillRect(x, y + 4, 4, 2);
      g.fillStyle(0x3a4044, 1);
      g.fillRect(x + 3, y + 2, 7, 3);
      g.fillStyle(0x1c2024, 1);
      g.fillRect(x + 9, y + 2, 5, 1);
      g.fillRect(x + 9, y + 4, 5, 1);
      break;
    default:
      break;
  }
}