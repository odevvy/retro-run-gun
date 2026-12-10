// @ts-nocheck
import { canvasCropZoomDataUrlAsync, unionGameCrop } from '../proofCanvasZoom';
import type { PlayScene } from '../scenes/PlayScene';
import { WEAPON_ORDER, type WeaponId } from '../weapons';
import { validateGunGripOnCanvas } from './gunGripCanvasProof';
import { PLAYER_FRAMES } from './playerSprites';

function dataUrlToCanvas(dataUrl: string): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const off = document.createElement('canvas');
      off.width = image.width;
      off.height = image.height;
      const ctx = off.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0);
      resolve(off);
    };
    image.onerror = () => resolve(null);
    image.src = dataUrl;
  });
}

async function snapshotCropToCanvas(
  scene: PlayScene,
  crop: { x: number; y: number; w: number; h: number },
  upscale: number,
): Promise<HTMLCanvasElement | null> {
  scene.game.render();
  const dataUrl = await canvasCropZoomDataUrlAsync(scene, crop, upscale);
  if (!dataUrl) {
    return null;
  }
  return dataUrlToCanvas(dataUrl);
}

/** 8× sheet: rows = owned weapons in order, cols = every player pose frame. */
export async function buildGunPoseContactSheet8xAsync(scene: PlayScene): Promise<string | null> {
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

  let tilesOk = 0;
  for (let row = 0; row < weapons.length; row += 1) {
    const weaponId = weapons[row];
    if (!weaponId) {
      continue;
    }
    for (let col = 0; col < PLAYER_FRAMES.length; col += 1) {
      scene.proofGunPoseFrame(weaponId, col);
      const crop = unionGameCropPadded(scene, [scene.player, scene.gun], 3);
      if (!crop) {
        continue;
      }
      const tile = await snapshotCropToCanvas(scene, crop, scale);
      if (!tile) {
        continue;
      }
      tilesOk += 1;
      const x0 = pad + col * (cellW + pad);
      const y0 = pad + row * (cellH + pad);
      ctx.drawImage(tile, x0, y0, cellW, cellH);
    }
  }
  scene.proofClearGunPoseLock();
  if (tilesOk < weapons.length * PLAYER_FRAMES.length) {
    throw new Error(`gun pose contact sheet: only ${tilesOk} tiles rendered`);
  }
  return sheet.toDataURL('image/png');
}

function unionGameCropPadded(
  scene: PlayScene,
  objects: Array<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image>,
  padPx: number,
): { x: number; y: number; w: number; h: number } | null {
  const base = unionGameCrop(scene, objects);
  if (!base) {
    return null;
  }
  return {
    x: Math.max(0, base.x - padPx),
    y: Math.max(0, base.y - padPx),
    w: base.w + padPx * 2,
    h: base.h + padPx * 2,
  };
}

export { validateGunGripOnCanvas } from './gunGripCanvasProof';