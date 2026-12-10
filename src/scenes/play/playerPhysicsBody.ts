import Phaser from 'phaser';
import { PLAYER_H, PLAYER_W } from '../../textures/playerSprites';

const PLAYER_BODY_W = 12;
const PLAYER_BODY_H = PLAYER_H;

/** Arcade body bottom aligned with sprite frame bottom (enemy-style offset, no per-frame y snaps). */
export function configurePlayerPhysicsBody(body: Phaser.Physics.Arcade.Body): void {
  body.setSize(PLAYER_BODY_W, PLAYER_BODY_H, false);
  body.setOffset((PLAYER_W - PLAYER_BODY_W) / 2, 0);
}