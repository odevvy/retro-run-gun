import type Phaser from 'phaser';

/** Shared surface for arena bosses. PlayScene wires shots, juice, and the health bar. */
export type BossController = {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  readonly maxHp: number;
  readonly health: number;
  readonly raging: boolean;
  readonly barVisible: boolean;
  readonly dangerous: boolean;
  activate(): void;
  absorb(): boolean;
  /** True when player bullets should apply damage (not entrance / wait). */
  isDamageable(): boolean;
  update(delta: number, time: number, playerX: number, playerY: number): void;
};