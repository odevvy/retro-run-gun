import Phaser from 'phaser';
import { stampNearest } from './pixelBlit';
import { solidifyTextureAlpha } from './solidifyTextureAlpha';

export const PLAYER_W = 16;
export const PLAYER_H = 24;
export const PLAYER_SHEET_KEY = 'player-sheet';

const SKIN = 0xf0c9a0;
const SKIN_D = 0xd4a880;
const HAIR = 0x5c4030;
const HAIR_L = 0x7a5538;
const EYE = 0x2a2018;
const EYE_HI = 0xf4f4fc;
const SHIRT = 0xe23d3d;
const SHIRT_D = 0xc42828;
const COLLAR = 0xf4f4f4;
const BELT = 0x3a2c24;
const PANTS = 0x2a3142;
const PANTS_L = 0x3a4558;
const SHOE = 0x1a1824;
const SOLE = 0x0e0c14;

export type PlayerPoseId =
  | 'idle0'
  | 'idle1'
  | 'run0'
  | 'run1'
  | 'run2'
  | 'run3'
  | 'run4'
  | 'run5'
  | 'jumpUp'
  | 'jumpMid'
  | 'jumpFall'
  | 'shoot'
  | 'aimUp';

export type PlayerFrameSpec = {
  id: PlayerPoseId;
  /** Muzzle hand anchor from sprite center (facing right, before flip). */
  gunX: number;
  gunY: number;
};

export const GUN_ANCHOR_BASE = { gunX: 11, gunY: 11 };

export const PLAYER_FRAMES: PlayerFrameSpec[] = [
  { id: 'idle0', gunX: 11, gunY: 11 },
  { id: 'idle1', gunX: 11, gunY: 12 },
  { id: 'run0', gunX: 11, gunY: 11 },
  { id: 'run1', gunX: 12, gunY: 11 },
  { id: 'run2', gunX: 12, gunY: 10 },
  { id: 'run3', gunX: 11, gunY: 11 },
  { id: 'run4', gunX: 12, gunY: 11 },
  { id: 'run5', gunX: 12, gunY: 10 },
  { id: 'jumpUp', gunX: 12, gunY: 10 },
  { id: 'jumpMid', gunX: 11, gunY: 11 },
  { id: 'jumpFall', gunX: 11, gunY: 11 },
  { id: 'shoot', gunX: 11, gunY: 10 },
  { id: 'aimUp', gunX: 11, gunY: 5 },
];

type LegPose = {
  left: readonly number[];
  right: readonly number[];
  arm: 'down' | 'swingFwd' | 'swingBack' | 'shoot' | 'aimUp';
};

/** Row-0 headroom; hair crown starts at y=1 so breathing never clips the top. */
function drawHead(ctx: CanvasRenderingContext2D, torsoBob = 0): void {
  ctx.fillStyle = `#${HAIR.toString(16)}`;
  ctx.fillRect(5, 1, 6, 1);
  ctx.fillRect(4, 2, 8, 2);
  ctx.fillRect(3, 3, 10, 1);
  ctx.fillStyle = `#${HAIR_L.toString(16)}`;
  ctx.fillRect(5, 2, 2, 1);
  const faceTop = 4 + torsoBob;
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  ctx.fillRect(3, faceTop, 10, 6);
  ctx.fillStyle = `#${SKIN_D.toString(16)}`;
  ctx.fillRect(3, faceTop + 4, 2, 2);
  ctx.fillRect(10, faceTop + 3, 1, 2);
  const pupilY = faceTop + 1;
  ctx.fillStyle = `#${EYE.toString(16)}`;
  ctx.fillRect(5, pupilY, 1, 1);
  ctx.fillRect(9, pupilY, 1, 1);
}

function drawTorso(ctx: CanvasRenderingContext2D, yOff = 0): void {
  const y = 8 + yOff;
  ctx.fillStyle = `#${SHIRT.toString(16)}`;
  ctx.fillRect(2, y, 12, 8);
  ctx.fillStyle = `#${SHIRT_D.toString(16)}`;
  ctx.fillRect(2, y + 6, 12, 2);
  ctx.fillStyle = `#${COLLAR.toString(16)}`;
  ctx.fillRect(4, y + 1, 4, 2);
  ctx.fillRect(8, y + 2, 3, 1);
  ctx.fillStyle = `#${BELT.toString(16)}`;
  ctx.fillRect(3, y + 7, 10, 1);
}

function drawArm(
  ctx: CanvasRenderingContext2D,
  mode: LegPose['arm'],
): void {
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  if (mode === 'aimUp') {
    ctx.fillRect(1, 11, 2, 4);
    ctx.fillRect(10, 3, 4, 7);
    return;
  }
  if (mode === 'shoot') {
    ctx.fillRect(10, 10, 4, 3);
    ctx.fillRect(1, 11, 2, 4);
    return;
  }
  if (mode === 'swingFwd') {
    ctx.fillRect(1, 12, 2, 5);
    ctx.fillRect(12, 11, 2, 4);
    return;
  }
  if (mode === 'swingBack') {
    ctx.fillRect(1, 11, 2, 4);
    ctx.fillRect(12, 12, 2, 5);
    return;
  }
  ctx.fillRect(1, 11, 1, 5);
  ctx.fillRect(14, 11, 1, 4);
}

function drawLeg(ctx: CanvasRenderingContext2D, x: number, topY: number, footY: number): void {
  const pantH = Math.max(2, footY - topY);
  ctx.fillStyle = `#${PANTS.toString(16)}`;
  ctx.fillRect(x, topY, 3, pantH);
  ctx.fillStyle = `#${PANTS_L.toString(16)}`;
  ctx.fillRect(x + 1, topY, 1, Math.min(3, pantH));
  ctx.fillStyle = `#${SHOE.toString(16)}`;
  ctx.fillRect(x, footY, 3, 2);
  ctx.fillStyle = `#${SOLE.toString(16)}`;
  ctx.fillRect(x, footY + 2, 3, 1);
}

function drawLegs(ctx: CanvasRenderingContext2D, left: readonly number[], right: readonly number[]): void {
  drawLeg(ctx, left[0] ?? 4, left[1] ?? 16, left[2] ?? 20);
  drawLeg(ctx, right[0] ?? 9, right[1] ?? 16, right[2] ?? 20);
}

function poseLegs(id: PlayerPoseId): LegPose {
  switch (id) {
    case 'idle1':
      return { left: [4, 16, 19], right: [9, 16, 19], arm: 'down' };
    case 'run0':
      return { left: [4, 17, 20], right: [9, 15, 18], arm: 'swingBack' };
    case 'run1':
      return { left: [4, 15, 18], right: [9, 17, 20], arm: 'swingFwd' };
    case 'run2':
      return { left: [3, 16, 19], right: [10, 16, 19], arm: 'swingFwd' };
    case 'run3':
      return { left: [4, 16, 19], right: [9, 15, 18], arm: 'swingBack' };
    case 'run4':
      return { left: [4, 15, 18], right: [9, 17, 20], arm: 'swingFwd' };
    case 'run5':
      return { left: [3, 16, 19], right: [10, 16, 19], arm: 'swingBack' };
    case 'jumpUp':
      return { left: [3, 14, 17], right: [10, 14, 17], arm: 'swingFwd' };
    case 'jumpMid':
      return { left: [4, 15, 18], right: [9, 15, 18], arm: 'down' };
    case 'jumpFall':
      return { left: [4, 17, 20], right: [9, 17, 20], arm: 'down' };
    case 'shoot':
      return { left: [4, 17, 20], right: [9, 17, 20], arm: 'shoot' };
    case 'aimUp':
      return { left: [4, 17, 20], right: [9, 17, 20], arm: 'aimUp' };
    default:
      return { left: [4, 16, 19], right: [9, 16, 19], arm: 'down' };
  }
}

function lowestOpaqueRow(data: Uint8ClampedArray): number {
  for (let y = PLAYER_H - 1; y >= 0; y -= 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      if (data[(y * PLAYER_W + x) * 4 + 3] >= 128) {
        return y;
      }
    }
  }
  return -1;
}

/** Extend shoe columns so the lowest opaque row is the bottom of the sheet (no air gap). */
function sealFeetToCanvasBottom(ctx: CanvasRenderingContext2D): void {
  const img = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  const d = img.data;
  const lowest = lowestOpaqueRow(d);
  const target = PLAYER_H - 1;
  if (lowest < 0 || lowest >= target) {
    return;
  }
  const cols: number[] = [];
  for (let x = 0; x < PLAYER_W; x += 1) {
    if (d[(lowest * PLAYER_W + x) * 4 + 3] >= 128) {
      cols.push(x);
    }
  }
  for (let y = lowest + 1; y <= target; y += 1) {
    for (const x of cols) {
      const from = (lowest * PLAYER_W + x) * 4;
      const to = (y * PLAYER_W + x) * 4;
      d[to] = d[from];
      d[to + 1] = d[from + 1];
      d[to + 2] = d[from + 2];
      d[to + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function idleTorsoBob(id: PlayerPoseId): number {
  return id === 'idle1' ? 1 : 0;
}

function runBodyBob(id: PlayerPoseId): number {
  switch (id) {
    case 'run1':
    case 'run4':
      return -1;
    case 'run2':
    case 'run5':
      return 1;
    default:
      return 0;
  }
}

function drawPlayerFrame(ctx: CanvasRenderingContext2D, id: PlayerPoseId): void {
  ctx.clearRect(0, 0, PLAYER_W, PLAYER_H);
  const headBob = headBobForPose(id);
  const legs = poseLegs(id);
  drawHead(ctx, headBob);
  drawTorso(ctx, 0);
  if (headBob > 0) {
    ctx.save();
    ctx.translate(0, headBob);
    drawArm(ctx, legs.arm);
    ctx.restore();
  } else {
    drawArm(ctx, legs.arm);
  }
  drawLegs(ctx, legs.left, legs.right);
  sealFeetToCanvasBottom(ctx);
}

/** Proof: feet pixels touch the bottom row of every frame (sprite bottom = ground line). */
export function validatePlayerFeetSealOnAllFrames(): string[] {
  const errors: string[] = [];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['player feet validate: canvas failed'];
  }
  for (const spec of PLAYER_FRAMES) {
    drawPlayerFrame(ctx, spec.id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    const low = lowestOpaqueRow(data);
    if (low !== PLAYER_H - 1) {
      errors.push(`${spec.id}: lowest opaque row ${low} (expected ${PLAYER_H - 1})`);
    }
  }
  return errors;
}

/** Pixels between sprite texture bottom and lowest opaque row (causes sky gap if > 0). */
export function playerSpriteBottomPaddingPx(frameIndex: number): number {
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return PLAYER_H;
  }
  const spec = PLAYER_FRAMES[frameIndex];
  if (!spec) {
    return PLAYER_H;
  }
  drawPlayerFrame(ctx, spec.id);
  const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  const low = lowestOpaqueRow(data);
  if (low < 0) {
    return PLAYER_H;
  }
  return PLAYER_H - 1 - low;
}

const EYE_RGB = (EYE >> 16) & 0xff;
const EYE_G = (EYE >> 8) & 0xff;
const EYE_RGB_B = EYE & 0xff;
const EYE_HI_RGB = (EYE_HI >> 16) & 0xff;
const EYE_HI_G = (EYE_HI >> 8) & 0xff;
const EYE_HI_RGB_B = EYE_HI & 0xff;

function pixelAt(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
): boolean {
  const i = (y * PLAYER_W + x) * 4;
  return data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255;
}

/** Proof: each frame shows two separate eye pixels in the face band. */
export function validateTwoEyesOnAllPlayerFrames(): string[] {
  const errors: string[] = [];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['player eye validate: canvas failed'];
  }
  for (const spec of PLAYER_FRAMES) {
    drawPlayerFrame(ctx, spec.id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    let eyes = 0;
    for (let y = 3; y <= 6; y += 1) {
      for (let x = 4; x <= 11; x += 1) {
        const i = (y * PLAYER_W + x) * 4;
        if (
          data[i] === EYE_RGB &&
          data[i + 1] === EYE_G &&
          data[i + 2] === EYE_RGB_B &&
          data[i + 3] === 255
        ) {
          eyes += 1;
        }
      }
    }
    if (eyes !== 2) {
      errors.push(`${spec.id}: expected exactly 2 eye pixels, saw ${eyes}`);
    }
    const pupilY = 4 + headBobForPose(spec.id) + 1;
    if (!pixelAt(data, 5, pupilY, EYE_RGB, EYE_G, EYE_RGB_B)) {
      errors.push(`${spec.id}: missing left pupil at (5,${pupilY})`);
    }
    if (!pixelAt(data, 9, pupilY, EYE_RGB, EYE_G, EYE_RGB_B)) {
      errors.push(`${spec.id}: missing right pupil at (9,${pupilY})`);
    }
    for (let y = 2; y <= 6; y += 1) {
      for (let x = 4; x <= 11; x += 1) {
        if (pixelAt(data, x, y, EYE_HI_RGB, EYE_HI_G, EYE_HI_RGB_B)) {
          errors.push(`${spec.id}: white eye highlight at (${x},${y})`);
        }
      }
    }
  }
  return errors;
}

function headBobForPose(id: PlayerPoseId): number {
  if (id === 'idle0' || id === 'idle1') {
    return idleTorsoBob(id);
  }
  if (id.startsWith('run')) {
    return runBodyBob(id);
  }
  return 0;
}

function legBandFingerprint(data: Uint8ClampedArray): string {
  const lines: string[] = [];
  for (let y = 16; y < PLAYER_H; y += 1) {
    let line = '';
    for (let x = 3; x <= 12; x += 1) {
      line += data[(y * PLAYER_W + x) * 4 + 3] >= 128 ? '1' : '0';
    }
    lines.push(line);
  }
  return lines.join('|');
}

function topRowHasOpaque(data: Uint8ClampedArray): boolean {
  for (let x = 0; x < PLAYER_W; x += 1) {
    if (data[x * 4 + 3] >= 128) {
      return true;
    }
  }
  return false;
}

/** Idle frames: grounded legs, headroom row, 1px torso-only breath. */
export function validateIdleFrameArt(): string[] {
  const errors: string[] = [];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['idle validate: canvas failed'];
  }
  const legBands: string[] = [];
  for (const id of ['idle0', 'idle1'] as const) {
    drawPlayerFrame(ctx, id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    if (topRowHasOpaque(data)) {
      errors.push(`${id}: opaque pixel in top sprite row (headroom violated)`);
    }
    legBands.push(legBandFingerprint(data));
  }
  if (legBands[0] !== legBands[1]) {
    errors.push('idle0/idle1 leg pixels differ (legs must be identical)');
  }
  return errors;
}

export function playerGunAnchor(frameIndex: number): { gunX: number; gunY: number } {
  const spec = PLAYER_FRAMES[frameIndex];
  if (!spec) {
    return { ...GUN_ANCHOR_BASE };
  }
  return { gunX: spec.gunX, gunY: spec.gunY };
}

export function frameHandGripSpriteRect(frameIndex: number): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const spec = PLAYER_FRAMES[frameIndex];
  if (!spec) {
    return { x: 9, y: 10, w: 6, h: 5 };
  }
  return handGripRect(poseLegs(spec.id).arm);
}

function handGripRect(arm: LegPose['arm']): { x: number; y: number; w: number; h: number } {
  switch (arm) {
    case 'shoot':
      return { x: 9, y: 9, w: 6, h: 5 };
    case 'aimUp':
      return { x: 10, y: 3, w: 5, h: 8 };
    case 'swingFwd':
      return { x: 11, y: 10, w: 5, h: 5 };
    case 'swingBack':
      return { x: 11, y: 11, w: 4, h: 5 };
    default:
      return { x: 9, y: 10, w: 6, h: 5 };
  }
}

/** Proof: each frame grip sits on the drawn hand region (facing right). */
export function validatePlayerGunAnchors(): string[] {
  const pad = 2;
  const errors: string[] = [];
  for (let i = 0; i < PLAYER_FRAMES.length; i += 1) {
    const spec = PLAYER_FRAMES[i];
    if (!spec) {
      continue;
    }
    const grip = playerGunAnchor(i);
    const hand = handGripRect(poseLegs(spec.id as PlayerPoseId).arm);
    const ok =
      grip.gunX >= hand.x - pad &&
      grip.gunX <= hand.x + hand.w + pad &&
      grip.gunY >= hand.y - pad &&
      grip.gunY <= hand.y + hand.h + pad;
    if (!ok) {
      errors.push(
        `${spec.id}: grip (${grip.gunX},${grip.gunY}) outside hand ${hand.x},${hand.y} ${hand.w}x${hand.h}`,
      );
    }
  }
  return errors;
}

let playerSpritesReady = false;

export function registerPlayerSprites(scene: Phaser.Scene): void {
  if (playerSpritesReady && scene.textures.exists(PLAYER_SHEET_KEY)) {
    return;
  }
  const count = PLAYER_FRAMES.length;
  const canvas = document.createElement('canvas');
  canvas.width = PLAYER_W * count;
  canvas.height = PLAYER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('player sheet canvas failed');
  }
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < count; i += 1) {
    const spec = PLAYER_FRAMES[i];
    if (!spec) {
      continue;
    }
    ctx.save();
    ctx.translate(i * PLAYER_W, 0);
    drawPlayerFrame(ctx, spec.id);
    ctx.restore();
  }

  const textures = scene.textures;
  if (textures.exists(PLAYER_SHEET_KEY)) {
    textures.remove(PLAYER_SHEET_KEY);
  }
  textures.addCanvas(PLAYER_SHEET_KEY, canvas);
  stampNearest(textures, PLAYER_SHEET_KEY);
  solidifyTextureAlpha(scene, PLAYER_SHEET_KEY);

  const texture = textures.get(PLAYER_SHEET_KEY);
  for (let i = 0; i < count; i += 1) {
    texture.add(i, 0, i * PLAYER_W, 0, PLAYER_W, PLAYER_H);
  }

  if (!scene.anims.exists('player-idle')) {
    scene.anims.create({
      key: 'player-idle',
      frames: scene.anims.generateFrameNumbers(PLAYER_SHEET_KEY, { start: 0, end: 1 }),
      frameRate: 3,
      repeat: -1,
    });
    scene.anims.create({
      key: 'player-run',
      frames: scene.anims.generateFrameNumbers(PLAYER_SHEET_KEY, { start: 2, end: 7 }),
      frameRate: 10,
      repeat: -1,
      skipMissedFrames: false,
    });
    scene.anims.create({
      key: 'player-jump-up',
      frames: [{ key: PLAYER_SHEET_KEY, frame: 8 }],
      frameRate: 1,
      repeat: 0,
    });
    scene.anims.create({
      key: 'player-jump-mid',
      frames: [{ key: PLAYER_SHEET_KEY, frame: 9 }],
      frameRate: 1,
      repeat: 0,
    });
    scene.anims.create({
      key: 'player-jump-fall',
      frames: [{ key: PLAYER_SHEET_KEY, frame: 10 }],
      frameRate: 1,
      repeat: 0,
    });
    scene.anims.create({
      key: 'player-shoot',
      frames: [{ key: PLAYER_SHEET_KEY, frame: 11 }],
      frameRate: 1,
      repeat: 0,
    });
    scene.anims.create({
      key: 'player-aim-up',
      frames: [{ key: PLAYER_SHEET_KEY, frame: 12 }],
      frameRate: 1,
      repeat: 0,
    });
  }

  // Legacy single-frame keys for any texture-based lookups.
  addLegacyKey(scene, 'player', 0);
  addLegacyKey(scene, 'player-aim-up', 12);
  playerSpritesReady = true;
}

function addLegacyKey(scene: Phaser.Scene, key: string, frameIndex: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = PLAYER_W;
  canvas.height = PLAYER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.imageSmoothingEnabled = false;
  const spec = PLAYER_FRAMES[frameIndex];
  if (spec) {
    drawPlayerFrame(ctx, spec.id);
  }
  if (scene.textures.exists(key)) {
    scene.textures.remove(key);
  }
  scene.textures.addCanvas(key, canvas);
  stampNearest(scene.textures, key);
  solidifyTextureAlpha(scene, key);
}