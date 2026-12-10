import type { PickupId } from '../weapons';
import type { BuiltLevel, HealthPackPoint, LevelTile, PickupPoint, Rect, SpawnPoint } from './types';

const TILE = 16;
const KNOWN = new Set(['.', '#', '=', 'S', 'G', 'E', 'P', 'A', 'M', 'H']);
const PICKUP_ID: Record<string, PickupId> = { A: 'ak47', M: 'minigun' };

/**
 * Turns a tile map into collision rects, props, and spawn points.
 * Rows are top to bottom and must all be the same width.
 */
export function buildLevel(rows: readonly string[]): BuiltLevel {
  const heightTiles = rows.length;
  if (heightTiles === 0) {
    throw new Error('Level has no rows');
  }
  const widthTiles = rows[0]?.length ?? 0;
  if (widthTiles === 0) {
    throw new Error('Level has no columns');
  }

  for (let r = 0; r < heightTiles; r += 1) {
    const row = rows[r] ?? '';
    if (row.length !== widthTiles) {
      throw new Error(`Row ${r} is ${row.length} columns, expected ${widthTiles}`);
    }
    for (let c = 0; c < widthTiles; c += 1) {
      const ch = row[c] ?? '';
      if (!KNOWN.has(ch)) {
        throw new Error(`Unknown tile "${ch}" at column ${c}, row ${r}`);
      }
    }
  }

  const solids = merge(rows, '#');
  const oneWays = merge(rows, '=');
  const tiles: LevelTile[] = [];

  for (let r = 0; r < heightTiles; r += 1) {
    const row = rows[r] ?? '';
    const above = r > 0 ? rows[r - 1] : undefined;
    for (let c = 0; c < widthTiles; c += 1) {
      if (row[c] !== '#') {
        continue;
      }
      const cap = above?.[c] !== '#';
      tiles.push({ x: c * TILE, y: r * TILE, kind: cap ? 'grass' : 'dirt' });
    }
  }
  for (const rect of oneWays) {
    for (let x = rect.x; x < rect.x + rect.w; x += TILE) {
      tiles.push({ x, y: rect.y, kind: 'plank' });
    }
  }

  const surfaceY: (number | null)[] = [];
  const deckY: (number | null)[] = [];
  for (let c = 0; c < widthTiles; c += 1) {
    let solidTop: number | null = null;
    let walkTop: number | null = null;
    for (let r = 0; r < heightTiles; r += 1) {
      const ch = rows[r]?.[c];
      if (walkTop === null && (ch === '#' || ch === '=')) {
        walkTop = r * TILE;
      }
      if (solidTop === null && ch === '#') {
        solidTop = r * TILE;
      }
    }
    surfaceY.push(solidTop);
    deckY.push(walkTop);
  }

  const pits: Rect[] = [];
  for (let c = 0; c < widthTiles; c += 1) {
    if (surfaceY[c] !== null) {
      continue;
    }
    const lip = nearestSurface(surfaceY, c);
    const startRow = lip === null ? 0 : lip / TILE;
    for (let r = startRow; r < heightTiles; r += 1) {
      tiles.push({ x: c * TILE, y: r * TILE, kind: 'pit' });
    }
    pits.push({
      x: c * TILE,
      y: heightTiles * TILE - TILE * 2,
      w: TILE,
      h: TILE * 2,
    });
  }

  const spawns: SpawnPoint[] = [];
  const pickups: PickupPoint[] = [];
  const healthPacks: HealthPackPoint[] = [];
  let player: { x: number; y: number } | null = null;
  let exit: { x: number; y: number } | null = null;

  for (let r = 0; r < heightTiles; r += 1) {
    const row = rows[r] ?? '';
    for (let c = 0; c < widthTiles; c += 1) {
      const ch = row[c];
      const pickupId = ch ? PICKUP_ID[ch] : undefined;
      if (pickupId) {
        const feet = surfaceBelow(rows, c, r);
        pickups.push({ x: c * TILE + TILE / 2, y: feet, id: pickupId });
        continue;
      }
      if (ch === 'H') {
        healthPacks.push({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 });
        continue;
      }
      if (ch !== 'S' && ch !== 'G' && ch !== 'P' && ch !== 'E') {
        continue;
      }
      const feet = surfaceBelow(rows, c, r);
      const point = { x: c * TILE + TILE / 2, y: feet };
      if (ch === 'P') {
        if (player) {
          throw new Error('Level has more than one player start');
        }
        player = point;
      } else if (ch === 'E') {
        if (exit) {
          throw new Error('Level has more than one exit');
        }
        exit = point;
      } else {
        spawns.push({ x: point.x, y: point.y, stand: ch === 'G' });
      }
    }
  }

  if (!player) {
    throw new Error('Level is missing a player start (P)');
  }
  if (!exit) {
    throw new Error('Level is missing an exit (E)');
  }

  return {
    width: widthTiles * TILE,
    height: heightTiles * TILE,
    tiles,
    solids,
    oneWays,
    pits,
    spawns,
    pickups,
    healthPacks,
    exit,
    player,
    surfaceY,
    deckY,
  };
}

function merge(rows: readonly string[], kind: '#' | '='): Rect[] {
  const rects: Rect[] = [];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] ?? '';
    let c = 0;
    while (c < row.length) {
      if (row[c] !== kind) {
        c += 1;
        continue;
      }
      const start = c;
      while (c < row.length && row[c] === kind) {
        c += 1;
      }
      rects.push({
        x: start * TILE,
        y: r * TILE,
        w: (c - start) * TILE,
        h: TILE,
      });
    }
  }
  return rects;
}

function nearestSurface(surfaceY: readonly (number | null)[], index: number): number | null {
  for (let distance = 1; distance < surfaceY.length; distance += 1) {
    const left = index - distance >= 0 ? surfaceY[index - distance] : null;
    const right = index + distance < surfaceY.length ? surfaceY[index + distance] : null;
    if (left === null && right === null) {
      continue;
    }
    if (left === null || left === undefined) {
      return right ?? null;
    }
    if (right === null || right === undefined) {
      return left;
    }
    return Math.min(left, right);
  }
  return null;
}

/** World y of the solid or platform directly under a marker. */
function surfaceBelow(rows: readonly string[], col: number, row: number): number {
  for (let r = row + 1; r < rows.length; r += 1) {
    const ch = rows[r]?.[col];
    if (ch === '#' || ch === '=') {
      return r * TILE;
    }
  }
  throw new Error(`No ground under the marker at column ${col}, row ${row}`);
}
