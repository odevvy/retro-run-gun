// @ts-nocheck
/** Raw 1× PNG row measurements for upgrade menu proof (no font metrics). */

const PANEL_BG = { r: 14, g: 16, b: 22 };
const HIGHLIGHT_BAR = { r: 42, g: 49, b: 66 };
const HEADER_NAME = { r: 126, g: 224, b: 242 };
const GOLD = { r: 240, g: 193, b: 74 };
const WHITE = { r: 244, g: 244, b: 244 };
const GRAY = { r: 90, g: 90, b: 90 };

const ICON_X0 = 24;
const ICON_X1 = 35;
const TEXT_X0 = 40;
const TEXT_X1 = 280;

function isBar(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === HIGHLIGHT_BAR.r && g === HIGHLIGHT_BAR.g && b === HIGHLIGHT_BAR.b;
}

function isHeaderName(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === HEADER_NAME.r && g === HEADER_NAME.g && b === HEADER_NAME.b;
}

function isRowInk(r: number, g: number, b: number, a: number): boolean {
  if (a < 128 || isBar(r, g, b, a) || isPanelBg(r, g, b, a)) {
    return false;
  }
  return (
    (r === GOLD.r && g === GOLD.g && b === GOLD.b) ||
    (r === WHITE.r && g === WHITE.g && b === WHITE.b) ||
    (r === GRAY.r && g === GRAY.g && b === GRAY.b)
  );
}

function isPanelBg(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === PANEL_BG.r && g === PANEL_BG.g && b === PANEL_BG.b;
}

function isIconInk(r: number, g: number, b: number, a: number): boolean {
  if (a < 128 || isPanelBg(r, g, b, a) || isBar(r, g, b, a)) {
    return false;
  }
  if (isHeaderName(r, g, b, a) || isRowInk(r, g, b, a)) {
    return false;
  }
  if (r === 244 && g === 244 && b === 244) {
    return false;
  }
  if (r === 19 && g === 26 && b === 32) {
    return false;
  }
  if (r === 242 && g === 193 && b === 74) {
    return false;
  }
  return true;
}

type RowBox = { top: number; bottom: number };

function inkRowsInBand(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): RowBox | null {
  let top = -1;
  let bottom = -1;
  const lx0 = Math.max(0, x0);
  const lx1 = Math.min(w - 1, x1);
  const ly0 = Math.max(0, y0);
  const ly1 = Math.min(h - 1, y1);
  for (let y = ly0; y <= ly1; y += 1) {
    for (let x = lx0; x <= lx1; x += 1) {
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

function inkRowsFullWidth(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  y0: number,
  y1: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): RowBox | null {
  return inkRowsInBand(data, w, h, 0, w - 1, y0, y1, match);
}

export type HeaderInkMeasure = {
  weapon: string;
  iconTop: number;
  iconBottom: number;
  nameTop: number;
  nameBottom: number;
  centerSumDelta: number;
};

export type UpgradeMenuV16Measure = {
  barTop: number;
  barBottom: number;
  selectedInkTop: number;
  selectedInkBottom: number;
  rowAboveInkTop: number | null;
  rowAboveInkBottom: number | null;
  rowBelowInkTop: number | null;
  rowBelowInkBottom: number | null;
  headers: HeaderInkMeasure[];
};

function collectMatchedInkBands(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  y0: number,
  y1: number,
  x0: number,
  x1: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): RowBox[] {
  const bands: RowBox[] = [];
  let y = y0;
  while (y <= y1) {
    let has = false;
    for (let x = x0; x <= x1; x += 1) {
      const i = (y * w + x) * 4;
      if (match(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0)) {
        has = true;
        break;
      }
    }
    if (!has) {
      y += 1;
      continue;
    }
    const top = y;
    while (y <= y1) {
      let row = false;
      for (let x = x0; x <= x1; x += 1) {
        const i = (y * w + x) * 4;
        if (match(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, data[i + 3] ?? 0)) {
          row = true;
          break;
        }
      }
      if (!row) {
        break;
      }
      y += 1;
    }
    const bottom = y - 1;
    if (bottom - top <= 8) {
      bands.push({ top, bottom });
    }
    y += 3;
  }
  return bands;
}

const HEADER_WEAPON_NAMES = ['DEAGLE', 'AK47', 'MINIGUN'] as const;

function rowHasInk(
  data: Uint8ClampedArray,
  w: number,
  y: number,
  x0: number,
  x1: number,
): boolean {
  for (let x = x0; x <= x1; x += 1) {
    const i = (y * w + x) * 4;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const a = data[i + 3] ?? 0;
    if (isRowInk(r, g, b, a)) {
      return true;
    }
  }
  return false;
}

function collectRowInkBands(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  y0: number,
  y1: number,
): RowBox[] {
  const bands: RowBox[] = [];
  let y = y0;
  while (y <= y1) {
    if (!rowHasInk(data, w, y, TEXT_X0, TEXT_X1)) {
      y += 1;
      continue;
    }
    const top = y;
    while (y <= y1 && rowHasInk(data, w, y, TEXT_X0, TEXT_X1)) {
      y += 1;
    }
    const bottom = y - 1;
    bands.push({ top, bottom });
    y += 2;
  }
  return bands;
}

export function measureUpgradeMenuFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): UpgradeMenuV16Measure | null {
  const bar = inkRowsFullWidth(data, width, height, 36, 150, isBar);
  const gold = inkRowsInBand(data, width, height, TEXT_X0, TEXT_X1, 36, 150, (r, g, b, a) =>
    a >= 128 && r === GOLD.r && g === GOLD.g && b === GOLD.b,
  );
  if (!bar || !gold) {
    return null;
  }

  const rowBands = collectRowInkBands(data, width, height, 36, 150);

  const goldCenter = (gold.top + gold.bottom) / 2;
  const above = rowBands.filter((b) => b.bottom < gold.top - 1).pop() ?? null;
  const below = rowBands.find((b) => b.top > gold.bottom + 1) ?? null;

  const nameBands = collectMatchedInkBands(
    data,
    width,
    height,
    36,
    165,
    TEXT_X0,
    TEXT_X1,
    isHeaderName,
  ).slice(0, 3);
  const headers: HeaderInkMeasure[] = [];
  for (let i = 0; i < nameBands.length; i += 1) {
    const band = nameBands[i];
    const icon = inkRowsInBand(
      data,
      width,
      height,
      ICON_X0,
      ICON_X1,
      band.top - 2,
      band.bottom + 2,
      isIconInk,
    );
    if (!icon) {
      continue;
    }
    headers.push({
      weapon: HEADER_WEAPON_NAMES[i] ?? `header${i}`,
      iconTop: icon.top,
      iconBottom: icon.bottom,
      nameTop: band.top,
      nameBottom: band.bottom,
      centerSumDelta: icon.top + icon.bottom - (band.top + band.bottom),
    });
  }

  return {
    barTop: bar.top,
    barBottom: bar.bottom,
    selectedInkTop: gold.top,
    selectedInkBottom: gold.bottom,
    rowAboveInkTop: above?.top ?? null,
    rowAboveInkBottom: above?.bottom ?? null,
    rowBelowInkTop: below?.top ?? null,
    rowBelowInkBottom: below?.bottom ?? null,
    headers,
  };
}

export function formatUpgradeMenuV16Measure(label: string, m: UpgradeMenuV16Measure): string {
  const lines = [
    `=== ${label} ===`,
    `bar rows ${m.barTop}-${m.barBottom}`,
    `selected ink ${m.selectedInkTop}-${m.selectedInkBottom}`,
    `row above ink ${m.rowAboveInkTop ?? 'n/a'}-${m.rowAboveInkBottom ?? 'n/a'}`,
    `row below ink ${m.rowBelowInkTop ?? 'n/a'}-${m.rowBelowInkBottom ?? 'n/a'}`,
  ];
  for (const h of m.headers) {
    lines.push(
      `${h.weapon} icon ${h.iconTop}-${h.iconBottom} name ${h.nameTop}-${h.nameBottom} centerSumDelta ${h.centerSumDelta}`,
    );
  }
  return lines.join('\n');
}

export function validateUpgradeMenuV16Measure(m: UpgradeMenuV16Measure): string[] {
  const errors: string[] = [];
  const padTop = m.selectedInkTop - m.barTop;
  const padBottom = m.barBottom - m.selectedInkBottom;
  if (padTop !== 2 || padBottom !== 2) {
    errors.push(`bar pad expected 2/2 got top=${padTop} bottom=${padBottom}`);
  }
  if (m.rowBelowInkTop != null && m.barBottom >= m.rowBelowInkTop) {
    errors.push(
      `bar bottom ${m.barBottom} overlaps row below ink top ${m.rowBelowInkTop}`,
    );
  }
  if (m.rowAboveInkBottom != null && m.barTop <= m.rowAboveInkBottom) {
    errors.push(`bar top ${m.barTop} touches row above ink bottom ${m.rowAboveInkBottom}`);
  }
  for (const h of m.headers) {
    if (h.centerSumDelta !== 0) {
      errors.push(`${h.weapon} icon/name center sum delta ${h.centerSumDelta}`);
    }
  }
  return errors;
}

export async function decodePngDataUrl(dataUrl: string): Promise<{
  data: Uint8ClampedArray;
  width: number;
  height: number;
} | null> {
  if (!dataUrl.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('png decode failed'));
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
  return { data: im.data, width: im.width, height: img.height };
}

export async function measureUpgradeMenuCanvas1x(
  dataUrl: string,
): Promise<UpgradeMenuV16Measure | null> {
  const decoded = await decodePngDataUrl(dataUrl);
  if (!decoded) {
    return null;
  }
  return measureUpgradeMenuFromRgba(decoded.data, decoded.width, decoded.height);
}