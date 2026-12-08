import { GRAVITY_Y, JUMP_VELOCITY } from '../constants';
import { buildLevel } from './buildLevel';

/** Pixels the player can rise with a full jump (no early cut). */
export function maxJumpHeightPx(): number {
  const vy = Math.abs(JUMP_VELOCITY);
  return (vy * vy) / (2 * GRAVITY_Y);
}

/** Extra margin so borderline pixel-perfect jumps are not required in level art. */
export const CLIMB_SAFETY_PX = 10;

export type ClimbViolation = {
  level: string;
  /** World x in pixels where the problem is visible. */
  x: number;
  kind: 'step-up' | 'wall';
  /** How many pixels taller than allowed. */
  excessPx: number;
  detail: string;
};

/** Walkable feet y at each tile column (lower number = higher on screen). */
function feetYAtColumns(rows: readonly string[]): (number | null)[] {
  const level = buildLevel(rows);
  const widthTiles = rows[0]?.length ?? 0;
  const feet: (number | null)[] = [];
  const playerFootOffset = 12;

  for (let c = 0; c < widthTiles; c += 1) {
    const tileX = c * 16;
    let best: number | null = null;
    const ground = level.surfaceY[c];
    if (typeof ground === 'number') {
      best = ground;
    }
    for (const ledge of level.oneWays) {
      if (tileX < ledge.x || tileX >= ledge.x + ledge.w) {
        continue;
      }
      const top = ledge.y;
      if (best === null || top < best) {
        best = top;
      }
    }
    feet.push(best === null ? null : best - playerFootOffset);
  }
  return feet;
}

export function findClimbViolations(levelName: string, rows: readonly string[]): ClimbViolation[] {
  const maxStep = maxJumpHeightPx() - CLIMB_SAFETY_PX;
  const feet = feetYAtColumns(rows);
  const violations: ClimbViolation[] = [];
  const widthTiles = rows.length > 0 ? (rows[0]?.length ?? 0) : 0;

  for (let c = 0; c < widthTiles - 1; c += 1) {
    const left = feet[c];
    const right = feet[c + 1];
    if (left === null || right === null) {
      continue;
    }
    const rise = left - right;
    if (rise > maxStep + 0.5) {
      violations.push({
        level: levelName,
        x: (c + 1) * 16,
        kind: 'step-up',
        excessPx: rise - maxStep,
        detail: `floor rises ${rise.toFixed(1)}px (max ${maxStep.toFixed(1)}px)`,
      });
    }
  }

  return dedupeNearby(violations);
}

function dedupeNearby(violations: ClimbViolation[]): ClimbViolation[] {
  const out: ClimbViolation[] = [];
  for (const v of violations) {
    if (out.some((o) => o.kind === v.kind && Math.abs(o.x - v.x) < 24 && o.detail === v.detail)) {
      continue;
    }
    out.push(v);
  }
  return out;
}

export function assertLevelsClimbable(
  levels: { name: string; rows: () => readonly string[] }[],
): void {
  const problems: ClimbViolation[] = [];
  for (const spec of levels) {
    problems.push(...findClimbViolations(spec.name, spec.rows()));
  }
  if (problems.length > 0) {
    const lines = problems.map(
      (p) => `${p.level} @ x≈${p.x}: ${p.kind} ${p.detail} (+${p.excessPx.toFixed(1)}px)`,
    );
    throw new Error(`Unreachable climbs:\n${lines.join('\n')}`);
  }
}