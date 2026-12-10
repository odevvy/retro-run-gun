import { ENEMY_SPEED, RUN_SPEED } from '../constants';

/** Ground parallax scroll on the title (px/s) — matches in-game run stride timing. */
export const TITLE_SCROLL_PX_S = RUN_SPEED;

export const TITLE_RUN_SHEET_START = 2;
export const TITLE_RUN_FRAME_COUNT = 6;
/** Same frame rate as `player-run`. */
export const TITLE_HERO_RUN_FPS = 10;

/** Horizontal travel per full player run cycle at run speed (px). */
export const TITLE_RUN_STRIDE_PX =
  (RUN_SPEED * TITLE_RUN_FRAME_COUNT) / TITLE_HERO_RUN_FPS;

/** Soldiers move faster than the belt so they overtake the hero from the right. */
export const TITLE_RUNNER_PARADE_PX_S = TITLE_SCROLL_PX_S + ENEMY_SPEED * 0.85;

/** Soldier run anim vs ground slip (parade speed minus belt speed). */
export const TITLE_SOLDIER_RUN_TIME_SCALE =
  (TITLE_RUNNER_PARADE_PX_S - TITLE_SCROLL_PX_S) / ENEMY_SPEED;