import Phaser from 'phaser';

export const SILKSCREEN_FONT = 'silkscreen';
/** Native Silkscreen grid size; use this or exact integer multiples only. */
export const SILKSCREEN_SIZE = 8;

export function gameTextWidth(
  scene: Phaser.Scene,
  text: string,
  size: number = SILKSCREEN_SIZE,
): number {
  const probe = scene.make.bitmapText({
    x: -4096,
    y: -4096,
    font: SILKSCREEN_FONT,
    text,
    size,
  });
  const width = probe.width;
  probe.destroy();
  return width;
}

export function addGameText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: number,
  size: number = SILKSCREEN_SIZE,
): Phaser.GameObjects.BitmapText {
  const label = scene.add.bitmapText(
    Math.round(x),
    Math.round(y),
    SILKSCREEN_FONT,
    text,
    size,
  );
  label.setTint(color);
  label.setOrigin(0, 0);
  return label;
}

/** Dark offset copy plus main fill for readable titles. */
export function addGameTextShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: number,
  size: number = SILKSCREEN_SIZE,
): Phaser.GameObjects.Container {
  const layer = scene.add.container(0, 0);
  const rx = Math.round(x);
  const ry = Math.round(y);
  const shadow = scene.add.bitmapText(rx + 1, ry + 1, SILKSCREEN_FONT, text, size);
  shadow.setTint(0x0e1016);
  shadow.setOrigin(0, 0);
  const main = scene.add.bitmapText(rx, ry, SILKSCREEN_FONT, text, size);
  main.setTint(color);
  main.setOrigin(0, 0);
  layer.add([shadow, main]);
  return layer;
}

export function gameTextLayerWidth(
  scene: Phaser.Scene,
  text: string,
  size: number = SILKSCREEN_SIZE,
): number {
  return gameTextWidth(scene, text, size);
}