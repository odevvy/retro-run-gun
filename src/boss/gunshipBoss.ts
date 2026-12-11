import Phaser from 'phaser';
import { GAME_HEIGHT } from '../constants';
import type { BossArena } from '../levels/types';

/** Gunship hovers in the upper third of the 384×216 frame (was arena.floorY - 56). */
export const GUNSHIP_CRUISE_Y = Math.round(GAME_HEIGHT * 0.27);
import type { BossController } from './bossController';

const TEX = 'gunship-boss';
const GUNSHIP_W = 52;
const GUNSHIP_H = 28;

const MAX_HP = 50;
const SCORE = 8000;

const PATTERNS = ['burst', 'bomb', 'summonDrones'] as const;
type Pattern = (typeof PATTERNS)[number];

type Phase = 'wait' | 'intro' | 'windup' | 'rest' | 'dying' | 'dead';

const TINT: Record<Pattern, number> = {
  burst: 0xffe14a,
  bomb: 0xff6a3c,
  summonDrones: 0x7ee0f2,
};

export type GunshipHooks = {
  fire: (x: number, y: number, vx: number, vy: number) => void;
  dropBomb: (x: number, y: number) => void;
  summonFlyers: (count: number) => void;
  onCollapse: () => void;
  onDefeated: (points: number) => void;
  onTelegraph?: () => void;
  onBossHit?: () => void;
  onBossDying?: () => void;
};

/**
 * Hovering gunship for level 2. Patrols the top of the arena, then telegraphs
 * a five-shot burst, a ground bomb, or two scout drones.
 */
export class GunshipBoss implements BossController {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly hooks: GunshipHooks;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly cruiseY: number;
  private patrolSpeed = 46;
  private patrolDir = -1;
  private state: Phase = 'wait';
  private pattern = 0;
  private timer = 0;
  private hp = MAX_HP;
  private enraged = false;
  private fastBurst = false;
  private hitFlash = 0;
  private collapsed = false;

  constructor(
    scene: Phaser.Scene,
    arena: BossArena,
    hooks: GunshipHooks,
  ) {
    ensureGunshipTexture(scene);
    this.hooks = hooks;
    const pad = 36;
    this.minX = arena.x + pad;
    this.maxX = arena.x + arena.width - pad;
    this.cruiseY = GUNSHIP_CRUISE_Y;
    const x = arena.x + arena.width * 0.55;
    this.sprite = scene.physics.add.sprite(x, this.cruiseY, TEX);
    this.sprite.setDepth(4);
    this.sprite.setImmovable(true);
    const body = this.sprite.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error('Gunship is missing an arcade body');
    }
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.pushable = false;
    body.setSize(50, 28, false);
    body.setOffset(1, 0);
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

  get barVisible(): boolean {
    return this.state !== 'wait' && this.state !== 'dead';
  }

  get dangerous(): boolean {
    return this.state === 'intro' || this.state === 'windup' || this.state === 'rest';
  }

  activate(): void {
    if (this.state !== 'wait') {
      return;
    }
    this.sprite.enableBody(true, this.sprite.x, this.cruiseY, true, true);
    const body = this.sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setAllowGravity(false);
      body.setImmovable(true);
      body.pushable = false;
    }
    this.enter('intro');
  }

  isDamageable(): boolean {
    return this.state !== 'wait' && this.state !== 'dying' && this.state !== 'dead';
  }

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
      this.patrolSpeed = 72;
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
    if (this.state === 'wait' || this.state === 'dead') {
      return;
    }
    if (this.state === 'dying' && !this.collapsed) {
      this.collapsed = true;
      this.hooks.onCollapse();
    }

    if (this.state !== 'dying') {
      this.patrol(delta);
    } else {
      const body = this.sprite.body;
      if (body instanceof Phaser.Physics.Arcade.Body) {
        body.setVelocity(0, 0);
      }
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
    if (this.state === 'rest') {
      this.pattern = (this.pattern + 1) % PATTERNS.length;
    }
    this.enter('windup');
  }

  private patrol(delta: number): void {
    const body = this.sprite.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      return;
    }
    const step = (this.patrolSpeed * delta) / 1000;
    let next = this.sprite.x + this.patrolDir * step;
    if (next <= this.minX) {
      next = this.minX;
      this.patrolDir = 1;
    } else if (next >= this.maxX) {
      next = this.maxX;
      this.patrolDir = -1;
    }
    body.reset(next, this.cruiseY);
    body.setVelocity(0, 0);
    this.sprite.setFlipX(this.patrolDir < 0);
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
      return 700;
    }
    if (state === 'dying') {
      return 760;
    }
    if (state === 'windup') {
      return this.fastBurst ? 240 : 460;
    }
    return this.enraged ? 460 : 780;
  }

  private current(): Pattern {
    return PATTERNS[this.pattern] ?? 'burst';
  }

  private fire(playerX: number, playerY: number): void {
    const pattern = this.current();
    const bellyX = this.sprite.x;
    const bellyY = this.sprite.y + 10;
    if (pattern === 'bomb') {
      this.hooks.dropBomb(bellyX, bellyY);
      return;
    }
    if (pattern === 'summonDrones') {
      this.hooks.summonFlyers(2);
      return;
    }
    const speed = this.fastBurst ? 175 : 130;
    const spread = 0.12;
    for (let i = -2; i <= 2; i += 1) {
      const dx = playerX - bellyX;
      const dy = playerY - bellyY;
      const base = Math.atan2(dy, dx) + i * spread;
      this.hooks.fire(bellyX, bellyY, Math.cos(base) * speed, Math.sin(base) * speed);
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

export function ensureBossBombTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists('boss-bomb')) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x2a3140);
  g.fillRect(1, 0, 6, 8);
  g.fillStyle(0xe23d3d);
  g.fillRect(0, 6, 8, 3);
  g.fillStyle(0xfff0c4);
  g.fillRect(3, 2, 2, 2);
  g.generateTexture('boss-bomb', 8, 9);
  g.destroy();
}

function ensureGunshipTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX)) {
    return;
  }
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const w = GUNSHIP_W;
  const h = GUNSHIP_H;

  g.fillStyle(0x5a6674);
  g.fillRect(6, 10, w - 12, 10);
  g.fillStyle(0x3d4754);
  g.fillRect(8, 10, w - 16, 4);
  g.fillStyle(0x8aa0b8);
  g.fillRect(14, 6, w - 28, 6);
  g.fillStyle(0x7ee0f2);
  g.fillRect(w / 2 - 4, 8, 8, 2);

  g.fillStyle(0x6a7580);
  g.fillRect(2, 12, 10, 3);
  g.fillRect(w - 12, 12, 10, 3);
  g.fillStyle(0x4a5560);
  g.fillRect(0, 14, 6, 8);
  g.fillRect(w - 6, 14, 6, 8);
  g.fillStyle(0x2a3138);
  g.fillRect(1, 20, 4, 4);
  g.fillRect(w - 5, 20, 4, 4);

  g.fillStyle(0xc47a3a);
  g.fillRect(w / 2 - 10, 16, 20, 4);
  g.fillStyle(0xff5a32);
  g.fillRect(w / 2 - 2, 18, 4, 2);

  g.generateTexture(TEX, w, h);
  g.destroy();
}