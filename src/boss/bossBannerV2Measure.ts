// @ts-nocheck
/** Raw 1× PNG rows for BOSS FIGHT banner box border vs text ink. */

const GOLD_BORDER = { r: 240, g: 193, b: 74 };
const TEXT_MAIN = { r: 255, g: 240, b: 168 };

export type BossBannerV2Measure = {
  borderTop: number;
  borderBottom: number;
  inkTop: number;
  inkBottom: number;
  gapTop: number;
  gapBottom: number;
};

function isBorder(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === GOLD_BORDER.r && g === GOLD_BORDER.g && b === GOLD_BORDER.b;
}

function isBannerInk(r: number, g: number, b: number, a: number): boolean {
  if (a < 128) {
    return false;
  }
  if (r === 14 && g === 16 && b === 22) {
    return false;
  }
  if (isBorder(r, g, b, a)) {
    return false;
  }
  return (
    (r === TEXT_MAIN.r && g === TEXT_MAIN.g && b === TEXT_MAIN.b) ||
    (r === 14 && g === 16 && b === 22) ||
    (r === 0 && g === 0 && b === 0)
  );
}

function rowBox(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): { top: number; bottom: number } | null {
  let top = -1;
  let bottom = -1;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (y * w + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (!match(r, g, b, a)) {
        continue;
      }
      if (top < 0) {
        top = y;
      }
      bottom = y;
    }
  }
  if (top < 0) {
    return null;
  }
  return { top, bottom };
}

export function measureBossBannerV2FromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): BossBannerV2Measure | null {
  const border = rowBox(data, width, height, 0, width - 1, 0, 80, isBorder);
  const ink = rowBox(data, width, height, 40, 344, 0, 80, (r, g, b, a) => {
    if (a < 128 || isBorder(r, g, b, a)) {
      return false;
    }
    return r === TEXT_MAIN.r && g === TEXT_MAIN.g && b === TEXT_MAIN.b;
  });
  if (!border || !ink) {
    return null;
  }
  const innerTop = border.top + 1;
  const innerBottom = border.bottom - 1;
  return {
    borderTop: border.top,
    borderBottom: border.bottom,
    inkTop: ink.top,
    inkBottom: ink.bottom,
    gapTop: ink.top - innerTop,
    gapBottom: innerBottom - ink.bottom,
  };
}

export function validateBossBannerV2Measure(m: BossBannerV2Measure): string[] {
  const errors: string[] = [];
  if (Math.abs(m.gapTop - m.gapBottom) > 1) {
    errors.push(`banner vertical gap mismatch gapTop=${m.gapTop} gapBottom=${m.gapBottom}`);
  }
  if (m.gapTop < 3 || m.gapBottom < 3) {
    errors.push(`banner padding too small gapTop=${m.gapTop} gapBottom=${m.gapBottom}`);
  }
  return errors;
}

export async function measureBossBannerV2Png(dataUrl: string): Promise<BossBannerV2Measure | null> {
  if (!dataUrl.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('banner png decode failed'));
    img.src = dataUrl;
  });
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.drawImage(img, 0, 0);
  const im = ctx.getImageData(0, 0, img.width, img.height);
  return measureBossBannerV2FromRgba(im.data, img.width, img.height);
}