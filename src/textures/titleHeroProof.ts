import type Phaser from 'phaser';
import {
  PLAYER_FRAMES,
  PLAYER_H,
  PLAYER_SHEET_KEY,
  PLAYER_W,
  playerGunAnchor,
  GUN_ANCHOR_BASE,
} from './playerSprites';
import { weaponById } from '../weapons';

const HERO_SCALE = 2;
const ZOOM = 8;

/** Run frames only (sheet indices 2–7), in cycle order, with grass top + deagle at title scale. */
export function buildTitleHeroRunCycleStrip8x(scene: Phaser.Scene): string | null {
  if (!scene.textures.exists(PLAYER_SHEET_KEY) || !scene.textures.exists('grass')) {
    return null;
  }
  const playerTex = scene.textures.get(PLAYER_SHEET_KEY);
  const grassTex = scene.textures.get('grass');
  const playerSrc = playerTex.getSourceImage() as CanvasImageSource | null;
  const grassSrc = grassTex.getSourceImage() as CanvasImageSource | null;
  if (!playerSrc || !grassSrc) {
    return null;
  }
  const gunTex = scene.textures.get('gun');
  const gunSrc = gunTex?.getSourceImage() as CanvasImageSource | null;
  const def = weaponById('deagle');

  const runSpecs = PLAYER_FRAMES.filter((f) => f.id.startsWith('run'));
  const count = runSpecs.length;
  const labelH = 14;
  const pad = 8;
  const cellW = PLAYER_W * HERO_SCALE * ZOOM;
  const grassH = 16 * ZOOM;
  const spriteH = PLAYER_H * HERO_SCALE * ZOOM;
  const cellH = spriteH + grassH + labelH;
  const w = pad * 2 + count * cellW + (count - 1) * pad;
  const h = pad * 2 + cellH;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < count; i += 1) {
    const spec = runSpecs[i];
    if (!spec) {
      continue;
    }
    const frameIndex = PLAYER_FRAMES.indexOf(spec);
    const x0 = pad + i * (cellW + pad);
    const grassY = pad + spriteH;
    const feetY = grassY;

    for (let gx = 0; gx < cellW; gx += 16 * ZOOM) {
      ctx.drawImage(grassSrc, 0, 0, 16, 16, x0 + gx, grassY, 16 * ZOOM, grassH);
    }

    const spriteX = x0 + Math.floor((cellW - PLAYER_W * HERO_SCALE * ZOOM) / 2);
    const spriteTop = pad;
    ctx.drawImage(
      playerSrc,
      frameIndex * PLAYER_W,
      0,
      PLAYER_W,
      PLAYER_H,
      spriteX,
      spriteTop,
      PLAYER_W * HERO_SCALE * ZOOM,
      spriteH,
    );

    if (gunSrc) {
      const anchor = playerGunAnchor(frameIndex);
      const poseDx = anchor.gunX - GUN_ANCHOR_BASE.gunX;
      const poseDy = anchor.gunY - GUN_ANCHOR_BASE.gunY;
      const gunW = def.gunW * HERO_SCALE * ZOOM;
      const gunH = def.gunH * HERO_SCALE * ZOOM;
      const centerX = spriteX + (PLAYER_W * HERO_SCALE * ZOOM) / 2;
      const centerY = spriteTop + (PLAYER_H * HERO_SCALE * ZOOM) / 2;
      const gx =
        centerX +
        (def.offsetX + poseDx) * HERO_SCALE * ZOOM -
        gunW / 2;
      const gy =
        centerY + (def.offsetY + poseDy) * HERO_SCALE * ZOOM - gunH / 2;
      ctx.drawImage(
        gunSrc,
        0,
        0,
        def.gunW,
        def.gunH,
        Math.round(gx),
        Math.round(gy),
        gunW,
        gunH,
      );
    }

    ctx.strokeStyle = '#1a3828';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, feetY);
    ctx.lineTo(x0 + cellW, feetY);
    ctx.stroke();

    ctx.fillStyle = '#0e1016';
    ctx.fillRect(x0, grassY + grassH, cellW, labelH);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '10px monospace';
    ctx.fillText(spec.id.toUpperCase(), x0 + 4, grassY + grassH + 3);
  }

  return off.toDataURL('image/png');
}