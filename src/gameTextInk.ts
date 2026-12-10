import Phaser from 'phaser';
import { SILKSCREEN_FONT, SILKSCREEN_SIZE } from './gameText';

export type GlyphInkBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type BitmapGlyph = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Opaque ink within one glyph cell (bitmap atlas pixels, size 8). */
export function silkscreenGlyphInkBox(
  scene: Phaser.Scene,
  charCode: number,
): GlyphInkBox | null {
  const font = scene.cache.bitmapFont.get(SILKSCREEN_FONT);
  if (!font) {
    return null;
  }
  const glyph = font.data.chars[charCode] as BitmapGlyph | undefined;
  if (!glyph || glyph.width <= 0 || glyph.height <= 0) {
    return null;
  }
  const textureKey =
    typeof font.texture === 'string' ? font.texture : (font.texture as Phaser.Textures.Texture).key;
  const tex = scene.textures.get(textureKey).getSourceImage() as
    | HTMLImageElement
    | HTMLCanvasElement
    | null;
  if (!tex) {
    return null;
  }
  const off = document.createElement('canvas');
  off.width = glyph.width;
  off.height = glyph.height;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.drawImage(
    tex,
    glyph.x,
    glyph.y,
    glyph.width,
    glyph.height,
    0,
    0,
    glyph.width,
    glyph.height,
  );
  const { data, width, height } = ctx.getImageData(0, 0, glyph.width, glyph.height);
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
  return { left, top, right, bottom };
}

function silkscreenGlyphScale(glyph: BitmapGlyph): number {
  if (glyph.height <= 0) {
    return 1;
  }
  return SILKSCREEN_SIZE / glyph.height;
}

/** Game-pixel inset from BitmapText x to the first opaque column of this string. */
export function silkscreenFirstOpaqueLeftInset(scene: Phaser.Scene, text: string): number {
  if (!text) {
    return 0;
  }
  const code = text.codePointAt(0) ?? 0;
  const box = silkscreenGlyphInkBox(scene, code);
  const glyph = scene.cache.bitmapFont.get(SILKSCREEN_FONT).data.chars[code] as
    | BitmapGlyph
    | undefined;
  if (!box || !glyph) {
    return 0;
  }
  return Math.round(box.left * silkscreenGlyphScale(glyph));
}

/** BitmapText x so the first opaque column of `text` lands on `opaqueLeft`. */
export function gameTextXForOpaqueLeft(
  scene: Phaser.Scene,
  opaqueLeft: number,
  text: string,
): number {
  return opaqueLeft - silkscreenFirstOpaqueLeftInset(scene, text);
}

function glyphStep(scene: Phaser.Scene, code: number): number {
  const glyph = scene.cache.bitmapFont.get(SILKSCREEN_FONT).data.chars[code] as
    | BitmapGlyph
    | undefined;
  if (!glyph || glyph.height <= 0) {
    return SILKSCREEN_SIZE;
  }
  const scale = SILKSCREEN_SIZE / glyph.height;
  const advance = (glyph as BitmapGlyph & { xAdvance?: number }).xAdvance ?? glyph.width;
  return Math.round(advance * scale);
}

/** Union of opaque ink for a Silkscreen string at BitmapText origin (game pixels). */
export function silkscreenTextInkBounds(
  scene: Phaser.Scene,
  text: string,
  originX: number,
  originY: number,
): GlyphInkBox | null {
  if (!text) {
    return null;
  }
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let x = originX;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const box = silkscreenGlyphInkBox(scene, code);
    const glyph = scene.cache.bitmapFont.get(SILKSCREEN_FONT).data.chars[code] as
      | BitmapGlyph
      | undefined;
    if (box && glyph && glyph.height > 0) {
      const scale = SILKSCREEN_SIZE / glyph.height;
      left = Math.min(left, x + box.left * scale);
      top = Math.min(top, originY + box.top * scale);
      right = Math.max(right, x + box.right * scale);
      bottom = Math.max(bottom, originY + box.bottom * scale);
    }
    x += glyphStep(scene, code);
  }
  if (!Number.isFinite(left)) {
    return null;
  }
  return {
    left: Math.round(left),
    top: Math.round(top),
    right: Math.round(right),
    bottom: Math.round(bottom),
  };
}

export function silkscreenTextInkCenterY(
  scene: Phaser.Scene,
  text: string,
  originX: number,
  originY: number,
): number {
  const box = silkscreenTextInkBounds(scene, text, originX, originY);
  if (!box) {
    return originY + SILKSCREEN_SIZE / 2;
  }
  return (box.top + box.bottom) / 2;
}