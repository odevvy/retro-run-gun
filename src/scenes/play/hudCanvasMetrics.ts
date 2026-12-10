import type Phaser from 'phaser';
import { GAME_WIDTH } from '../../constants';

export type OpaqueBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
};

async function decodeCropOpaque(
  scene: Phaser.Scene,
  crop: { x: number; y: number; w: number; h: number },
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
      if ((data[(y * width + x) * 4 + 3] ?? 0) < 128) {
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

/** Canvas-pixel HUD checks (opaque bbox), not Phaser getBounds. */
export async function validateHudCanvasPixels(scene: Phaser.Scene): Promise<string[]> {
  const errors: string[] = [];
  const hudRight = { x: GAME_WIDTH - 128, y: 0, w: 128, h: 26 };
  const hudLeft = { x: 0, y: 0, w: 130, h: 34 };

  const rightInk = await decodeCropOpaque(scene, hudRight);
  const leftInk = await decodeCropOpaque(scene, hudLeft);
  if (!rightInk || !leftInk) {
    return ['hud canvas: could not read opaque pixels'];
  }

  const scoreRow = { x: hudRight.x, y: hudRight.y, w: hudRight.w, h: 12 };
  const moneyRow = { x: hudRight.x, y: hudRight.y + 12, w: hudRight.w, h: 14 };

  const scoreInk = await decodeCropOpaque(scene, scoreRow);
  const moneyInk = await decodeCropOpaque(scene, moneyRow);
  if (!scoreInk || !moneyInk) {
    return ['hud canvas: score/money row missing ink'];
  }

  const midX = scoreInk.left + Math.floor((scoreInk.right - scoreInk.left) * 0.38);
  const scoreLabelInk = await decodeCropOpaque(scene, {
    x: scoreInk.left,
    y: scoreInk.top,
    w: Math.max(1, midX - scoreInk.left),
    h: scoreInk.bottom - scoreInk.top + 1,
  });
  const scoreValInk = await decodeCropOpaque(scene, {
    x: midX,
    y: scoreInk.top,
    w: scoreInk.right - midX + 1,
    h: scoreInk.bottom - scoreInk.top + 1,
  });
  const coinInk = await decodeCropOpaque(scene, {
    x: moneyInk.left,
    y: moneyInk.top,
    w: Math.min(12, moneyInk.right - moneyInk.left + 1),
    h: moneyInk.bottom - moneyInk.top + 1,
  });
  const moneyValInk = await decodeCropOpaque(scene, {
    x: moneyInk.left + 10,
    y: moneyInk.top,
    w: moneyInk.right - moneyInk.left - 10,
    h: moneyInk.bottom - moneyInk.top + 1,
  });

  if (scoreLabelInk && scoreValInk && coinInk && moneyValInk) {
    const scoreGap = scoreValInk.left - scoreLabelInk.right - 1;
    const moneyGap = moneyValInk.left - coinInk.right - 1;
    if (scoreGap !== moneyGap) {
      errors.push(
        `canvas money gap ${moneyGap}px !== SCORE gap ${scoreGap}px (opaque bbox)`,
      );
    }
    if (Math.abs(coinInk.cy - moneyValInk.cy) > 0.01) {
      errors.push(
        `canvas coin cy ${coinInk.cy.toFixed(2)} !== money digit cy ${moneyValInk.cy.toFixed(2)}`,
      );
    }
  }

  const heartInk = await decodeCropOpaque(scene, { x: 4, y: 4, w: 26, h: 8 });
  const weaponInk = await decodeCropOpaque(scene, { x: 4, y: 12, w: 120, h: 10 });
  const creditsInk = await decodeCropOpaque(scene, { x: 4, y: 22, w: 120, h: 10 });
  if (heartInk && weaponInk && heartInk.left !== weaponInk.left) {
    errors.push(`canvas weapon left ${weaponInk.left} !== heart left ${heartInk.left}`);
  }
  if (heartInk && creditsInk && heartInk.left !== creditsInk.left) {
    errors.push(`canvas credits left ${creditsInk.left} !== heart left ${heartInk.left}`);
  }

  return errors;
}