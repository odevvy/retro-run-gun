import Phaser from 'phaser';
import type { WeaponId } from '../weapons';

export const MENU_WEAPON_ICON_W = 12;
export const MENU_WEAPON_ICON_H = 7;

function paintMenuWeaponIconAt(
  fill: (color: number, x: number, y: number, w: number, h: number) => void,
  weaponId: WeaponId,
  x: number,
  y: number,
): void {
  const ox = x + Math.floor((MENU_WEAPON_ICON_W - 10) / 2);
  const oy = y + Math.floor((MENU_WEAPON_ICON_H - 6) / 2);
  switch (weaponId) {
    case 'deagle':
      fill(0x5a626c, ox, oy + 2, 8, 2);
      fill(0x8b929a, ox, oy + 1, 7, 1);
      fill(0x4a525c, ox + 1, oy + 4, 2, 1);
      break;
    case 'ak47':
      fill(0x6b4424, ox, oy + 3, 3, 2);
      fill(0x2c332c, ox + 2, oy + 2, 6, 2);
      fill(0x141816, ox + 7, oy + 2, 4, 1);
      fill(0xc4a05a, ox + 4, oy + 4, 2, 1);
      break;
    case 'minigun':
      fill(0x8a6a28, ox, oy + 4, 4, 2);
      fill(0x3a4044, ox + 3, oy + 2, 7, 3);
      fill(0x1c2024, ox + 9, oy + 2, 5, 1);
      fill(0x1c2024, ox + 9, oy + 4, 5, 1);
      break;
    default:
      break;
  }
}

export function ensureMenuWeaponIconTexture(scene: Phaser.Scene, weaponId: WeaponId): string {
  const key = `menu-weapon-icon-${weaponId}`;
  if (scene.textures.exists(key)) {
    return key;
  }
  const canvas = document.createElement('canvas');
  canvas.width = MENU_WEAPON_ICON_W;
  canvas.height = MENU_WEAPON_ICON_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return key;
  }
  paintMenuWeaponIconAt(
    (color, rx, ry, w, h) => {
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(rx, ry, w, h);
    },
    weaponId,
    0,
    0,
  );
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Side-view gun for the upgrade menu header, centered in MENU_WEAPON_ICON_W×H. */
export function drawMenuWeaponIcon(
  g: Phaser.GameObjects.Graphics,
  weaponId: WeaponId,
  x: number,
  y: number,
): void {
  paintMenuWeaponIconAt(
    (color, rx, ry, w, h) => {
      g.fillStyle(color, 1);
      g.fillRect(rx, ry, w, h);
    },
    weaponId,
    x,
    y,
  );
}