import Phaser from 'phaser';
import { paletteColor } from './palette';

export type PixelRows = readonly string[];

export function frameSize(rows: PixelRows): { w: number; h: number } {
  const h = rows.length;
  const w = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return { w, h };
}

export function stampFrame(
  g: Phaser.GameObjects.Graphics,
  rows: PixelRows,
  offsetX: number,
  offsetY: number,
): void {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x += 1) {
      const color = paletteColor(row[x] ?? '.');
      if (color === null) {
        continue;
      }
      g.fillStyle(color, 1);
      g.fillRect(offsetX + x, offsetY + y, 1, 1);
    }
  }
}

/** Burns frames into one horizontal sheet and names frames 0..n-1. */
export function registerSheet(
  scene: Phaser.Scene,
  key: string,
  frames: readonly PixelRows[],
): { frameWidth: number; frameHeight: number; frameCount: number } {
  if (frames.length === 0) {
    throw new Error(`No frames for ${key}`);
  }
  const { w, h } = frameSize(frames[0]);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  for (let i = 0; i < frames.length; i += 1) {
    stampFrame(g, frames[i] ?? [], i * w, 0);
  }
  g.generateTexture(key, w * frames.length, h);
  g.destroy();

  const tex = scene.textures.get(key);
  for (let i = 0; i < frames.length; i += 1) {
    tex.add(String(i), 0, i * w, 0, w, h);
  }
  return { frameWidth: w, frameHeight: h, frameCount: frames.length };
}

export function registerSingle(scene: Phaser.Scene, key: string, rows: PixelRows): void {
  registerSheet(scene, key, [rows]);
}