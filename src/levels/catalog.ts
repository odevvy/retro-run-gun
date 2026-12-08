import type { BossArena, FlyerTrigger } from './types';
import {
  LEVEL1_ARENA,
  LEVEL1_FLYERS,
  LEVEL1_SOLDIER_HITS,
  LEVEL1_SOLDIER_SPEED,
  level1Rows,
} from './level1';
import {
  LEVEL2_ARENA,
  LEVEL2_FLYERS,
  LEVEL2_SOLDIER_HITS,
  LEVEL2_SOLDIER_SPEED,
  level2Rows,
} from './level2';

export type LevelTheme = 'jungle' | 'yard';
export type BossKind = 'walker' | 'gunship';

export type LevelDef = {
  index: 1 | 2;
  rows: () => readonly string[];
  flyers: readonly FlyerTrigger[];
  arena: BossArena;
  theme: LevelTheme;
  boss: BossKind;
  bossBarLabel: string;
  soldierHits: number;
  soldierSpeed: number;
};

export const LEVEL_DEFS: readonly [LevelDef, LevelDef] = [
  {
    index: 1,
    rows: level1Rows,
    flyers: LEVEL1_FLYERS,
    arena: LEVEL1_ARENA,
    theme: 'jungle',
    boss: 'walker',
    bossBarLabel: 'WALKER',
    soldierHits: LEVEL1_SOLDIER_HITS,
    soldierSpeed: LEVEL1_SOLDIER_SPEED,
  },
  {
    index: 2,
    rows: level2Rows,
    flyers: LEVEL2_FLYERS,
    arena: LEVEL2_ARENA,
    theme: 'yard',
    boss: 'gunship',
    bossBarLabel: 'GUNSHIP',
    soldierHits: LEVEL2_SOLDIER_HITS,
    soldierSpeed: LEVEL2_SOLDIER_SPEED,
  },
];

export const LEVEL_COUNT = LEVEL_DEFS.length;

export function levelDef(index: 1 | 2): LevelDef {
  const def = LEVEL_DEFS[index - 1];
  if (!def) {
    throw new Error(`Unknown level ${index}`);
  }
  return def;
}