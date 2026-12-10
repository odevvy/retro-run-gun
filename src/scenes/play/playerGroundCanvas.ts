import Phaser from 'phaser';
import { PLAYER_H } from '../../textures/playerSprites';
import type { PlayerPoseId } from '../../textures/playerSprites';

/** Distance from sprite origin (center) to sealed sprite bottom at 1× scale. */
export const PLAYER_CENTER_TO_FEET_PX = PLAYER_H / 2;

/** Poses that must sit flush on grass when grounded (boot-to-grass gap 0). */
export const GROUNDED_BOOT_POSES: readonly PlayerPoseId[] = [
  'idle0',
  'run0',
  'run1',
  'run2',
  'run3',
  'run4',
  'run5',
  'shoot',
  'aimUp',
];

/** Airborne / both-feet-off poses — canvas gap may be > 0. */
export const AIRBORNE_PLAYER_POSES: readonly PlayerPoseId[] = [
  'idle1',
  'jumpUp',
  'jumpMid',
  'jumpFall',
];

export type BootGrassCanvasGap = {
  gapPx: number;
  playerBottomScreen: number;
  grassTopScreen: number;
  poseId: string;
};

/** Screen-space gap between lowest drawn player pixel row and grass tile top row (1× game res). */
export function measureBootGrassCanvasGap(
  scene: Phaser.Scene,
  player: Phaser.GameObjects.Sprite,
  grassTopWorldY: number,
): BootGrassCanvasGap {
  const cam = scene.cameras.main;
  const grassTopScreen = Math.round(grassTopWorldY - cam.scrollY);
  const topLeft = player.getTopLeft();
  const topScreen = Math.floor(topLeft.y - cam.scrollY);
  const playerBottomScreen = topScreen + Math.round(player.displayHeight);
  const gapPx = grassTopScreen - playerBottomScreen;
  const frameIndex =
    player.anims.currentFrame?.index ??
    (typeof player.frame?.name === 'number' ? player.frame.name : Number(player.frame?.name));
  const poseId = Number.isFinite(frameIndex) ? String(frameIndex) : 'unknown';
  return { gapPx, playerBottomScreen, grassTopScreen, poseId };
}

/** World y for player center so rendered feet sit on `groundTop`. */
export function playerCenterYOnGroundTop(groundTop: number, displayHeight = PLAYER_H): number {
  return groundTop - displayHeight / 2;
}