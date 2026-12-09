import Phaser from 'phaser';
import { stampNearest } from './pixelBlit';
import { solidifyTextureAlpha } from './solidifyTextureAlpha';
import { PLAYER_H, PLAYER_W } from './playerSprites';

export const ENEMY_W = PLAYER_W;
export const ENEMY_H = PLAYER_H;
export const SOLDIER_SHEET_KEY = 'soldier-sheet';
export const GUARD_SHEET_KEY = 'guard-sheet';
export const FLYER_SHEET_KEY = 'flyer-sheet';
export const FLYER_W = 22;
export const FLYER_H = 14;

const OLIVE = 0x5a6b32;
const OLIVE_D = 0x3f4d22;
const OLIVE_L = 0x7d9340;
const HELMET = 0x4a5630;
const HELMET_L = 0x6a7a42;
const SKIN = 0xc4a06a;
const SKIN_D = 0xa08050;
const EYE = 0x14110c;
const BELT = 0x243018;
const BOOT = 0x4a3b24;
const SOLE = 0x5a4630;
const WEB = 0x4a5638;

type SoldierPose =
  | 'idle0'
  | 'idle1'
  | 'run0'
  | 'run1'
  | 'run2'
  | 'run3'
  | 'run4'
  | 'run5'
  | 'jump'
  | 'shoot';

type GuardPose = 'idle0' | 'idle1' | 'shoot';

type FlyerPose = 'flap0' | 'flap1' | 'flap2';

const SOLDIER_POSES: SoldierPose[] = [
  'idle0',
  'idle1',
  'run0',
  'run1',
  'run2',
  'run3',
  'run4',
  'run5',
  'jump',
  'shoot',
];

const GUARD_POSES: GuardPose[] = ['idle0', 'idle1', 'shoot'];

const FLYER_POSES: FlyerPose[] = ['flap0', 'flap1', 'flap2'];

let enemySpritesReady = false;

function drawSoldierFrame(ctx: CanvasRenderingContext2D, pose: SoldierPose): void {
  ctx.clearRect(0, 0, ENEMY_W, ENEMY_H);
  const bob = pose === 'idle1' ? 1 : 0;
  ctx.fillStyle = `#${HELMET.toString(16)}`;
  ctx.fillRect(3, bob, 10, 4);
  ctx.fillStyle = `#${HELMET_L.toString(16)}`;
  ctx.fillRect(4, bob, 3, 1);
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  ctx.fillRect(4, bob + 3, 8, 4);
  ctx.fillStyle = `#${EYE.toString(16)}`;
  ctx.fillRect(9, bob + 4, 2, 2);
  ctx.fillStyle = `#${SKIN_D.toString(16)}`;
  ctx.fillRect(4, bob + 5, 2, 1);
  ctx.fillStyle = `#${OLIVE.toString(16)}`;
  ctx.fillRect(2, bob + 8, 12, 7);
  ctx.fillStyle = `#${OLIVE_D.toString(16)}`;
  ctx.fillRect(2, bob + 13, 12, 2);
  ctx.fillStyle = `#${OLIVE_L.toString(16)}`;
  ctx.fillRect(11, bob + 10, 4, 2);
  ctx.fillStyle = `#${BELT.toString(16)}`;
  ctx.fillRect(3, bob + 14, 10, 1);
  ctx.fillStyle = `#${WEB.toString(16)}`;
  ctx.fillRect(5, bob + 12, 4, 2);

  const legs = soldierLegs(pose);
  drawBootLeg(ctx, legs.leftX, legs.leftTop, legs.leftFoot);
  drawBootLeg(ctx, legs.rightX, legs.rightTop, legs.rightFoot);

  ctx.fillStyle = `#${SKIN.toString(16)}`;
  if (pose === 'shoot') {
    ctx.fillRect(11, bob + 10, 4, 2);
    ctx.fillRect(1, bob + 11, 2, 3);
  } else if (pose === 'run1' || pose === 'run4') {
    ctx.fillRect(1, bob + 11, 2, 4);
    ctx.fillRect(13, bob + 12, 2, 3);
  } else if (pose === 'run0' || pose === 'run3' || pose === 'run5') {
    ctx.fillRect(1, bob + 12, 2, 3);
    ctx.fillRect(13, bob + 11, 2, 4);
  } else {
    ctx.fillRect(1, bob + 11, 1, 4);
    ctx.fillRect(14, bob + 11, 1, 4);
  }
}

function soldierLegs(pose: SoldierPose): {
  leftX: number;
  leftTop: number;
  leftFoot: number;
  rightX: number;
  rightTop: number;
  rightFoot: number;
} {
  switch (pose) {
    case 'run0':
      return { leftX: 4, leftTop: 16, leftFoot: 20, rightX: 9, rightTop: 15, rightFoot: 19 };
    case 'run1':
      return { leftX: 4, leftTop: 15, leftFoot: 19, rightX: 9, rightTop: 17, rightFoot: 21 };
    case 'run2':
      return { leftX: 3, leftTop: 16, leftFoot: 20, rightX: 10, rightTop: 16, rightFoot: 20 };
    case 'run3':
      return { leftX: 4, leftTop: 17, leftFoot: 21, rightX: 9, rightTop: 15, rightFoot: 19 };
    case 'run4':
      return { leftX: 4, leftTop: 15, leftFoot: 19, rightX: 9, rightTop: 17, rightFoot: 21 };
    case 'run5':
      return { leftX: 3, leftTop: 16, leftFoot: 20, rightX: 10, rightTop: 16, rightFoot: 20 };
    case 'jump':
      return { leftX: 3, leftTop: 14, leftFoot: 18, rightX: 10, rightTop: 14, rightFoot: 18 };
    case 'shoot':
      return { leftX: 4, leftTop: 17, leftFoot: 21, rightX: 9, rightTop: 17, rightFoot: 21 };
    default:
      return { leftX: 4, leftTop: 16, leftFoot: 20, rightX: 9, rightTop: 16, rightFoot: 20 };
  }
}

function drawBootLeg(ctx: CanvasRenderingContext2D, x: number, top: number, foot: number): void {
  ctx.fillStyle = `#${OLIVE_D.toString(16)}`;
  ctx.fillRect(x, top, 3, foot - top);
  ctx.fillStyle = `#${BOOT.toString(16)}`;
  ctx.fillRect(x, foot, 3, 2);
  ctx.fillStyle = `#${SOLE.toString(16)}`;
  ctx.fillRect(x, foot + 2, 3, 1);
}

function drawGuardFrame(ctx: CanvasRenderingContext2D, pose: GuardPose): void {
  ctx.clearRect(0, 0, ENEMY_W, ENEMY_H);
  const bob = pose === 'idle1' ? 1 : 0;
  ctx.fillStyle = `#${HELMET.toString(16)}`;
  ctx.fillRect(3, bob, 10, 5);
  ctx.fillStyle = `#${OLIVE_L.toString(16)}`;
  ctx.fillRect(3, bob + 4, 10, 1);
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  ctx.fillRect(4, bob + 4, 8, 3);
  ctx.fillStyle = `#${EYE.toString(16)}`;
  ctx.fillRect(8, bob + 5, 2, 1);
  ctx.fillStyle = `#${OLIVE.toString(16)}`;
  ctx.fillRect(2, bob + 8, 12, 8);
  ctx.fillStyle = `#${BELT.toString(16)}`;
  ctx.fillRect(3, bob + 14, 10, 2);
  ctx.fillStyle = `#${WEB.toString(16)}`;
  ctx.fillRect(4, bob + 12, 8, 2);
  drawBootLeg(ctx, 4, 17 + bob, 21 + bob);
  drawBootLeg(ctx, 9, 17 + bob, 21 + bob);
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  if (pose === 'shoot') {
    ctx.fillRect(2, bob + 9, 3, 7);
    ctx.fillRect(11, bob + 10, 4, 2);
    ctx.fillStyle = `#${OLIVE_D.toString(16)}`;
    ctx.fillRect(13, bob + 9, 3, 3);
  } else {
    ctx.fillRect(2, bob + 10, 2, 5);
    ctx.fillRect(12, bob + 10, 2, 5);
  }
}

function drawFlyerFrame(ctx: CanvasRenderingContext2D, pose: FlyerPose): void {
  ctx.clearRect(0, 0, FLYER_W, FLYER_H);
  const wingY = pose === 'flap0' ? 1 : pose === 'flap1' ? 2 : 0;
  ctx.fillStyle = '#5c6772';
  ctx.fillRect(0, 5, 7, 4);
  ctx.fillRect(1, 4, 2, 2);
  ctx.fillRect(4, 4, 13, 7);
  ctx.fillStyle = '#4a545c';
  ctx.fillRect(4, 4, 13, 2);
  ctx.fillStyle = '#c47a3a';
  ctx.fillRect(15, 5, 7, 4);
  ctx.fillStyle = '#1a1e24';
  ctx.fillRect(12, 6, 4, 3);
  ctx.fillStyle = '#e23d3d';
  ctx.fillRect(14, 7, 2, 1);
  ctx.fillStyle = '#9aa4ae';
  ctx.fillRect(6, wingY, 10, 2);
  ctx.fillStyle = '#d7c15a';
  ctx.fillRect(10, wingY - 1, 2, 4);
  const tailY = pose === 'flap2' ? 12 : 11;
  ctx.fillStyle = '#8a939c';
  ctx.fillRect(6, tailY, 8, 2);
}

function buildSheet(
  scene: Phaser.Scene,
  key: string,
  frameW: number,
  frameH: number,
  count: number,
  draw: (ctx: CanvasRenderingContext2D, index: number) => void,
): void {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * count;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(`sheet canvas failed: ${key}`);
  }
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < count; i += 1) {
    ctx.save();
    ctx.translate(i * frameW, 0);
    draw(ctx, i);
    ctx.restore();
  }
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  scene.textures.addCanvas(key, canvas);
  stampNearest(scene.textures, key);
  solidifyTextureAlpha(scene, key);
  const texture = scene.textures.get(key);
  for (let i = 0; i < count; i += 1) {
    texture.add(i, 0, i * frameW, 0, frameW, frameH);
  }
}

function createSoldierAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists('soldier-idle')) {
    return;
  }
  scene.anims.create({
    key: 'soldier-idle',
    frames: scene.anims.generateFrameNumbers(SOLDIER_SHEET_KEY, { start: 0, end: 1 }),
    frameRate: 3,
    repeat: -1,
  });
  scene.anims.create({
    key: 'soldier-run',
    frames: scene.anims.generateFrameNumbers(SOLDIER_SHEET_KEY, { start: 2, end: 7 }),
    frameRate: 10,
    repeat: -1,
  });
  scene.anims.create({
    key: 'soldier-jump',
    frames: [{ key: SOLDIER_SHEET_KEY, frame: 8 }],
    frameRate: 1,
    repeat: 0,
  });
  scene.anims.create({
    key: 'soldier-shoot',
    frames: [{ key: SOLDIER_SHEET_KEY, frame: 9 }],
    frameRate: 1,
    repeat: 0,
  });
}

function createGuardAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists('guard-idle')) {
    return;
  }
  scene.anims.create({
    key: 'guard-idle',
    frames: scene.anims.generateFrameNumbers(GUARD_SHEET_KEY, { start: 0, end: 1 }),
    frameRate: 3,
    repeat: -1,
  });
  scene.anims.create({
    key: 'guard-shoot',
    frames: [{ key: GUARD_SHEET_KEY, frame: 2 }],
    frameRate: 1,
    repeat: 0,
  });
}

function createFlyerAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists('flyer-flap')) {
    return;
  }
  scene.anims.create({
    key: 'flyer-flap',
    frames: scene.anims.generateFrameNumbers(FLYER_SHEET_KEY, { start: 0, end: 2 }),
    frameRate: 8,
    repeat: -1,
  });
}

export function registerEnemySprites(scene: Phaser.Scene): void {
  if (enemySpritesReady && scene.textures.exists(SOLDIER_SHEET_KEY)) {
    return;
  }
  buildSheet(scene, SOLDIER_SHEET_KEY, ENEMY_W, ENEMY_H, SOLDIER_POSES.length, (ctx, i) => {
    drawSoldierFrame(ctx, SOLDIER_POSES[i] ?? 'idle0');
  });
  buildSheet(scene, GUARD_SHEET_KEY, ENEMY_W, ENEMY_H, GUARD_POSES.length, (ctx, i) => {
    drawGuardFrame(ctx, GUARD_POSES[i] ?? 'idle0');
  });
  buildSheet(scene, FLYER_SHEET_KEY, FLYER_W, FLYER_H, FLYER_POSES.length, (ctx, i) => {
    drawFlyerFrame(ctx, FLYER_POSES[i] ?? 'flap0');
  });
  createSoldierAnims(scene);
  createGuardAnims(scene);
  createFlyerAnims(scene);

  buildSheet(scene, 'enemy', ENEMY_W, ENEMY_H, 1, (ctx) => {
    drawSoldierFrame(ctx, 'run0');
  });
  buildSheet(scene, 'flyer', FLYER_W, FLYER_H, 1, (ctx) => {
    drawFlyerFrame(ctx, 'flap1');
  });

  enemySpritesReady = true;
}

export function updateSoldierAnim(
  sprite: Phaser.Physics.Arcade.Sprite,
  body: Phaser.Physics.Arcade.Body,
): void {
  if (sprite.getData('stand') === true) {
    return;
  }
  const onGround = body.blocked.down || body.touching.down;
  if (!onGround) {
    sprite.play('soldier-jump', true);
    return;
  }
  if (Math.abs(body.velocity.x) > 12) {
    sprite.play('soldier-run', true);
    return;
  }
  sprite.play('soldier-idle', true);
}

export function updateGuardAnim(
  sprite: Phaser.Physics.Arcade.Sprite,
  playerX: number,
): void {
  const aim = Math.abs(playerX - sprite.x) < 260;
  sprite.play(aim ? 'guard-shoot' : 'guard-idle', true);
}

export function tickFlyerAnim(sprite: Phaser.Physics.Arcade.Sprite): void {
  if (sprite.anims.currentAnim?.key !== 'flyer-flap') {
    sprite.play('flyer-flap');
  }
}