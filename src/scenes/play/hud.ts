// @ts-nocheck
import { GAME_WIDTH, MAX_HEALTH } from '../../constants';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../../gameText';
import { gameTextXForOpaqueLeft } from '../../gameTextInk';
import {
  type CoinRect,
  layoutMoneyHudRight,
  scoreValueGapPx,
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
  gfx.fillRect(x, y + 1, 1, 4);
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
/** Vertical distance between left HUD text rows (hearts / weapon / credits). */
export const HUD_LEFT_ROW_STEP = HUD_ROW_STEP + HUD_ROW_GAP;
/** First opaque column of the first heart icon. */
export const HUD_LEFT_X = 4;

export type HudBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type HudLayoutMetrics = {
  hudLeftX: number;
  heartRowY: number;
  weaponRowY: number;
  creditsRowY: number | null;
  heartCy: number;
  weaponCy: number;
  scoreCy: number;
  coinCy: number;
  moneyCy: number;
  creditsCy: number | null;
  heartBounds: HudBounds;
  weaponBounds: HudBounds | null;
  creditsBounds: HudBounds | null;
  scoreBounds: HudBounds | null;
  scoreLabelBounds: HudBounds | null;
  scoreValueBounds: HudBounds | null;
  moneyBounds: HudBounds | null;
  coinBounds: HudBounds | null;
  scoreValueGapPx: number;
  moneyValueGapPx: number;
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

  const pushLeftHudText = (text: string, rowY: number, color: number) => {
    const x = gameTextXForOpaqueLeft(scene, HUD_LEFT_X, text);
    const node = addGameText(scene, x, rowY, text, color);
    scene.hudLabels.add(node);
    return node;
  };

  const heartRowY = HUD_PAD_TOP;
  const weaponRowY = heartRowY + HUD_LEFT_ROW_STEP;
  const creditsRowY = weaponRowY + HUD_LEFT_ROW_STEP;
  const textMid = (y: number) => y + SILKSCREEN_SIZE / 2;
  const toBounds = (node: Phaser.GameObjects.BitmapText): HudBounds => {
    const b = node.getBounds();
    return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
  };

  const heartY = Math.round(textMid(heartRowY) - HEART_PIXEL_H / 2);
  const heartFlash = heartBlink === 1;
  const heartRight = HUD_LEFT_X + MAX_HEALTH * 9;
  for (let i = 0; i < MAX_HEALTH; i += 1) {
    drawHeart(scene.hud, HUD_LEFT_X + i * 9, heartY, i < scene.health, heartFlash);
  }
  const heartBounds: HudBounds = {
    left: HUD_LEFT_X,
    top: heartY,
    right: heartRight,
    bottom: heartY + HEART_PIXEL_H,
  };

  let weaponBounds: HudBounds | null = null;
  if (scene.reloading) {
    weaponBounds = toBounds(pushLeftHudText('RELOADING', weaponRowY, 0xf0c14a));
  } else if (spinning) {
    weaponBounds = toBounds(pushLeftHudText('SPIN', weaponRowY, 0xf0c14a));
  } else {
    weaponBounds = toBounds(pushLeftHudText(label, weaponRowY, 0xf4f4f4));
  }

  const scoreGap = scoreValueGapPx(scene);
  const scoreWord = 'SCORE';
  const scoreVal = String(scene.score);
  const scoreRowW = gameTextWidth(scene, scoreWord) + scoreGap + gameTextWidth(scene, scoreVal);
  const scoreX = GAME_WIDTH - 6 - scoreRowW;
  const scoreLabelNode = addGameText(scene, scoreX, heartRowY, scoreWord, 0xf4f4f4);
  const scoreValueNode = addGameText(
    scene,
    scoreX + gameTextWidth(scene, scoreWord) + scoreGap,
    heartRowY,
    scoreVal,
    0xf4f4f4,
  );
  scene.hudLabels.add(scoreLabelNode);
  scene.hudLabels.add(scoreValueNode);
  const scoreLabelBounds = toBounds(scoreLabelNode);
  const scoreValueBounds = toBounds(scoreValueNode);
  const scoreBounds: HudBounds = {
    left: scoreLabelBounds.left,
    top: scoreLabelBounds.top,
    right: scoreValueBounds.right,
    bottom: scoreLabelBounds.bottom,
  };
  const moneyRowY = Math.max(
    heartRowY + HUD_LEFT_ROW_STEP,
    scoreBounds.bottom + 1,
  );

  const coinRect: CoinRect = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, rowCy: 0 };
  const moneyText = layoutMoneyHudRight(
    scene,
    GAME_WIDTH - 6,
    moneyRowY,
    scene.money,
    0xf2c14a,
    scene.hud,
    coinRect,
  );
  scene.hudLabels.add(moneyText);

  let creditsBounds: HudBounds | null = null;
  let creditsCy: number | null = null;
  if (scene.levelIndex >= 2) {
    const creditsColor = creditsBlink === 1 ? 0xffffff : 0x7ee0f2;
    const creditsGap = scoreValueGapPx(scene);
    const creditsWord = 'CREDITS';
    const creditsVal = String(scene.credits);
    const creditsW =
      gameTextWidth(scene, creditsWord) + creditsGap + gameTextWidth(scene, creditsVal);
    const creditsLabelNode = pushLeftHudText(creditsWord, creditsRowY, creditsColor);
    const creditsValueNode = addGameText(
      scene,
      creditsLabelNode.x + gameTextWidth(scene, creditsWord) + creditsGap,
      creditsRowY,
      creditsVal,
      creditsColor,
    );
    scene.hudLabels.add(creditsValueNode);
    creditsBounds = {
      left: creditsLabelNode.x,
      top: creditsLabelNode.y,
      right: creditsValueNode.x + creditsValueNode.width,
      bottom: creditsLabelNode.y + SILKSCREEN_SIZE,
    };
    creditsCy = textMid(creditsRowY);
  }

  const moneyBounds = toBounds(moneyText);
  const coinBounds: HudBounds = {
    left: coinRect.x,
    top: coinRect.y,
    right: coinRect.x + coinRect.w,
    bottom: coinRect.y + coinRect.h,
  };

  scene.hudLayoutMetrics = {
    hudLeftX: HUD_LEFT_X,
    heartRowY,
    weaponRowY,
    creditsRowY: scene.levelIndex >= 2 ? creditsRowY : null,
    heartCy: heartY + HEART_PIXEL_H / 2,
    weaponCy: textMid(weaponRowY),
    scoreCy: textMid(heartRowY),
    coinCy: coinRect.rowCy,
    moneyCy: coinRect.rowCy,
    creditsCy,
    heartBounds,
    weaponBounds,
    creditsBounds,
    scoreBounds,
    scoreLabelBounds,
    scoreValueBounds,
    moneyBounds,
    coinBounds,
    scoreValueGapPx: scoreValueGapPx(scene),
    moneyValueGapPx: Math.round(moneyBounds.left - coinBounds.right),
  };

  if (scene.muteHud.length > 0) {
    const muteY = scene.levelIndex >= 2 ? creditsRowY + HUD_LEFT_ROW_STEP : creditsRowY;
    const muteText = scene.muteHud;
    scene.hudLabels.add(
      addGameText(
        scene,
        GAME_WIDTH - 6 - gameTextWidth(scene, muteText),
        muteY,
        muteText,
        0x8aa0b5,
      ),
    );
  }
}

/** Proof helper: AK47 with a readable mag/reserve line on the weapon row. */
export function prepHudAk47ProofLoadout(scene: PlayScene): void {
  if (!scene.carry.has('ak47')) {
    const stats = scene.weaponStats('ak47');
    scene.carry.set('ak47', { mag: stats.magSize, reserve: stats.reserve });
    scene.syncOwnedWeapons();
  }
  scene.carry.set('ak47', { mag: 30, reserve: 74 });
  scene.equip('ak47');
}