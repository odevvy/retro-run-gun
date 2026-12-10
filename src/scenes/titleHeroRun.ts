import { RUN_SPEED } from '../constants';

/** Ground parallax scroll on the title screen (px/s). */
export const TITLE_SCROLL_PX_S = 28;
export const TITLE_RUN_SHEET_START = 2;
export const TITLE_RUN_FRAME_COUNT = 6;
export const TITLE_PLAYER_RUN_FPS = 10;

/** Horizontal travel per full run cycle in play (px at 1× world scale). */
export const TITLE_RUN_STRIDE_PX =
  (RUN_SPEED * TITLE_RUN_FRAME_COUNT) / TITLE_PLAYER_RUN_FPS;

/**
 * Run animation FPS on title so ground scroll during one cycle equals one in-game stride.
 * fps = scroll_px/s × frames_per_cycle / stride_px
 */
export const TITLE_HERO_RUN_FPS =
  (TITLE_SCROLL_PX_S * TITLE_RUN_FRAME_COUNT) / TITLE_RUN_STRIDE_PX;

export const TITLE_HERO_RUN_ANIM_KEY = 'title-hero-run';