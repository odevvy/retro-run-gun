import { weaponById } from '../weapons';
import {
  frameHandGripSpriteRect,
  GUN_ANCHOR_BASE,
  PLAYER_FRAMES,
  PLAYER_H,
  PLAYER_W,
  playerGunAnchor,
} from './playerSprites';

/** Gun centre in sprite pixel space (origin top-left of player frame). */
export function gunCenterSpritePx(frameIndex: number): { x: number; y: number } {
  const def = weaponById('deagle');
  const anchor = playerGunAnchor(frameIndex);
  const poseDx = anchor.gunX - GUN_ANCHOR_BASE.gunX;
  const poseDy = anchor.gunY - GUN_ANCHOR_BASE.gunY;
  return {
    x: PLAYER_W / 2 + def.offsetX + poseDx,
    y: PLAYER_H / 2 + def.offsetY + poseDy,
  };
}

export const TITLE_HERO_SCALE = 2;

/** Gun centre in title hero container space (feet at 0,0); matches PlayScene offsets at hero scale. */
export function titleHeroGunLocalPosition(frameIndex: number): { x: number; y: number } {
  const def = weaponById('deagle');
  const anchor = playerGunAnchor(frameIndex);
  const poseDx = anchor.gunX - GUN_ANCHOR_BASE.gunX;
  const poseDy = anchor.gunY - GUN_ANCHOR_BASE.gunY;
  const s = TITLE_HERO_SCALE;
  return {
    x: (def.offsetX + poseDx) * s,
    y: (-PLAYER_H / 2 + def.offsetY + poseDy) * s,
  };
}

type Rect = { x: number; y: number; w: number; h: number };

function rectsTouchOrOverlap(a: Rect, b: Rect): boolean {
  const pad = 0.5;
  return (
    a.x <= b.x + b.w + pad &&
    a.x + a.w + pad >= b.x &&
    a.y <= b.y + b.h + pad &&
    a.y + a.h + pad >= b.y
  );
}

/** True when deagle grip overlaps the painted hand/forearm on each run frame. */
export function validateTitleHeroGunHandOverlap(): string[] {
  const errors: string[] = [];
  const def = weaponById('deagle');
  for (const spec of PLAYER_FRAMES.filter((f) => f.id.startsWith('run'))) {
    const frameIndex = PLAYER_FRAMES.indexOf(spec);
    const id = spec.id;
    const hand = frameHandGripSpriteRect(frameIndex);
    const gun = gunCenterSpritePx(frameIndex);
    const gunRect: Rect = {
      x: gun.x - def.gunW / 2,
      y: gun.y - def.gunH / 2,
      w: def.gunW,
      h: def.gunH,
    };
    const handRect: Rect = { x: hand.x, y: hand.y, w: hand.w, h: hand.h };
    if (!rectsTouchOrOverlap(gunRect, handRect)) {
      errors.push(
        `${id}: gun grip does not touch hand rect (gun ${JSON.stringify(gunRect)}, hand ${JSON.stringify(handRect)})`,
      );
    }
  }
  return errors;
}

export function gunRectSpriteSpace(frameIndex: number): Rect {
  const def = weaponById('deagle');
  const gun = gunCenterSpritePx(frameIndex);
  return {
    x: gun.x - def.gunW / 2,
    y: gun.y - def.gunH / 2,
    w: def.gunW,
    h: def.gunH,
  };
}

export function handRectSpriteSpace(frameIndex: number): Rect {
  return frameHandGripSpriteRect(frameIndex);
}