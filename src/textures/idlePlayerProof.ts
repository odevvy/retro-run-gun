import type Phaser from 'phaser';
import { PLAYER_FRAMES, PLAYER_H, PLAYER_SHEET_KEY, PLAYER_W } from './playerSprites';

const ZOOM = 8;

/** idle0 + idle1 at 8× with grass seam (proof). */
export function buildIdleFramesStrip8x(scene: Phaser.Scene): string | null {
  if (!scene.textures.exists(PLAYER_SHEET_KEY) || !scene.textures.exists('grass')) {
    return null;
  }
  const playerTex = scene.textures.get(PLAYER_SHEET_KEY);
  const grassSrc = scene.textures.get('grass').getSourceImage() as CanvasImageSource | null;
  const playerSrc = playerTex.getSourceImage() as CanvasImageSource | null;
  if (!playerSrc || !grassSrc) {
    return null;
  }
  const idleSpecs = PLAYER_FRAMES.filter((f) => f.id === 'idle0' || f.id === 'idle1');
  const count = idleSpecs.length;
  const pad = 8;
  const labelH = 14;
  const grassH = 16 * ZOOM;
  const spriteH = PLAYER_H * ZOOM;
  const cellW = PLAYER_W * ZOOM;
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
    const spec = idleSpecs[i];
    if (!spec) {
      continue;
    }
    const frameIndex = PLAYER_FRAMES.indexOf(spec);
    const x0 = pad + i * (cellW + pad);
    const grassY = pad + spriteH;
    ctx.drawImage(grassSrc, 0, 0, 16, 16, x0, grassY, 16 * ZOOM, grassH);
    ctx.drawImage(
      playerSrc,
      frameIndex * PLAYER_W,
      0,
      PLAYER_W,
      PLAYER_H,
      x0,
      pad,
      cellW,
      spriteH,
    );
    ctx.strokeStyle = '#1a3828';
    ctx.beginPath();
    ctx.moveTo(x0, grassY);
    ctx.lineTo(x0 + cellW, grassY);
    ctx.stroke();
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(x0, grassY + grassH, cellW, labelH);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '10px monospace';
    ctx.fillText(spec.id.toUpperCase(), x0 + 4, grassY + grassH + 3);
  }
  return off.toDataURL('image/png');
}