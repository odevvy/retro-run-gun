import Phaser from 'phaser';

const TEX = 'boss';
const SHOT = 'foe-shot';
export const BOSS_W = 48;
export const BOSS_H = 48;

const MAX_HP = 40;
const SCORE = 5000;

const PATTERNS = ['aim', 'spread', 'summon'] as const;
type Pattern = (typeof PATTERNS)[number];

type Phase = 'wait' | 'intro' | 'windup' | 'rest' | 'dying' | 'dead';

const TINT: Record<Pattern, number> = {
  aim: 0xffe14a,
  spread: 0xff6a3c,
  summon: 0x7ee0f2,
};

export type BossHooks = {
  /** One enemy bolt. Speeds are pixels per second. */
  fire: (x: number, y: number, vx: number, vy: number) => void;
  summon: () => void;
  /** The walker just fell. Clear shots and extra soldiers. */
  onCollapse: () => void;
  onDefeated: (points: number) => void;
  /** Wind-up flash before a pattern fires. */
  onTelegraph?: () => void;
  onBossHit?: () => void;
  onBossDying?: () => void;
};

/**
 * Armored walker for the end of a level.
 *
 * wait → intro → windup → rest → windup → …
 *                (flash)   (pause)
 * A windup that expires fires the current pattern, then rests.
 * At half health the same three patterns come out faster.
 * dying plays the flash, then onDefeated.
 */
export class BossFight {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly hooks: BossHooks;
  private readonly homeX: number;
  private readonly homeY: number;
  private state: Phase = 'wait';
  private pattern = 0;
  private timer = 0;
  private hp = MAX_HP;
  private enraged = false;
  /** Locked when a windup starts, so the shot matches the telegraph. */
  private fastBurst = false;
  private hitFlash = 0;
  private collapsed = false;

  constructor(scene: Phaser.Scene, x: number, y: number, hooks: BossHooks) {
    ensureBossTexture(scene);
    this.hooks = hooks;
    this.homeX = x;
    this.homeY = y;
    this.sprite = scene.physics.add.sprite(x, y, TEX);
    this.sprite.setDepth(4);
    this.sprite.setImmovable(true);
    const body = this.sprite.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error('Boss is missing an arcade body');
    }
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.pushable = false;
    // Cannon is on the left edge of the texture, so the box includes it.
    body.setSize(46, 42, false);
    body.setOffset(1, 6);
    // Asleep until the player steps into the arena. Shots pass through.
    this.sprite.disableBody(false, false);
  }

  get maxHp(): number {
    return MAX_HP;
  }

  get health(): number {
    return this.hp;
  }

  get raging(): boolean {
    return this.enraged;
  }

  /** Health bar is on from the intro through the death flash. */
  get barVisible(): boolean {
    return this.state !== 'wait' && this.state !== 'dead';
  }

  /** Contact hurts only while it is actually fighting. */
  get dangerous(): boolean {
    return this.state === 'intro' || this.state === 'windup' || this.state === 'rest';
  }

  activate(): void {
    if (this.state !== 'wait') {
      return;
    }
    this.sprite.enableBody(true, this.homeX, this.homeY, true, true);
    const body = this.sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setAllowGravity(false);
      body.setImmovable(true);
      body.pushable = false;
      body.setSize(46, 42, false);
      body.setOffset(1, 6);
    }
    this.enter('intro');
  }

  isDamageable(): boolean {
    return this.state !== 'wait' && this.state !== 'dying' && this.state !== 'dead';
  }

  /** True when the bullet should disappear. Asleep armor does not count. */
  absorb(): boolean {
    if (!this.isDamageable()) {
      return false;
    }
    if (this.state === 'dying' || this.state === 'dead') {
      return true;
    }
    this.hp -= 1;
    this.hooks.onBossHit?.();
    this.hitFlash = 80;
    if (!this.enraged && this.hp <= MAX_HP / 2) {
      this.enraged = true;
      this.hitFlash = 160;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.hooks.onBossDying?.();
      this.enter('dying');
    }
    return true;
  }

  update(delta: number, time: number, playerX: number, playerY: number): void {
    this.plant();
    if (this.state === 'wait' || this.state === 'dead') {
      return;
    }
    if (this.state === 'dying' && !this.collapsed) {
      this.collapsed = true;
      this.hooks.onCollapse();
    }

    this.hitFlash = Math.max(0, this.hitFlash - delta);
    this.timer -= delta;
    this.paint(time);

    if (this.timer > 0) {
      return;
    }
    if (this.state === 'dying') {
      this.finish();
      return;
    }
    if (this.state === 'windup') {
      this.fire(playerX, playerY);
      this.enter('rest');
      return;
    }
    // Intro leads into the first pattern. A rest advances to the next one.
    if (this.state === 'rest') {
      this.pattern = (this.pattern + 1) % PATTERNS.length;
    }
    this.enter('windup');
  }

  /** Stays planted. A bump must not send the walker sliding out of the arena. */
  private plant(): void {
    const body = this.sprite.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body) || !body.enable) {
      return;
    }
    body.setVelocity(0, 0);
    if (Math.abs(this.sprite.x - this.homeX) > 0.5 || Math.abs(this.sprite.y - this.homeY) > 0.5) {
      body.reset(this.homeX, this.homeY);
    }
  }

  private enter(state: 'intro' | 'windup' | 'rest' | 'dying'): void {
    this.state = state;
    if (state === 'windup') {
      this.fastBurst = this.enraged;
      this.hooks.onTelegraph?.();
    }
    this.timer = this.duration(state);
  }

  private duration(state: 'intro' | 'windup' | 'rest' | 'dying'): number {
    if (state === 'intro') {
      return 800;
    }
    if (state === 'dying') {
      return 720;
    }
    if (state === 'windup') {
      return this.fastBurst ? 280 : 500;
    }
    return this.enraged ? 520 : 920;
  }

  private current(): Pattern {
    return PATTERNS[this.pattern] ?? 'aim';
  }

  /**
   * Aimed shot is a straight line at where the player is standing, slow
   * enough to jump. The spread is three bolts: one flat, one overhead,
   * one into the floor at the walker's feet. Summon calls two soldiers.
   */
  private fire(playerX: number, playerY: number): void {
    const pattern = this.current();
    if (pattern === 'summon') {
      this.hooks.summon();
      return;
    }
    const originX = this.sprite.x - 26;
    const originY = this.sprite.y;
    if (pattern === 'aim') {
      const speed = this.fastBurst ? 160 : 112;
      const dx = playerX - originX;
      const dy = playerY - originY;
      const len = Math.hypot(dx, dy) || 1;
      this.hooks.fire(originX, originY, (dx / len) * speed, (dy / len) * speed);
      return;
    }
    const speed = this.fastBurst ? 155 : 120;
    const angles = [-0.4, 0, 0.55];
    for (const angle of angles) {
      this.hooks.fire(
        originX,
        originY,
        -Math.cos(angle) * speed,
        Math.sin(angle) * speed,
      );
    }
  }

  private paint(time: number): void {
    if (this.hitFlash > 0) {
      this.sprite.setTintFill(0xffffff);
      return;
    }
    if (this.state === 'dying') {
      const on = Math.floor(time / 70) % 2 === 0;
      if (on) {
        this.sprite.setTintFill(0xffffff);
      } else {
        this.sprite.clearTint();
      }
      return;
    }
    if (this.state === 'windup') {
      const on = Math.floor(time / 90) % 2 === 0;
      if (on) {
        this.sprite.setTintFill(TINT[this.current()]);
      } else if (this.enraged) {
        this.sprite.setTint(0xff9988);
      } else {
        this.sprite.clearTint();
      }
      return;
    }
    if (this.enraged) {
      this.sprite.setTint(0xff9988);
    } else {
      this.sprite.clearTint();
    }
  }

  private finish(): void {
    this.state = 'dead';
    this.sprite.setVisible(false);
    this.sprite.disableBody(true, true);
    this.hooks.onDefeated(SCORE);
  }
}

export function ensureFoeShotTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SHOT)) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xff5a32);
  g.fillRect(1, 0, 3, 1);
  g.fillRect(0, 1, 5, 3);
  g.fillRect(1, 4, 3, 1);
  g.fillStyle(0xfff0c4);
  g.fillRect(2, 2, 1, 1);
  g.generateTexture(SHOT, 5, 5);
  g.destroy();
}

function ensureBossTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX)) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  g.fillStyle(0x8a939c);
  g.fillRect(30, 2, 2, 8);
  g.fillStyle(0xe23d3d);
  g.fillRect(29, 0, 4, 3);

  g.fillStyle(0x3d4752);
  g.fillRect(18, 8, 18, 12);
  g.fillStyle(0x2a3138);
  g.fillRect(18, 8, 18, 3);
  g.fillStyle(0x14181c);
  g.fillRect(22, 12, 8, 4);
  g.fillStyle(0xff5a3c);
  g.fillRect(24, 13, 4, 2);

  g.fillStyle(0x4e5966);
  g.fillRect(8, 18, 32, 18);
  g.fillStyle(0x2c343c);
  g.fillRect(8, 18, 32, 4);
  g.fillStyle(0x6a7580);
  g.fillRect(10, 24, 28, 2);
  g.fillStyle(0xc47a3a);
  g.fillRect(12, 28, 10, 3);
  g.fillStyle(0xd7c15a);
  g.fillRect(14, 29, 2, 1);
  g.fillRect(18, 29, 2, 1);
  g.fillRect(34, 22, 2, 2);
  g.fillRect(34, 30, 2, 2);

  // Cannon points left, toward the side the player enters from.
  g.fillStyle(0x8a4e22);
  g.fillRect(0, 21, 20, 2);
  g.fillStyle(0xc47a3a);
  g.fillRect(0, 23, 20, 4);
  g.fillStyle(0x2a3138);
  g.fillRect(0, 23, 3, 4);
  g.fillStyle(0x6a7580);
  g.fillRect(16, 20, 4, 8);

  g.fillStyle(0x2a3138);
  g.fillRect(14, 36, 8, 6);
  g.fillRect(28, 36, 8, 6);
  g.fillStyle(0x1a1e24);
  g.fillRect(8, 42, 32, 6);
  g.fillStyle(0x3a414a);
  g.fillRect(10, 43, 12, 4);
  g.fillRect(26, 43, 12, 4);
  g.fillStyle(0x6a737c);
  g.fillRect(12, 44, 3, 2);
  g.fillRect(28, 44, 3, 2);

  g.generateTexture(TEX, BOSS_W, BOSS_H);
  g.destroy();
}
