import type Phaser from 'phaser';
import type { BuiltLevel } from '../levels/types';
import {
  ENEMY_JUMP_VY,
  ENEMY_FORCE_UNSTICK_MS,
  ENEMY_MAX_PIT_TILES,
  ENEMY_MAX_STEP_UP,
  ENEMY_MIN_STEP_RISE_PX,
  ENEMY_RETREAT_MS,
  ENEMY_STUCK_MS,
  ENEMY_UNSTICK_JUMP_COOLDOWN_MS,
} from '../tuning';

const TILE = 16;
const FEET = 12;
const GROUND_EPS = 6;
const PROBE_PX = 14;

export type SoldierNavMetrics = {
  maxStuckMs: number;
  /** Nav-initiated hops (proof / regression checks). */
  jumpCount: number;
};

type NavMode = 'chase' | 'retreat';

type NavState = {
  mode: NavMode;
  retreatEnd: number;
  lastX: number;
  stuckSince: number;
  jumpLockUntil: number;
  lastForceJumpAt: number;
};

const states = new WeakMap<Phaser.Physics.Arcade.Sprite, NavState>();

function col(x: number): number {
  return Math.floor(x / TILE);
}

function solidY(level: BuiltLevel, c: number): number | null {
  if (c < 0 || c >= level.surfaceY.length) {
    return null;
  }
  const y = level.surfaceY[c];
  return y === undefined ? null : y;
}

function plankY(level: BuiltLevel, c: number): number | null {
  const tx = c * TILE;
  let top: number | null = null;
  for (const ledge of level.oneWays) {
    if (tx < ledge.x || tx >= ledge.x + ledge.w) {
      continue;
    }
    if (top === null || ledge.y < top) {
      top = ledge.y;
    }
  }
  return top;
}

function grounded(body: Phaser.Physics.Arcade.Body): boolean {
  return body.blocked.down || body.touching.down;
}

function feetY(sprite: Phaser.Physics.Arcade.Sprite): number {
  return sprite.y + FEET;
}

/** Walk surface the sprite is actually standing on (not a plank overhead). */
function surfaceUnderFeet(sprite: Phaser.Physics.Arcade.Sprite, level: BuiltLevel): number | null {
  const c = col(sprite.x);
  const feet = feetY(sprite);
  const solid = solidY(level, c);
  const plank = plankY(level, c);
  if (solid !== null && Math.abs(feet - solid) <= GROUND_EPS + 4) {
    return solid;
  }
  if (plank !== null && Math.abs(feet - plank) <= GROUND_EPS + 4) {
    return plank;
  }
  if (plank !== null && solid === null && Math.abs(feet - plank) <= GROUND_EPS + 8) {
    return plank;
  }
  if (solid !== null && plank === null) {
    return solid;
  }
  return null;
}

function standingOnPlank(sprite: Phaser.Physics.Arcade.Sprite, level: BuiltLevel): boolean {
  const c = col(sprite.x);
  const plank = plankY(level, c);
  if (plank === null) {
    return false;
  }
  const solid = solidY(level, c);
  const feet = feetY(sprite);
  if (solid !== null && feet <= solid + GROUND_EPS) {
    return false;
  }
  return Math.abs(feet - plank) <= GROUND_EPS + 4;
}

/** Walk height at `c` relative to where the soldier is actually standing (ignores overhead planks). */
function walkSurfaceAt(level: BuiltLevel, c: number, feetRef: number): number | null {
  const solid = solidY(level, c);
  const plank = plankY(level, c);
  if (plank !== null && Math.abs(feetRef - plank) <= GROUND_EPS + 4) {
    return plank;
  }
  if (solid !== null && Math.abs(feetRef - solid) <= GROUND_EPS + 4) {
    return solid;
  }
  if (solid !== null && plank !== null && plank < solid - 4 && feetRef >= solid - GROUND_EPS - 4) {
    return solid;
  }
  if (solid === null) {
    return plank;
  }
  if (plank === null) {
    return solid;
  }
  return Math.min(solid, plank);
}

/** Rise in the travel direction from the soldier's footing to the next column. */
function stepUpAhead(
  sprite: Phaser.Physics.Arcade.Sprite,
  level: BuiltLevel,
  dir: number,
): number | null {
  const fromCol = col(sprite.x);
  const here = surfaceUnderFeet(sprite, level) ?? feetY(sprite);
  const ahead = walkSurfaceAt(level, fromCol + dir, here);
  if (here === null || ahead === null) {
    return null;
  }
  const rise = here - ahead;
  if (rise < ENEMY_MIN_STEP_RISE_PX || rise > ENEMY_MAX_STEP_UP) {
    return null;
  }
  return rise;
}

function nearSolidLip(spriteX: number, fromCol: number, dir: number): boolean {
  if (dir > 0) {
    return spriteX >= (fromCol + 1) * TILE - PROBE_PX;
  }
  return spriteX <= fromCol * TILE + PROBE_PX;
}

function pitCrossAhead(
  level: BuiltLevel,
  fromCol: number,
  dir: number,
  feetRef: number,
): boolean {
  const here = walkSurfaceAt(level, fromCol, feetRef);
  if (here === null) {
    return false;
  }
  let gap = 0;
  for (let i = 1; i <= ENEMY_MAX_PIT_TILES; i += 1) {
    const c = fromCol + dir * i;
    const land = walkSurfaceAt(level, c, here);
    if (land !== null) {
      const dy = Math.abs(here - land);
      return gap > 0 && dy <= ENEMY_MAX_STEP_UP;
    }
    gap += 1;
  }
  return false;
}

function pitAhead(
  level: BuiltLevel,
  fromCol: number,
  dir: number,
  feetRef: number,
): boolean {
  const next = walkSurfaceAt(level, fromCol + dir, feetRef);
  const here = walkSurfaceAt(level, fromCol, feetRef);
  return here !== null && next === null;
}

function lowerGroundAhead(
  level: BuiltLevel,
  fromCol: number,
  dir: number,
  currentSurface: number,
): boolean {
  const aheadSolid = solidY(level, fromCol + dir);
  const aheadPlank = plankY(level, fromCol + dir);
  let ahead = aheadSolid;
  if (aheadPlank !== null && (ahead === null || aheadPlank < ahead)) {
    ahead = aheadPlank;
  }
  if (ahead === null) {
    return true;
  }
  return ahead - currentSurface >= GROUND_EPS;
}

function state(sprite: Phaser.Physics.Arcade.Sprite, time: number): NavState {
  let nav = states.get(sprite);
  if (!nav) {
    nav = {
      mode: 'chase',
      retreatEnd: 0,
      lastX: sprite.x,
      stuckSince: time,
      jumpLockUntil: 0,
      lastForceJumpAt: 0,
    };
    states.set(sprite, nav);
  }
  return nav;
}

function commitJump(
  sprite: Phaser.Physics.Arcade.Sprite,
  body: Phaser.Physics.Arcade.Body,
  nav: NavState,
  time: number,
  metrics: SoldierNavMetrics,
  horiz: number,
  lockMs: number,
): void {
  body.setVelocityY(ENEMY_JUMP_VY);
  body.setVelocityX(horiz);
  nav.jumpLockUntil = time + lockMs;
  nav.stuckSince = time;
  nav.lastX = sprite.x;
  metrics.jumpCount += 1;
}

/** Proof: nav mode and timers for a chase soldier. */
export function soldierNavSnapshot(
  sprite: Phaser.Physics.Arcade.Sprite,
  time: number,
): { mode: NavMode; stuckMs: number; jumpLockedMs: number } {
  const nav = states.get(sprite);
  if (!nav) {
    return { mode: 'chase', stuckMs: 0, jumpLockedMs: 0 };
  }
  return {
    mode: nav.mode,
    stuckMs: Math.max(0, time - nav.stuckSince),
    jumpLockedMs: Math.max(0, nav.jumpLockUntil - time),
  };
}

export function resetSoldierNavMetrics(): SoldierNavMetrics {
  return { maxStuckMs: 0, jumpCount: 0 };
}

/** Clear per-sprite timers when reusing a pooled soldier in proof setups. */
export function resetSoldierNavState(sprite: Phaser.Physics.Arcade.Sprite): void {
  states.delete(sprite);
}

/**
 * Ground soldier chase: solid steps, pit hops, plank drops, stuck retreat.
 * `metrics` accumulates longest span without meaningful horizontal movement.
 */
export function updateSoldierNav(
  sprite: Phaser.Physics.Arcade.Sprite,
  body: Phaser.Physics.Arcade.Body,
  playerX: number,
  playerY: number,
  level: BuiltLevel,
  _delta: number,
  time: number,
  metrics: SoldierNavMetrics,
  speed: number,
): void {
  const nav = state(sprite, time);
  const chaseDir = sprite.x <= playerX ? 1 : -1;
  let moveDir = chaseDir;

  if (nav.mode === 'retreat') {
    moveDir = -chaseDir;
    if (time >= nav.retreatEnd) {
      nav.mode = 'chase';
      nav.stuckSince = time;
      nav.lastX = sprite.x;
    }
  }

  const progress = Math.abs(sprite.x - nav.lastX);
  if (progress > 3) {
    nav.lastX = sprite.x;
    nav.stuckSince = time;
  } else {
    const stuckFor = time - nav.stuckSince;
    metrics.maxStuckMs = Math.max(metrics.maxStuckMs, stuckFor);
    if (nav.mode === 'chase' && stuckFor >= ENEMY_STUCK_MS) {
      nav.mode = 'retreat';
      nav.retreatEnd = time + ENEMY_RETREAT_MS;
      moveDir = -chaseDir;
    }
  }

  const onGround = grounded(body);
  const fromCol = col(sprite.x);
  const feetRef = surfaceUnderFeet(sprite, level) ?? feetY(sprite);
  const stuckFor = time - nav.stuckSince;

  const tryStepJump = (dir: number): boolean => {
    const rise = stepUpAhead(sprite, level, dir);
    if (rise === null) {
      return false;
    }
    if (!nearSolidLip(sprite.x, fromCol, dir) && stuckFor < ENEMY_STUCK_MS) {
      return false;
    }
    commitJump(sprite, body, nav, time, metrics, dir * speed, 420);
    sprite.setFlipX(dir < 0);
    return true;
  };

  if (onGround && time >= nav.jumpLockUntil) {
    if (nav.mode === 'chase') {
      if (tryStepJump(chaseDir)) {
        return;
      }

      if (pitAhead(level, fromCol, chaseDir, feetRef) && pitCrossAhead(level, fromCol, chaseDir, feetRef)) {
        commitJump(sprite, body, nav, time, metrics, chaseDir * speed, 520);
        sprite.setFlipX(chaseDir < 0);
        return;
      }

      const onPlank = standingOnPlank(sprite, level);
      const hereSurf = feetRef;
      const playerBelow = playerY > feetY(sprite) + 8;
      if (
        playerBelow &&
        (onPlank || pitAhead(level, fromCol, chaseDir, feetRef)) &&
        lowerGroundAhead(level, fromCol, chaseDir, hereSurf)
      ) {
        body.setVelocityX(chaseDir * speed);
        sprite.setFlipX(chaseDir < 0);
        return;
      }
    } else if (stuckFor >= ENEMY_STUCK_MS && tryStepJump(chaseDir)) {
      nav.mode = 'chase';
      return;
    }
  }

  body.setVelocityX(moveDir * speed);
  sprite.setFlipX(moveDir < 0);

  const canForceJump =
    time >= nav.lastForceJumpAt + ENEMY_UNSTICK_JUMP_COOLDOWN_MS &&
    time >= nav.jumpLockUntil;
  if (
    onGround &&
    canForceJump &&
    childChaseNotStanding(sprite) &&
    stuckFor >= ENEMY_FORCE_UNSTICK_MS
  ) {
    const rise = stepUpAhead(sprite, level, chaseDir);
    if (
      (rise !== null && nearSolidLip(sprite.x, fromCol, chaseDir)) ||
      (pitAhead(level, fromCol, chaseDir, feetRef) &&
        pitCrossAhead(level, fromCol, chaseDir, feetRef))
    ) {
      commitJump(sprite, body, nav, time, metrics, chaseDir * speed, 480);
      nav.lastForceJumpAt = time;
      nav.mode = 'chase';
      sprite.setFlipX(chaseDir < 0);
      return;
    }
    if (nav.mode === 'chase') {
      nav.mode = 'retreat';
      nav.retreatEnd = time + ENEMY_RETREAT_MS;
      nav.stuckSince = time;
    }
  }
}

function childChaseNotStanding(sprite: Phaser.Physics.Arcade.Sprite): boolean {
  return sprite.getData('stand') !== true;
}

export function soldierInAir(sprites: readonly Phaser.Physics.Arcade.Sprite[]): boolean {
  for (const sprite of sprites) {
    if (!sprite.active || sprite.getData('dying') === true || sprite.getData('stand') === true) {
      continue;
    }
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (body && body.enable && Math.abs(body.velocity.y) > 35) {
      return true;
    }
  }
  return false;
}