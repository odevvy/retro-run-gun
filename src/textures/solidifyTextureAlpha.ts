import Phaser from 'phaser';

/**
 * Expand opaque texels into touching transparent pixels so WebGL sampling
 * does not blend alpha-zero RGB (black) into sky-backed edges at runtime.
 */
export function solidifyTextureAlpha(
  scene: Phaser.Scene,
  key: string,
): void {
  if (!scene.textures.exists(key)) {
    return;
  }
  const texture = scene.textures.get(key);
  const source = texture.getSourceImage();
  if (!(source instanceof HTMLCanvasElement)) {
    return;
  }
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return;
  }
  const base = ctx.getImageData(0, 0, w, h);
  const out = new Uint8ClampedArray(base.data);
  const data = base.data;
  const alphaThreshold = 128;
  const neighborAlpha = (x: number, y: number): boolean =>
    data[(y * w + x) * 4 + 3] >= alphaThreshold;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (data[i + 3] >= alphaThreshold) {
        continue;
      }
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) {
            continue;
          }
          if (!neighborAlpha(nx, ny)) {
            continue;
          }
          const j = (ny * w + nx) * 4;
          r += data[j];
          g += data[j + 1];
          b += data[j + 2];
          n += 1;
        }
      }
      if (n === 0) {
        continue;
      }
      out[i] = Math.round(r / n);
      out[i + 1] = Math.round(g / n);
      out[i + 2] = Math.round(b / n);
      out[i + 3] = 255;
    }
  }
  ctx.putImageData(new ImageData(out, w, h), 0, 0);
  const canvasTexture = texture as Phaser.Textures.CanvasTexture;
  if (typeof canvasTexture.refresh === 'function') {
    canvasTexture.refresh();
  }
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/** Bodies only — weapon textures keep their original transparent padding / silhouette. */
export function solidifyGameplaySpriteTextures(scene: Phaser.Scene): void {
  for (const key of ['player', 'player-aim-up', 'enemy', 'flyer']) {
    solidifyTextureAlpha(scene, key);
  }
}