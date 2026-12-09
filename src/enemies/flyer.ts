import Phaser from 'phaser';
import {
  FLYER_SHEET_KEY,
  registerEnemySprites,
  tickFlyerAnim,
} from '../textures/enemySprites';
import { FLYER_CRUISE_SPEED, FLYER_DIVE_SPEED, FLYER_RISE_SPEED } from '../tuning';
import type { FlyerTrigger } from '../levels/types';

const TEX = FLYER_SHEET_KEY;
/** Inset so a graze on a wing does not count. */
const BODY_W = 16;
const BODY_H = 12;

const SPEED = FLYER_CRUISE_SPEED;
const DIVE_SPEED = FLYER_DIVE_SPEED;
const RISE_SPEED = FLYER_RISE_SPEED;
const BOB = 5;
/** How long a dive holds before it climbs back to the cruise line. */
const DIVE_MS = 540;
/** Quiet cruise between dives. */
const CRUISE_GAP_MS = 2300;
const ENTER_GAP = 4;
const PATROL = 56;

const FLYER_HITS = 2;
const FLYER_SCORE = 150;
/**
 * The player has to be this close before the flyer comes in from the side.
 * Shorter than the soldier lead, so you see it cross the open air.
 */
export const FLYER_LEAD = 90;

type Mode = 'enter' | 'cruise' | 'dive' | 'rise';

/**
 * A small scout drone. It flies in from the side, bobs, and sometimes
 * dives toward the player. Two pistol hits. Placeholder art, drawn here.
 */
export class Flyer {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly homeX: number;
  private readonly cruiseY: number;
  private x: number;
  private y: number;
  private dir: number;
  private mode: Mode = 'enter';
  private modeMs = DIVE_MS;
  private gapMs = 1100;

  private constructor(
    sprite: Phaser.Physics.Arcade.Sprite,
    homeX: number,
    cruiseY: number,
    dir: number,
  ) {
    this.sprite = sprite;
    this.homeX = homeX;
    this.cruiseY = cruiseY;
    this.x = sprite.x;
    this.y = cruiseY;
    this.dir = dir;
  }

  static spawn(
    scene: Phaser.Scene,
    group: Phaser.Physics.Arcade.Group,
    spec: FlyerTrigger,
  ): Flyer | null {
    ensureFlyerTexture(scene);
    const cam = scene.cameras.main.worldView;
    const spawnX = spec.from === 'right' ? cam.right + 16 : cam.x - 16;
    const dir = spawnX <= spec.x ? 1 : -1;
    const created = group.create(spawnX, spec.y, TEX) as Phaser.GameObjects.GameObject | null;
    if (!(created instanceof Phaser.Physics.Arcade.Sprite)) {
      return null;
    }

    created.setDepth(4);
    created.clearTint();
    created.setData('dying', false);
    created.setData('hp', FLYER_HITS);
    created.setData('flash', 0);
    created.setData('points', FLYER_SCORE);
    created.setFlipX(dir < 0);
    created.play('flyer-flap');
    created.enableBody(true, spawnX, spec.y, true, true);
    const body = created.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      created.disableBody(true, true);
      return null;
    }
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(BODY_W, BODY_H);
    body.setCollideWorldBounds(false);
    return new Flyer(created, spec.x, spec.y, dir);
  }

  update(
    delta: number,
    time: number,
    playerX: number,
    playerY: number,
    surfaceY: number | null,
  ): void {
    if (!this.sprite.active || this.sprite.getData('dying') === true) {
      return;
    }

    const step = delta / 1000;
    const bob = Math.sin(time / 170) * BOB;

    if (this.mode === 'enter') {
      this.x += this.dir * SPEED * step;
      this.y = this.cruiseY + bob;
      if (Math.abs(this.x - this.homeX) <= ENTER_GAP) {
        this.x = this.homeX;
        this.mode = 'cruise';
      }
    } else if (this.mode === 'cruise') {
      this.patrol(step);
      this.y = this.cruiseY + bob;
      this.gapMs -= delta;
      if (this.gapMs <= 0) {
        this.mode = 'dive';
        this.modeMs = DIVE_MS;
      }
    } else if (this.mode === 'dive') {
      this.steer(playerX, step);
      this.y = approach(this.y, this.diveY(playerY, surfaceY), DIVE_SPEED * step);
      this.modeMs -= delta;
      if (this.modeMs <= 0) {
        this.mode = 'rise';
      }
    } else {
      this.patrol(step);
      this.y = approach(this.y, this.cruiseY + bob, RISE_SPEED * step);
      if (Math.abs(this.y - (this.cruiseY + bob)) < 2) {
        this.mode = 'cruise';
        this.gapMs = CRUISE_GAP_MS;
      }
    }

    const minX = this.homeX - PATROL;
    const maxX = this.homeX + PATROL;
    if (this.mode !== 'enter') {
      if (this.x < minX) {
        this.x = minX;
        this.dir = 1;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.dir = -1;
      }
    }

    this.sprite.setFlipX(this.dir < 0);
    tickFlyerAnim(this.sprite);
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
    const body = this.sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(this.sprite.x, this.sprite.y);
    }
  }

  /** Toward the player on x, but only while diving. Patrol clamps it. */
  private steer(playerX: number, step: number): void {
    if (playerX < this.x - 6) {
      this.dir = -1;
    } else if (playerX > this.x + 6) {
      this.dir = 1;
    }
    this.x += this.dir * 120 * step;
  }

  private patrol(step: number): void {
    this.x += this.dir * SPEED * step;
    if (this.x < this.homeX - PATROL) {
      this.dir = 1;
    } else if (this.x > this.homeX + PATROL) {
      this.dir = -1;
    }
  }

  /**
   * Drop toward the player, stopping above the floor. A player already
   * above the cruise line (a high plank) pulls the dive up instead.
   */
  private diveY(playerY: number, surfaceY: number | null): number {
    const dipped = Phaser.Math.Clamp(playerY, this.cruiseY - 28, this.cruiseY + 42);
    if (surfaceY === null) {
      return dipped;
    }
    return Math.min(dipped, surfaceY - 16);
  }
}

function approach(current: number, target: number, step: number): number {
  const delta = target - current;
  if (Math.abs(delta) <= step) {
    return target;
  }
  return current + Math.sign(delta) * step;
}

export function ensureFlyerTexture(scene: Phaser.Scene): void {
  registerEnemySprites(scene);
}
