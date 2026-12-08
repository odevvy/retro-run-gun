/**
 * Level 2 — industrial yard at dusk. Nine screens, same grid rules as level 1.
 * `H` health pack. Flyers appear here for the first time in the campaign.
 */

import { ENEMY_SPEED_L2 } from '../tuning';
import type { BossArena, FlyerTrigger } from './types';

/** Ground soldier tuning for this level (see `catalog.ts`). */
export const LEVEL2_SOLDIER_HITS = 3;
export const LEVEL2_SOLDIER_SPEED = ENEMY_SPEED_L2;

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

const SCREENS: readonly (readonly string[])[] = [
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
  screen([
    EMPTY,
    EMPTY,
    '..........S.............',
    '..=====.................',
    '..............S.........',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  screen([
    EMPTY,
    EMPTY,
    EMPTY,
    '.....================...',
    '...G..S.................',
    '#########....###########',
    '#########....###########',
    '#########....###########',
    '#########....###########',
    '#########....###########',
  ]),
  screen([
    '..................G.....',
    '................========',
    '..........=====.........',
    '........========........',
    '######..S.......G.......',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  screen([
    EMPTY,
    '============............',
    '.....=====..............',
    '..S.....H.......G.......',
    '#######.====.###########',
    '#######.====.###########',
    '#######.====.###########',
    '#######.====.###########',
    '#######.====.###########',
    '#######......###########',
  ]),
  screen([
    EMPTY,
    EMPTY,
    '===========.............',
    '===========.............',
    '===========.............',
    '########..S...########..',
    '...H....=============...',
    '................========',
    '========================',
    HASH,
  ]),
  screen([
    EMPTY,
    EMPTY,
    '........S...............',
    '...========.............',
    '..G.........S...........',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  screen([
    EMPTY,
    EMPTY,
    '...S....................',
    '=====......======.......',
    '.....G..................',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
  screen([
    EMPTY,
    EMPTY,
    '........H...............',
    '.......................E',
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
    HASH,
  ]),
];

export function level2Rows(): readonly string[] {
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

export const LEVEL2_FLYERS: readonly FlyerTrigger[] = [
  { x: 520, y: 120, from: 'right' },
  { x: 1180, y: 108, from: 'left' },
  { x: 1820, y: 118, from: 'right' },
  { x: 2480, y: 100, from: 'right' },
];

export const LEVEL2_ARENA: BossArena = {
  x: (SCREENS.length - 1) * SCREEN_W * TILE,
  width: SCREEN_W * TILE,
  floorY: 10 * TILE,
};