import type Phaser from 'phaser';
import {
  FLYER_H,
  FLYER_SHEET_KEY,
  FLYER_W,
  GUARD_SHEET_KEY,
  SOLDIER_SHEET_KEY,
} from './enemySprites';
import { PLAYER_H, PLAYER_W } from './playerSprites';

function sheetContact8x(
  source: CanvasImageSource,
  frameW: number,
  frameH: number,
  frameCount: number,
  title: string,
): string {
  const scale = 8;
  const labelH = 12;
  const pad = 6;
  const cellW = frameW * scale;
  const cellH = frameH * scale + labelH;
  const w = pad * 2 + frameCount * cellW + (frameCount - 1) * pad;
  const h = pad * 2 + cellH + 14;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return '';
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f4f4f4';
  ctx.font = '10px monospace';
  ctx.fillText(title, pad, pad + 10);
  const rowY = pad + 14;
  for (let i = 0; i < frameCount; i += 1) {
    const x0 = pad + i * (cellW + pad);
    ctx.drawImage(
      source,
      i * frameW,
      0,
      frameW,
      frameH,
      x0,
      rowY,
      cellW,
      frameH * scale,
    );
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(x0, rowY + frameH * scale, cellW, labelH);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '8px monospace';
    ctx.fillText(String(i), x0 + 2, rowY + frameH * scale + 2);
  }
  return off.toDataURL('image/png');
}

export function buildEnemyContactSheets8x(scene: Phaser.Scene): {
  soldier: string | null;
  guard: string | null;
  flyer: string | null;
} {
  const out = { soldier: null as string | null, guard: null as string | null, flyer: null as string | null };
  if (scene.textures.exists(SOLDIER_SHEET_KEY)) {
    const img = scene.textures.get(SOLDIER_SHEET_KEY).getSourceImage() as CanvasImageSource;
    out.soldier = sheetContact8x(img, PLAYER_W, PLAYER_H, 10, 'SOLDIER 16x24');
  }
  if (scene.textures.exists(GUARD_SHEET_KEY)) {
    const img = scene.textures.get(GUARD_SHEET_KEY).getSourceImage() as CanvasImageSource;
    out.guard = sheetContact8x(img, PLAYER_W, PLAYER_H, 3, 'GUARD 16x24');
  }
  if (scene.textures.exists(FLYER_SHEET_KEY)) {
    const img = scene.textures.get(FLYER_SHEET_KEY).getSourceImage() as CanvasImageSource;
    out.flyer = sheetContact8x(img, FLYER_W, FLYER_H, 3, 'FLYER 22x14');
  }
  return out;
}