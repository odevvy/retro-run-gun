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

/** Soldiers. Slower than the player, so backing up still works. */
export const ENEMY_SPEED = 80;
/** Time between spawn attempts. */
export const ENEMY_SPAWN_MS = 1800;
/** Alive soldiers, including one that is still flashing out. */
export const MAX_ENEMIES = 4;
/** Pistol hits a soldier takes. The last one kills. */
export const ENEMY_HITS = 2;
/** White flash on a hit that leaves the soldier standing. */
export const ENEMY_HIT_FLASH_MS = 100;
/** Shove along the bullet on a non-lethal hit, in whole pixels. */
export const ENEMY_HIT_KNOCK_PX = 2;
/** White flash before a soldier is removed. Long enough to read at a glance. */
export const ENEMY_DEATH_MS = 180;

export const MAX_HEALTH = 3;
/** Contact damage is ignored for this long after a hit. */
export const INVULN_MS = 1000;
export const BLINK_MS = 80;
/**
 * Horizontal control is skipped for this long so the shove is not cancelled
 * by the run code.
 */
export const KNOCKBACK_MS = 160;
export const KNOCKBACK_X = 170;
export const KNOCKBACK_Y = -130;
export const KILL_SCORE = 100;
