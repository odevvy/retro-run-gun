import Phaser from 'phaser';
import { weaponById } from '../weapons';
import { TITLE_RUN_SHEET_START } from '../scenes/titleHeroRun';
import { gunRectSpriteSpace, TITLE_HERO_SCALE } from './titleHeroGun';
import { frameHandGripSpriteRect } from './playerSprites';
import { unionGameCrop, canvasCropZoomDataUrlAsync } from '../proofCanvasZoom';

const HERO_SCALE = TITLE_HERO_SCALE;
const ZOOM = 8;

type Rect = { x: number; y: number; w: number; h: number };

function rectsOverlap(a: Rect, b: Rect): boolean {
  const pad = 0.5;
  return (
    a.x <= b.x + b.w + pad &&
    a.x + a.w + pad >= b.x &&
    a.y <= b.y + b.h + pad &&
    a.y + a.h + pad >= b.y
  );
}

/** Hand grip in world pixels from the live hero body sprite (scaled like PlayScene proof). */
export function handWorldRect(body: Phaser.GameObjects.Sprite, frameIndex: number): Rect {
  const hand = frameHandGripSpriteRect(frameIndex);
  const s = body.scaleX;
  const topLeft = new Phaser.Math.Vector2();
  body.getTopLeft(topLeft, true);
  return {
    x: topLeft.x + hand.x * s,
    y: topLeft.y + hand.y * s,
    w: hand.w * s,
    h: hand.h * s,
  };
}

function gunWorldRect(gun: Phaser.GameObjects.Image): Rect {
  const b = gun.getBounds();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}

/** Live TitleScene: gun bounds must touch hand each run frame. */
export function validateTitleHeroGunHandOverlapLive(
  body: Phaser.GameObjects.Sprite,
  gun: Phaser.GameObjects.Image,
  frameIndex: number,
): string[] {
  const errors: string[] = [];
  const hand = handWorldRect(body, frameIndex);
  const grip = gunWorldRect(gun);
  if (!rectsOverlap(hand, grip)) {
    errors.push(
      `live frame ${frameIndex}: gun ${JSON.stringify(grip)} hand ${JSON.stringify(hand)}`,
    );
  }
  const spec = gunRectSpriteSpace(frameIndex);
  const def = weaponById('deagle');
  if (Math.abs(grip.w - def.gunW * HERO_SCALE) > 2 || Math.abs(grip.h - def.gunH * HERO_SCALE) > 2) {
    errors.push(`live frame ${frameIndex}: gun size ${grip.w}x${grip.h}`);
  }
  void spec;
  return errors;
}

function waitHeroFrameAdvance(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Sprite,
  prev: number,
): Promise<number> {
  return new Promise((resolve) => {
    const deadline = scene.time.now + 500;
    const tick = (): void => {
      const frame = body.anims.currentFrame?.index ?? TITLE_RUN_SHEET_START;
      if (frame !== prev || scene.time.now >= deadline) {
        resolve(frame);
        return;
      }
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, tick);
    };
    scene.game.events.once(Phaser.Core.Events.POST_RENDER, tick);
  });
}

/** Six consecutive live run frames from the TitleScene canvas at 8×. */
export async function titleHeroLiveStripPng8x(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Sprite,
  gun: Phaser.GameObjects.Image,
): Promise<string | null> {
  const pad = 6;
  const frameCount = 6;
  const snaps: string[] = [];
  let prev = body.anims.currentFrame?.index ?? TITLE_RUN_SHEET_START;
  for (let i = 0; i < frameCount; i += 1) {
    prev = await waitHeroFrameAdvance(scene, body, prev);
    await new Promise<void>((r) => {
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => r());
    });
    const crop = unionGameCrop(scene, [body, gun]);
    if (!crop) {
      return null;
    }
    const url = await canvasCropZoomDataUrlAsync(scene, crop, ZOOM);
    if (!url) {
      return null;
    }
  snaps.push(url);
  }
  if (snaps.length === 0) {
    return null;
  }
  const first = snaps[0];
  if (!first?.startsWith('data:image/png')) {
    return null;
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('strip frame decode failed'));
    img.src = first;
  });
  const cellW = img.width;
  const cellH = img.height;
  const out = document.createElement('canvas');
  out.width = pad * 2 + cellW * frameCount + pad * (frameCount - 1);
  out.height = pad * 2 + cellH;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < snaps.length; i += 1) {
    const url = snaps[i];
    if (!url) {
      continue;
    }
    const frameImg = new Image();
    await new Promise<void>((resolve, reject) => {
      frameImg.onload = () => resolve();
      frameImg.onerror = () => reject(new Error('strip tile decode failed'));
      frameImg.src = url;
    });
    const x0 = pad + i * (cellW + pad);
    ctx.drawImage(frameImg, x0, pad, cellW, cellH);
  }
  return out.toDataURL('image/png');
}

export type TitleLoopPacingReport = {
  frames: number;
  maxFrameDeltaMs: number;
  framesOver20Ms: number;
  scrollSteps: number[];
  maxScrollStep: number;
  minScrollStep: number;
  backwardScrollSteps: number;
  frozenScrollFrames: number;
};

/** Sample real rAF pacing from the running title scene (not fixed dt). */
export async function measureTitleLoopPacing(
  sampleFn: () => { deltaMs: number; scrollPx: number; scrollStepPx: number },
  durationMs: number,
): Promise<TitleLoopPacingReport> {
  const scrollSteps: number[] = [];
  let maxFrameDeltaMs = 0;
  let framesOver20Ms = 0;
  let backwardScrollSteps = 0;
  let frozenScrollFrames = 0;
  const start = performance.now();
  let frames = 0;
  while (performance.now() - start < durationMs) {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    const { deltaMs, scrollStepPx } = sampleFn();
    frames += 1;
    maxFrameDeltaMs = Math.max(maxFrameDeltaMs, deltaMs);
    if (deltaMs > 20) {
      framesOver20Ms += 1;
    }
    scrollSteps.push(scrollStepPx);
    if (scrollStepPx < -0.5) {
      backwardScrollSteps += 1;
    }
    if (Math.abs(scrollStepPx) < 0.01) {
      frozenScrollFrames += 1;
    }
  }
  const absSteps = scrollSteps.map((s) => Math.abs(s));
  return {
    frames,
    maxFrameDeltaMs,
    framesOver20Ms,
    scrollSteps,
    maxScrollStep: absSteps.length ? Math.max(...absSteps) : 0,
    minScrollStep: absSteps.length ? Math.min(...absSteps) : 0,
    backwardScrollSteps,
    frozenScrollFrames,
  };
}

export type TitleTreeStabilityReport = {
  frames: number;
  minFullyVisible: number;
  maxFullyVisible: number;
  treePopFrames: number;
};

type TitleTreeSample = {
  fullyVisibleCount: number;
  trunkFullyVisible: boolean[];
  trunkCenterX: number[];
  scrollStepPx: number;
};

/** Live title: fully-visible tree count each frame; flag in-view x jumps > one scroll step. */
export async function measureTitleTreeStability(
  sampleFn: () => TitleTreeSample,
  durationMs: number,
): Promise<TitleTreeStabilityReport> {
  let minFullyVisible = Number.POSITIVE_INFINITY;
  let maxFullyVisible = 0;
  let treePopFrames = 0;
  let frames = 0;
  let prev: TitleTreeSample | null = null;
  const start = performance.now();
  while (performance.now() - start < durationMs) {
    await new Promise<void>((r) => requestAnimationFrame(() => r()));
    const sample = sampleFn();
    frames += 1;
    minFullyVisible = Math.min(minFullyVisible, sample.fullyVisibleCount);
    maxFullyVisible = Math.max(maxFullyVisible, sample.fullyVisibleCount);
    if (prev) {
      const step = Math.max(Math.abs(sample.scrollStepPx), 0.5);
      let framePop = false;
      for (let i = 0; i < sample.trunkCenterX.length; i += 1) {
        if (!prev.trunkFullyVisible[i] || !sample.trunkFullyVisible[i]) {
          continue;
        }
        const delta = sample.trunkCenterX[i]! - prev.trunkCenterX[i]!;
        const expected = -sample.scrollStepPx;
        if (Math.abs(delta - expected) > step + 0.75) {
          framePop = true;
        }
      }
      if (framePop) {
        treePopFrames += 1;
      }
    }
    prev = sample;
  }
  if (!Number.isFinite(minFullyVisible)) {
    minFullyVisible = 0;
  }
  return {
    frames,
    minFullyVisible,
    maxFullyVisible,
    treePopFrames,
  };
}

export function assertTitleLoopPacingOk(report: TitleLoopPacingReport): string[] {
  const errors: string[] = [];
  if (report.backwardScrollSteps > 0) {
    errors.push(`backward scroll steps: ${report.backwardScrollSteps}`);
  }
  if (report.frozenScrollFrames > 2) {
    errors.push(`frozen scroll frames: ${report.frozenScrollFrames}`);
  }
  const expected = 200 / 60;
  if (report.maxScrollStep > expected * 4 && report.maxScrollStep > 8) {
    errors.push(`max scroll step ${report.maxScrollStep.toFixed(2)}`);
  }
  return errors;
}
