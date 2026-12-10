// @ts-nocheck
import Phaser from 'phaser';
import type { PlayScene } from '../scenes/PlayScene';
import { GAME_WIDTH } from '../constants';
import { canvasCropZoomDataUrlAsync, unionGameCrop } from '../proofCanvasZoom';
import { CHEST_H, CHEST_W } from './weaponChestTextures';

const ZOOM = 8;
const CHEST_PAD_GAME_PX = 12;

export async function chestBesideHeroLive8x(scene: PlayScene): Promise<string | null> {
  const pickup = scene.pickups.find((p) => p.active && p.getData('kind') === 'ak47');
  if (!pickup) {
    return null;
  }
  scene.proofTeleport(Math.round(pickup.x) - 28, null);
  scene.player.setVelocity(0, 0);
  scene.player.anims.stop();
  const cam = scene.cameras.main;
  cam.stopFollow();
  cam.setZoom(1);
  const scrollX = Phaser.Math.Clamp(
    Math.round(pickup.x - GAME_WIDTH / 2),
    0,
    Math.max(0, scene.level.width - GAME_WIDTH),
  );
  cam.setScroll(scrollX, 0);
  await new Promise<void>((resolve) => {
    scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => resolve());
  });
  const crop = unionGameCrop(scene, [scene.player, pickup]);
  if (!crop) {
    return null;
  }
  const padded = {
    x: Math.max(0, crop.x - CHEST_PAD_GAME_PX),
    y: Math.max(0, crop.y - CHEST_PAD_GAME_PX),
    w: Math.min(GAME_WIDTH - Math.max(0, crop.x - CHEST_PAD_GAME_PX), crop.w + CHEST_PAD_GAME_PX * 2),
    h: crop.h + CHEST_PAD_GAME_PX * 2,
  };
  return canvasCropZoomDataUrlAsync(scene, padded, ZOOM);
}

export function chestTextureInkSummary(key: string, scene: Phaser.Scene): {
  w: number;
  h: number;
  opaque: number;
} {
  if (!scene.textures.exists(key)) {
    return { w: 0, h: 0, opaque: 0 };
  }
  const frame = scene.textures.getFrame(key);
  const img = frame.source.image as HTMLCanvasElement;
  const ctx = img.getContext('2d');
  if (!ctx) {
    return { w: CHEST_W, h: CHEST_H, opaque: 0 };
  }
  const { data } = ctx.getImageData(0, 0, CHEST_W, CHEST_H);
  let opaque = 0;
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 0) >= 128) {
      opaque += 1;
    }
  }
  return { w: CHEST_W, h: CHEST_H, opaque };
}