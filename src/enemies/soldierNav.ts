import type Phaser from 'phaser';
import type { BuiltLevel } from '../levels/types';
import {
  ENEMY_JUMP_VY,
  ENEMY_FORCE_UNSTICK_MS,
  ENEMY_MAX_PIT_TILES,
  ENEMY_MAX_STEP_UP,
  ENEMY_RETREAT_MS,
  ENEMY_STUCK_MS,
} from '../tuning';

const TILE = 16;
const FEET = 12;
const GROUND_EPS = 6;
const PROBE_PX = 14;

export type SoldierNavMetrics = {
  maxStuckMs: number;
};

type NavMode = 'chase' | 'retreat';

type NavState = {
  mode: NavMode;
  retreatEnd: number;
  lastX: number;
  stuckSince: number;
  jumpLockUntil: number;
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
  return body.blocked.down || body.touching.down || Math.abs(body.velocity.y) < 8;
}

function feetY(sprite: Phaser.Physics.Arcade.Sprite): number {
  return sprite.y + FEET;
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

/** Top walk surface at a column: lowest of solid # or one-way `=`. */
function walkSurfaceY(level: BuiltLevel, c: number): number | null {
  const solid = solidY(level, c);
  const plank = plankY(level, c);
  if (solid === null) {
    return plank;
  }
  if (plank === null) {
    return solid;
  }
  return Math.min(solid, plank);
}

/** Rise onto the next tile when chasing (solid or plank). */
function stepUpBetween(level: BuiltLevel, fromCol: number, dir: number): number | null {
  const here = walkSurfaceY(level, fromCol);
  const ahead = walkSurfaceY(level, fromCol + dir);
  if (here === null || ahead === null) {
    return null;
  }
  const rise = here - ahead;
  if (rise <= 0 || rise > ENEMY_MAX_STEP_UP) {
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

/** Pit with solid landing on the far side, similar height. */
function pitCrossAhead(level: BuiltLevel, fromCol: number, dir: number): boolean {
  const here = walkSurfaceY(level, fromCol);
  if (here === null) {
    return false;
  }
  let gap = 0;
  for (let i = 1; i <= ENEMY_MAX_PIT_TILES; i += 1) {
    const c = fromCol + dir * i;
    const land = walkSurfaceY(level, c);
    if (land !== null) {
      const dy = Math.abs(here - land);
      return gap > 0 && dy <= ENEMY_MAX_STEP_UP;
    }
    gap += 1;
  }
  return false;
}

function pitAhead(level: BuiltLevel, fromCol: number, dir: number): boolean {
  const next = walkSurfaceY(level, fromCol + dir);
  const here = walkSurfaceY(level, fromCol);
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
    };
    states.set(sprite, nav);
  }
  return nav;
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
  return { maxStuckMs: 0 };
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

  if (onGround && time >= nav.jumpLockUntil && nav.mode === 'chase') {
    const blocked =
      (chaseDir > 0 && body.blocked.right) || (chaseDir < 0 && body.blocked.left);
    const rise = stepUpBetween(level, fromCol, chaseDir);

    if (rise !== null && (blocked || nearSolidLip(sprite.x, fromCol, chaseDir))) {
      body.setVelocityY(ENEMY_JUMP_VY);
      body.setVelocityX(chaseDir * speed);
      nav.jumpLockUntil = time + 420;
      nav.stuckSince = time;
      nav.lastX = sprite.x;
      sprite.setFlipX(chaseDir < 0);
      return;
    }

    if (pitAhead(level, fromCol, chaseDir) && pitCrossAhead(level, fromCol, chaseDir)) {
      body.setVelocityY(ENEMY_JUMP_VY);
      body.setVelocityX(chaseDir * speed);
      nav.jumpLockUntil = time + 520;
      nav.stuckSince = time;
      sprite.setFlipX(chaseDir < 0);
      return;
    }

    const onPlank = standingOnPlank(sprite, level);
    const hereSurf = walkSurfaceY(level, fromCol) ?? feetY(sprite);
    const playerBelow = playerY > feetY(sprite) + 8;
    if (
      playerBelow &&
      (onPlank || pitAhead(level, fromCol, chaseDir)) &&
      lowerGroundAhead(level, fromCol, chaseDir, hereSurf)
    ) {
      body.setVelocityX(chaseDir * speed);
      sprite.setFlipX(chaseDir < 0);
      return;
    }
  }

  const blockedMove =
    (moveDir > 0 && body.blocked.right) || (moveDir < 0 && body.blocked.left);
  if (
    blockedMove &&
    onGround &&
    time >= nav.jumpLockUntil &&
    childChaseNotStanding(sprite)
  ) {
    body.setVelocityY(ENEMY_JUMP_VY);
    body.setVelocityX(moveDir * speed);
    nav.jumpLockUntil = time + 420;
    nav.stuckSince = time;
    nav.lastX = sprite.x;
    sprite.setFlipX(moveDir < 0);
    return;
  }

  body.setVelocityX(moveDir * speed);
  sprite.setFlipX(moveDir < 0);

  const wedged = body.blocked.left && body.blocked.right;
  const stuckFor = time - nav.stuckSince;
  const intentButStill =
    Math.abs(body.velocity.x) > speed * 0.35 && progress < 1;
  if (
    onGround &&
    time >= nav.jumpLockUntil &&
    childChaseNotStanding(sprite) &&
    (intentButStill ||
      (wedged && stuckFor >= ENEMY_STUCK_MS) ||
      stuckFor >= ENEMY_FORCE_UNSTICK_MS)
  ) {
    body.setVelocityY(ENEMY_JUMP_VY);
    body.setVelocityX(chaseDir * speed);
    nav.jumpLockUntil = time + 480;
    nav.stuckSince = time;
    nav.lastX = sprite.x;
    nav.mode = 'chase';
    sprite.setFlipX(chaseDir < 0);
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