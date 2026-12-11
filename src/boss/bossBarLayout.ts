/** Shared boss HUD: name caption + HP bar (level 1 walker and level 2 gunship). */

import type Phaser from 'phaser';
import { GAME_WIDTH } from '../constants';
import { gameTextWidth } from '../gameText';

export const BOSS_BAR_FONT_SIZE = 8;
const BOSS_BAR_INK_TOP_OFF = 5;
const BOSS_BAR_INK_BOTTOM_OFF = 9;

export const BOSS_BAR_Y = 5;
export const BOSS_BAR_H = 5;
export const BOSS_BAR_W = 84;
export const BOSS_BAR_LABEL_GAP = 3;

export function bossBarBorderTop(): number {
  return BOSS_BAR_Y - 1;
}

export function bossBarBorderBottom(): number {
  return BOSS_BAR_Y + BOSS_BAR_H;
}

export function bossBarCaptionY(): number {
  const borderTop = bossBarBorderTop();
  const borderH = BOSS_BAR_H + 2;
  const inkH = BOSS_BAR_INK_BOTTOM_OFF - BOSS_BAR_INK_TOP_OFF + 1;
  const padTop = Math.round((borderH - inkH) / 2);
  return borderTop + padTop - BOSS_BAR_INK_TOP_OFF;
}

export function bossBarHorizontalLayout(
  scene: Phaser.Scene,
  label: string,
): { left: number; barX: number; barY: number } {
  const barW = BOSS_BAR_W;
  const gap = BOSS_BAR_LABEL_GAP;
  const total = gameTextWidth(scene, label) + gap + barW;
  const left = Math.round((GAME_WIDTH - total) / 2);
  const barX = left + gameTextWidth(scene, label) + gap;
  return { left, barX, barY: BOSS_BAR_Y };
}