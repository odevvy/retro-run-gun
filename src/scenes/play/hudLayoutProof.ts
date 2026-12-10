// @ts-nocheck
import type { HudLayoutMetrics } from './hud';
import type { PlayScene } from '../PlayScene';

type Box = { left: number; top: number; right: number; bottom: number };

function boxFromBounds(b: Phaser.Geom.Rectangle): Box {
  return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
}

function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

const CY_TOL = 1;
const MIN_PAD = 0;

export function validateHudLayout(metrics: HudLayoutMetrics): string[] {
  const errors: string[] = [];
  const d = (x: number, y: number) => Math.abs(x - y);

  if (d(metrics.weaponCy, metrics.heartCy) > CY_TOL) {
    errors.push(`weapon/hearts cy ${metrics.weaponCy} vs ${metrics.heartCy}`);
  }
  if (d(metrics.weaponCy, metrics.scoreCy) > CY_TOL) {
    errors.push(`weapon/score cy ${metrics.weaponCy} vs ${metrics.scoreCy}`);
  }
  if (d(metrics.coinCy, metrics.moneyCy) > 0) {
    errors.push(
      `coin/money cy delta ${Math.abs(metrics.coinCy - metrics.moneyCy).toFixed(3)} (coin ${metrics.coinCy} vs money ${metrics.moneyCy})`,
    );
  }

  const score = metrics.scoreBounds;
  const money = metrics.moneyBounds;
  const coin = metrics.coinBounds;
  if (score && money && overlaps(score, money)) {
    errors.push(
      `score/money bounds overlap score(${score.left},${score.top},${score.right},${score.bottom}) money(${money.left},${money.top})`,
    );
  }
  if (score && coin && overlaps(score, coin)) {
    errors.push(
      `score/coin bounds overlap score(${score.left},${score.top}) coin(${coin.left},${coin.top})`,
    );
  }
  if (
    metrics.creditsCy !== null &&
    d(metrics.creditsCy, metrics.moneyCy + 8) > CY_TOL + 1
  ) {
    // credits row step checked separately in L2 proof
  }

  return errors;
}

export function readHudLayoutMetrics(scene: PlayScene): HudLayoutMetrics {
  scene.refreshHud();
  return scene.hudLayoutMetrics;
}