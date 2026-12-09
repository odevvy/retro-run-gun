import type Phaser from 'phaser';

/**
 * Nearest-neighbour upscale of a texture frame (reliable for proof; canvas crops
 * miss sprites when scroll, FIT scale, or camera Y drift).
 */
export function textureZoomDataUrl(
  textures: Phaser.Textures.TextureManager,
  key: string,
  scale = 8,
): string | null {
  if (!textures.exists(key)) {
    return null;
  }
  const frame = textures.getFrame(key);
  const image = frame.source.image as CanvasImageSource | null;
  if (!image) {
    return null;
  }
  const off = document.createElement('canvas');
  off.width = frame.width * scale;
  off.height = frame.height * scale;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame.cutX,
    frame.cutY,
    frame.width,
    frame.height,
    0,
    0,
    off.width,
    off.height,
  );
  return off.toDataURL('image/png');
}
