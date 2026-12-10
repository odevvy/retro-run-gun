import Phaser from 'phaser';
import { addGameText, gameTextWidth } from '../gameText';

/** Pixel coin drawn in code; vertically aligned with 8px Silkscreen digits. */
export const MONEY_COIN_SIZE = 8;

/** Same pixel gap as between the word SCORE and its digits on the HUD. */
export function scoreValueGapPx(scene: Phaser.Scene): number {
  return gameTextWidth(scene, 'SCORE ') - gameTextWidth(scene, 'SCORE');
}

export function moneyAmountText(amount: number): string {
  return String(amount);
}

export function moneyRowWidth(scene: Phaser.Scene, amount: number): number {
  return MONEY_COIN_SIZE + scoreValueGapPx(scene) + gameTextWidth(scene, moneyAmountText(amount));
}

/** Draw a small gold coin with dark rim and highlight at integer coords. */
export function drawCoinIcon(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  coinTop: number,
  size = MONEY_COIN_SIZE,
): void {
  const top = coinTop;
  const rim = 0x8a5c12;
  const gold = 0xf2c14a;
  const shine = 0xfff0a8;
  gfx.fillStyle(rim, 1);
  gfx.fillRect(x, top + 1, size, size - 2);
  gfx.fillRect(x + 1, top, size - 2, size);
  gfx.fillStyle(gold, 1);
  gfx.fillRect(x + 1, top + 1, size - 2, size - 2);
  gfx.fillRect(x + 2, top + 2, size - 4, size - 4);
  gfx.fillStyle(shine, 1);
  gfx.fillRect(x + 2, top + 2, 2, 1);
  gfx.fillRect(x + 2, top + 2, 1, 2);
}

export type MoneyHudNodes = {
  coinGfx: Phaser.GameObjects.Graphics;
  amountText: Phaser.GameObjects.BitmapText;
};

export type CoinRect = {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** Shared row center used for coin + digit alignment. */
  rowCy: number;
};

export function coinRectAt(
  x: number,
  coinTop: number,
  rowCy: number,
  size = MONEY_COIN_SIZE,
): CoinRect {
  return {
    x,
    y: coinTop,
    w: size,
    h: size,
    cx: x + size / 2,
    cy: rowCy,
    rowCy,
  };
}

export function layoutMoneyHudRight(
  scene: Phaser.Scene,
  rightX: number,
  rowTop: number,
  amount: number,
  color: number,
  coinGfx: Phaser.GameObjects.Graphics,
  outCoin?: CoinRect,
): Phaser.GameObjects.BitmapText {
  const gap = scoreValueGapPx(scene);
  const text = moneyAmountText(amount);
  const rowW = MONEY_COIN_SIZE + gap + gameTextWidth(scene, text);
  const coinX = rightX - rowW;
  const digitsX = coinX + MONEY_COIN_SIZE + gap;
  const amountText = addGameText(scene, digitsX, rowTop, text, color);
  const tb = amountText.getBounds();
  const rowCy = Math.round(tb.y + tb.height / 2);
  const coinTop = rowCy - MONEY_COIN_SIZE / 2;
  drawCoinIcon(coinGfx, coinX, coinTop);
  const coin = coinRectAt(coinX, coinTop, rowCy);
  if (outCoin) {
    Object.assign(outCoin, coin);
  }
  return amountText;
}

export function layoutMoneyRowRight(
  scene: Phaser.Scene,
  rightX: number,
  rowTop: number,
  amount: number,
  color: number,
  coinGfx: Phaser.GameObjects.Graphics,
  labels: Phaser.GameObjects.Container,
): CoinRect {
  const gap = scoreValueGapPx(scene);
  const rowW = moneyRowWidth(scene, amount);
  const coinX = rightX - rowW;
  const text = moneyAmountText(amount);
  const node = addGameText(scene, coinX + MONEY_COIN_SIZE + gap, rowTop, text, color);
  labels.add(node);
  const tb = node.getBounds();
  const rowCy = Math.round(tb.y + tb.height / 2);
  const coinTop = rowCy - MONEY_COIN_SIZE / 2;
  drawCoinIcon(coinGfx, coinX, coinTop);
  return coinRectAt(coinX, coinTop, rowCy);
}