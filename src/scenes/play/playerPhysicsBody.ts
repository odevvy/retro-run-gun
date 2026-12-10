import Phaser from 'phaser';
import { PLAYER_H, PLAYER_W } from '../../textures/playerSprites';

const PLAYER_BODY_W = 12;
/** +1px below frame bottom pairs with offset so roundPixels grass meets sealed boot pixels. */
const PLAYER_BODY_H = PLAYER_H + 1;

/** Arcade body bottom aligned with sprite opaque sole (no per-frame y snaps). */
export function configurePlayerPhysicsBody(body: Phaser.Physics.Arcade.Body): void {
  body.setSize(PLAYER_BODY_W, PLAYER_BODY_H, false);
  body.setOffset((PLAYER_W - PLAYER_BODY_W) / 2, -1);
}