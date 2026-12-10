import Phaser from 'phaser';
import { isHudForegroundPixel } from './hudCanvasInk';

export type OpaqueBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
};

/** Opaque ink bbox in game canvas coordinates (1× crop). */
export async function canvasOpaqueBox(
  scene: Phaser.Scene,
  crop: { x: number; y: number; w: number; h: number },
  options?: { hudInk?: boolean },
): Promise<OpaqueBox | null> {
  const { canvasCropZoomDataUrlAsync } = await import('../../proofCanvasZoom');
  const url = await canvasCropZoomDataUrlAsync(scene, crop, 1);
  if (!url?.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('hud canvas decode failed'));
    img.src = url;
  });
  const off = document.createElement('canvas');
  off.width = crop.w;
  off.height = crop.h;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, crop.w, crop.h);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (options?.hudInk) {
        if (!isHudForegroundPixel(r, g, b, a)) {
          continue;
        }
      } else if (a < 128) {
        continue;
      }
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) {
    return null;
  }
  return {
    left: crop.x + left,
    top: crop.y + top,
    right: crop.x + right,
    bottom: crop.y + bottom,
    cx: crop.x + (left + right) / 2,
    cy: crop.y + (top + bottom) / 2,
  };
}