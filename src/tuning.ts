/**
 * Combat pacing knobs. Boss walker timings and shot speeds stay in `bossFight.ts`.
 */

export const MAX_HEALTH = 5;
/** Chance a soldier or drone kill also drops a homing heart. */
export const HEART_DROP_CHANCE = 0.15;
/** Hearts restored by drops and level packs. */
export const HEART_HEAL_AMOUNT = 1;
/** Score when a heart is picked at full health. */
export const HEART_FULL_SCORE_BONUS = 25;

/** Continue credits granted when the run reaches level 2. */
export const LEVEL2_START_CREDITS = 3;
/** Invulnerability after spending a credit (ms). */
export const CREDIT_RESPAWN_INVULN_MS = 2000;
/** Center banner duration after spending a credit (ms). */
export const CREDIT_CONTINUE_BANNER_MS = 1500;

/** Ground soldiers and arena summons (−30% from the original 80 px/s). */
export const ENEMY_SPEED = 56;
/** Level 2 yard soldiers (+20%). */
export const ENEMY_SPEED_L2 = Math.round(ENEMY_SPEED * 1.2);

/** Soldier hop onto solid steps (one tile in both levels). */
export const ENEMY_JUMP_VY = -292;
/** Max rise soldiers hop in one jump (two tiles; matches stair steps in levels). */
export const ENEMY_MAX_STEP_UP = 32;
/** Max pit width in tiles for a committed leap. */
export const ENEMY_MAX_PIT_TILES = 4;
/** No horizontal progress this long → brief retreat. */
export const ENEMY_STUCK_MS = 1000;
export const ENEMY_RETREAT_MS = 650;
/** After this long with no progress, a terrain-only hop may be allowed. */
export const ENEMY_FORCE_UNSTICK_MS = 1000;
/** Min ms between forced terrain unstick hops on one soldier. */
export const ENEMY_UNSTICK_JUMP_COOLDOWN_MS = 1400;
/** Smallest ledge rise (px) that counts as a step — not flat ground. */
export const ENEMY_MIN_STEP_RISE_PX = 8;

/** Scout drone cruise, dive, and climb (−30% from 74 / 120 / 100). */
export const FLYER_CRUISE_SPEED = 52;
export const FLYER_DIVE_SPEED = 84;
export const FLYER_RISE_SPEED = 70;

/** Level 2: max scout drones alive outside the gunship arena. */
export const FLYER_MAX_ALIVE_L2 = 3;
/** Gunship fight: tighter cap and slower reinforcements. */
export const FLYER_MAX_ALIVE_BOSS = 2;
export const FLYER_SPAWN_INTERVAL_L2_MS = 2800;
export const FLYER_SPAWN_INTERVAL_BOSS_MS = 5200;