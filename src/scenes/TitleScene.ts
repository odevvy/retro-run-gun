import Phaser from 'phaser';
import { ENEMY_SPEED, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import {
  addGameText,
  addGameTextShadow,
  gameTextWidth,
  SILKSCREEN_SIZE,
} from '../gameText';
import { registerPlaceholderTextures } from '../textures/placeholderTextures';
import { SOLDIER_SHEET_KEY } from '../textures/enemySprites';
import { PLAYER_SHEET_KEY } from '../textures/playerSprites';

const TITLE_LINE_1 = 'RETRO';
const TITLE_LINE_2 = 'GUN';
const PROMPT_LABEL = 'DRUK ENTER';
const TITLE_FONT_SIZE = SILKSCREEN_SIZE * 3;
const TITLE_LINE_GAP = 6;
const HERO_SCALE = 2;
/** Grass top row in level 1 jungle screens. */
const GROUND_Y = 184;
const PARALLAX_LOOP_W = 512;
/** One repeating period plus a full viewport so the ground never runs out while scrolling. */
const PARALLAX_STRIP_W = PARALLAX_LOOP_W + GAME_WIDTH;
const SCROLL_SPEED = 28;
const TILE = 16;

type RunnerSprite = Phaser.GameObjects.Sprite & { laneOffset: number };

type TitleProofApi = {
  active(): boolean;
  snapRunnerForProof(): void;
  advanceScroll(seconds: number): void;
  groundCoversViewport(): boolean;
};

export class TitleScene extends Phaser.Scene {
  private parallax!: Phaser.GameObjects.Container;
  private hero!: Phaser.GameObjects.Container;
  private runners: RunnerSprite[] = [];
  private promptLayer!: Phaser.GameObjects.Container;
  private scroll = 0;
  private heroBobPhase = 0;
  private promptY = 0;
  private blinkOn = true;
  private blinkMs = 0;

  constructor() {
    super('title');
  }

  create(): void {
    registerPlaceholderTextures(this);
    this.cameras.main.setBackgroundColor('#6f93a4');

    this.parallax = this.add.container(0, 0).setDepth(0);
    this.buildParallaxStrip();

    const heroCenterY = GROUND_Y - 12 * HERO_SCALE;
    this.hero = this.add.container(Math.floor(GAME_WIDTH / 2), heroCenterY).setDepth(5);
    this.buildHero();

    for (let i = 0; i < 4; i += 1) {
      const runner = this.add.sprite(
        GAME_WIDTH + 60 + i * 110,
        GROUND_Y,
        SOLDIER_SHEET_KEY,
        0,
      ) as RunnerSprite;
      runner.setOrigin(0.5, 1);
      runner.setScale(HERO_SCALE);
      runner.play('soldier-run');
      runner.setFlipX(true);
      runner.setDepth(4);
      runner.laneOffset = i * 110;
      this.runners.push(runner);
    }

    const line1W = gameTextWidth(this, TITLE_LINE_1, TITLE_FONT_SIZE);
    addGameTextShadow(
      this,
      Math.floor((GAME_WIDTH - line1W) / 2),
      18,
      TITLE_LINE_1,
      0xf4f4f4,
      TITLE_FONT_SIZE,
    ).setDepth(10);
    const line2Y = 18 + TITLE_FONT_SIZE + TITLE_LINE_GAP;
    const line2W = gameTextWidth(this, TITLE_LINE_2, TITLE_FONT_SIZE);
    addGameTextShadow(
      this,
      Math.floor((GAME_WIDTH - line2W) / 2),
      line2Y,
      TITLE_LINE_2,
      0xf4f4f4,
      TITLE_FONT_SIZE,
    ).setDepth(10);

    this.promptLayer = this.add.container(0, 0).setDepth(10);
    this.promptY = GAME_HEIGHT - 22;
    this.drawStartPrompt(true);

    const promptW = gameTextWidth(this, PROMPT_LABEL);
    const promptX = Math.floor((GAME_WIDTH - promptW) / 2);
    this.add
      .zone(promptX - 6, this.promptY - 6, promptW + 12, 14)
      .setOrigin(0)
      .setDepth(11)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.beginPlay());

    const keys = this.input.keyboard;
    if (keys) {
      keys.on('keydown-ENTER', () => this.beginPlay());
      keys.on('keydown-SPACE', () => this.beginPlay());
      keys.on('keydown-J', () => this.beginPlay());
      keys.on('keydown-L', () => this.beginPlay());
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('proofTitle') === '1') {
      (window as Window & { __proofTitle?: TitleProofApi }).__proofTitle = {
        active: () => this.scene.isActive('title'),
        snapRunnerForProof: () => {
          const runner = this.runners[0];
          if (runner) {
            runner.x = Math.floor(GAME_WIDTH / 2) + 40;
            runner.setFlipX(true);
          }
        },
        advanceScroll: (seconds: number) => {
          this.scroll = (seconds * SCROLL_SPEED) % PARALLAX_LOOP_W;
          this.parallax.x = -Math.floor(this.scroll);
        },
        groundCoversViewport: () => this.groundCoversViewport(),
      };
    }
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.scroll = (this.scroll + SCROLL_SPEED * dt) % PARALLAX_LOOP_W;
    this.parallax.x = -Math.floor(this.scroll);

    this.heroBobPhase += delta;
    const heroCenterY = GROUND_Y - 12 * HERO_SCALE;
    this.hero.y = heroCenterY + Math.sin(this.heroBobPhase / 420) * 2;

    const runnerSpeed = ENEMY_SPEED * 0.85;
    for (const runner of this.runners) {
      runner.x -= runnerSpeed * dt;
      if (runner.x < -32) {
        runner.x = GAME_WIDTH + 40 + runner.laneOffset;
      }
    }

    this.blinkMs += delta;
    if (this.blinkMs >= 420) {
      this.blinkMs = 0;
      this.blinkOn = !this.blinkOn;
      this.drawStartPrompt(this.blinkOn);
    }
  }

  private buildParallaxStrip(): void {
    for (let x = 0; x < PARALLAX_STRIP_W; x += TILE) {
      this.parallax.add(
        this.add.image(x, GROUND_Y + TILE, 'dirt').setOrigin(0, 0),
      );
      this.parallax.add(this.add.image(x, GROUND_Y, 'grass').setOrigin(0, 0));
    }
    for (let x = 32; x < PARALLAX_STRIP_W; x += 72) {
      const trunk = this.add.image(x, GROUND_Y, 'trunk').setOrigin(0.5, 1);
      const canopy = this.add.image(x, GROUND_Y - 48, 'canopy').setOrigin(0.5, 1);
      this.parallax.add([trunk, canopy]);
      if (Math.floor(x / 72) % 2 === 0) {
        this.parallax.add(
          this.add.image(x + 18, GROUND_Y, 'crate').setOrigin(0.5, 1),
        );
      }
    }
  }

  /** True when grass+dirt tiles underlap every viewport column at the ground rows. */
  private groundCoversViewport(): boolean {
    const viewLeft = -this.parallax.x;
    const hasGrass = (worldX: number): boolean =>
      this.parallax.list.some((child) => {
        if (!(child instanceof Phaser.GameObjects.Image) || child.texture.key !== 'grass') {
          return false;
        }
        return worldX >= child.x && worldX < child.x + TILE;
      });
    const hasDirt = (worldX: number): boolean =>
      this.parallax.list.some((child) => {
        if (!(child instanceof Phaser.GameObjects.Image) || child.texture.key !== 'dirt') {
          return false;
        }
        return worldX >= child.x && worldX < child.x + TILE;
      });
    for (let px = 0; px < GAME_WIDTH; px += TILE) {
      const worldX = viewLeft + px;
      if (!hasGrass(worldX) || !hasDirt(worldX)) {
        return false;
      }
    }
    return true;
  }

  private buildHero(): void {
    const s = HERO_SCALE;
    const body = this.add.sprite(0, 0, PLAYER_SHEET_KEY, 0).setScale(s);
    const gun = this.add
      .image(s * 9, s * 2, 'gun')
      .setScale(s)
      .setOrigin(0.5, 0.5);
    this.hero.add([body, gun]);
  }

  private drawStartPrompt(visible: boolean): void {
    this.promptLayer.removeAll(true);
    if (!visible) {
      return;
    }
    const promptW = gameTextWidth(this, PROMPT_LABEL);
    const promptX = Math.floor((GAME_WIDTH - promptW) / 2);
    this.promptLayer.add(addGameText(this, promptX, this.promptY, PROMPT_LABEL, 0xf0c14a));
  }

  private beginPlay(): void {
    if (!this.scene.isActive('title')) {
      return;
    }
    this.scene.start('play', { fresh: true });
  }
}