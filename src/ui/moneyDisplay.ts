import Phaser from 'phaser';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../gameText';

/** Pixel coin drawn in code; vertically aligned with 8px Silkscreen digits. */
export const MONEY_COIN_SIZE = 7;
export const MONEY_COIN_GAP = 2;

export function moneyAmountText(amount: number): string {
  return String(amount);
}

export function moneyRowWidth(scene: Phaser.Scene, amount: number): number {
  return MONEY_COIN_SIZE + MONEY_COIN_GAP + gameTextWidth(scene, moneyAmountText(amount));
}

/** Draw a small gold coin with dark rim and highlight at integer coords. */
/** Row top `y`: coin icon vertical center aligned to Silkscreen digit center. */
export function moneyCoinCenterY(y: number, _size = MONEY_COIN_SIZE): number {
  return y + SILKSCREEN_SIZE / 2;
}

/** Integer top-left Y for a coin whose vertical center matches digit center. */
export function moneyCoinTopForRow(rowTop: number, size = MONEY_COIN_SIZE): number {
  return Math.round(moneyCoinCenterY(rowTop, size) - size / 2);
}

export function drawCoinIcon(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size = MONEY_COIN_SIZE,
): void {
  const top = moneyCoinTopForRow(y, size);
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

export type CoinRect = { x: number; y: number; w: number; h: number; cx: number; cy: number };

export function coinRectAt(x: number, rowTop: number, size = MONEY_COIN_SIZE): CoinRect {
  const top = moneyCoinTopForRow(rowTop, size);
  const cy = moneyCoinCenterY(rowTop, size);
  return { x, y: top, w: size, h: size, cx: x + size / 2, cy };
}

export function layoutMoneyHudRight(
  scene: Phaser.Scene,
  rightX: number,
  y: number,
  amount: number,
  color: number,
  coinGfx: Phaser.GameObjects.Graphics,
  outCoin?: CoinRect,
): Phaser.GameObjects.BitmapText {
  const text = moneyAmountText(amount);
  const rowW = moneyRowWidth(scene, amount);
  const x = rightX - rowW;
  drawCoinIcon(coinGfx, x, y);
  const coin = coinRectAt(x, y);
  if (outCoin) {
    Object.assign(outCoin, coin);
  }
  return addGameText(scene, x + MONEY_COIN_SIZE + MONEY_COIN_GAP, y, text, color);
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
  const rowW = moneyRowWidth(scene, amount);
  const x = rightX - rowW;
  drawCoinIcon(coinGfx, x, rowTop);
  const coin = coinRectAt(x, rowTop);
  labels.add(
    addGameText(
      scene,
      x + MONEY_COIN_SIZE + MONEY_COIN_GAP,
      rowTop,
      moneyAmountText(amount),
      color,
    ),
  );
  return coin;
}