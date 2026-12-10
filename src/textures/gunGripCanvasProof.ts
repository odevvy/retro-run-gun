// @ts-nocheck
import type { PlayScene } from '../scenes/PlayScene';
import { weaponById, WEAPON_ORDER, type WeaponId } from '../weapons';
import {
  frameHandGripSpriteRect,
  PLAYER_FRAMES,
  PLAYER_H,
  PLAYER_W,
  playerGunAnchor,
  type PlayerPoseId,
} from './playerSprites';

const MUZZLE_ABOVE_HEAD_PX = 3;

type Rect = { x: number; y: number; w: number; h: number };

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function playerTopLeft(scene: PlayScene): { x: number; y: number } {
  const p = scene.player;
  return { x: p.x - PLAYER_W / 2, y: p.y - PLAYER_H / 2 };
}

function headTopSpriteY(poseId: PlayerPoseId): number {
  return poseId === 'idle1' ? 1 : 0;
}

function handWorldRect(scene: PlayScene, frameIndex: number): Rect {
  const hand = frameHandGripSpriteRect(frameIndex);
  const tl = playerTopLeft(scene);
  const p = scene.player;
  if (!p.flipX) {
    return { x: tl.x + hand.x, y: tl.y + hand.y, w: hand.w, h: hand.h };
  }
  return {
    x: tl.x + (PLAYER_W - hand.x - hand.w),
    y: tl.y + hand.y,
    w: hand.w,
    h: hand.h,
  };
}

function anchorGripWorld(scene: PlayScene, frameIndex: number): { x: number; y: number } {
  const anchor = playerGunAnchor(frameIndex);
  const tl = playerTopLeft(scene);
  const p = scene.player;
  const x =
    p.flipX ? tl.x + (PLAYER_W - anchor.gunX) : tl.x + anchor.gunX;
  return { x, y: tl.y + anchor.gunY };
}

/** Stock/grip pixel on horizontal gun art (canvas space, pre-rotation). */
export function weaponGripOriginNorm(def: ReturnType<typeof weaponById>): { ox: number; oy: number } {
  const w = Math.max(1, def.gunW);
  const h = Math.max(1, def.gunH);
  return { ox: 3 / w, oy: 1 };
}

function validateOnePose(
  scene: PlayScene,
  weaponId: WeaponId,
  frameIndex: number,
): string[] {
  const spec = PLAYER_FRAMES[frameIndex];
  if (!spec) {
    return [];
  }
  scene.proofGunPoseFrame(weaponId, frameIndex);
  const gunBounds = scene.gun.getBounds();
  const hand = handWorldRect(scene, frameIndex);
  const grip = anchorGripWorld(scene, frameIndex);
  const tl = playerTopLeft(scene);
  const headTopY = tl.y + headTopSpriteY(spec.id);
  const errors: string[] = [];
  const label = `${weaponId}/${spec.id}`;

  const handOverlapsGun = rectsOverlap(gunBounds, hand);
  const def = weaponById(weaponId);

  if (spec.id === 'aimUp') {
    const halfW = def.gunH / 2;
    const barrelPx = def.gunW;
    const verticalGun: Rect = {
      x: grip.x - halfW,
      y: grip.y - barrelPx,
      w: def.gunH,
      h: barrelPx,
    };
    const gripOnHand =
      grip.x >= hand.x &&
      grip.x <= hand.x + hand.w &&
      grip.y >= hand.y &&
      grip.y <= hand.y + hand.h;
    const gripInGunBounds =
      grip.x >= verticalGun.x &&
      grip.x <= verticalGun.x + verticalGun.w &&
      grip.y >= verticalGun.y &&
      grip.y <= verticalGun.y + verticalGun.h;
    const muzzleTopY = verticalGun.y;
    const renderedTop = gunBounds.top;

    if (!gripOnHand || !gripInGunBounds) {
      errors.push(
        `${label}: canvas grip — gripOnHand=${gripOnHand} gripInGun=${gripInGunBounds} ` +
          `grip(${grip.x.toFixed(1)},${grip.y.toFixed(1)}) hand(${hand.x},${hand.y} ${hand.w}x${hand.h}) ` +
          `verticalGun(top=${muzzleTopY.toFixed(1)} renderedTop=${renderedTop.toFixed(1)})`,
      );
    }
    if (muzzleTopY >= headTopY - MUZZLE_ABOVE_HEAD_PX) {
      errors.push(
        `${label}: muzzle not above head — muzzleTop=${muzzleTopY.toFixed(1)} headTop=${headTopY} (need < ${headTopY - MUZZLE_ABOVE_HEAD_PX})`,
      );
    }
    const shoulderMaxY = tl.y + 11;
    if (hand.y > shoulderMaxY) {
      errors.push(
        `${label}: raised hand too low — handY=${hand.y} max=${shoulderMaxY}`,
      );
    }
    if (scene.gun.depth <= scene.player.depth) {
      errors.push(`${label}: gun depth ${scene.gun.depth} must be > player ${scene.player.depth}`);
    }
  } else {
    const stockGripX = gunBounds.left + Math.min(3, gunBounds.width * 0.25);
    const stockGripY = gunBounds.centerY;
    const gripOnHand =
      stockGripX >= hand.x &&
      stockGripX <= hand.x + hand.w &&
      stockGripY >= hand.y &&
      stockGripY <= hand.y + hand.h;
    const chestMinY = tl.y + 8;
    const chestMaxY = tl.y + 16;
    const handMidY = hand.y + hand.h / 2;
    if (!gripOnHand) {
      errors.push(
        `${label}: horizontal grip — stockGripOnHand=${gripOnHand} handOverlapsGun=${handOverlapsGun} ` +
          `stock(${stockGripX.toFixed(1)},${stockGripY.toFixed(1)}) hand(${hand.x},${hand.y} ${hand.w}x${hand.h}) ` +
          `gunBounds(${gunBounds.left.toFixed(1)},${gunBounds.top.toFixed(1)} ${gunBounds.width}x${gunBounds.height})`,
      );
    }
    if (handMidY < chestMinY || handMidY > chestMaxY) {
      errors.push(
        `${label}: hand not at chest height — handMidY=${handMidY.toFixed(1)} chest band ${chestMinY}-${chestMaxY}`,
      );
    }
    void def;
  }

  return errors;
}

/** Proof: gun/hand alignment using rendered canvas bounds (game pixels). */
export function validateGunGripOnCanvas(scene: PlayScene): string[] {
  const errors: string[] = [];
  scene.proofTeleport(192, null);
  const cam = scene.cameras.main;
  cam.setScroll(0, 0);
  cam.stopFollow();
  scene.player.setFlipX(false);

  const weapons = WEAPON_ORDER.filter((id) => scene.carry.has(id)) as WeaponId[];
  for (const weaponId of weapons) {
    for (let frameIndex = 0; frameIndex < PLAYER_FRAMES.length; frameIndex += 1) {
      errors.push(...validateOnePose(scene, weaponId, frameIndex));
    }
  }
  return errors;
}