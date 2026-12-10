import { GAME_WIDTH } from '../constants';
import { SILKSCREEN_SIZE } from '../gameText';
import { MENU_WEAPON_ICON_W } from './menuWeaponIcon';

export const UPGRADE_PANEL_X = 16;
export const UPGRADE_PANEL_Y = 28;
export const UPGRADE_PANEL_W = GAME_WIDTH - 32;
export const UPGRADE_PANEL_PAD = 8;
export const UPGRADE_PANEL_H = 180;
export const UPGRADE_ROW_H = 9;
export const UPGRADE_HEADER_H = 10;
export const UPGRADE_SECTION_GAP = 2;
export const UPGRADE_VIEW_TOP_OFFSET = 14;
export const UPGRADE_FOOTER_PAD = 8;
export const UPGRADE_FOOTER_DESC_GAP = 4;

export function upgradePanelInnerBottom(): number {
  return UPGRADE_PANEL_Y + UPGRADE_PANEL_H - 1;
}

export function upgradeRowTextY(lineY: number): number {
  return lineY + Math.floor((UPGRADE_ROW_H - SILKSCREEN_SIZE) / 2);
}

export function upgradeHeaderIconY(lineY: number): number {
  return lineY + Math.floor((UPGRADE_HEADER_H - 7) / 2);
}

export function upgradeHeaderNameX(): number {
  return UPGRADE_PANEL_X + UPGRADE_PANEL_PAD + MENU_WEAPON_ICON_W + 4;
}

export function upgradeMoneyRowRightX(): number {
  return UPGRADE_PANEL_X + UPGRADE_PANEL_W - UPGRADE_PANEL_PAD;
}

export function upgradeTitleRowTop(): number {
  return UPGRADE_PANEL_Y + UPGRADE_PANEL_PAD;
}