import Phaser from 'phaser';

function skipTitleScreen(): boolean {
  const params = new URLSearchParams(window.location.search);
  return (
    (params.get('proof') === '1' && params.get('proofTitle') !== '1') ||
    params.get('level') === '2'
  );
}

/** Loads the Silkscreen bitmap font, then hands off to the title or play scene. */
export class FontBootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    this.load.bitmapFont('silkscreen', 'fonts/silkscreen.png', 'fonts/silkscreen.xml');
  }

  create(): void {
    const texture = this.textures.get('silkscreen');
    if (texture) {
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    if (skipTitleScreen()) {
      this.scene.start('play', { fresh: true });
      return;
    }
    this.scene.start('title');
  }
}