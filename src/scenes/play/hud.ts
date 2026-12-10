// @ts-nocheck
import { GAME_WIDTH, MAX_HEALTH } from '../../constants';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../../gameText';
import {
  type CoinRect,
  layoutMoneyHudRight,
  moneyCoinCenterY,
} from '../../ui/moneyDisplay';
import { weaponById } from '../../weapons';
import type { PlayScene } from '../PlayScene';
import { playAmmoLabel } from './playWeaponStats';

function drawHeart(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  filled: boolean,
  flash = false,
): void {
  let color = filled ? 0xe23d3d : 0x3a2c32;
  if (flash && filled) {
    color = 0xffffff;
  } else if (flash && !filled) {
    color = 0x8fce62;
  }
  gfx.fillStyle(color, 1);
  gfx.fillRect(x + 1, y, 2, 1);
  gfx.fillRect(x + 4, y, 2, 1);
  gfx.fillRect(x, y + 1, 7, 2);
  gfx.fillRect(x + 1, y + 3, 5, 1);
  gfx.fillRect(x + 2, y + 4, 3, 1);
  gfx.fillRect(x + 3, y + 5, 1, 1);
}

const HEART_PIXEL_H = 6;
const HUD_PAD_TOP = 4;
const HUD_ROW_STEP = SILKSCREEN_SIZE;
const HUD_ROW_GAP = 2;
const LABEL_HEART_GAP = 8;

export type HudBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type HudLayoutMetrics = {
  weaponCy: number;
  heartCy: number;
  scoreCy: number;
  coinCy: number;
  moneyCy: number;
  creditsCy: number | null;
  scoreBounds: HudBounds | null;
  moneyBounds: HudBounds | null;
  coinBounds: HudBounds | null;
};

export function refreshPlayHud(scene: PlayScene): void {
  const def = weaponById(scene.weaponId);
  const spinning =
    def.spinMs > 0 && scene.fireHeld && scene.spinMs < def.spinMs;
  const label = playAmmoLabel(scene.weaponId, scene.carry, scene.upgrades);
  const heartBlink =
    scene.heartsFlashLeft > 0 ? Math.floor(scene.time.now / 80) % 2 : 0;
  const creditsBlink =
    scene.creditsFlashLeft > 0 ? Math.floor(scene.time.now / 80) % 2 : 0;
  const state = `${label}|${scene.money}|${scene.reloading ? 1 : 0}|${spinning ? 1 : 0}|${scene.health}|${scene.score}|${scene.muteHud}|${heartBlink}|${scene.levelIndex}|${scene.credits}|${creditsBlink}`;
  if (state === scene.hudState) {
    return;
  }
  scene.hudState = state;
  scene.hud.clear();
  scene.hudLabels.removeAll(true);

  const pushLabel = (text: string, x: number, y: number, color: number) => {
    const node = addGameText(scene, x, y, text, color);
    scene.hudLabels.add(node);
  };

  const topY = HUD_PAD_TOP;
  const moneyY = topY + HUD_ROW_STEP + HUD_ROW_GAP;
  const creditsY = moneyY + HUD_ROW_STEP + HUD_ROW_GAP;
  const textMid = (y: number) => y + SILKSCREEN_SIZE / 2;
  const toBounds = (node: Phaser.GameObjects.BitmapText): HudBounds => {
    const b = node.getBounds();
    return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
  };

  pushLabel(label, 6, topY, 0xf4f4f4);
  const heartsX = 6 + gameTextWidth(scene, label) + LABEL_HEART_GAP;
  const heartY = Math.round(textMid(topY) - HEART_PIXEL_H / 2);
  const heartFlash = heartBlink === 1;
  for (let i = 0; i < MAX_HEALTH; i += 1) {
    drawHeart(scene.hud, heartsX + i * 9, heartY, i < scene.health, heartFlash);
  }
  const scoreLabel = `SCORE ${scene.score}`;
  const scoreNode = addGameText(
    scene,
    GAME_WIDTH - 6 - gameTextWidth(scene, scoreLabel),
    topY,
    scoreLabel,
    0xf4f4f4,
  );
  scene.hudLabels.add(scoreNode);
  const coinRect: CoinRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
  const moneyText = layoutMoneyHudRight(
    scene,
    GAME_WIDTH - 6,
    moneyY,
    scene.money,
    0xf2c14a,
    scene.hud,
    coinRect,
  );
  scene.hudLabels.add(moneyText);
  scene.hudLayoutMetrics = {
    weaponCy: textMid(topY),
    heartCy: heartY + HEART_PIXEL_H / 2,
    scoreCy: textMid(topY),
    coinCy: coinRect.cy,
    moneyCy: textMid(moneyY),
    creditsCy: null,
    scoreBounds: toBounds(scoreNode),
    moneyBounds: toBounds(moneyText),
    coinBounds: {
      left: coinRect.x,
      top: coinRect.y,
      right: coinRect.x + coinRect.w,
      bottom: coinRect.y + coinRect.h,
    },
  };
  if (scene.reloading) {
    pushLabel('RELOADING', 6, moneyY, 0xf0c14a);
  } else if (spinning) {
    pushLabel('SPIN', 6, moneyY, 0xf0c14a);
  }
  if (scene.levelIndex >= 2) {
    const creditsLabel = `CREDITS ${scene.credits}`;
    const creditsColor = creditsBlink === 1 ? 0xffffff : 0x7ee0f2;
    pushLabel(creditsLabel, 6, creditsY, creditsColor);
    scene.hudLayoutMetrics.creditsCy = textMid(creditsY);
  }
  if (scene.muteHud.length > 0) {
    const muteY = scene.levelIndex >= 2 ? creditsY + HUD_ROW_STEP : creditsY;
    pushLabel(
      scene.muteHud,
      GAME_WIDTH - 6 - gameTextWidth(scene, scene.muteHud),
      muteY,
      0x8aa0b5,
    );
  }
}