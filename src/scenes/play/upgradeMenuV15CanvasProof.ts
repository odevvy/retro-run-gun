// @ts-nocheck
import type { PlayScene } from '../PlayScene';
import { canvasCropZoomDataUrlAsync } from '../../proofCanvasZoom';
import {
  MENU_WEAPON_ICON_H,
  MENU_WEAPON_ICON_W,
} from '../../ui/menuWeaponIcon';
import { UPGRADE_PANEL_PAD, UPGRADE_PANEL_X } from '../../ui/upgradeMenuLayout';

const PANEL_BG = { r: 14, g: 16, b: 22 };
const HIGHLIGHT_BAR = { r: 42, g: 49, b: 66 };

function isPanelBg(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === PANEL_BG.r && g === PANEL_BG.g && b === PANEL_BG.b;
}

function isHighlightBar(r: number, g: number, b: number, a: number): boolean {
  return a >= 128 && r === HIGHLIGHT_BAR.r && g === HIGHLIGHT_BAR.g && b === HIGHLIGHT_BAR.b;
}

async function decodeCropZoom(
  scene: PlayScene,
  crop: { x: number; y: number; w: number; h: number },
  scale: number,
): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
  const url = await canvasCropZoomDataUrlAsync(scene, crop, scale);
  if (!url?.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('upgrade canvas decode failed'));
    img.src = url;
  });
  const off = document.createElement('canvas');
  off.width = img.width;
  off.height = img.height;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, img.width, img.height);
  return { data: image.data, w: img.width, h: img.height };
}

async function decodeCrop1x(
  scene: PlayScene,
  crop: { x: number; y: number; w: number; h: number },
): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
  return decodeCropZoom(scene, crop, 1);
}

type RowBox = { top: number; bottom: number };

function opaqueInkRows(
  decoded: { data: Uint8ClampedArray; w: number; h: number },
  cropY: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): RowBox | null {
  const { data, w, h } = decoded;
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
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
  return { top: cropY + top, bottom: cropY + bottom };
}

const opaqueInk = (r: number, g: number, b: number, a: number): boolean =>
  a >= 128 && !isPanelBg(r, g, b, a) && !isHighlightBar(r, g, b, a);

function isSelectedRowTextInk(r: number, g: number, b: number, a: number): boolean {
  if (a < 128 || isPanelBg(r, g, b, a) || isHighlightBar(r, g, b, a)) {
    return false;
  }
  return (
    (r === 240 && g === 193 && b === 74) ||
    (r === 244 && g === 244 && b === 244) ||
    (r === 90 && g === 90 && b === 90)
  );
}

export type UpgradeMenuV15CanvasMetrics = {
  iconTop: number;
  iconBottom: number;
  nameTop: number;
  nameBottom: number;
  iconCenterSum: number;
  nameCenterSum: number;
  centerDelta: number;
};

export type UpgradeRowV15CanvasMetrics = {
  highlightTop: number;
  highlightBottom: number;
  inkTop: number;
  inkBottom: number;
  gapTop: number;
  gapBottom: number;
};

/** Raw 1× game-canvas rows for DEAGLE header (weapon icon vs name ink). */
function opaqueInkRowsInBand(
  decoded: { data: Uint8ClampedArray; w: number; h: number },
  cropY: number,
  cropX: number,
  x0: number,
  x1: number,
  match: (r: number, g: number, b: number, a: number) => boolean,
): RowBox | null {
  const { data, w, h } = decoded;
  let top = -1;
  let bottom = -1;
  const lx0 = Math.round(x0 - cropX);
  const lx1 = Math.round(x1 - cropX);
  for (let y = 0; y < h; y += 1) {
    for (let x = Math.max(0, lx0); x <= Math.min(w - 1, lx1); x += 1) {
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
  return { top: cropY + top, bottom: cropY + bottom };
}

export async function measureUpgradeHeaderCanvasRows(
  scene: PlayScene,
  headerLineY: number,
): Promise<UpgradeMenuV15CanvasMetrics | null> {
  const iconX = UPGRADE_PANEL_X + UPGRADE_PANEL_PAD;
  const nameX = iconX + MENU_WEAPON_ICON_W + 4;
  const cropY = headerLineY - 2;
  const scale = 6;
  const crop = {
    x: UPGRADE_PANEL_X + UPGRADE_PANEL_PAD - 2,
    y: cropY,
    w: 150,
    h: 14,
  };
  const decoded = await decodeCropZoom(scene, crop, scale);
  if (!decoded) {
    return null;
  }
  const toGameY = (scaledY: number): number => crop.y + Math.round(scaledY / scale);
  const iconLx0 = (iconX - crop.x) * scale;
  const iconLx1 = (iconX + MENU_WEAPON_ICON_W - 1 - crop.x) * scale;
  const nameLx0 = (nameX - crop.x) * scale;
  const nameLx1 = decoded.w - 1;
  const iconScaled = opaqueInkRowsInBand(
    decoded,
    0,
    0,
    iconLx0,
    iconLx1,
    opaqueInk,
  );
  const nameScaled = opaqueInkRowsInBand(
    decoded,
    0,
    0,
    nameLx0,
    nameLx1,
    opaqueInk,
  );
  if (!iconScaled || !nameScaled) {
    return null;
  }
  const iconBox = {
    top: toGameY(iconScaled.top),
    bottom: toGameY(iconScaled.bottom),
  };
  const nameBox = {
    top: toGameY(nameScaled.top),
    bottom: toGameY(nameScaled.bottom),
  };
  if (!iconBox || !nameBox) {
    return null;
  }
  const iconCenterSum = iconBox.top + iconBox.bottom;
  const nameCenterSum = nameBox.top + nameBox.bottom;
  return {
    iconTop: iconBox.top,
    iconBottom: iconBox.bottom,
    nameTop: nameBox.top,
    nameBottom: nameBox.bottom,
    iconCenterSum,
    nameCenterSum,
    centerDelta: iconCenterSum - nameCenterSum,
  };
}

export async function measureUpgradeSelectedRowCanvasRows(
  scene: PlayScene,
  rowLineY: number,
): Promise<UpgradeRowV15CanvasMetrics | null> {
  const scale = 6;
  const crop = {
    x: UPGRADE_PANEL_X + UPGRADE_PANEL_PAD - 6,
    y: rowLineY - 6,
    w: 328,
    h: 28,
  };
  const decoded = await decodeCropZoom(scene, crop, scale);
  if (!decoded) {
    return null;
  }
  const highlightScaled = opaqueInkRows(decoded, 0, isHighlightBar);
  const inkScaled = opaqueInkRows(decoded, 0, isSelectedRowTextInk);
  if (!highlightScaled || !inkScaled) {
    return null;
  }
  const gameY = (scaledRow: number): number => crop.y + Math.round(scaledRow / scale);
  const highlightTop = gameY(highlightScaled.top);
  const highlightBottom = gameY(highlightScaled.bottom);
  const inkTop = gameY(inkScaled.top);
  const inkBottom = gameY(inkScaled.bottom);
  return {
    highlightTop,
    highlightBottom,
    inkTop,
    inkBottom,
    gapTop: inkTop - highlightTop,
    gapBottom: highlightBottom - inkBottom,
  };
}

export function validateUpgradeHeaderCanvasMetrics(m: UpgradeMenuV15CanvasMetrics): string[] {
  const errors: string[] = [];
  if (Math.abs(m.centerDelta) > 1) {
    errors.push(
      `DEAGLE header center mismatch: iconTop+bottom=${m.iconCenterSum} nameTop+bottom=${m.nameCenterSum} (delta ${m.centerDelta})`,
    );
  }
  return errors;
}

export function validateUpgradeRowCanvasMetrics(m: UpgradeRowV15CanvasMetrics): string[] {
  const errors: string[] = [];
  if (Math.abs(m.gapTop - m.gapBottom) > 1) {
    errors.push(
      `row highlight gap mismatch gapTop=${m.gapTop} gapBottom=${m.gapBottom}`,
    );
  }
  if (m.gapTop < 2 || m.gapBottom < 2) {
    errors.push(
      `row highlight padding too small gapTop=${m.gapTop} gapBottom=${m.gapBottom} (need >=2)`,
    );
  }
  return errors;
}

export async function upgradeMenuHeaderCrop6x(
  scene: PlayScene,
  headerLineY: number,
): Promise<string | null> {
  const crop = {
    x: UPGRADE_PANEL_X + UPGRADE_PANEL_PAD - 2,
    y: headerLineY - 2,
    w: 150,
    h: 14,
  };
  return canvasCropZoomDataUrlAsync(scene, crop, 6);
}

export async function upgradeMenuSelectedRowCrop6x(
  scene: PlayScene,
  rowLineY: number,
): Promise<string | null> {
  const crop = {
    x: UPGRADE_PANEL_X + UPGRADE_PANEL_PAD - 6,
    y: rowLineY - 6,
    w: 328,
    h: 28,
  };
  return canvasCropZoomDataUrlAsync(scene, crop, 6);
}