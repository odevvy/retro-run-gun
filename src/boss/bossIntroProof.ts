// @ts-nocheck
import { GAME_HEIGHT, GAME_WIDTH } from '../constants';
import { BOSS_INTRO_ENTRANCE_MS } from './bossArenaIntro';
import type { BossController } from './bossController';
import type { PlayScene } from '../scenes/PlayScene';

export type BossIntroSnapshot = {
  introActive: boolean;
  bannerVisible: boolean;
  bossX: number;
  bossY: number;
  arenaRight: number;
  barVisible: boolean;
  canDamage: boolean;
};

export function bossIntroSnapshot(scene: PlayScene): BossIntroSnapshot {
  const arenaRight = scene.arena.x + scene.arena.width;
  const introActive = scene.bossIntroActive();
  return {
    introActive,
    bannerVisible: introActive && scene.bossIntroBannerVisible(),
    bossX: scene.boss.sprite.x,
    bossY: scene.boss.sprite.y,
    arenaRight,
    barVisible: scene.boss.barVisible,
    canDamage: scene.proofBossCanTakeDamage(),
  };
}

export function validateBossIntroStart(snapshot: BossIntroSnapshot): string[] {
  const errors: string[] = [];
  if (!snapshot.introActive) {
    errors.push('expected boss intro active at start');
  }
  if (snapshot.bossX <= snapshot.arenaRight - 8) {
    errors.push(
      `boss should start off-screen right: bossX=${snapshot.bossX} arenaRight=${snapshot.arenaRight}`,
    );
  }
  if (snapshot.canDamage) {
    errors.push('boss should not be damageable during intro start');
  }
  return errors;
}

export function validateBossIntroEnd(
  scene: PlayScene,
  boss: BossController,
  homeX: number,
  homeY: number,
): string[] {
  const errors: string[] = [];
  if (scene.bossIntroActive()) {
    errors.push('boss intro still active after wait');
  }
  if (!boss.barVisible) {
    errors.push('boss health bar should be visible after intro');
  }
  if (!scene.proofBossCanTakeDamage()) {
    errors.push('boss should accept damage after intro');
  }
  const dx = Math.abs(boss.sprite.x - homeX);
  const dy = Math.abs(boss.sprite.y - homeY);
  if (dx > 4 || dy > 4) {
    errors.push(`boss not at home (${boss.sprite.x},${boss.sprite.y}) expected (${homeX},${homeY})`);
  }
  return errors;
}

export const BOSS_INTRO_PROOF_WAIT_MS = BOSS_INTRO_ENTRANCE_MS + 400;

export const BOSS_INTRO_BANNER_FONT_SIZE = 16;

export function bossIntroBannerY(): number {
  return 10;
}

export function bossIntroFullCrop(): { x: number; y: number; w: number; h: number } {
  return { x: 0, y: 0, w: GAME_WIDTH, h: GAME_HEIGHT };
}