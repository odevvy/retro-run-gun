// @ts-nocheck
import { GAME_WIDTH } from '../constants';
import { unionGameCrop } from '../proofCanvasZoom';
import type { PlayScene } from '../scenes/PlayScene';
import { WEAPON_ORDER, type WeaponId } from '../weapons';
import { validateGunGripOnCanvas } from './gunGripCanvasProof';
import { PLAYER_FRAMES } from './playerSprites';

function cropPlayerGunToCanvas(
  scene: PlayScene,
  crop: { x: number; y: number; w: number; h: number },
): HTMLCanvasElement | null {
  const src = scene.game.canvas;
  const cam = scene.cameras.main;
  if (!(src instanceof HTMLCanvasElement)) {
    return null;
  }
  const scaleX = src.width / GAME_WIDTH;
  const scaleY = src.height / scene.scale.height;
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(crop.w * 8));
  off.height = Math.max(1, Math.round(crop.h * 8));
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  const sx = Math.floor((crop.x - cam.scrollX) * scaleX);
  const sy = Math.floor((crop.y - cam.scrollY) * scaleY);
  const sw = Math.max(1, Math.round(crop.w * scaleX));
  const sh = Math.max(1, Math.round(crop.h * scaleY));
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, off.width, off.height);
  return off;
}

/** 8× sheet: rows = owned weapons in order, cols = every player pose frame. */
export function buildGunPoseContactSheet8x(scene: PlayScene): string | null {
  const gripErrors = validateGunGripOnCanvas(scene);
  if (gripErrors.length > 0) {
    throw new Error(`Gun grip canvas:\n${gripErrors.join('\n')}`);
  }
  const weapons = WEAPON_ORDER.filter((id) => scene.carry.has(id)) as WeaponId[];
  if (weapons.length === 0) {
    return null;
  }
  scene.proofTeleport(192, null);
  const cam = scene.cameras.main;
  cam.setScroll(0, 0);
  cam.stopFollow();
  scene.player.setFlipX(false);

  const scale = 8;
  const pad = 4;
  const cellW = 40 * scale;
  const cellH = 32 * scale;
  const cols = PLAYER_FRAMES.length;
  const rows = weapons.length;
  const sheet = document.createElement('canvas');
  sheet.width = pad * 2 + cols * cellW + (cols - 1) * pad;
  sheet.height = pad * 2 + rows * cellH + (rows - 1) * pad;
  const ctx = sheet.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  for (let row = 0; row < weapons.length; row += 1) {
    const weaponId = weapons[row];
    if (!weaponId) {
      continue;
    }
    for (let col = 0; col < PLAYER_FRAMES.length; col += 1) {
      scene.proofGunPoseFrame(weaponId, col);
      const crop = unionGameCrop(scene, [scene.player, scene.gun]);
      if (!crop) {
        continue;
      }
      const tile = cropPlayerGunToCanvas(scene, crop);
      if (!tile) {
        continue;
      }
      const x0 = pad + col * (cellW + pad);
      const y0 = pad + row * (cellH + pad);
      ctx.drawImage(tile, x0, y0, cellW, cellH);
    }
  }
  return sheet.toDataURL('image/png');
}

export { validateGunGripOnCanvas } from './gunGripCanvasProof';