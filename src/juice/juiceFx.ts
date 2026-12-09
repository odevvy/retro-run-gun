import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../constants';
import { JUICE } from './juiceConfig';

type Shell = {
  gfx: Phaser.GameObjects.Graphics;
  vx: number;
  vy: number;
  life: number;
};

const SHELL_POOL = 28;
const SHELL_W = 3;
const SHELL_H = 2;

/**
 * Muzzle flashes, casings, camera shake, and hit-stop. Shake offsets are
 * rounded each frame for pixel-perfect scroll.
 */
export class JuiceFx {
  private readonly scene: Phaser.Scene;
  private shakeMag = 0;
  private shakeLeft = 0;
  private hitStopLeft = 0;
  private flashGfx!: Phaser.GameObjects.Graphics;
  private muzzleTimer: Phaser.Time.TimerEvent | null = null;
  private readonly shellPool: Phaser.GameObjects.Graphics[] = [];
  private shells: Shell[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  create(): void {
    this.flashGfx = this.scene.add.graphics().setDepth(9).setVisible(false);
    for (let i = 0; i < SHELL_POOL; i += 1) {
      const gfx = this.scene.add.graphics().setDepth(7).setVisible(false);
      gfx.fillStyle(0xd4a64a, 1);
      gfx.fillRect(0, 0, SHELL_W, SHELL_H);
      gfx.fillStyle(0xf0c14a, 1);
      gfx.fillRect(1, 0, 1, 1);
      this.shellPool.push(gfx);
    }
  }

  get hitStopMs(): number {
    return this.hitStopLeft;
  }

  update(delta: number): void {
    if (this.shakeLeft > 0) {
      this.shakeLeft = Math.max(0, this.shakeLeft - delta);
      if (this.shakeLeft <= 0) {
        this.shakeMag = 0;
      } else {
        this.shakeMag = Math.max(0, this.shakeMag - (JUICE.shakeDecay * delta) / 1000);
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i -= 1) {
      const shell = this.shells[i];
      if (!shell) {
        continue;
      }
      shell.life -= delta;
      if (shell.life <= 0) {
        this.releaseShell(shell);
        this.shells.splice(i, 1);
        continue;
      }
      shell.gfx.x += (shell.vx * delta) / 1000;
      shell.gfx.y += (shell.vy * delta) / 1000;
      shell.vy += (380 * delta) / 1000;
      shell.gfx.setAlpha(shell.life / JUICE.shellLifeMs);
    }
  }

  cameraOffset(): { x: number; y: number } {
    if (this.shakeLeft <= 0 || this.shakeMag <= 0) {
      return { x: 0, y: 0 };
    }
    const mag = this.shakeMag;
    return {
      x: Math.round((Math.random() - 0.5) * mag * 2),
      y: Math.round((Math.random() - 0.5) * mag * 2),
    };
  }

  addShake(magnitude: number, durationMs = 120): void {
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeLeft = Math.max(this.shakeLeft, durationMs);
  }

  triggerHitStop(): void {
    this.hitStopLeft = Math.max(this.hitStopLeft, JUICE.hitStopKillMs);
  }

  consumeHitStop(delta: number): boolean {
    if (this.hitStopLeft <= 0) {
      return false;
    }
    this.hitStopLeft = Math.max(0, this.hitStopLeft - delta);
    return true;
  }

  muzzleFlash(x: number, y: number, size: number, dir: number | 'up'): void {
    const g = this.flashGfx;
    g.clear();
    g.setVisible(true);
    g.setPosition(Math.round(x), Math.round(y));
    g.fillStyle(0xfff6c8, 1);
    if (dir === 'up') {
      g.fillRect(-Math.round(size / 2), -size * 2, size, size * 2 + 2);
      g.fillStyle(0xffe14a, 1);
      g.fillRect(-1, -size, 2, size);
    } else {
      g.fillRect(-size, -Math.round(size / 2), size * 2 + dir * 2, size);
      g.fillStyle(0xffe14a, 1);
      g.fillRect(dir > 0 ? 0 : -size, -1, size, 2);
    }
    this.muzzleTimer?.remove(false);
    this.muzzleTimer = this.scene.time.delayedCall(JUICE.muzzleMs, () => {
      g.setVisible(false);
      g.clear();
      this.muzzleTimer = null;
    });
  }

  ejectShellUp(x: number, y: number, faceDir: number): void {
    this.spawnShell(x, y, faceDir * JUICE.shellSpeed * (0.5 + Math.random() * 0.3), JUICE.shellSpeed * (0.25 + Math.random() * 0.2));
  }

  ejectShell(x: number, y: number, dir: number): void {
    this.spawnShell(
      x,
      y,
      -dir * JUICE.shellSpeed * (0.6 + Math.random() * 0.4),
      -JUICE.shellSpeed * (0.4 + Math.random() * 0.3),
    );
  }

  private spawnShell(x: number, y: number, vx: number, vy: number): void {
    const gfx = this.shellPool.pop();
    if (!gfx) {
      return;
    }
    gfx.setPosition(x, y);
    gfx.setAlpha(1);
    gfx.setVisible(true);
    this.shells.push({ gfx, vx, vy, life: JUICE.shellLifeMs });
  }

  private releaseShell(shell: Shell): void {
    shell.gfx.setVisible(false);
    shell.gfx.setAlpha(1);
    this.shellPool.push(shell.gfx);
  }

  /** Brief full-view white flash (credit continue, etc.). */
  flashWhite(durationMs: number, alpha = 0.72): void {
    const g = this.scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH + 4, GAME_HEIGHT + 4, 0xffffff, alpha)
      .setScrollFactor(0)
      .setDepth(42);
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: durationMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        g.destroy();
      },
    });
  }

  respawnSparkle(worldX: number, worldY: number): void {
    const g = this.scene.add.graphics().setDepth(12).setPosition(Math.round(worldX), Math.round(worldY));
    const colors = [0xfff6c8, 0xffffff, 0x7ee0f2, 0xffe14a] as const;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      const dist = 4 + (i % 3) * 2;
      g.fillStyle(colors[i % colors.length] ?? 0xffffff, 1);
      g.fillRect(
        Math.round(Math.cos(angle) * dist) - 1,
        Math.round(Math.sin(angle) * dist) - 1,
        2,
        2,
      );
    }
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      scaleX: 1.6,
      scaleY: 1.6,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => {
        g.destroy();
      },
    });
  }

  deathPuff(x: number, y: number): void {
    const g = this.scene.add.graphics().setDepth(4).setPosition(Math.round(x), Math.round(y));
    g.fillStyle(0xc4cdd8, 0.9);
    g.fillRect(-6, -4, 12, 8);
    g.fillStyle(0xf4f4f4, 1);
    g.fillRect(-3, -2, 6, 4);
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      scale: 1.5,
      duration: JUICE.deathPuffMs,
      ease: 'Quad.easeOut',
      onComplete: () => {
        g.destroy();
      },
    });
  }
}