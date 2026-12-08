import type { PickupId } from '../weapons';

export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type TileKind = 'grass' | 'dirt' | 'plank' | 'pit';

export type LevelTile = {
  x: number;
  y: number;
  kind: TileKind;
};

/** Feet position. `stand` soldiers hold their ground instead of chasing. */
export type SpawnPoint = {
  x: number;
  y: number;
  stand: boolean;
};

/** A floating weapon icon. `x` and `y` are the center of its tile. */
export type PickupPoint = {
  x: number;
  y: number;
  id: PickupId;
};

export type BuiltLevel = {
  width: number;
  height: number;
  tiles: LevelTile[];
  solids: Rect[];
  oneWays: Rect[];
  /** Sensors at the bottom of holes. Overlap costs a heart. */
  pits: Rect[];
  spawns: SpawnPoint[];
  pickups: PickupPoint[];
  /** Feet of the exit marker. */
  exit: { x: number; y: number };
  /** Feet of the player start. */
  player: { x: number; y: number };
  /** Top of the solid ground in each column, or null where the column is a pit. */
  surfaceY: readonly (number | null)[];
};
