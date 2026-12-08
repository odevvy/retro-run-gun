import Phaser from 'phaser';
import { registerSheet, registerSingle } from './draw';
import { BOSS_FRAMES } from './data/bossFrames';
import { FLYER_FRAMES } from './data/flyerFrames';
import {
  BULLET_AK,
  BULLET_DEAGLE,
  BULLET_MINI,
  CASING,
  COIN_FRAMES,
  FOE_SHOT,
  GUN_AK47,
  GUN_DEAGLE,
  GUN_MINIGUN,
  MUZZLE_FLASH,
  PICK_AK,
  PICK_MINI,
} from './data/fxFrames';
import { COMMANDO_FRAMES } from './data/playerFrames';
import { SOLDIER_FRAMES } from './data/soldierFrames';
import {
  FLAG,
  PARA_MOUNTAIN,
  PARA_TREES,
  TILE_DIRT,
  TILE_GRASS,
  TILE_PIT,
  TILE_PLANK,
  TILE_STONE,
} from './data/worldFrames';

export function registerPixelArt(scene: Phaser.Scene): void {
  if (scene.textures.exists('commando')) {
    return;
  }

  registerSheet(scene, 'commando', COMMANDO_FRAMES);
  registerSheet(scene, 'soldier', SOLDIER_FRAMES);
  registerSheet(scene, 'flyer', FLYER_FRAMES);
  registerSheet(scene, 'boss', BOSS_FRAMES);
  registerSheet(scene, 'coin', COIN_FRAMES);

  registerSingle(scene, 'grass', TILE_GRASS);
  registerSingle(scene, 'dirt', TILE_DIRT);
  registerSingle(scene, 'stone', TILE_STONE);
  registerSingle(scene, 'plank', TILE_PLANK);
  registerSingle(scene, 'pit', TILE_PIT);
  registerSingle(scene, 'flag', FLAG);
  registerSingle(scene, 'para-mountain', PARA_MOUNTAIN);
  registerSingle(scene, 'para-trees', PARA_TREES);

  registerSingle(scene, 'gun', GUN_DEAGLE);
  registerSingle(scene, 'ak47', GUN_AK47);
  registerSingle(scene, 'minigun', GUN_MINIGUN);
  registerSingle(scene, 'pick-ak', PICK_AK);
  registerSingle(scene, 'pick-mini', PICK_MINI);

  registerSingle(scene, 'bullet-deagle', BULLET_DEAGLE);
  registerSingle(scene, 'bullet-ak', BULLET_AK);
  registerSingle(scene, 'bullet-minigun', BULLET_MINI);
  registerSingle(scene, 'foe-shot', FOE_SHOT);
  registerSingle(scene, 'muzzle-flash', MUZZLE_FLASH);
  registerSingle(scene, 'casing', CASING);
}

export function createPixelAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists('commando-idle')) {
    return;
  }

  scene.anims.create({
    key: 'commando-idle',
    frames: [{ key: 'commando', frame: 0 }],
    frameRate: 2,
    repeat: -1,
  });
  scene.anims.create({
    key: 'commando-run',
    frames: scene.anims.generateFrameNumbers('commando', { start: 1, end: 4 }),
    frameRate: 11,
    repeat: -1,
  });
  scene.anims.create({
    key: 'commando-jump',
    frames: [{ key: 'commando', frame: 5 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: 'commando-fall',
    frames: [{ key: 'commando', frame: 6 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: 'commando-hurt',
    frames: [{ key: 'commando', frame: 7 }],
    frameRate: 1,
  });

  scene.anims.create({
    key: 'soldier-idle',
    frames: [{ key: 'soldier', frame: 0 }],
    frameRate: 1,
    repeat: -1,
  });
  scene.anims.create({
    key: 'soldier-run',
    frames: scene.anims.generateFrameNumbers('soldier', { start: 1, end: 3 }),
    frameRate: 9,
    repeat: -1,
  });

  scene.anims.create({
    key: 'flyer-hover',
    frames: scene.anims.generateFrameNumbers('flyer', { start: 0, end: 2 }),
    frameRate: 8,
    repeat: -1,
  });
}