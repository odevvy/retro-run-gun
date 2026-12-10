import type Phaser from 'phaser';
import { PLAYER_FRAMES, PLAYER_H, PLAYER_SHEET_KEY, PLAYER_W } from './playerSprites';

const LABELS: Record<string, string> = {
  idle0: 'IDL0',
  idle1: 'IDL1',
  run0: 'RUN0',
  run1: 'RUN1',
  run2: 'RUN2',
  run3: 'RUN3',
  run4: 'RUN4',
  run5: 'RUN5',
  jumpUp: 'J-UP',
  jumpMid: 'J-MD',
  jumpFall: 'J-DN',
  shoot: 'SHOT',
  aimUp: 'AIM',
  idleBlink: 'BLNK',
};

/** All player frames in one row at 8× with tiny labels (proof only). */
export function buildPlayerContactSheet8x(scene: Phaser.Scene): string | null {
  if (!scene.textures.exists(PLAYER_SHEET_KEY)) {
    return null;
  }
  const texture = scene.textures.get(PLAYER_SHEET_KEY);
  const source = texture.getSourceImage() as CanvasImageSource | null;
  if (!source) {
    return null;
  }
  const scale = 8;
  const labelH = 12;
  const pad = 6;
  const cellW = PLAYER_W * scale;
  const cellH = PLAYER_H * scale + labelH;
  const count = PLAYER_FRAMES.length;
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
    const spec = PLAYER_FRAMES[i];
    if (!spec) {
      continue;
    }
    const x0 = pad + i * (cellW + pad);
    const y0 = pad;
    ctx.drawImage(
      source as CanvasImageSource,
      i * PLAYER_W,
      0,
      PLAYER_W,
      PLAYER_H,
      x0,
      y0,
      cellW,
      PLAYER_H * scale,
    );
    const label = LABELS[spec.id] ?? spec.id;
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(x0, y0 + PLAYER_H * scale, cellW, labelH);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '8px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(label, x0 + 2, y0 + PLAYER_H * scale + 2);
  }
  return off.toDataURL('image/png');
}