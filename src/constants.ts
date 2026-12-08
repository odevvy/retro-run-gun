/** Internal resolution. 384×216 integer-scales to 1920×1080. */
export const GAME_WIDTH = 384;
export const GAME_HEIGHT = 216;

/** Four screens of flat ground so the camera has room to scroll. */
export const WORLD_WIDTH = GAME_WIDTH * 4;

export const GROUND_HEIGHT = 32;
export const GROUND_TOP = GAME_HEIGHT - GROUND_HEIGHT;

export const RUN_SPEED = 200;
export const JUMP_VELOCITY = -360;
export const GRAVITY_Y = 1300;
/** Multiplier applied once when jump is released early. */
export const JUMP_CUT = 0.45;
export const CAMERA_LERP_X = 0.15;
