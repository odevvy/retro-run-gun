import Phaser from 'phaser';
import type { BuiltLevel } from '../../levels/types';
import { PLAYER_CENTER_TO_FEET_PX } from './playerGroundCanvas';

/** Walkable top at column: one-way plank if standing on it, else solid grass lip. */
export function walkableTopAt(
  level: BuiltLevel,
  col: number,
  _feetY: number,
  oneWayStanding: { y: number } | null,
): number | null {
  if (oneWayStanding) {
    return oneWayStanding.y;
  }
  const c = Phaser.Math.Clamp(col, 0, level.surfaceY.length - 1);
  const surface = level.surfaceY[c];
  return typeof surface === 'number' ? surface : null;
}

/** Snap arcade player center so sealed feet meet walkable top (matches roundPixels draw). */
export function snapPlayerFeetToWalkableTop(
  player: Phaser.Physics.Arcade.Sprite,
  body: Phaser.Physics.Arcade.Body,
  groundTop: number,
): void {
  const desiredY = groundTop - PLAYER_CENTER_TO_FEET_PX;
  if (player.y === desiredY) {
    return;
  }
  player.y = desiredY;
  body.updateFromGameObject();
}