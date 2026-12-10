// @ts-nocheck
import { HUD_LEFT_ROW_STEP, type HudLayoutMetrics } from './hud';
import type { PlayScene } from '../PlayScene';

type Box = { left: number; top: number; right: number; bottom: number };

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

const LEFT_X_TOL = 0;
const ROW_STEP_TOL = 0;

export function validateHudLayout(metrics: HudLayoutMetrics): string[] {
  const errors: string[] = [];
  const d = (x: number, y: number) => Math.abs(x - y);

  if (d(metrics.coinCy, metrics.moneyCy) > 0) {
    errors.push(
      `coin/money cy delta ${Math.abs(metrics.coinCy - metrics.moneyCy).toFixed(3)} (coin ${metrics.coinCy} vs money ${metrics.moneyCy})`,
    );
  }

  if (
    typeof metrics.scoreValueGapPx === 'number' &&
    typeof metrics.moneyValueGapPx === 'number' &&
    metrics.moneyValueGapPx !== metrics.scoreValueGapPx
  ) {
    errors.push(
      `money icon→digit gap ${metrics.moneyValueGapPx}px !== SCORE gap ${metrics.scoreValueGapPx}px`,
    );
  }

  if (metrics.weaponBounds && d(metrics.weaponBounds.left, metrics.hudLeftX) > LEFT_X_TOL) {
    errors.push(`weapon row left ${metrics.weaponBounds.left} !== hudLeftX ${metrics.hudLeftX}`);
  }
  if (d(metrics.heartBounds.left, metrics.hudLeftX) > LEFT_X_TOL) {
    errors.push(`hearts left ${metrics.heartBounds.left} !== hudLeftX ${metrics.hudLeftX}`);
  }
  if (metrics.creditsBounds && d(metrics.creditsBounds.left, metrics.hudLeftX) > LEFT_X_TOL) {
    errors.push(`credits left ${metrics.creditsBounds.left} !== hudLeftX ${metrics.hudLeftX}`);
  }

  if (d(metrics.weaponRowY - metrics.heartRowY, HUD_LEFT_ROW_STEP) > ROW_STEP_TOL) {
    errors.push(
      `heart→weapon row step ${metrics.weaponRowY - metrics.heartRowY} (expected ${HUD_LEFT_ROW_STEP})`,
    );
  }
  if (metrics.creditsRowY !== null) {
    if (d(metrics.creditsRowY - metrics.weaponRowY, HUD_LEFT_ROW_STEP) > ROW_STEP_TOL) {
      errors.push(
        `weapon→credits row step ${metrics.creditsRowY - metrics.weaponRowY} (expected ${HUD_LEFT_ROW_STEP})`,
      );
    }
  }

  const leftBoxes: Box[] = [metrics.heartBounds];
  if (metrics.weaponBounds) {
    leftBoxes.push(metrics.weaponBounds);
  }
  if (metrics.creditsBounds) {
    leftBoxes.push(metrics.creditsBounds);
  }
  for (let i = 0; i < leftBoxes.length; i += 1) {
    for (let j = i + 1; j < leftBoxes.length; j += 1) {
      const a = leftBoxes[i];
      const b = leftBoxes[j];
      if (a && b && overlaps(a, b)) {
        errors.push(`left HUD rows overlap (${i} vs ${j})`);
      }
    }
  }

  const score = metrics.scoreBounds;
  const money = metrics.moneyBounds;
  const coin = metrics.coinBounds;
  if (score && money && money.top < score.bottom) {
    errors.push(
      `score/money vertical overlap score bottom ${score.bottom} vs money top ${money.top}`,
    );
  }
  if (score && coin && overlaps(score, coin)) {
    errors.push(
      `score/coin bounds overlap score(${score.left},${score.top}) coin(${coin.left},${coin.top})`,
    );
  }
  for (const left of leftBoxes) {
    if (score && left && overlaps(left, score)) {
      errors.push('left HUD overlaps score');
    }
    if (money && left && overlaps(left, money)) {
      errors.push('left HUD overlaps money row');
    }
    if (coin && left && overlaps(left, coin)) {
      errors.push('left HUD overlaps coin');
    }
  }

  return errors;
}

export function readHudLayoutMetrics(scene: PlayScene): HudLayoutMetrics {
  scene.refreshHud();
  return scene.hudLayoutMetrics;
}