import Phaser from 'phaser';

export type GamePixelCrop = { x: number; y: number; w: number; h: number };

/** Sprite bounds in internal game pixels (384×216 space), before camera zoom. */
export function spriteGameCrop(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image,
): GamePixelCrop {
  const cam = scene.cameras.main;
  const scrollX = cam.scrollX;
  const scrollY = cam.scrollY;
  const ox = sprite.width * sprite.originX;
  const oy = sprite.height * sprite.originY;
  const x = Math.floor(sprite.x - ox - scrollX);
  const y = Math.floor(sprite.y - oy - scrollY);
  return { x, y, w: sprite.width, h: sprite.height };
}

/** Union of several sprites/images in viewport pixel space. */
export function unionGameCrop(
  scene: Phaser.Scene,
  objects: Array<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image>,
): GamePixelCrop | null {
  if (objects.length === 0) {
    return null;
  }
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const object of objects) {
    const c = spriteGameCrop(scene, object);
    x1 = Math.min(x1, c.x);
    y1 = Math.min(y1, c.y);
    x2 = Math.max(x2, c.x + c.w);
    y2 = Math.max(y2, c.y + c.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Nearest-neighbour 8× upscale of a viewport crop from the WebGL framebuffer. */
export function canvasCropZoomDataUrlAsync(
  scene: Phaser.Scene,
  crop: GamePixelCrop,
  scale = 8,
): Promise<string | null> {
  const renderer = scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
    return Promise.resolve(null);
  }
  const { x, y, w, h } = crop;
  if (w <= 0 || h <= 0) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
  const callback = (snapshot: HTMLImageElement | Phaser.Display.Color): void => {
      if (!(snapshot instanceof HTMLImageElement)) {
        resolve(null);
        return;
      }
      const image = snapshot;
      const off = document.createElement('canvas');
      off.width = w * scale;
      off.height = h * scale;
      const out = off.getContext('2d');
      if (!out) {
        resolve(null);
        return;
      }
      out.imageSmoothingEnabled = false;
      out.drawImage(image, 0, 0, off.width, off.height);
      resolve(off.toDataURL('image/png'));
    };
    renderer.snapshotArea(x, y, w, h, callback, 'image/png', 1);
  });
}