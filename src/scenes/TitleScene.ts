import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../constants';
import {
  addGameText,
  addGameTextShadow,
  gameTextWidth,
  SILKSCREEN_SIZE,
} from '../gameText';
import { registerPlaceholderTextures } from '../textures/placeholderTextures';
import { SOLDIER_SHEET_KEY } from '../textures/enemySprites';
import {
  GUN_ANCHOR_BASE,
  PLAYER_H,
  PLAYER_SHEET_KEY,
  playerGunAnchor,
} from '../textures/playerSprites';
import { weaponById } from '../weapons';
import { TITLE_HERO_SCALE } from '../textures/titleHeroGun';
import {
  measureTitleLoopPacing,
  titleHeroLiveStripPng8x,
  validateTitleHeroGunHandOverlapLive,
} from '../textures/titleHeroLiveProof';
import { buildTitleHeroRunCycleStrip8x } from '../textures/titleHeroProof';
import {
  TITLE_HERO_RUN_FPS,
  TITLE_RUNNER_PARADE_PX_S,
  TITLE_RUN_SHEET_START,
  TITLE_RUN_STRIDE_PX,
  TITLE_SCROLL_PX_S,
  TITLE_SOLDIER_RUN_TIME_SCALE,
} from './titleHeroRun';

const TITLE_LINE_1 = 'RETRO';
const TITLE_LINE_2 = 'GUN';
const PROMPT_LABEL = 'PUSH ENTER TO START';
const TITLE_FONT_SIZE = SILKSCREEN_SIZE * 3;
const TITLE_LINE_GAP = 6;
const HERO_SCALE = TITLE_HERO_SCALE;
/** Grass top row in level 1 jungle screens. */
const GROUND_Y = 184;
const PARALLAX_LOOP_W = 512;
const SOLDIER_PARADE_SPAN = GAME_WIDTH + 200;
/** One repeating period plus a full viewport so the ground never runs out while scrolling. */
const PARALLAX_STRIP_W = PARALLAX_LOOP_W + GAME_WIDTH;
const SCROLL_SPEED = TITLE_SCROLL_PX_S;
const TILE = 16;
/** Jungle prop spacing along the title parallax strip (~2–3 trees in view). */
const TREE_SPACING = 144;
const RUNNER_COUNT = 2;
/** Stagger so at most 1–2 soldiers are on screen and respawns feel spaced out. */
const RUNNER_SPAWN_GAP = GAME_WIDTH + 120;
const RUNNER_PARADE_SPEED = TITLE_RUNNER_PARADE_PX_S;

type RunnerSprite = Phaser.GameObjects.Sprite & { laneOffset: number };

type TitleProofApi = {
  active(): boolean;
  snapRunnerForProof(): void;
  advanceScroll(seconds: number): void;
  groundCoversViewport(): boolean;
  treesOnScreen(): number;
  soldiersOnScreen(): number;
  heroRunFrame(): number;
  heroRunMetrics(): {
    scrollPxS: number;
    stridePx: number;
    heroFps: number;
    soldierPxS: number;
  };
  titleHeroRunCycleStrip8x(): string | null;
  titleHeroCanvasInk(): Promise<number>;
  validateTitleHeroGunHandOverlapLive(): string[];
  titleHeroLiveStripPng8x(): Promise<string | null>;
  measureTitleLoopPacingLive(durationMs: number): Promise<import('../textures/titleHeroLiveProof').TitleLoopPacingReport>;
  frameMetrics(): { deltaMs: number; scrollPx: number; scrollStepPx: number };
  promptLabel(): string;
  sampleTitleLoopDeltas(frames: number): {
    scrollDeltas: number[];
    soldierDeltas: number[];
    maxScrollJump: number;
    maxSoldierJump: number;
  };
};

export class TitleScene extends Phaser.Scene {
  private parallax!: Phaser.GameObjects.Container;
  private hero!: Phaser.GameObjects.Container;
  private heroBody!: Phaser.GameObjects.Sprite;
  private heroGun!: Phaser.GameObjects.Image;
  private runners: RunnerSprite[] = [];
  private promptLayer!: Phaser.GameObjects.Container;
  private promptText?: Phaser.GameObjects.BitmapText;
  private scrollPhase = 0;
  private paradeClock = 0;
  private promptY = 0;
  private blinkOn = true;
  private blinkMs = 0;
  private lastFrameDeltaMs = 0;
  private lastScrollStepPx = 0;

  constructor() {
    super('title');
  }

  create(): void {
    registerPlaceholderTextures(this);
    this.cameras.main.setBackgroundColor('#6f93a4');

    this.parallax = this.add.container(0, 0).setDepth(0);
    this.buildParallaxStrip();

    this.hero = this.add.container(Math.floor(GAME_WIDTH / 2), GROUND_Y).setDepth(5);
    this.buildHero();

    for (let i = 0; i < RUNNER_COUNT; i += 1) {
      const runner = this.add.sprite(
        GAME_WIDTH + 60 + i * RUNNER_SPAWN_GAP,
        GROUND_Y,
        SOLDIER_SHEET_KEY,
        0,
      ) as RunnerSprite;
      runner.setOrigin(0.5, 1);
      runner.setScale(HERO_SCALE);
      runner.play('soldier-run');
      runner.anims.timeScale = TITLE_SOLDIER_RUN_TIME_SCALE;
      runner.setFlipX(true);
      runner.setDepth(4);
      runner.laneOffset = i * RUNNER_SPAWN_GAP;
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
          this.scrollPhase = seconds * SCROLL_SPEED;
          this.paradeClock = seconds;
          this.parallax.x = -this.scrollOffsetPx();
          this.placeSoldiers();
        },
        groundCoversViewport: () => this.groundCoversViewport(),
        treesOnScreen: () => this.treesOnScreen(),
        soldiersOnScreen: () => this.soldiersOnScreen(),
        heroRunFrame: () => this.heroRunFrame(),
        heroRunMetrics: () => ({
          scrollPxS: TITLE_SCROLL_PX_S,
          stridePx: TITLE_RUN_STRIDE_PX,
          heroFps: TITLE_HERO_RUN_FPS,
          soldierPxS: TITLE_RUNNER_PARADE_PX_S,
        }),
        titleHeroRunCycleStrip8x: () => buildTitleHeroRunCycleStrip8x(this),
        titleHeroCanvasInk: () => this.titleHeroCanvasInk(),
        validateTitleHeroGunHandOverlapLive: () => this.validateTitleHeroGunHandOverlapLive(),
        titleHeroLiveStripPng8x: () => titleHeroLiveStripPng8x(this, this.heroBody, this.heroGun),
        measureTitleLoopPacingLive: (durationMs: number) =>
          measureTitleLoopPacing(
            () => this.frameMetrics(),
            durationMs,
          ),
        frameMetrics: () => this.frameMetrics(),
        promptLabel: () => PROMPT_LABEL,
        sampleTitleLoopDeltas: (frames: number) => this.sampleTitleLoopDeltas(frames),
      };
    }
  }

  frameMetrics(): { deltaMs: number; scrollPx: number; scrollStepPx: number } {
    return {
      deltaMs: this.lastFrameDeltaMs,
      scrollPx: this.scrollOffsetPx(),
      scrollStepPx: this.lastScrollStepPx,
    };
  }

  private validateTitleHeroGunHandOverlapLive(): string[] {
    const errors: string[] = [];
    for (let frame = 2; frame <= 7; frame += 1) {
      this.heroBody.setFrame(frame);
      this.placeHeroGun();
      errors.push(...validateTitleHeroGunHandOverlapLive(this.heroBody, this.heroGun, frame));
    }
    this.heroBody.play('player-run', true);
    return errors;
  }

  private scrollOffsetPx(): number {
    const loop = PARALLAX_LOOP_W;
    const t = this.scrollPhase / loop;
    return this.scrollPhase - Math.floor(t) * loop;
  }

  private placeSoldiers(): void {
    for (const runner of this.runners) {
      const dist = RUNNER_PARADE_SPEED * this.paradeClock + runner.laneOffset;
      runner.x = GAME_WIDTH + 64 - (dist % SOLDIER_PARADE_SPAN);
    }
  }

  /** Proof: fixed-dt step samples for jumps across scroll/soldier wrap. */
  sampleTitleLoopDeltas(frameCount: number): {
    scrollDeltas: number[];
    soldierDeltas: number[];
    maxScrollJump: number;
    maxSoldierJump: number;
  } {
    const dt = 1 / 60;
    const scrollDeltas: number[] = [];
    const soldierDeltas: number[] = [];
    let maxScrollJump = 0;
    let maxSoldierJump = 0;
    let prevScroll = this.scrollOffsetPx();
    let prevSoldier = this.runners[0]?.x ?? 0;
    const savedPhase = this.scrollPhase;
    const savedParade = this.paradeClock;
    const savedX = this.parallax.x;
    const savedRunners = this.runners.map((r) => r.x);

    for (let i = 0; i < frameCount; i += 1) {
      this.scrollPhase += SCROLL_SPEED * dt;
      this.paradeClock += dt;
      const scroll = this.scrollOffsetPx();
      this.parallax.x = -scroll;
      this.placeSoldiers();
      const s0 = this.runners[0]?.x ?? 0;
      let dScroll = scroll - prevScroll;
      if (dScroll > PARALLAX_LOOP_W / 2) {
        dScroll -= PARALLAX_LOOP_W;
      } else if (dScroll < -PARALLAX_LOOP_W / 2) {
        dScroll += PARALLAX_LOOP_W;
      }
      let dSoldier = s0 - prevSoldier;
      if (dSoldier > SOLDIER_PARADE_SPAN / 2) {
        dSoldier -= SOLDIER_PARADE_SPAN;
      } else if (dSoldier < -SOLDIER_PARADE_SPAN / 2) {
        dSoldier += SOLDIER_PARADE_SPAN;
      }
      scrollDeltas.push(dScroll);
      soldierDeltas.push(dSoldier);
      maxScrollJump = Math.max(maxScrollJump, Math.abs(dScroll));
      maxSoldierJump = Math.max(maxSoldierJump, Math.abs(dSoldier));
      prevScroll = scroll;
      prevSoldier = s0;
    }

    this.scrollPhase = savedPhase;
    this.paradeClock = savedParade;
    this.parallax.x = savedX;
    for (let i = 0; i < this.runners.length; i += 1) {
      const r = this.runners[i];
      if (r) {
        r.x = savedRunners[i] ?? r.x;
      }
    }

    return { scrollDeltas, soldierDeltas, maxScrollJump, maxSoldierJump };
  }

  private async titleHeroCanvasInk(): Promise<number> {
    const { canvasCropZoomDataUrlAsync } = await import('../proofCanvasZoom');
    const crop = {
      x: Math.floor(GAME_WIDTH / 2) - 28,
      y: GROUND_Y - 52,
      w: 56,
      h: 56,
    };
    const url = await canvasCropZoomDataUrlAsync(this, crop, 1);
    if (!url?.startsWith('data:image/png')) {
      return 0;
    }
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('title hero ink decode failed'));
      img.src = url;
    });
    const off = document.createElement('canvas');
    off.width = crop.w;
    off.height = crop.h;
    const ctx = off.getContext('2d');
    if (!ctx) {
      return 0;
    }
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, crop.w, crop.h);
    const bg = { r: 111, g: 147, b: 164 };
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] ?? 0;
      if (a < 32) {
        continue;
      }
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (Math.abs(r - bg.r) + Math.abs(g - bg.g) + Math.abs(b - bg.b) < 24) {
        continue;
      }
      ink += 1;
    }
    return ink;
  }

  update(_time: number, delta: number): void {
    this.lastFrameDeltaMs = delta;
    const dt = delta / 1000;
    const phaseBefore = this.scrollPhase;
    this.scrollPhase += SCROLL_SPEED * dt;
    this.lastScrollStepPx = this.scrollPhase - phaseBefore;
    this.paradeClock += dt;
    this.parallax.x = -this.scrollOffsetPx();

    this.placeHeroGun();
    this.placeSoldiers();

    this.blinkMs += delta;
    if (this.blinkMs >= 420) {
      this.blinkMs = 0;
      this.blinkOn = !this.blinkOn;
      this.setPromptVisible(this.blinkOn);
    }
  }

  private buildParallaxStrip(): void {
    this.buildParallaxSegment(0);
    this.buildParallaxSegment(PARALLAX_LOOP_W);
  }

  private buildParallaxSegment(offsetX: number): void {
    for (let x = 0; x < PARALLAX_STRIP_W; x += TILE) {
      const wx = offsetX + x;
      this.parallax.add(
        this.add.image(wx, GROUND_Y + TILE, 'dirt').setOrigin(0, 0),
      );
      this.parallax.add(this.add.image(wx, GROUND_Y, 'grass').setOrigin(0, 0));
    }
    for (let x = TREE_SPACING; x < PARALLAX_STRIP_W; x += TREE_SPACING) {
      const wx = offsetX + x;
      const trunk = this.add.image(wx, GROUND_Y, 'trunk').setOrigin(0.5, 1);
      const canopy = this.add.image(wx, GROUND_Y - 48, 'canopy').setOrigin(0.5, 1);
      this.parallax.add([trunk, canopy]);
      if (Math.floor(x / TREE_SPACING) % 2 === 0) {
        this.parallax.add(
          this.add.image(wx + 18, GROUND_Y, 'crate').setOrigin(0.5, 1),
        );
      }
    }
  }

  private treesOnScreen(): number {
    const viewLeft = -this.parallax.x;
    const viewRight = viewLeft + GAME_WIDTH;
    let trunks = 0;
    for (const child of this.parallax.list) {
      if (!(child instanceof Phaser.GameObjects.Image) || child.texture.key !== 'trunk') {
        continue;
      }
      const x = child.x;
      if (x >= viewLeft - 8 && x <= viewRight + 8) {
        trunks += 1;
      }
    }
    return trunks;
  }

  private soldiersOnScreen(): number {
    return this.runners.filter((r) => r.x >= -32 && r.x <= GAME_WIDTH + 32).length;
  }

  private heroRunFrame(): number {
    const frame = this.heroBody.anims.currentFrame?.frame ?? this.heroBody.frame;
    const n = Number(frame.name);
    return Number.isFinite(n) ? n : TITLE_RUN_SHEET_START;
  }

  private placeHeroGun(): void {
    const frameIndex = this.heroRunFrame();
    const def = weaponById('deagle');
    const anchor = playerGunAnchor(frameIndex);
    const poseDx = anchor.gunX - GUN_ANCHOR_BASE.gunX;
    const poseDy = anchor.gunY - GUN_ANCHOR_BASE.gunY;
    const s = HERO_SCALE;
    const cx = this.heroBody.x;
    const cy = this.heroBody.y - (PLAYER_H * s) / 2;
    this.heroGun.setOrigin(0.5, 0.5);
    this.heroGun.setAngle(0);
    this.heroGun.setFlipX(false);
    this.heroGun.setPosition(
      Math.round(cx + (def.offsetX + poseDx) * s),
      Math.round(cy + (def.offsetY + poseDy) * s),
    );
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
    this.heroBody = this.add
      .sprite(0, 0, PLAYER_SHEET_KEY, TITLE_RUN_SHEET_START)
      .setScale(s)
      .setOrigin(0.5, 1);
    this.heroBody.play('player-run', true);
    this.heroGun = this.add.image(0, 0, 'gun').setScale(s).setOrigin(0.5, 0.5);
    this.hero.add([this.heroBody, this.heroGun]);
    this.placeHeroGun();
  }

  private drawStartPrompt(visible: boolean): void {
    const promptW = gameTextWidth(this, PROMPT_LABEL);
    const promptX = Math.floor((GAME_WIDTH - promptW) / 2);
    if (!this.promptText) {
      this.promptText = addGameText(this, promptX, this.promptY, PROMPT_LABEL, 0xf0c14a);
      this.promptLayer.add(this.promptText);
    }
    this.promptText.setPosition(promptX, this.promptY);
    this.promptText.setVisible(visible);
  }

  private setPromptVisible(visible: boolean): void {
    if (this.promptText) {
      this.promptText.setVisible(visible);
    }
  }

  private beginPlay(): void {
    if (!this.scene.isActive('title')) {
      return;
    }
    this.scene.start('play', { fresh: true });
  }
}