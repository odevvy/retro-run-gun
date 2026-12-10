import Phaser from 'phaser';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../gameText';
import { silkscreenFirstOpaqueLeftInset, silkscreenGlyphInkBox } from '../gameTextInk';

/** Opaque pixels between SCORE label right edge and value left edge (canvas-measured). */
export const HUD_SCORE_OPAQUE_GAP = 5;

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
  forHud = false,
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
  if (!forHud) {
    gfx.fillStyle(shine, 1);
    gfx.fillRect(x + 2, top + 2, 2, 1);
    gfx.fillRect(x + 2, top + 2, 1, 2);
  }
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

function moneyDigitInkCenterY(scene: Phaser.Scene, rowTop: number, amount: number): number {
  const text = moneyAmountText(amount);
  const code = text.codePointAt(0) ?? 48;
  const box = silkscreenGlyphInkBox(scene, code);
  const glyph = scene.cache.bitmapFont.get('silkscreen')?.data.chars[code] as
    | { height: number }
    | undefined;
  if (!box || !glyph || glyph.height <= 0) {
    return rowTop + SILKSCREEN_SIZE / 2;
  }
  const scale = SILKSCREEN_SIZE / glyph.height;
  return Math.round(rowTop + ((box.top + box.bottom) / 2) * scale);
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
  const text = moneyAmountText(amount);
  const leftInset = silkscreenFirstOpaqueLeftInset(scene, text);
  const coinRightOpaque = MONEY_COIN_SIZE - 1;
  const digitsOpaqueLeft = coinRightOpaque + 1 + HUD_SCORE_OPAQUE_GAP;
  const digitsX = digitsOpaqueLeft - leftInset;
  const rowW = digitsX + gameTextWidth(scene, text);
  const coinX = rightX - rowW;
  const amountText = addGameText(scene, coinX + digitsX, rowTop, text, color);
  const rowCy = moneyDigitInkCenterY(scene, rowTop, amount);
  const coinTop = Math.round(rowCy - MONEY_COIN_SIZE / 2) + 1;
  drawCoinIcon(coinGfx, coinX, coinTop, MONEY_COIN_SIZE, true);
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
  const text = moneyAmountText(amount);
  const leftInset = silkscreenFirstOpaqueLeftInset(scene, text);
  const coinRightOpaque = MONEY_COIN_SIZE - 1;
  const digitsOpaqueLeft = coinRightOpaque + 1 + HUD_SCORE_OPAQUE_GAP;
  const digitsX = digitsOpaqueLeft - leftInset;
  const rowW = digitsX + gameTextWidth(scene, text);
  const coinX = rightX - rowW;
  const node = addGameText(scene, coinX + digitsX, rowTop, text, color);
  labels.add(node);
  const rowCy = moneyDigitInkCenterY(scene, rowTop, amount);
  const coinTop = Math.round(rowCy - MONEY_COIN_SIZE / 2) + 1;
  drawCoinIcon(coinGfx, coinX, coinTop, MONEY_COIN_SIZE, true);
  return coinRectAt(coinX, coinTop, rowCy);
}