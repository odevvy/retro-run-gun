/**
 * Level 1, a jungle outpost, nine screens wide.
 *
 * Each screen is 24 columns. The map is 16 rows. A tile is 16 pixels.
 * Rows 0–5 are empty sky and are filled in below.
 *
 * `.` empty
 * `#` solid ground
 * `=` one-way platform (land on top, jump through from below)
 * `P` player start, in the air cell above the ground
 * `S` runner soldier, same
 * `G` soldier who stands on that surface
 * `A` AK47 pickup  `M` minigun pickup
 * `H` health pack (+1 heart, walk to collect)
 * `E` exit marker. The arena boss clears the level, not this tile.
 *
 * Flyers and the closing arena are data under the screens. Another level
 * is another screen list passed to `buildLevel`, plus its own lists.
 */

import { ENEMY_SPEED } from '../tuning';
import type { BossArena, FlyerTrigger } from './types';

/** Ground soldier tuning for this level (see `catalog.ts`). */
export const LEVEL1_SOLDIER_HITS = 2;
export const LEVEL1_SOLDIER_SPEED = ENEMY_SPEED;

const SCREEN_W = 24;
const SKY_ROWS = 6;
const EMPTY = '.'.repeat(SCREEN_W);

function screen(body: readonly string[]): readonly string[] {
  if (body.length !== 10) {
    throw new Error(`Each screen needs 10 rows under the sky, got ${body.length}`);
  }
  for (const row of body) {
    if (row.length !== SCREEN_W) {
      throw new Error(`Screen row must be ${SCREEN_W} characters: "${row}"`);
    }
  }
  return [...Array.from({ length: SKY_ROWS }, () => EMPTY), ...body];
}

const HASH = '#'.repeat(SCREEN_W);

/** Screens run left to right. Body rows are map rows 6 through 15. */
const SCREENS: readonly (readonly string[])[] = [
  // Trail. A quiet screen, then the outpost starts.
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    '...P....................',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  // Step up, with a platform over the low path and a runner on the rise.
  screen([
    EMPTY,
    EMPTY,
    '..................S.....',
    '.======........#####....',
    '.........###############',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  // First pit. Hop the planks or clear the gap.
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    '.....================...',
    '...S....H.........A.....',
    '#########....###########',
    '#########....###########',
    '#########....###########',
    '#########....###########',
    '#########....###########',
  ]),
  // A block, two platforms, a runner below, and a soldier who stays up top.
  screen([
    '..................G.....',
    '................======..',
    '..........=====.........',
    '........========........',
    '######..S...............',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  // Wider pit, with a plank partway across.
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    '........=====...........',
    '..S.....................',
    '#######......###########',
    '#######......###########',
    '#######......###########',
    '#######......###########',
    '#######......###########',
  ]),
  // The path drops into a trench and climbs back out.
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    EMPTY,
    '####....................',
    '...H....................',
    '########........########',
    '########...S....########',
    HASH,
    HASH,
  ]),
  // Pit, then the outpost ledge. The soldier on the ledge stays put.
  screen([
    EMPTY,
    EMPTY,
    '..................G.....',
    '....======...###########',
    '..S..........###########',
    '########.....###########',
    '########.....###########',
    '########.....###########',
    '########.....###########',
    '########.....###########',
  ]),
  // Yard. Crates, planks, two runners, and the minigun before the arena.
  screen([
    EMPTY,
    '........H...............',
    '...........###.=====....',
    '#####..S.M.###....S.....',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  // Arena. Flat floor, gate at the back. The walker stands in front of it.
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    '.......................E',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
];

export function level1Rows(): readonly string[] {
  const height = SCREENS[0]?.length ?? 0;
  const rows: string[] = [];
  for (let r = 0; r < height; r += 1) {
    let line = '';
    for (const [index, screenRows] of SCREENS.entries()) {
      const row = screenRows[r];
      if (row === undefined || row.length !== SCREEN_W) {
        throw new Error(`Screen ${index} is missing row ${r}`);
      }
      line += row;
    }
    rows.push(line);
  }
  return rows;
}

const TILE = 16;

/** Level 1 is ground-only. Level 2+ can export its own `FlyerTrigger[]`. */
export const LEVEL1_FLYERS: readonly FlyerTrigger[] = [];

/** Last screen. The camera locks here and the walker wakes up. */
export const LEVEL1_ARENA: BossArena = {
  x: (SCREENS.length - 1) * SCREEN_W * TILE,
  width: SCREEN_W * TILE,
  floorY: 10 * TILE,
};
