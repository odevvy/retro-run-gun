import Phaser from 'phaser';

export const BOSS_INTRO_BANNER_MS = 2000;
export const BOSS_INTRO_FLICKER_MS = 150;
export const BOSS_INTRO_ENTRANCE_MS = 1800;

export type BossEntranceSpec = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
};

export function walkerEntranceSpec(
  arenaRight: number,
  homeX: number,
  homeY: number,
): BossEntranceSpec {
  return {
    startX: arenaRight + 56,
    startY: homeY,
    endX: homeX,
    endY: homeY,
  };
}

export function gunshipEntranceSpec(
  arenaRight: number,
  homeX: number,
  homeY: number,
): BossEntranceSpec {
  return {
    startX: arenaRight + 64,
    startY: homeY - 52,
    endX: homeX,
    endY: homeY,
  };
}

function smoothstep(t: number): number {
  const x = Phaser.Math.Clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Shared arena intro: entrance lerp + flickering banner timing. */
export class BossArenaIntro {
  private elapsed = 0;
  private spec: BossEntranceSpec | null = null;

  private _active = false;
  /** Proof: keep banner text visible for full-frame captures. */
  proofHoldBannerOn = false;

  get isActive(): boolean {
    return this._active;
  }

  start(spec: BossEntranceSpec): void {
    this.spec = spec;
    this.elapsed = 0;
    this._active = true;
  }

  stop(): void {
    this._active = false;
    this.spec = null;
    this.elapsed = 0;
  }

  bannerVisible(): boolean {
    if (!this._active) {
      return false;
    }
    if (this.elapsed >= BOSS_INTRO_BANNER_MS) {
      return false;
    }
    if (this.proofHoldBannerOn) {
      return true;
    }
    return Math.floor(this.elapsed / BOSS_INTRO_FLICKER_MS) % 2 === 0;
  }

  entranceComplete(): boolean {
    return this._active && this.elapsed >= BOSS_INTRO_ENTRANCE_MS;
  }

  introFinished(): boolean {
    return (
      this._active &&
      this.elapsed >= Math.max(BOSS_INTRO_BANNER_MS, BOSS_INTRO_ENTRANCE_MS)
    );
  }

  /** 0..1 while the banner is on screen (for pulse animation). */
  bannerPhase(): number {
    if (!this._active) {
      return 0;
    }
    return Math.min(1, this.elapsed / BOSS_INTRO_BANNER_MS);
  }

  /** Integer-friendly pulse scale (1.0–1.08) while the banner shows. */
  bannerPulseScale(): number {
    if (!this.bannerVisible()) {
      return 1;
    }
    const wave = Math.sin(this.bannerPhase() * Math.PI * 6);
    return 1 + wave * 0.04;
  }

  update(
    delta: number,
    sprite: Phaser.Physics.Arcade.Sprite,
  ): { x: number; y: number; entranceComplete: boolean } {
    if (!this._active || !this.spec) {
      return { x: sprite.x, y: sprite.y, entranceComplete: true };
    }
    this.elapsed += delta;
    const spec = this.spec;
    const t = smoothstep(this.elapsed / BOSS_INTRO_ENTRANCE_MS);
    const x = Phaser.Math.Linear(spec.startX, spec.endX, t);
    const y = Phaser.Math.Linear(spec.startY, spec.endY, t);
    sprite.setPosition(x, y);
    const body = sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(x, y);
      body.setVelocity(0, 0);
    }
    return {
      x,
      y,
      entranceComplete: this.elapsed >= BOSS_INTRO_ENTRANCE_MS,
    };
  }
}