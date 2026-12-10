// @ts-nocheck
import Phaser from 'phaser';
import type { PlayScene } from '../scenes/PlayScene';
import { GAME_WIDTH } from '../constants';
import { canvasCropZoomDataUrlAsync, spriteGameCrop } from '../proofCanvasZoom';
import {
  EYE_INK_HEX,
  LID_INK_HEX,
  idleTorsoBob,
  PLAYER_FRAMES,
  PLAYER_H,
  PLAYER_W,
  type PlayerPoseId,
  THREE_QUARTER_EYE_PX,
} from './playerSprites';

const ZOOM = 8;

function waitPostRender(scene: Phaser.Scene): Promise<void> {
  return new Promise((resolve) => {
    scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => resolve());
  });
}

function hexFromRgba(r: number, g: number, b: number): string {
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

async function readPlayerEyeColorsLive(
  scene: PlayScene,
  poseId: PlayerPoseId,
): Promise<string[]> {
  const bob = idleTorsoBob(poseId);
  await waitPostRender(scene);
  const crop = spriteGameCrop(scene, scene.player);
  const url = await canvasCropZoomDataUrlAsync(scene, crop, 1);
  if (!url?.startsWith('data:image/png')) {
    return [];
  }
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('eye crop decode failed'));
    img.src = url;
  });
  const read = document.createElement('canvas');
  read.width = PLAYER_W;
  read.height = PLAYER_H;
  const ctx = read.getContext('2d');
  if (!ctx) {
    return [];
  }
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, PLAYER_W, PLAYER_H);
  return THREE_QUARTER_EYE_PX.map((p) => {
    const y = p.y + bob;
    const i = (y * PLAYER_W + p.x) * 4;
    return hexFromRgba(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
  });
}

export function prepIdleBlinkProofShot(scene: PlayScene): void {
  scene.proofTeleport(400, null);
  scene.player.setVelocity(0, 0);
  scene.player.anims.stop();
  const cam = scene.cameras.main;
  cam.setScroll(
    Phaser.Math.Clamp(scene.player.x - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
    0,
  );
  cam.stopFollow();
}

export async function idleBlinkPoseLive8x(
  scene: PlayScene,
  poseId: PlayerPoseId,
): Promise<string | null> {
  const frameIndex = PLAYER_FRAMES.findIndex((f) => f.id === poseId);
  if (frameIndex < 0) {
    return null;
  }
  prepIdleBlinkProofShot(scene);
  scene.proofPlayerPoseFrame(frameIndex);
  scene.proofSnapPlayerFeetForCanvas();
  await waitPostRender(scene);
  const crop = spriteGameCrop(scene, scene.player);
  return canvasCropZoomDataUrlAsync(scene, crop, ZOOM);
}

export async function idleBlinkCompareStripLive8x(scene: PlayScene): Promise<string | null> {
  const poses: PlayerPoseId[] = ['idle0', 'idle1', 'idleBlink'];
  const urls: string[] = [];
  for (const id of poses) {
    const url = await idleBlinkPoseLive8x(scene, id);
    if (!url) {
      return null;
    }
    urls.push(url);
  }
  const first = urls[0];
  if (!first) {
    return null;
  }
  const probe = new Image();
  await new Promise<void>((resolve, reject) => {
    probe.onload = () => resolve();
    probe.onerror = () => reject(new Error('strip cell decode failed'));
    probe.src = first;
  });
  const cellW = probe.width;
  const cellH = probe.height;
  const pad = 8;
  const out = document.createElement('canvas');
  out.width = pad * 2 + cellW * poses.length + pad * (poses.length - 1);
  out.height = pad * 2 + cellH;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < urls.length; i += 1) {
    const url = urls[i]!;
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('strip tile decode failed'));
      img.src = url;
    });
    const x0 = pad + i * (cellW + pad);
    ctx.drawImage(img, x0, pad, cellW, cellH);
    ctx.fillStyle = '#0e1016';
    ctx.fillRect(x0, pad + cellH - 12, cellW, 12);
    ctx.fillStyle = '#f4f4f4';
    ctx.font = '10px monospace';
    ctx.fillText(poses[i]!.toUpperCase(), x0 + 4, pad + cellH - 3);
  }
  return out.toDataURL('image/png');
}

async function waitAnimFrameChange(
  scene: PlayScene,
  prev: number,
  deadlineMs: number,
): Promise<number> {
  const deadline = scene.time.now + deadlineMs;
  return new Promise((resolve) => {
    const tick = (): void => {
      const frame = scene.player.anims.currentFrame?.index ?? prev;
      if (frame !== prev || scene.time.now >= deadline) {
        resolve(frame);
        return;
      }
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, tick);
    };
    scene.game.events.once(Phaser.Core.Events.POST_RENDER, tick);
  });
}

/** Consecutive live idle anim frames (includes blink) at 8×. */
export async function idleBlinkCycleLive8x(
  scene: PlayScene,
  durationMs: number,
): Promise<string | null> {
  prepIdleBlinkProofShot(scene);
  scene.player.anims.play('player-idle', true);
  const start = performance.now();
  const snaps: string[] = [];
  let prev = scene.player.anims.currentFrame?.index ?? 0;
  while (performance.now() - start < durationMs) {
    prev = await waitAnimFrameChange(scene, prev, 250);
    await waitPostRender(scene);
    const crop = spriteGameCrop(scene, scene.player);
    const url = await canvasCropZoomDataUrlAsync(scene, crop, ZOOM);
    if (url) {
      snaps.push(url);
    }
    if (snaps.length >= 12) {
      break;
    }
  }
  if (snaps.length < 3) {
    return null;
  }
  const probe = new Image();
  await new Promise<void>((resolve, reject) => {
    probe.onload = () => resolve();
    probe.onerror = () => reject(new Error('cycle cell decode failed'));
    probe.src = snaps[0]!;
  });
  const cellW = probe.width;
  const cellH = probe.height;
  const pad = 6;
  const count = snaps.length;
  const out = document.createElement('canvas');
  out.width = pad * 2 + cellW * count + pad * (count - 1);
  out.height = pad * 2 + cellH;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#6f93a4';
  ctx.fillRect(0, 0, out.width, out.height);
  for (let i = 0; i < snaps.length; i += 1) {
    const url = snaps[i]!;
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('cycle tile decode failed'));
      img.src = url;
    });
    ctx.drawImage(img, pad + i * (cellW + pad), pad, cellW, cellH);
  }
  return out.toDataURL('image/png');
}

export type IdleBlinkEyeColorReport = Record<PlayerPoseId, string[]>;

export async function idleBlinkEyeColorsLive(scene: PlayScene): Promise<IdleBlinkEyeColorReport> {
  const poses: PlayerPoseId[] = ['idle0', 'idle1', 'idleBlink'];
  const report = {} as IdleBlinkEyeColorReport;
  for (const id of poses) {
    const frameIndex = PLAYER_FRAMES.findIndex((f) => f.id === id);
    if (frameIndex < 0) {
      report[id] = [];
      continue;
    }
    prepIdleBlinkProofShot(scene);
    scene.proofPlayerPoseFrame(frameIndex);
    scene.proofSnapPlayerFeetForCanvas();
    report[id] = await readPlayerEyeColorsLive(scene, id);
  }
  return report;
}

export function assertIdleBlinkEyeColors(report: IdleBlinkEyeColorReport): string[] {
  const errors: string[] = [];
  for (const id of ['idle0', 'idle1'] as const) {
    for (const hex of report[id] ?? []) {
      if (hex !== EYE_INK_HEX) {
        errors.push(`${id}: eye pixel ${hex} expected ${EYE_INK_HEX}`);
      }
    }
  }
  for (const hex of report.idleBlink ?? []) {
    if (hex !== LID_INK_HEX) {
      errors.push(`idleBlink: lid pixel ${hex} expected ${LID_INK_HEX}`);
    }
  }
  return errors;
}