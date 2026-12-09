import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../constants';
import { drawPixelText, pixelTextWidth } from '../pixelText';

const TITLE = 'Bobaas Bob se Skiet Skouspel';
const START_LABEL = 'START';

function shouldSkipTitle(params: URLSearchParams): boolean {
  const proof = params.get('proof') === '1';
  const proofTitle = params.get('proofTitle') === '1';
  if (proof && !proofTitle) {
    return true;
  }
  if (params.get('level') === '2') {
    return true;
  }
  return false;
}

export class TitleScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Graphics;
  private startY = 0;
  private startW = 0;
  private blinkOn = true;
  private blinkMs = 0;

  constructor() {
    super('title');
  }

  create(): void {
    const params = new URLSearchParams(window.location.search);
    if (shouldSkipTitle(params)) {
      this.scene.start('play', { fresh: true });
      return;
    }

    this.cameras.main.setBackgroundColor('#6f93a4');
    this.backdrop = this.add.graphics().setDepth(0);
    this.drawBackdrop();

    this.text = this.add.graphics().setDepth(2);
    const titleW = pixelTextWidth(TITLE);
    drawPixelText(
      this.text,
      TITLE,
      Math.floor((GAME_WIDTH - titleW) / 2),
      58,
      0xf4f4f4,
    );

    this.startW = pixelTextWidth(START_LABEL);
    const startX = Math.floor((GAME_WIDTH - this.startW) / 2);
    this.startY = 148;
    this.drawStartPrompt(true);

    this.add
      .zone(startX - 4, this.startY - 4, this.startW + 8, 12)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.beginPlay());

    const keys = this.input.keyboard;
    if (keys) {
      keys.on('keydown-ENTER', () => this.beginPlay());
      keys.on('keydown-SPACE', () => this.beginPlay());
      keys.on('keydown-J', () => this.beginPlay());
      keys.on('keydown-L', () => this.beginPlay());
    }

    if (params.get('proofTitle') === '1') {
      (window as Window & { __proofTitle?: { active(): boolean } }).__proofTitle = {
        active: () => this.scene.isActive('title'),
      };
    }
  }

  update(_time: number, delta: number): void {
    this.blinkMs += delta;
    if (this.blinkMs < 420) {
      return;
    }
    this.blinkMs = 0;
    this.blinkOn = !this.blinkOn;
    this.drawStartPrompt(this.blinkOn);
  }

  private drawBackdrop(): void {
    const g = this.backdrop;
    g.clear();
    g.fillStyle(0x5a7d8c, 1);
    g.fillRect(0, GAME_HEIGHT - 56, GAME_WIDTH, 56);
    g.fillStyle(0x4a6d4a, 1);
    g.fillRect(0, GAME_HEIGHT - 40, GAME_WIDTH, 16);
    g.fillStyle(0x3d5a3d, 1);
    for (let x = 0; x < GAME_WIDTH; x += 24) {
      g.fillRect(x, GAME_HEIGHT - 52, 10, 18);
    }
  }

  private drawStartPrompt(visible: boolean): void {
    const startX = Math.floor((GAME_WIDTH - this.startW) / 2);
    this.text.clear();
    const titleW = pixelTextWidth(TITLE);
    drawPixelText(
      this.text,
      TITLE,
      Math.floor((GAME_WIDTH - titleW) / 2),
      58,
      0xf4f4f4,
    );
    if (visible) {
      drawPixelText(this.text, START_LABEL, startX, this.startY, 0xf0c14a);
    }
  }

  private beginPlay(): void {
    if (!this.scene.isActive('title')) {
      return;
    }
    this.scene.start('play', { fresh: true });
  }
}
