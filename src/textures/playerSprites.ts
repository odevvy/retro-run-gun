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

const SHIRT_RGB = (SHIRT >> 16) & 0xff;
const SHIRT_G = (SHIRT >> 8) & 0xff;
const SHIRT_RGB_B = SHIRT & 0xff;
const SHIRT_D_RGB = (SHIRT_D >> 16) & 0xff;
const SHIRT_D_G = (SHIRT_D >> 8) & 0xff;
const SHIRT_D_RGB_B = SHIRT_D & 0xff;
const COLLAR_RGB = (COLLAR >> 16) & 0xff;
const COLLAR_G = (COLLAR >> 8) & 0xff;
const COLLAR_RGB_B = COLLAR & 0xff;

export type PlayerPoseId =
  | 'idle0'
  | 'idle1'
  | 'idleBlink'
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
  { id: 'run2', gunX: 12, gunY: 11 },
  { id: 'run3', gunX: 11, gunY: 11 },
  { id: 'run4', gunX: 12, gunY: 11 },
  { id: 'run5', gunX: 12, gunY: 11 },
  { id: 'jumpUp', gunX: 12, gunY: 11 },
  { id: 'jumpMid', gunX: 11, gunY: 11 },
  { id: 'jumpFall', gunX: 11, gunY: 11 },
  { id: 'shoot', gunX: 11, gunY: 11 },
  { id: 'aimUp', gunX: 11, gunY: 5 },
  { id: 'idleBlink', gunX: 11, gunY: 11 },
];

const IDLE_STAND_LEFT: readonly [number, number, number] = [4, 16, 20];
const IDLE_STAND_RIGHT: readonly [number, number, number] = [9, 16, 20];
/** Rows at and below this Y must match across idle breath frames. */
export const IDLE_LEG_ROW_START = 16;

type LegPose = {
  left: readonly number[];
  right: readonly number[];
  arm: 'down' | 'swingFwd' | 'swingBack' | 'shoot' | 'aimUp';
};

/** Fringe bottom row — exactly 1px above the shared eye row (idle + run). */
export const PLAYER_FRINGE_ROW = 4;
export const PLAYER_EYE_ROW = 5;

function drawSharedHairCap(ctx: CanvasRenderingContext2D, runBackVolume: boolean): void {
  ctx.fillStyle = `#${HAIR.toString(16)}`;
  ctx.fillRect(5, 1, 6, 1);
  ctx.fillRect(4, 2, 8, 2);
  ctx.fillRect(3, 3, 10, 1);
  if (runBackVolume) {
    ctx.fillRect(3, 2, 1, 2);
  }
  ctx.fillStyle = `#${HAIR_L.toString(16)}`;
  ctx.fillRect(5, 2, 2, 1);
}

/** Full brow fringe across the front (1px steps at ends, no centre V). */
function drawSharedFringe(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = `#${HAIR.toString(16)}`;
  ctx.fillRect(3, PLAYER_FRINGE_ROW, 10, 1);
}

/** Pupils on the 3/4 head (same 1×1 size as idle). */
function drawThreeQuarterEyes(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = `#${EYE.toString(16)}`;
  ctx.fillRect(11, PLAYER_EYE_ROW, 1, 1);
  ctx.fillRect(8, PLAYER_EYE_ROW, 1, 1);
}

function drawThreeQuarterEyesClosed(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = `#${SKIN_D.toString(16)}`;
  ctx.fillRect(11, PLAYER_EYE_ROW, 1, 1);
  ctx.fillRect(8, PLAYER_EYE_ROW, 1, 1);
}

/** 3/4 head facing right (+x); same hairstyle as idle, rotated. */
function drawHeadThreeQuarterRight(ctx: CanvasRenderingContext2D, eyesClosed = false): void {
  drawSharedHairCap(ctx, true);
  drawSharedFringe(ctx);
  ctx.fillStyle = `#${SKIN.toString(16)}`;
  ctx.fillRect(4, PLAYER_EYE_ROW, 9, 5);
  ctx.fillStyle = `#${HAIR.toString(16)}`;
  ctx.fillRect(3, PLAYER_EYE_ROW, 1, 3);
  ctx.fillStyle = `#${SKIN_D.toString(16)}`;
  ctx.fillRect(4, PLAYER_EYE_ROW + 2, 2, 3);
  ctx.fillRect(12, PLAYER_EYE_ROW + 1, 1, 1);
  ctx.fillRect(4, PLAYER_EYE_ROW, 1, 1);
  if (eyesClosed) {
    drawThreeQuarterEyesClosed(ctx);
  } else {
    drawThreeQuarterEyes(ctx);
  }
}

export const THREE_QUARTER_EYE_PX = [
  { x: 8, y: PLAYER_EYE_ROW },
  { x: 11, y: PLAYER_EYE_ROW },
] as const;

export const EYE_INK_HEX = '#2a2018';
export const LID_INK_HEX = '#d4a880';

/** Sheet pixels at each 3/4 eye column (for proof). */
export function sampleThreeQuarterEyeHex(id: PlayerPoseId): string[] {
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return [];
  }
  drawPlayerFrame(ctx, id);
  const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  const hex = (x: number, y: number): string => {
    const i = (y * PLAYER_W + x) * 4;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  };
  const bob = idleTorsoBob(id);
  return THREE_QUARTER_EYE_PX.map((p) => hex(p.x, p.y + bob));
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

function drawIdleBreathUpper(
  ctx: CanvasRenderingContext2D,
  id: PlayerPoseId,
): void {
  const exhale = id === 'idle1';
  const bob = exhale ? 1 : 0;
  ctx.save();
  ctx.translate(0, bob);
  drawHeadThreeQuarterRight(ctx, id === 'idleBlink');
  drawTorso(ctx, 0);
  drawArm(ctx, 'down');
  ctx.restore();
}

function shirtTorsoAllowedMask(id: PlayerPoseId): boolean[] {
  const upperBob = id.startsWith('run')
    ? runBodyBob(id)
    : id === 'idle1'
      ? 1
      : 0;
  const y0 = 8 + upperBob;
  const mask = new Array(PLAYER_W * PLAYER_H).fill(false);
  for (let y = y0; y <= y0 + 7; y += 1) {
    for (let x = 2; x <= 13; x += 1) {
      mask[y * PLAYER_W + x] = true;
    }
  }
  for (let x = 3; x <= 12; x += 1) {
    mask[(y0 + 7) * PLAYER_W + x] = true;
  }
  return mask;
}

function pixelIsShirtFamilyInk(
  data: Uint8ClampedArray,
  x: number,
  y: number,
): boolean {
  const i = (y * PLAYER_W + x) * 4;
  if ((data[i + 3] ?? 0) < 128) {
    return false;
  }
  const r = data[i] ?? 0;
  const g = data[i + 1] ?? 0;
  const b = data[i + 2] ?? 0;
  const shirt = r === SHIRT_RGB && g === SHIRT_G && b === SHIRT_RGB_B;
  const shirtD = r === SHIRT_D_RGB && g === SHIRT_D_G && b === SHIRT_D_RGB_B;
  const collar = r === COLLAR_RGB && g === COLLAR_G && b === COLLAR_RGB_B;
  return shirt || shirtD || collar;
}

/** Remove shirt/collar pixels outside the #91 torso silhouette (arms stay skin-only). */
function scrubStrayShirtPixels(ctx: CanvasRenderingContext2D, id: PlayerPoseId): void {
  const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  const allowed = shirtTorsoAllowedMask(id);
  let touched = false;
  for (let y = 0; y < PLAYER_H; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      if (!pixelIsShirtFamilyInk(data, x, y) || allowed[y * PLAYER_W + x]) {
        continue;
      }
      const i = (y * PLAYER_W + x) * 4;
      data[i + 3] = 0;
      touched = true;
    }
  }
  if (touched) {
    ctx.putImageData(new ImageData(data, PLAYER_W, PLAYER_H), 0, 0);
  }
}

function drawPlayerFrameUncScrubbed(ctx: CanvasRenderingContext2D, id: PlayerPoseId): void {
  ctx.clearRect(0, 0, PLAYER_W, PLAYER_H);
  if (id === 'idle0' || id === 'idle1' || id === 'idleBlink') {
    drawLegs(ctx, IDLE_STAND_LEFT, IDLE_STAND_RIGHT);
    drawIdleBreathUpper(ctx, id);
    sealFeetToCanvasBottom(ctx);
    return;
  }
  const legs = poseLegs(id);
  const upperBob = id.startsWith('run') ? runBodyBob(id) : 0;
  const profileHead = usesProfileHead(id);
  drawLegs(ctx, legs.left, legs.right);
  ctx.save();
  ctx.translate(0, upperBob);
  drawHeadThreeQuarterRight(ctx, false);
  drawTorso(ctx, 0);
  drawArm(ctx, legs.arm);
  if (profileHead && id === 'aimUp') {
    drawThreeQuarterEyes(ctx);
  }
  ctx.restore();
  sealFeetToCanvasBottom(ctx);
}

function drawPlayerFrame(ctx: CanvasRenderingContext2D, id: PlayerPoseId): void {
  drawPlayerFrameUncScrubbed(ctx, id);
  scrubStrayShirtPixels(ctx, id);
}

function rgbaHex(data: Uint8ClampedArray, x: number, y: number): string {
  const i = (y * PLAYER_W + x) * 4;
  const r = data[i] ?? 0;
  const g = data[i + 1] ?? 0;
  const b = data[i + 2] ?? 0;
  const a = data[i + 3] ?? 0;
  if (a < 128) {
    return 'transparent';
  }
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Proof: every pixel changed by v15 shirt scrub vs pre-scrub #91 art. */
export function playerV15ShirtScrubPixelDiff(): {
  id: string;
  changes: { x: number; y: number; before: string; after: string }[];
}[] {
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return [{ id: 'canvas', changes: [] }];
  }
  const out: {
    id: string;
    changes: { x: number; y: number; before: string; after: string }[];
  }[] = [];
  for (const spec of PLAYER_FRAMES) {
    drawPlayerFrameUncScrubbed(ctx, spec.id);
    const before = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    drawPlayerFrame(ctx, spec.id);
    const after = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    const changes: { x: number; y: number; before: string; after: string }[] = [];
    for (let y = 0; y < PLAYER_H; y += 1) {
      for (let x = 0; x < PLAYER_W; x += 1) {
        const i = (y * PLAYER_W + x) * 4;
        const same =
          before.data[i] === after.data[i] &&
          before.data[i + 1] === after.data[i + 1] &&
          before.data[i + 2] === after.data[i + 2] &&
          before.data[i + 3] === after.data[i + 3];
        if (same) {
          continue;
        }
        changes.push({
          x,
          y,
          before: rgbaHex(before.data, x, y),
          after: rgbaHex(after.data, x, y),
        });
      }
    }
    out.push({ id: spec.id, changes });
  }
  return out;
}

export function validateShirtScrubbedOutsideTorso(): string[] {
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['shirt scrub validate: canvas failed'];
  }
  const errors: string[] = [];
  for (const spec of PLAYER_FRAMES) {
    drawPlayerFrame(ctx, spec.id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    const allowed = shirtTorsoAllowedMask(spec.id);
    const leaks: string[] = [];
    for (let y = 0; y < PLAYER_H; y += 1) {
      for (let x = 0; x < PLAYER_W; x += 1) {
        if (!pixelIsShirtFamilyInk(data, x, y) || allowed[y * PLAYER_W + x]) {
          continue;
        }
        leaks.push(`(${x},${y})`);
      }
    }
    if (leaks.length > 0) {
      errors.push(`${spec.id}: ${leaks.length} shirt pixels outside torso`);
    }
  }
  return errors;
}

function usesProfileHead(id: PlayerPoseId): boolean {
  return (
    id.startsWith('run') ||
    id.startsWith('jump') ||
    id === 'shoot' ||
    id === 'aimUp'
  );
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
    if (spec.id === 'idleBlink') {
      continue;
    }
    drawPlayerFrame(ctx, spec.id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    if (usesProfileHead(spec.id) || spec.id === 'idle0' || spec.id === 'idle1') {
      const clusters = eyeClustersInBand(data, 3, 7);
      if (clusters.length !== 2) {
        errors.push(`${spec.id}: expected 2 eye clusters, saw ${clusters.length}`);
      } else {
        const headCx = headCenterX(data);
        const sorted = [...clusters].sort((a, b) => clusterMeanX(b) - clusterMeanX(a));
        const near = sorted[0];
        if (near && clusterMeanX(near) <= headCx) {
          errors.push(`${spec.id}: near eye not on +x side of head centre`);
        }
      }
    } else {
      let eyes = 0;
      for (let y = 3; y <= 7; y += 1) {
        for (let x = 4; x <= 11; x += 1) {
          if (pixelAt(data, x, y, EYE_RGB, EYE_G, EYE_RGB_B)) {
            eyes += 1;
          }
        }
      }
      if (eyes !== 2) {
        errors.push(`${spec.id}: expected exactly 2 eye pixels, saw ${eyes}`);
      }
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

const HAIR_RGB = (HAIR >> 16) & 0xff;
const HAIR_G = (HAIR >> 8) & 0xff;
const HAIR_RGB_B = HAIR & 0xff;
const HAIR_L_RGB = (HAIR_L >> 16) & 0xff;
const HAIR_L_G = (HAIR_L >> 8) & 0xff;
const HAIR_L_RGB_B = HAIR_L & 0xff;
const SKIN_RGB = (SKIN >> 16) & 0xff;
const SKIN_G = (SKIN >> 8) & 0xff;
const SKIN_RGB_B = SKIN & 0xff;
const SKIN_D_RGB = (SKIN_D >> 16) & 0xff;
const SKIN_D_G = (SKIN_D >> 8) & 0xff;
const SKIN_D_RGB_B = SKIN_D & 0xff;

const HEAD_ROW_MAX = 9;

function isHeadInk(data: Uint8ClampedArray, x: number, y: number): boolean {
  if (y < 1 || y > HEAD_ROW_MAX || x < 0 || x >= PLAYER_W) {
    return false;
  }
  const i = (y * PLAYER_W + x) * 4;
  if ((data[i + 3] ?? 0) < 128) {
    return false;
  }
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  const hair =
    (r === HAIR_RGB && g === HAIR_G && b === HAIR_RGB_B) ||
    (r === HAIR_L_RGB && g === HAIR_L_G && b === HAIR_L_RGB_B);
  const skin =
    (r === SKIN_RGB && g === SKIN_G && b === SKIN_RGB_B) ||
    (r === SKIN_D_RGB && g === SKIN_D_G && b === SKIN_D_RGB_B);
  const eye = r === EYE_RGB && g === EYE_G && b === EYE_RGB_B;
  return hair || skin || eye;
}

type EyeCluster = { xs: number[]; ys: number[] };

function eyeClustersInBand(
  data: Uint8ClampedArray,
  y0: number,
  y1: number,
): EyeCluster[] {
  const visited = new Set<string>();
  const clusters: EyeCluster[] = [];
  const key = (x: number, y: number) => `${x},${y}`;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      if (!pixelAt(data, x, y, EYE_RGB, EYE_G, EYE_RGB_B)) {
        continue;
      }
      if (visited.has(key(x, y))) {
        continue;
      }
      const xs: number[] = [];
      const ys: number[] = [];
      const stack: [number, number][] = [[x, y]];
      while (stack.length > 0) {
        const pop = stack.pop();
        if (!pop) {
          break;
        }
        const [cx, cy] = pop;
        if (visited.has(key(cx, cy))) {
          continue;
        }
        if (!pixelAt(data, cx, cy, EYE_RGB, EYE_G, EYE_RGB_B)) {
          continue;
        }
        visited.add(key(cx, cy));
        xs.push(cx);
        ys.push(cy);
        stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
      if (xs.length > 0) {
        clusters.push({ xs, ys });
      }
    }
  }
  return clusters;
}

function clusterMeanX(c: EyeCluster): number {
  return c.xs.reduce((a, b) => a + b, 0) / c.xs.length;
}

function headCenterX(data: Uint8ClampedArray): number {
  let min = PLAYER_W;
  let max = -1;
  for (let y = 1; y <= HEAD_ROW_MAX; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      if (isHeadInk(data, x, y)) {
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
  }
  if (max < min) {
    return PLAYER_W / 2;
  }
  return (min + max) / 2;
}

function orphanHeadPixels(data: Uint8ClampedArray): [number, number][] {
  const orphans: [number, number][] = [];
  for (let y = 1; y <= HEAD_ROW_MAX; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      if (!isHeadInk(data, x, y)) {
        continue;
      }
      let n = 0;
      if (isHeadInk(data, x + 1, y)) {
        n += 1;
      }
      if (isHeadInk(data, x - 1, y)) {
        n += 1;
      }
      if (isHeadInk(data, x, y + 1)) {
        n += 1;
      }
      if (isHeadInk(data, x, y - 1)) {
        n += 1;
      }
      if (n === 0) {
        orphans.push([x, y]);
      }
    }
  }
  return orphans;
}

function firstOpaqueRowInBand(
  data: Uint8ClampedArray,
  y0: number,
  y1: number,
  match: (i: number) => boolean,
): number | null {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      const i = (y * PLAYER_W + x) * 4;
      if ((data[i + 3] ?? 0) < 128) {
        continue;
      }
      if (match(i)) {
        return y;
      }
    }
  }
  return null;
}

function isSkinInk(data: Uint8ClampedArray, x: number, y: number): boolean {
  return (
    pixelAt(data, x, y, SKIN_RGB, SKIN_G, SKIN_RGB_B) ||
    pixelAt(data, x, y, SKIN_D_RGB, SKIN_D_G, SKIN_D_RGB_B)
  );
}

function isHairInk(data: Uint8ClampedArray, x: number, y: number): boolean {
  return (
    pixelAt(data, x, y, HAIR_RGB, HAIR_G, HAIR_RGB_B) ||
    pixelAt(data, x, y, HAIR_L_RGB, HAIR_L_G, HAIR_L_RGB_B)
  );
}

/** Fringe covers forehead; shared hairline row between idle and run. */
export function validatePlayerHairFringe(): string[] {
  const errors: string[] = [];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['hair fringe validate: canvas failed'];
  }
  const poseIds: PlayerPoseId[] = ['idle0', 'run0'];
  let fringeRow: number | null = null;
  for (const id of poseIds) {
    drawPlayerFrame(ctx, id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  for (let y = 1; y < PLAYER_EYE_ROW; y += 1) {
      for (let x = 3; x <= 12; x += 1) {
        if (isSkinInk(data, x, y)) {
          errors.push(`${id}: forehead skin at (${x},${y}) above eye row`);
        }
      }
    }
    for (let x = 3; x <= 12; x += 1) {
      if (!isHairInk(data, x, PLAYER_FRINGE_ROW)) {
        errors.push(`${id}: fringe missing hair at (${x},${PLAYER_FRINGE_ROW})`);
      }
    }
    if (fringeRow === null) {
      fringeRow = PLAYER_FRINGE_ROW;
    } else if (fringeRow !== PLAYER_FRINGE_ROW) {
      errors.push(`hairline row mismatch idle vs run`);
    }
  }
  return errors;
}

/** Run frames: eyes on +x side of head centre; head–torso anchor constant. */
export function validateRunHeadFacingAndTorso(): string[] {
  const errors: string[] = [...validatePlayerHairFringe()];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['run head validate: canvas failed'];
  }
  const headTorsoGaps: number[] = [];
  const runIds = PLAYER_FRAMES.filter((f) => f.id.startsWith('run')).map((f) => f.id);
  for (const id of runIds) {
    drawPlayerFrame(ctx, id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    const clusters = eyeClustersInBand(data, 3, 7);
    if (clusters.length !== 2) {
      errors.push(`${id}: expected 2 eye clusters, saw ${clusters.length}`);
    } else {
      const headCx = headCenterX(data);
      const sorted = [...clusters].sort((a, b) => clusterMeanX(b) - clusterMeanX(a));
      const near = sorted[0];
      if (near && clusterMeanX(near) <= headCx) {
        errors.push(`${id}: near eye not on +x side of head centre`);
      }
      for (const cluster of clusters) {
        for (let i = 0; i < cluster.xs.length; i += 1) {
          const x = cluster.xs[i] ?? 0;
          const y = cluster.ys[i] ?? 0;
          if (!isHeadInk(data, x, y)) {
            errors.push(`${id}: eye pixel (${x},${y}) outside head mask`);
          }
        }
      }
    }
    const orphans = orphanHeadPixels(data);
    if (orphans.length > 0) {
      errors.push(`${id}: orphan head pixel(s): ${orphans.map(([x, y]) => `(${x},${y})`).join(', ')}`);
    }
    const flipped = flipImageDataH(data, PLAYER_W, PLAYER_H);
    const flipClusters = eyeClustersInBand(flipped, 3, 7);
    if (flipClusters.length === 2) {
      const headCxF = headCenterX(flipped);
      const sortedF = [...flipClusters].sort((a, b) => clusterMeanX(a) - clusterMeanX(b));
      const nearF = sortedF[0];
      if (nearF && clusterMeanX(nearF) >= headCxF) {
        errors.push(`${id}: flipped near eye not on -x side of head centre`);
      }
    }
    const hairTop = firstOpaqueRowInBand(data, 0, 6, (i) => {
      const d = data;
      return (
        d[i] === HAIR_RGB && d[i + 1] === HAIR_G && d[i + 2] === HAIR_RGB_B
      );
    });
    const shirtTop = firstOpaqueRowInBand(data, 6, 14, (i) => {
      const d = data;
      return (
        d[i] === SHIRT_RGB && d[i + 1] === SHIRT_G && d[i + 2] === SHIRT_RGB_B
      );
    });
    if (hairTop !== null && shirtTop !== null) {
      headTorsoGaps.push(shirtTop - hairTop);
    }
  }
  if (headTorsoGaps.length > 1 && new Set(headTorsoGaps).size > 1) {
    errors.push(`run head–torso gap varies: ${headTorsoGaps.join(', ')}`);
  }
  return errors;
}

function headSilhouetteFingerprint(data: Uint8ClampedArray): string {
  const lines: string[] = [];
  for (let y = 1; y <= HEAD_ROW_MAX; y += 1) {
    let line = '';
    for (let x = 0; x < PLAYER_W; x += 1) {
      line += isHeadInk(data, x, y) ? '1' : '0';
    }
    lines.push(line);
  }
  return lines.join('|');
}

function measureHeadTorsoGap(data: Uint8ClampedArray): number | null {
  const hairTop = firstOpaqueRowInBand(data, 0, 6, (i) => {
    const d = data;
    return d[i] === HAIR_RGB && d[i + 1] === HAIR_G && d[i + 2] === HAIR_RGB_B;
  });
  const shirtTop = firstOpaqueRowInBand(data, 6, 14, (i) => {
    const d = data;
    return d[i] === SHIRT_RGB && d[i + 1] === SHIRT_G && d[i + 2] === SHIRT_RGB_B;
  });
  if (hairTop === null || shirtTop === null) {
    return null;
  }
  return shirtTop - hairTop;
}

/** Standing idle vs shoot: same 3/4 head ink and head–torso spacing. */
export function validateStandShootHeadStable(): string[] {
  const errors: string[] = [];
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return ['stand-shoot head validate: canvas failed'];
  }
  const compareIds: PlayerPoseId[] = ['idle0', 'shoot'];
  const fingerprints: string[] = [];
  const gaps: number[] = [];
  for (const id of compareIds) {
    drawPlayerFrame(ctx, id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    fingerprints.push(headSilhouetteFingerprint(data));
    const clusters = eyeClustersInBand(data, 3, 7);
    if (clusters.length !== 2) {
      errors.push(`${id}: expected 2 eye clusters, saw ${clusters.length}`);
    }
    const gap = measureHeadTorsoGap(data);
    if (gap !== null) {
      gaps.push(gap);
    }
  }
  if (fingerprints[0] !== fingerprints[1]) {
    errors.push('idle0 vs shoot: head silhouette differs');
  }
  if (gaps.length === 2 && gaps[0] !== gaps[1]) {
    errors.push(`idle0 vs shoot head–torso gap differs (${gaps[0]} vs ${gaps[1]})`);
  }
  return errors;
}

/** Idle0 and shoot frames side by side at 8×. */
export function standShootProofPng8x(): string | null {
  const specs = PLAYER_FRAMES.filter((f) => f.id === 'idle0' || f.id === 'shoot');
  const scale = 8;
  const pad = 8;
  const count = specs.length;
  const cellW = PLAYER_W * scale;
  const w = pad * 2 + count * cellW + (count - 1) * pad;
  const h = pad * 2 + PLAYER_H * scale + 14;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  if (!g) {
    return null;
  }
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#6f93a4';
  g.fillRect(0, 0, w, h);
  const cell = document.createElement('canvas');
  cell.width = PLAYER_W;
  cell.height = PLAYER_H;
  const cctx = cell.getContext('2d');
  if (!cctx) {
    return null;
  }
  for (let i = 0; i < count; i += 1) {
    const spec = specs[i];
    if (!spec) {
      continue;
    }
    drawPlayerFrame(cctx, spec.id);
    const x0 = pad + i * (cellW + pad);
    g.drawImage(cell, x0, pad, cellW, PLAYER_H * scale);
    g.fillStyle = '#0e1016';
    g.fillRect(x0, pad + PLAYER_H * scale, cellW, 14);
    g.fillStyle = '#f4f4f4';
    g.font = '10px monospace';
    g.fillText(spec.id.toUpperCase(), x0 + 4, pad + PLAYER_H * scale + 3);
  }
  return out.toDataURL('image/png');
}

function flipImageDataH(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const si = (y * w + x) * 4;
      const dx = w - 1 - x;
      const di = (y * w + dx) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  }
  return out;
}

/** All run frames in a row at 8×; optionally mirror for travel left. */
export function runFacingProofPng8x(facingLeft: boolean): string | null {
  const runSpecs = PLAYER_FRAMES.filter((f) => f.id.startsWith('run'));
  const scale = 8;
  const pad = 8;
  const count = runSpecs.length;
  const cellW = PLAYER_W * scale;
  const w = pad * 2 + count * cellW + (count - 1) * pad;
  const h = pad * 2 + PLAYER_H * scale + 14;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  if (!g) {
    return null;
  }
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#6f93a4';
  g.fillRect(0, 0, w, h);
  const cell = document.createElement('canvas');
  cell.width = PLAYER_W;
  cell.height = PLAYER_H;
  const cctx = cell.getContext('2d');
  if (!cctx) {
    return null;
  }
  for (let i = 0; i < count; i += 1) {
    const spec = runSpecs[i];
    if (!spec) {
      continue;
    }
    drawPlayerFrame(cctx, spec.id);
    const x0 = pad + i * (cellW + pad);
    g.save();
    if (facingLeft) {
      g.translate(x0 + cellW, pad);
      g.scale(-1, 1);
      g.drawImage(cell, 0, 0, cellW, PLAYER_H * scale);
    } else {
      g.drawImage(cell, x0, pad, cellW, PLAYER_H * scale);
    }
    g.restore();
    g.fillStyle = '#0e1016';
    g.fillRect(x0, pad + PLAYER_H * scale, cellW, 14);
    g.fillStyle = '#f4f4f4';
    g.font = '10px monospace';
    g.fillText(spec.id.toUpperCase(), x0 + 4, pad + PLAYER_H * scale + 3);
  }
  g.fillStyle = '#f4f4f4';
  g.font = '10px monospace';
  g.fillText(facingLeft ? 'RUN LEFT (mirrored)' : 'RUN RIGHT', pad, pad - 2);
  return out.toDataURL('image/png');
}

/** Idle front + 3/4 run head crops at 16× (right and mirrored left). */
export function headV9ProofPng16x(): string | null {
  const scale = 16;
  const cropX = 2;
  const cropY = 0;
  const cropW = 12;
  const cropH = 10;
  const pad = 10;
  const cellW = cropW * scale;
  const cellH = cropH * scale;
  const w = pad * 4 + cellW * 3;
  const h = pad * 2 + cellH + 18;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  if (!g) {
    return null;
  }
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#6f93a4';
  g.fillRect(0, 0, w, h);
  const cell = document.createElement('canvas');
  cell.width = PLAYER_W;
  cell.height = PLAYER_H;
  const cctx = cell.getContext('2d');
  if (!cctx) {
    return null;
  }
  const labels = ['IDLE 3/4', '3/4 RIGHT', '3/4 LEFT'];
  const draws: (() => void)[] = [
    () => drawPlayerFrame(cctx, 'idle0'),
    () => drawPlayerFrame(cctx, 'run0'),
    () => drawPlayerFrame(cctx, 'run0'),
  ];
  for (let i = 0; i < 3; i += 1) {
    cctx.clearRect(0, 0, PLAYER_W, PLAYER_H);
    const draw = draws[i];
    if (!draw) {
      continue;
    }
    draw();
    const x0 = pad + i * (cellW + pad);
    g.save();
    if (i === 2) {
      g.translate(x0 + cellW, pad);
      g.scale(-1, 1);
      g.drawImage(
        cell,
        cropX,
        cropY,
        cropW,
        cropH,
        0,
        0,
        cellW,
        cellH,
      );
    } else {
      g.drawImage(
        cell,
        cropX,
        cropY,
        cropW,
        cropH,
        x0,
        pad,
        cellW,
        cellH,
      );
    }
    g.restore();
    g.fillStyle = '#0e1016';
    g.fillRect(x0, pad + cellH, cellW, 16);
    g.fillStyle = '#f4f4f4';
    g.font = '11px monospace';
    g.fillText(labels[i] ?? '', x0 + 4, pad + cellH + 3);
  }
  return out.toDataURL('image/png');
}

/** @deprecated use headV9ProofPng16x */
export function headV8ProofPng16x(): string | null {
  return headV9ProofPng16x();
}

function legBandFingerprint(data: Uint8ClampedArray, fromRow = IDLE_LEG_ROW_START): string {
  const lines: string[] = [];
  for (let y = fromRow; y < PLAYER_H; y += 1) {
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
  const idleIds: PlayerPoseId[] = ['idle0', 'idle1', 'idleBlink'];
  for (const id of idleIds) {
    drawPlayerFrame(ctx, id);
    const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
    if (topRowHasOpaque(data)) {
      errors.push(`${id}: opaque pixel in top sprite row (headroom violated)`);
    }
    legBands.push(legBandFingerprint(data));
  }
  const first = legBands[0];
  for (let i = 1; i < legBands.length; i += 1) {
    if (legBands[i] !== first) {
      errors.push('idle frames: leg/waist pixels differ (must be identical)');
      break;
    }
  }
  return errors;
}

/** idleBlink uses 3/4 lids, not black pupils. */
export function validateIdleBlinkEyeArt(): string[] {
  const errors: string[] = [];
  for (const id of ['idle0', 'idle1'] as const) {
    for (const hex of sampleThreeQuarterEyeHex(id)) {
      if (hex !== EYE_INK_HEX) {
        errors.push(`${id}: eye ${hex} expected ${EYE_INK_HEX}`);
      }
    }
  }
  for (const hex of sampleThreeQuarterEyeHex('idleBlink')) {
    if (hex !== LID_INK_HEX) {
      errors.push(`idleBlink: lid ${hex} expected ${LID_INK_HEX}`);
    }
  }
  return errors;
}

/** 8× strip + heat map where idle0 vs idle1 lower bodies differ (proof). */
export function idleBreathProofPng8x(): string | null {
  const off = document.createElement('canvas');
  off.width = PLAYER_W;
  off.height = PLAYER_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return null;
  }
  drawPlayerFrame(ctx, 'idle0');
  const a = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H).data;
  drawPlayerFrame(ctx, 'idle1');
  const b = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H).data;

  const scale = 8;
  const pad = 8;
  const stripW = pad * 2 + PLAYER_W * scale * 2 + pad;
  const stripH = pad * 2 + PLAYER_H * scale;
  const diffH = PLAYER_H * scale;
  const out = document.createElement('canvas');
  out.width = stripW;
  out.height = stripH + pad + diffH + pad;
  const g = out.getContext('2d');
  if (!g) {
    return null;
  }
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#6f93a4';
  g.fillRect(0, 0, out.width, out.height);

  const drawFrame = (data: Uint8ClampedArray, dx: number, label: string) => {
    const cell = document.createElement('canvas');
    cell.width = PLAYER_W;
    cell.height = PLAYER_H;
    const cctx = cell.getContext('2d');
    if (!cctx) {
      return;
    }
    cctx.putImageData(new ImageData(new Uint8ClampedArray(data), PLAYER_W, PLAYER_H), 0, 0);
    g.drawImage(cell, dx, pad, PLAYER_W * scale, PLAYER_H * scale);
    g.fillStyle = '#0e1016';
    g.fillRect(dx, pad + PLAYER_H * scale, PLAYER_W * scale, 12);
    g.fillStyle = '#f4f4f4';
    g.font = '10px monospace';
    g.fillText(label, dx + 4, pad + PLAYER_H * scale + 3);
  };
  drawFrame(a, pad, 'IDLE0');
  drawFrame(b, pad + PLAYER_W * scale + pad, 'IDLE1');

  const diffY = stripH + pad;
  for (let y = 0; y < PLAYER_H; y += 1) {
    for (let x = 0; x < PLAYER_W; x += 1) {
      const i = (y * PLAYER_W + x) * 4;
      const opaqueA = (a[i + 3] ?? 0) >= 128;
      const opaqueB = (b[i + 3] ?? 0) >= 128;
      const lower = y >= IDLE_LEG_ROW_START;
      const differ = opaqueA !== opaqueB || (a[i] !== b[i]) || (a[i + 1] !== b[i + 1]) || (a[i + 2] !== b[i + 2]);
      if (lower && differ) {
        g.fillStyle = '#ff3d3d';
        g.fillRect(pad + x * scale, diffY + y * scale, scale, scale);
      } else if (lower) {
        g.fillStyle = '#1a8a4a';
        g.fillRect(pad + x * scale, diffY + y * scale, scale, scale);
      }
    }
  }
  g.fillStyle = '#f4f4f4';
  g.font = '10px monospace';
  g.fillText('DIFF y>=' + IDLE_LEG_ROW_START + ' (green=match red=diff)', pad, diffY - 2);
  return out.toDataURL('image/png');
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
    const blinkFrame = PLAYER_FRAMES.findIndex((f) => f.id === 'idleBlink');
    scene.anims.create({
      key: 'player-idle',
      frames: [
        { key: PLAYER_SHEET_KEY, frame: 0, duration: 500 },
        { key: PLAYER_SHEET_KEY, frame: 1, duration: 500 },
        { key: PLAYER_SHEET_KEY, frame: 0, duration: 500 },
        { key: PLAYER_SHEET_KEY, frame: 0, duration: 500 },
        { key: PLAYER_SHEET_KEY, frame: 0, duration: 500 },
        ...(blinkFrame >= 0
          ? [{ key: PLAYER_SHEET_KEY, frame: blinkFrame, duration: 130 } as Phaser.Types.Animations.AnimationFrame]
          : []),
      ],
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