// @ts-nocheck
/** Raw 1× PNG rows for boss name ink vs HP bar border. */

const BAR_INNER = { r: 42, g: 36, b: 24 };
const BAR_FILL_OK = { r: 143, g: 206, b: 98 };
const BAR_FILL_RAGE = { r: 226, g: 61, b: 61 };
const NAME_INK = { r: 244, g: 244, b: 244 };

export type BossBarV1Measure = {
  barTop: number;
  barBottom: number;
  inkTop: number;
  inkBottom: number;
};

function isBarCore(r: number, g: number, b: number): boolean {
  if (r === BAR_INNER.r && g === BAR_INNER.g && b === BAR_INNER.b) {
    return true;
  }
  if (r === BAR_FILL_OK.r && g === BAR_FILL_OK.g && b === BAR_FILL_OK.b) {
    return true;
  }
  return r === BAR_FILL_RAGE.r && g === BAR_FILL_RAGE.g && b === BAR_FILL_RAGE.b;
}

function findBarCoreBox(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): { left: number; right: number; top: number; bottom: number } | null {
  let left = w;
  let right = -1;
  let top = -1;
  let bottom = -1;
  const y1 = Math.min(24, h - 1);
  const x0 = Math.floor(w * 0.3);
  const x1 = Math.floor(w * 0.9);
  for (let y = 0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const i = (y * w + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (a < 128 || !isBarCore(r, g, b)) {
        continue;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      if (top < 0) {
        top = y;
      }
      bottom = y;
    }
  }
  if (right < 0) {
    return null;
  }
  return { left, right, top, bottom };
}

function nameInkExtent(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  barLeft: number,
): { top: number; bottom: number } | null {
  let top = -1;
  let bottom = -1;
  const x0 = Math.max(0, barLeft - 96);
  const x1 = barLeft - 2;
  for (let y = 0; y < Math.min(16, h); y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * w + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (a < 128) {
        continue;
      }
      if (r === NAME_INK.r && g === NAME_INK.g && b === NAME_INK.b) {
        if (top < 0) {
          top = y;
        }
        bottom = y;
      }
    }
  }
  if (top < 0) {
    return null;
  }
  return { top, bottom };
}

export function measureBossBarV1FromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): BossBarV1Measure | null {
  const core = findBarCoreBox(data, width, height);
  if (!core) {
    return null;
  }
  const ink = nameInkExtent(data, width, height, core.left);
  if (!ink) {
    return null;
  }
  const barTop = core.top - 1;
  const barBottom = core.bottom + 1;
  return {
    barTop,
    barBottom,
    inkTop: ink.top,
    inkBottom: ink.bottom,
  };
}

export function validateBossBarV1Measure(m: BossBarV1Measure): string[] {
  const errors: string[] = [];
  const barMid = m.barTop + m.barBottom;
  const inkMid = m.inkTop + m.inkBottom;
  if (Math.abs(inkMid - barMid) > 1) {
    errors.push(
      `name/bar vertical center mismatch inkSum=${inkMid} barSum=${barMid} (rows ink ${m.inkTop}-${m.inkBottom} bar ${m.barTop}-${m.barBottom})`,
    );
  }
  return errors;
}

export async function measureBossBarV1Png(dataUrl: string): Promise<BossBarV1Measure | null> {
  if (!dataUrl.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('boss bar png decode failed'));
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
  return measureBossBarV1FromRgba(im.data, img.width, img.height);
}