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

/** Heavy pistol. One shot per press, about 3.3 rounds per second. */
export const MAG_SIZE = 7;
export const RELOAD_MS = 1000;
export const FIRE_COOLDOWN_MS = 300;
/** Horizontal speed. Bullets are not affected by gravity. */
export const BULLET_SPEED = 420;
/** Visual kick on the gun sprite only. The player body is not moved. */
export const RECOIL_PX = 2;
export const RECOIL_MS = 80;
