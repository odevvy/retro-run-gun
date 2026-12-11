// @ts-nocheck
import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, CAMERA_LERP_X } from '../../constants';
import { MAX_HEALTH } from '../../tuning';
import { levelDef } from '../../levels/catalog';
import {
  countTreeSprites,
  validateLevelTreeCount,
  validatePlacedTrees,
} from '../../levels/placeTrees';
import { ammoFromEffective } from '../../weapons';
import { soldierInAir, resetSoldierNavMetrics } from '../../enemies/soldierNav';
import { ensureFlyerTexture } from '../../enemies/flyer';
import {
  canvasCropZoomDataUrlAsync,
  spriteGameCrop,
  unionGameCrop,
} from '../../proofCanvasZoom';
import { textureZoomDataUrl } from '../../proofTextureZoom';
import { buildEnemyContactSheets8x } from '../../textures/enemyProofSheet';
import {
  buildGunPoseContactSheet8xAsync,
  validateGunGripOnCanvas,
} from '../../textures/gunPoseProofSheet';
import { buildPlayerContactSheet8x } from '../../textures/playerProofSheet';
import {
  PLAYER_FRAMES,
  validateIdleFrameArt,
  validateIdleBlinkEyeArt,
  idleBreathProofPng8x,
  validatePlayerFeetSealOnAllFrames,
  validateTwoEyesOnAllPlayerFrames,
  validateRunHeadFacingAndTorso,
  runFacingProofPng8x,
  headV8ProofPng16x,
  headV9ProofPng16x,
  validatePlayerHairFringe,
  validateStandShootHeadStable,
  standShootProofPng8x,
  playerV15ShirtScrubPixelDiff,
  validateShirtScrubbedOutsideTorso,
  type PlayerPoseId,
} from '../../textures/playerSprites';
import { buildIdleFramesStrip8x } from '../../textures/idlePlayerProof';
import { chestBesideHeroLive8x, chestTextureInkSummary } from '../../textures/chestLiveProof';
import { validateAllWeaponChestArt } from '../../textures/weaponChestTextures';
import {
  assertIdleBlinkEyeColors,
  idleBlinkCompareStripLive8x,
  idleBlinkCycleLive8x,
  idleBlinkEyeColorsLive,
} from '../../textures/idleBlinkLiveProof';
import {
  AIRBORNE_PLAYER_POSES,
  GROUNDED_BOOT_POSES,
} from './playerGroundCanvas';
import { attachProofHook } from '../../proofHook';
import { INVULN_MS } from '../../constants';
import type { PlayScene } from '../PlayScene';
import { prepHudAk47ProofLoadout, HUD_LEFT_ROW_STEP } from './hud';
import {
  heartMaskMirrorOk,
  heartMaskPng16xDataUrl,
  hudHeartMaskRows,
} from './hudHeart';
import { playAmmoLabel } from './playWeaponStats';
import { validateHudLayout } from './hudLayoutProof';
import { measureHudCanvasAlignment, validateHudCanvasPixels } from './hudCanvasMetrics';
import { silkscreenFirstOpaqueLeftInset } from '../../gameTextInk';
import {
  bossIntroFullCrop,
  bossIntroSnapshot,
  validateBossIntroEnd,
  validateBossIntroStart,
  BOSS_INTRO_PROOF_WAIT_MS,
} from '../../boss/bossIntroProof';
import {
  grantAk47ForMenuProof,
  validateUpgradeMenuLayout,
  validateUpgradeMenuOwnedWeapons,
} from './upgradeMenuProof';
import {
  measureUpgradeHeaderCanvasRows,
  measureUpgradeSelectedRowCanvasRows,
  upgradeMenuHeaderCrop6x,
  upgradeMenuSelectedRowCrop6x,
  validateUpgradeHeaderCanvasMetrics,
  validateUpgradeRowCanvasMetrics,
} from './upgradeMenuV15CanvasProof';
import { drawPlayUpgradeMenu, upgradeMenuRows } from './upgradeMenu';
import {
  formatUpgradeMenuV16Measure,
  measureUpgradeMenuCanvas1x,
  validateUpgradeMenuV16Measure,
} from './upgradeMenuV16CanvasMeasure';
import type { UpgradeKind } from '../../upgrades';
import type { WeaponId } from '../../weapons';

function snapshotViewport(scene: PlayScene): Promise<HTMLImageElement | null> {
  const renderer = scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    renderer.snapshotArea(0, 0, GAME_WIDTH, GAME_HEIGHT, (shot) => {
      resolve(shot instanceof HTMLImageElement ? shot : null);
    }, 'image/png', 1);
  });
}

async function levelFullWidthStripPng2x(scene: PlayScene): Promise<string | null> {
  const cam = scene.cameras.main;
  cam.stopFollow();
  const maxScroll = Math.max(0, scene.level.width - GAME_WIDTH);
  const scale = 2;
  const snaps: HTMLImageElement[] = [];
  for (let scrollX = 0; scrollX <= maxScroll; scrollX += GAME_WIDTH) {
    cam.setScroll(scrollX, 0);
    await new Promise<void>((r) => {
      scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => r());
    });
    const shot = await snapshotViewport(scene);
    if (!shot) {
      cam.startFollow(scene.player, true, CAMERA_LERP_X, 0);
      return null;
    }
    snaps.push(shot);
  }
  cam.startFollow(scene.player, true, CAMERA_LERP_X, 0);
  const out = document.createElement('canvas');
  out.width = snaps.length * GAME_WIDTH * scale;
  out.height = GAME_HEIGHT * scale;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < snaps.length; i += 1) {
    const shot = snaps[i];
    if (!shot) {
      continue;
    }
    ctx.drawImage(
      shot,
      0,
      0,
      shot.width,
      shot.height,
      i * GAME_WIDTH * scale,
      0,
      GAME_WIDTH * scale,
      GAME_HEIGHT * scale,
    );
  }
  return out.toDataURL('image/png');
}

async function levelMidViewportPng2x(scene: PlayScene): Promise<string | null> {
  const cam = scene.cameras.main;
  cam.stopFollow();
  const scrollX = Phaser.Math.Clamp(
    Math.floor(scene.level.width * 0.35 - GAME_WIDTH / 2),
    0,
    Math.max(0, scene.level.width - GAME_WIDTH),
  );
  cam.setScroll(scrollX, 0);
  await new Promise<void>((r) => {
    scene.game.events.once(Phaser.Core.Events.POST_RENDER, () => r());
  });
  const shot = await snapshotViewport(scene);
  if (!shot) {
    return null;
  }
  const scale = 2;
  const out = document.createElement('canvas');
  out.width = GAME_WIDTH * scale;
  out.height = GAME_HEIGHT * scale;
  const ctx = out.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(shot, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

export type PlayProofCallbacks = {
  prepEnemyMarkerFromProof: (markerX: number) => void;
  prepFlatChaseProbeFromProof: (x: number) => void;
  reportStuckWatch: () => import('../../proofHook').FrozenEnemyReport[];
  proofWallShot: () => void;
  proofAimUpShot: () => void;
  activeChaseSoldiers: () => Phaser.Physics.Arcade.Sprite[];
};

export function attachPlayProofControls(
  scene: PlayScene,
  proof: PlayProofCallbacks,
): void {
  attachProofHook({
teleportTo: (x) => {
        scene.proofTeleport(x, null);
      },
      toExit: () => {
        scene.proofTeleport(scene.level.exit.x, scene.level.exit.y);
        scene.finishLevel();
      },
      bossReady: () =>
        scene.boss.barVisible && Math.abs(scene.cameras.main.scrollX - scene.arena.x) < 2,
      bossTelegraph: () => scene.boss.barVisible && scene.boss.sprite.isTinted,
      addMoney: (amount) => {
        scene.money += amount;
        scene.refreshHud();
        if (scene.menuOpen) {
          scene.drawUpgradeMenu();
        }
      },
      toggleMenu: () => {
        scene.toggleUpgradeMenu();
      },
      dropCoins: () => {
        scene.dropCoinBurst(scene.player.x + 28, scene.player.y - 12, 3);
      },
      wallShot: () => {
        proof.proofWallShot();
      },
      aimUpShot: () => {
        proof.proofAimUpShot();
      },
      soldierInAir: () => soldierInAir(proof.activeChaseSoldiers()),
      resetSoldierStuckTrack: () => {
        scene.soldierNavMetrics = resetSoldierNavMetrics();
      },
      maxSoldierStuckMs: () => scene.soldierNavMetrics.maxStuckMs,
      bossHp: () => scene.boss.health,
      bossMaxHp: () => scene.boss.maxHp,
      proofPrepareBossArena: () => scene.proofPrepareBossArena(),
      proofBossV1SkipIntroToFight: () => scene.proofBossV1SkipIntroToFight(),
      proofBossV1LevelSpawnCount: () => scene.proofBossV1LevelSpawnCount(),
      proofBossV1ActiveChaseSoldiers: () => scene.proofBossV1ActiveChaseSoldiers(),
      proofBossSpriteY: () => scene.proofBossSpriteY(),
      proofGunshipAltitudeReport: () => scene.proofGunshipAltitudeReport(),
      proofBossV1SetOverlay: (text: string) => scene.proofBossV1SetOverlay(text),
      proofBossV1PrepBannerShot: () => scene.proofBossV1PrepBannerShot(),
      proofBossV2PrepBannerShot: () => scene.proofBossV2PrepBannerShot(),
      proofDialogV2Show: (kind: 'gameOver' | 'advance' | 'win') => scene.proofDialogV2Show(kind),
      measureBossBannerV2Png: (dataUrl: string) =>
        import('../../boss/bossBannerV2Measure').then((m) => m.measureBossBannerV2Png(dataUrl)),
      measureBossBarV1Png: (dataUrl: string) =>
        import('../../boss/bossBarV1Measure').then((m) => m.measureBossBarV1Png(dataUrl)),
      bossV1CanvasPng1x: (): Promise<string | null> =>
        canvasCropZoomDataUrlAsync(scene, { x: 0, y: 0, w: GAME_WIDTH, h: GAME_HEIGHT }, 1),
      bossIntroSnapshot: () => bossIntroSnapshot(scene),
      validateBossIntroStart: (snap) => validateBossIntroStart(snap),
      validateBossIntroEnd: () => {
        const home = scene.proofBossHome();
        return validateBossIntroEnd(scene, scene.boss, home.x, home.y);
      },
      proofBossIntroHoldBanner: (on: boolean) => scene.proofBossIntroHoldBanner(on),
      bossIntroCanvasPng1x: (): Promise<string | null> => {
        return canvasCropZoomDataUrlAsync(scene, bossIntroFullCrop(), 1);
      },
      bossIntroProofWaitMs: () => BOSS_INTRO_PROOF_WAIT_MS,
      alignUnderBoss: () => {
        scene.proofTeleport(scene.boss.sprite.x, null);
      },
      spawnHomingHeart: () => {
        scene.spawnHomingLoot('heart', scene.player.x + 40, scene.player.y - 10);
      },
      setHealth: (hearts) => {
        scene.health = Phaser.Math.Clamp(Math.floor(hearts), 0, MAX_HEALTH);
        scene.refreshHud();
      },
      playerHealth: () => scene.health,
      setCredits: (amount) => {
        scene.credits = Math.max(0, Math.floor(amount));
        scene.refreshHud();
      },
      creditsRemaining: () => scene.credits,
      forceLethalDamage: () => {
        if (scene.gameOver || scene.levelClear) {
          return;
        }
        scene.invulnLeft = 0;
        scene.health = 1;
        scene.hurtPlayer(scene.player.x + 48);
      },
      grantWeapon: (id) => {
        const stats = scene.weaponStats(id);
        scene.carry.set(id, ammoFromEffective(stats.magSize, stats.reserve));
        scene.syncOwnedWeapons();
        scene.refreshHud();
      },
      startBenchFrameSample: () => {
        scene.benchFrameDeltas = [];
        scene.benchSampling = true;
      },
      stopBenchFrameSample: () => {
        scene.benchSampling = false;
        const deltas = scene.benchFrameDeltas;
        scene.benchFrameDeltas = [];
        if (deltas.length === 0) {
          return { frames: 0, avgMs: 0, worstMs: 0, avgFps: 0, worstFps: 0 };
        }
        const sum = deltas.reduce((a, b) => a + b, 0);
        const avgMs = sum / deltas.length;
        const worstMs = Math.max(...deltas);
        return {
          frames: deltas.length,
          avgMs,
          worstMs,
          avgFps: 1000 / avgMs,
          worstFps: 1000 / worstMs,
        };
      },
      equipWeapon: (id) => {
        if (scene.carry.has(id)) {
          scene.equip(id);
        }
      },
      teleportToPreBossHealthPack: () => {
        const pack = [...scene.level.healthPacks].sort((a, b) => a.x - b.x).at(-1);
        if (pack) {
          scene.proofTeleport(pack.x, null);
        }
      },
      forceCollectHealthPack: () => {
        const sprite = [...scene.healthPackSprites]
          .filter((s) => s.active)
          .sort((a, b) => b.x - a.x)[0];
        if (sprite) {
          scene.collectHealthPack(sprite);
        }
      },
      refillHearts: () => {
        scene.health = MAX_HEALTH;
        scene.gameOver = false;
        scene.levelClear = false;
        scene.endCard = 'none';
        scene.invulnLeft = INVULN_MS;
        scene.physics.resume();
        scene.time.timeScale = 1;
        scene.dismissEndPanel();
        scene.refreshHud();
      },
      standBesideAkChest: () => {
        const pickup = scene.pickups.find(
          (p) => p.active && p.getData('kind') === 'ak47',
        );
        if (!pickup) {
          return;
        }
        scene.proofTeleport(Math.round(pickup.x) - 32, null);
        const cam = scene.cameras.main;
        cam.stopFollow();
        cam.setZoom(1);
        const scrollX = Phaser.Math.Clamp(
          Math.round(pickup.x - GAME_WIDTH / 2),
          0,
          Math.max(0, scene.level.width - GAME_WIDTH),
        );
        cam.setScroll(scrollX, 0);
      },
      resumeCameraFollow: () => {
        scene.cameras.main.startFollow(scene.player, true, CAMERA_LERP_X, 0);
      },
      validateWeaponChestSymmetry: () => validateAllWeaponChestArt(),
      chestV13BesideHeroLive8x: () => chestBesideHeroLive8x(scene),
      chestV13Ink: () => ({
        ak: chestTextureInkSummary('pick-ak', scene),
        mini: chestTextureInkSummary('pick-mini', scene),
      }),
      chestZoomPng8x: (): string | null => {
        const pickup = scene.pickups.find(
          (p) => p.active && p.getData('kind') === 'ak47',
        );
        if (!pickup || !scene.textures.exists('pick-ak')) {
          return null;
        }
        const cam = scene.cameras.main;
        const src = scene.game.canvas;
        const off = document.createElement('canvas');
        off.width = 96;
        off.height = 64;
        const ctx = off.getContext('2d');
        if (!ctx) {
          return null;
        }
        ctx.imageSmoothingEnabled = false;
        if (src instanceof HTMLCanvasElement) {
          const scaleX = src.width / GAME_WIDTH;
          const scaleY = src.height / GAME_HEIGHT;
          const sx = Math.floor((pickup.x - 6 - cam.scrollX) * scaleX);
          const sy = Math.floor((pickup.y - 8 - cam.scrollY) * scaleY);
          const sw = Math.max(1, Math.round(12 * scaleX));
          const sh = Math.max(1, Math.round(8 * scaleY));
          ctx.drawImage(src, sx, sy, sw, sh, 0, 0, off.width, off.height);
          let brightness = 0;
          const px = ctx.getImageData(0, 0, off.width, off.height).data;
          for (let i = 0; i < px.length; i += 4) {
            brightness += px[i] + px[i + 1] + px[i + 2];
          }
          if (brightness > 200) {
            return off.toDataURL('image/png');
          }
        }
        const frame = scene.textures.getFrame('pick-ak');
        const image = frame.source.image as CanvasImageSource;
        ctx.clearRect(0, 0, off.width, off.height);
        ctx.drawImage(
          image,
          frame.cutX,
          frame.cutY,
          frame.width,
          frame.height,
          0,
          0,
          off.width,
          off.height,
        );
        return off.toDataURL('image/png');
      },
      prepHudReadabilityShot: () => {
        scene.proofTeleport(240, null);
        scene.money = 1250;
        scene.score = 9876;
        prepHudAk47ProofLoadout(scene);
        scene.refreshHud();
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      prepHudL2AlignShot: () => {
        scene.proofTeleport(240, null);
        scene.money = 1250;
        scene.score = 9876;
        scene.credits = 3;
        prepHudAk47ProofLoadout(scene);
        scene.refreshHud();
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      prepHudMoneyRowShot: (money: number) => {
        scene.proofTeleport(240, null);
        scene.money = money;
        scene.score = 9876;
        if (scene.levelIndex >= 2) {
          scene.credits = 3;
        }
        prepHudAk47ProofLoadout(scene);
        scene.refreshHud();
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      hudTopRightMoneyPng8x: (): Promise<string | null> => {
        const crop = { x: 232, y: 0, w: 152, h: 28 };
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      hudLeftRowStep: () => HUD_LEFT_ROW_STEP,
      hudWeaponLine: () => playAmmoLabel(scene.weaponId, scene.carry, scene.upgrades),
      hudLayoutMetrics: () => scene.hudLayoutMetrics,
      validateHudLayout: () => validateHudLayout(scene.hudLayoutMetrics),
      validateHudCanvasPixels: () => validateHudCanvasPixels(scene),
      measureHudCanvasAlignment: () => measureHudCanvasAlignment(scene),
      silkscreenInset: (text: string) => silkscreenFirstOpaqueLeftInset(scene, text),
      validateUpgradeMenuLayout: () => validateUpgradeMenuLayout(scene),
      validateUpgradeMenuOwnedWeapons: () => validateUpgradeMenuOwnedWeapons(scene),
      validateShirtScrubbedOutsideTorso: () => validateShirtScrubbedOutsideTorso(),
      playerV15ShirtScrubPixelDiff: () => playerV15ShirtScrubPixelDiff(),
      prepHudV15HeroIdleShot: () => {
        if (scene.menuOpen) {
          scene.menuOpen = false;
          scene.menuGfx.setVisible(false);
          scene.menuLabels.setVisible(false);
          scene.menuLabels.removeAll(true);
          scene.menuGfx.clear();
        }
        scene.proofClearGunPoseLock();
        scene.syncOwnedWeapons();
        const deagle = scene.weaponStats('deagle');
        scene.carry.set('deagle', ammoFromEffective(deagle.magSize, deagle.reserve));
        scene.proofGunPoseFrame('deagle', 0);
        scene.proofTeleport(400, null);
        scene.player.setVelocity(0, 0);
        scene.player.anims.stop();
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(scene.player.x - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      prepHudV15HeroShootShot: () => {
        if (scene.menuOpen) {
          scene.menuOpen = false;
          scene.menuGfx.setVisible(false);
          scene.menuLabels.setVisible(false);
          scene.menuLabels.removeAll(true);
          scene.menuGfx.clear();
        }
        scene.proofClearGunPoseLock();
        scene.syncOwnedWeapons();
        const deagle = scene.weaponStats('deagle');
        scene.carry.set('deagle', ammoFromEffective(deagle.magSize, deagle.reserve));
        const shootFrame = PLAYER_FRAMES.findIndex((f) => f.id === 'shoot');
        scene.proofGunPoseFrame('deagle', shootFrame >= 0 ? shootFrame : 0);
        scene.proofTeleport(400, null);
        scene.player.setVelocity(0, 0);
        scene.player.anims.stop();
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(scene.player.x - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      hudV15FullCanvasPng1x: (): Promise<string | null> =>
        canvasCropZoomDataUrlAsync(scene, { x: 0, y: 0, w: GAME_WIDTH, h: GAME_HEIGHT }, 1),
      hudV15HeroIdleCrop6x: (): Promise<string | null> => {
        const crop = unionGameCrop(scene, [scene.player, scene.gun]);
        if (!crop) {
          return Promise.resolve(null);
        }
        const pad = 6;
        return canvasCropZoomDataUrlAsync(
          scene,
          {
            x: Math.max(0, crop.x - pad),
            y: Math.max(0, crop.y - pad),
            w: crop.w + pad * 2,
            h: crop.h + pad * 2,
          },
          6,
        );
      },
      hudV15HeroShootCrop6x: (): Promise<string | null> => {
        const crop = unionGameCrop(scene, [scene.player, scene.gun]);
        if (!crop) {
          return Promise.resolve(null);
        }
        const pad = 6;
        return canvasCropZoomDataUrlAsync(
          scene,
          {
            x: Math.max(0, crop.x - pad),
            y: Math.max(0, crop.y - pad),
            w: crop.w + pad * 2,
            h: crop.h + pad * 2,
          },
          6,
        );
      },
      measureUpgradeHeaderCanvasRows: () => {
        const layout = scene.lastUpgradeMenuV15Layout;
        const lineY = layout?.deagleHeaderLineY;
        if (lineY == null) {
          return Promise.resolve(null);
        }
        return measureUpgradeHeaderCanvasRows(scene, lineY);
      },
      measureUpgradeSelectedRowCanvasRows: () => {
        const layout = scene.lastUpgradeMenuV15Layout;
        const lineY = layout?.selectedRowLineY;
        if (lineY == null) {
          return Promise.resolve(null);
        }
        return measureUpgradeSelectedRowCanvasRows(scene, lineY);
      },
      validateUpgradeHeaderCanvasMetrics: (m) => validateUpgradeHeaderCanvasMetrics(m),
      validateUpgradeRowCanvasMetrics: (m) => validateUpgradeRowCanvasMetrics(m),
      upgradeMenuHeaderCrop6x: () => {
        const lineY = scene.lastUpgradeMenuV15Layout?.deagleHeaderLineY;
        if (lineY == null) {
          return Promise.resolve(null);
        }
        return upgradeMenuHeaderCrop6x(scene, lineY);
      },
      upgradeMenuSelectedRowCrop6x: () => {
        const lineY = scene.lastUpgradeMenuV15Layout?.selectedRowLineY;
        if (lineY == null) {
          return Promise.resolve(null);
        }
        return upgradeMenuSelectedRowCrop6x(scene, lineY);
      },
      upgradeMenuV15LayoutDebug: () => scene.lastUpgradeMenuV15Layout,
      upgradeMenuV15HeaderMeasureDebug: () => {
        const lineY = scene.lastUpgradeMenuV15Layout?.deagleHeaderLineY;
        return { lineY };
      },
      prepUpgradeMenuOwnedAk47: () => {
        grantAk47ForMenuProof(scene);
        scene.money = 24;
        scene.menuOpen = true;
        scene.menuGfx.setVisible(true);
        scene.menuLabels.setVisible(true);
        drawPlayUpgradeMenu(scene);
      },
      hudTopZoomPng4x: (): Promise<string | null> => {
        const rows = scene.levelIndex >= 2 ? 3 : 2;
        const h = 4 + rows * HUD_LEFT_ROW_STEP + 4;
        const crop = { x: 0, y: 0, w: GAME_WIDTH, h: Math.min(h, 40) };
        return canvasCropZoomDataUrlAsync(scene, crop, 4);
      },
      hudLeftZoomPng4x: (): Promise<string | null> => {
        const rows = scene.levelIndex >= 2 ? 3 : 2;
        const h = 4 + rows * HUD_LEFT_ROW_STEP + 4;
        const crop = { x: 0, y: 0, w: 132, h: Math.min(h, 40) };
        return canvasCropZoomDataUrlAsync(scene, crop, 4);
      },
      hudFramePng1x: (): Promise<string | null> => {
        const crop = { x: 0, y: 0, w: GAME_WIDTH, h: GAME_HEIGHT };
        return canvasCropZoomDataUrlAsync(scene, crop, 1);
      },
      hudMoneyZoomPng8x: (): Promise<string | null> => {
        const crop = { x: 268, y: 10, w: 112, h: 14 };
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      hudScoreZoomPng8x: (): Promise<string | null> => {
        const crop = { x: 238, y: 0, w: 142, h: 14 };
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      prepWeaponArtShot: () => {
        scene.proofTeleport(640, null);
        const cam = scene.cameras.main;
        const scrollX = Phaser.Math.Clamp(
          scene.player.x - GAME_WIDTH / 2,
          0,
          Math.max(0, scene.level.width - GAME_WIDTH),
        );
        cam.setScroll(scrollX, 0);
        cam.stopFollow();
      },
      prepPlayerSilhouetteShot: () => {
        scene.proofTeleport(400, null);
        const cam = scene.cameras.main;
        const scrollX = Phaser.Math.Clamp(
          scene.player.x - GAME_WIDTH / 2,
          0,
          Math.max(0, scene.level.width - GAME_WIDTH),
        );
        cam.setScroll(scrollX, 0);
        cam.stopFollow();
      },
      playerViewportX: () =>
        Math.floor(scene.player.x) - Math.floor(scene.cameras.main.scrollX),
      prepFlatRunShot: (worldX = 720) => {
        scene.proofTeleport(worldX, null);
        const cam = scene.cameras.main;
        cam.startFollow(scene.player, true, CAMERA_LERP_X, 0);
        cam.scrollX = Math.floor(cam.scrollX);
        cam.scrollY = Math.floor(cam.scrollY);
      },
      playerWeaponZoomPng8x: (): Promise<string | null> => {
        const crop = unionGameCrop(scene, [scene.player, scene.gun]);
        if (!crop) {
          return Promise.resolve(null);
        }
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      gunZoomPng8x: (): Promise<string | null> => {
        const crop = spriteGameCrop(scene, scene.gun);
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      playerZoomPng8x: (): Promise<string | null> => {
        const crop = spriteGameCrop(scene, scene.player);
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      playerContactSheetPng8x: (): string | null => buildPlayerContactSheet8x(scene),
      validatePlayerTwoEyes: () => validateTwoEyesOnAllPlayerFrames(),
      validateRunHeadFacingAndTorso: () => validateRunHeadFacingAndTorso(),
      runFacingProofPng8x: (facingLeft: boolean) => runFacingProofPng8x(facingLeft),
      headV8ProofPng16x: () => headV8ProofPng16x(),
      headV9ProofPng16x: () => headV9ProofPng16x(),
      validatePlayerHairFringe: () => validatePlayerHairFringe(),
      validateStandShootHeadStable: () => validateStandShootHeadStable(),
      standShootProofPng8x: () => standShootProofPng8x(),
      validatePlayerFeetSeal: () => validatePlayerFeetSealOnAllFrames(),
      playerGroundGapPx: () => scene.proofPlayerGroundGapPx(),
      proofBootGrassCanvasGap: () => scene.proofBootGrassCanvasGap(),
      proofProbeSubpixelFootFloat: () => scene.proofProbeSubpixelFootFloat(),
      proofSnapPlayerFeetForCanvas: () => scene.proofSnapPlayerFeetForCanvas(),
      prepMovementRegression: () => scene.proofPrepMovementRegression(),
      prepMovementVideo: (atX?: number) => scene.proofPrepMovementVideo(atX),
      stopMovement: () => scene.proofStopMovement(),
      movementDeltaX: () => scene.proofMovementDeltaX(),
      feetPenetrationPx: () => scene.proofFeetPenetrationPx(),
      playerFeetWorldY: () => scene.proofPlayerFeetY(),
      groundSurfaceWorldY: () => scene.proofWalkableSurfaceY(),
      playerOnGround: () => {
        const body = scene.player.body;
        return (
          body instanceof Phaser.Physics.Arcade.Body &&
          (body.blocked.down || body.touching.down)
        );
      },
      playerWorldX: () => scene.player.x,
      bootGrassCanvasGroundedPoses: () => [...GROUNDED_BOOT_POSES],
      bootGrassCanvasAirbornePoses: () => [...AIRBORNE_PLAYER_POSES],
      validateIdleFrameArt: () => validateIdleFrameArt(),
      validateIdleBlinkEyeArt: () => validateIdleBlinkEyeArt(),
      idleFramesStripPng8x: (): string | null => buildIdleFramesStrip8x(scene),
      idleBreathProofPng8x: (): string | null => idleBreathProofPng8x(),
      idleBlinkV12CompareStripLive8x: () => idleBlinkCompareStripLive8x(scene),
      idleBlinkV12CycleLive8x: (ms: number) => idleBlinkCycleLive8x(scene, ms),
      idleBlinkV12EyeColorsLive: () => idleBlinkEyeColorsLive(scene),
      assertIdleBlinkEyeColors: (report: Awaited<ReturnType<typeof idleBlinkEyeColorsLive>>) =>
        assertIdleBlinkEyeColors(report),
      validateHudHeartMirror: () => {
        return heartMaskMirrorOk(hudHeartMaskRows()) ? [] : ['HUD heart mask is not horizontally symmetric'];
      },
      hudHeartPng16x: (): string => heartMaskPng16xDataUrl(true),
      prepPlayerIdleShot: () => {
        scene.proofTeleport(400, null);
        scene.player.setVelocity(0, 0);
        scene.player.anims.play('player-idle', true);
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(scene.player.x - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      validateBootGrassCanvas: () => {
        const errors = [];
        for (const poseId of GROUNDED_BOOT_POSES) {
          const frameIndex = PLAYER_FRAMES.findIndex((f) => f.id === poseId);
          if (frameIndex < 0) {
            errors.push(`${poseId}: missing frame`);
            continue;
          }
          scene.proofTeleport(400, null);
          scene.proofPlayerPoseFrame(frameIndex);
          scene.proofSnapPlayerFeetForCanvas();
          const gap = scene.proofBootGrassCanvasGap().gapPx;
          if (gap !== 0) {
            errors.push(`${poseId}: canvas boot–grass gap ${gap}px (expected 0)`);
          }
        }
        return errors;
      },
      prepPlayerBootsShot: (poseId: PlayerPoseId) => {
        const frameIndex = PLAYER_FRAMES.findIndex((f) => f.id === poseId);
        if (frameIndex < 0) {
          return;
        }
        scene.proofTeleport(400, null);
        scene.proofPlayerPoseFrame(frameIndex);
        scene.proofSnapPlayerFeetForCanvas();
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(scene.player.x - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      playerBootsZoomPng8x: (): Promise<string | null> => {
        const cam = scene.cameras.main;
        const p = spriteGameCrop(scene, scene.player);
        const grassTop = Math.floor(scene.proofGroundSurfaceY() - cam.scrollY);
        const feetBottom = p.y + p.h;
        const top = Math.max(0, Math.min(grassTop - 4, feetBottom - 20));
        const crop = {
          x: Math.max(0, p.x - 10),
          y: top,
          w: Math.min(GAME_WIDTH - Math.max(0, p.x - 10), p.w + 20),
          h: Math.min(GAME_HEIGHT - top, feetBottom - top + 6),
        };
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      playerFaceZoomPng8x: (): Promise<string | null> => {
        const crop = spriteGameCrop(scene, scene.player);
        const face = {
          x: crop.x,
          y: crop.y,
          w: Math.min(crop.w, 16),
          h: Math.min(14, crop.h),
        };
        return canvasCropZoomDataUrlAsync(scene, face, 8);
      },
      enemyContactSheetsPng8x: () => buildEnemyContactSheets8x(scene),
      validateTreePlacement: () =>
        validatePlacedTrees(scene.level, scene.placedTrees),
      levelIndex: () => scene.levelIndex as 1 | 2,
      countTreeSprites: () => countTreeSprites(scene),
      placedTreeCount: () => scene.placedTrees.length,
      validateLevelTreeCount: () =>
        validateLevelTreeCount(
          scene.levelIndex as 1 | 2,
          scene.placedTrees.length,
          countTreeSprites(scene),
        ),
      levelFullWidthStripPng2x: async () => levelFullWidthStripPng2x(scene),
      levelMidViewportPng2x: async () => levelMidViewportPng2x(scene),
      soldierTextureZoomPng8x: (): Promise<string | null> => {
        let soldier: Phaser.Physics.Arcade.Sprite | null = null;
        for (const child of scene.enemies.getChildren()) {
          if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
            continue;
          }
          if (child.getData('dying') === true) {
            continue;
          }
          soldier = child;
          break;
        }
        if (!soldier) {
          return Promise.resolve(null);
        }
        const crop = spriteGameCrop(scene, soldier);
        return canvasCropZoomDataUrlAsync(scene, crop, 8);
      },
      flyerTextureZoomPng8x: (): string | null => {
        ensureFlyerTexture(scene);
        return textureZoomDataUrl(scene.textures, 'flyer', 8);
      },
      prepSoldierArtShot: () => {
        scene.proofTeleport(900, null);
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(900 - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      prepGuardArtShot: () => {
        scene.proofTeleport(1650, null);
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(1650 - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      aliveFlyerCount: () => scene.proofAliveFlyerCount(),
      prepFlyerArtShot: () => {
        scene.proofTeleport(1200, null);
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(1200 - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      spawnMarkers: () => {
        const soldiers = scene.level.spawns.map((s) => ({
          kind: 'soldier' as const,
          x: s.x,
          stand: s.stand,
        }));
        const flyers = levelDef(scene.levelIndex).flyers.map((f) => ({
          kind: 'flyer' as const,
          x: f.x,
          stand: false,
        }));
        return [...soldiers, ...flyers];
      },
      prepEnemyMarker: (markerX) => {
        proof.prepEnemyMarkerFromProof(markerX);
      },
      snapshotStuckWatch: (markerX) => {
        const soldiers = new Map<string, number>();
        let slot = 0;
        for (const child of scene.enemies.getChildren()) {
          if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
            continue;
          }
          if (child.getData('dying') === true) {
            continue;
          }
          child.setData('proofSlot', slot);
          soldiers.set(String(slot), child.x);
          slot += 1;
        }
        const flyers = new Map<string, number>();
        for (const flyer of scene.flyers) {
          const sprite = flyer.sprite;
          if (!sprite.active || sprite.getData('dying') !== true) {
            continue;
          }
          sprite.setData('proofSlot', slot);
          flyers.set(String(slot), sprite.x);
          slot += 1;
        }
        scene.stuckWatch = { markerX, soldiers, flyers };
      },
      reportStuckWatch: () => proof.reportStuckWatch(),
      resetSoldierJumpProbe: () => {
        scene.soldierNavMetrics = resetSoldierNavMetrics();
      },
      soldierJumpCount: () => scene.soldierNavMetrics.jumpCount,
      prepFlatChaseProbe: (x) => {
        proof.prepFlatChaseProbeFromProof(x);
      },
      prepRegressionStuckSpot: (x) => {
        scene.proofTeleport(Math.min(scene.level.width - 32, x + 200), null);
      },
      prepPlankDropProof: () => {
        scene.prepPlankDropProof();
      },
      playerFeetY: () => scene.proofPlayerFeetY(),
      bannerPaddingMetrics: () => scene.lastBannerPadding,
      endPanelLines: () => scene.proofEndPanelLines(),
      endPanelVisible: () => scene.proofEndPanelVisible(),
      bannerZoomPng4x: (): Promise<string | null> => {
        const crop = { x: 64, y: 68, w: 256, h: 64 };
        return canvasCropZoomDataUrlAsync(scene, crop, 4);
      },
      prepUpgradeMenuHeaderProof: () => {
        scene.proofClearGunPoseLock();
        scene.menuProofHideSelection = true;
        scene.carry.delete('ak47');
        scene.carry.delete('minigun');
        scene.syncOwnedWeapons();
        scene.money = 9999;
        scene.menuCursor = 0;
        scene.menuScrollY = 0;
        scene.physics.pause();
        scene.time.timeScale = 0;
        scene.menuOpen = true;
        scene.menuGfx.setVisible(true);
        scene.menuLabels.setVisible(true);
        drawPlayUpgradeMenu(scene);
        scene.menuProofHideSelection = false;
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      prepUpgradeMenuV16Selection: (weaponId: WeaponId, kind: UpgradeKind) => {
        scene.proofClearGunPoseLock();
        scene.menuProofHideSelection = false;
        if (scene.menuOpen) {
          scene.menuOpen = false;
          scene.menuGfx.setVisible(false);
          scene.menuLabels.setVisible(false);
          scene.menuLabels.removeAll(true);
          scene.menuGfx.clear();
        }
        for (const id of ['deagle', 'ak47', 'minigun'] as const) {
          const stats = scene.weaponStats(id);
          scene.carry.set(id, ammoFromEffective(stats.magSize, stats.reserve));
        }
        scene.syncOwnedWeapons();
        scene.money = 9999;
        const rows = upgradeMenuRows(scene);
        const idx = rows.findIndex((r) => r.weaponId === weaponId && r.kind === kind);
        scene.menuCursor = idx >= 0 ? idx : 0;
        scene.menuScrollY = 0;
        scene.physics.pause();
        scene.time.timeScale = 0;
        scene.menuOpen = true;
        scene.menuGfx.setVisible(true);
        scene.menuLabels.setVisible(true);
        drawPlayUpgradeMenu(scene);
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      measureUpgradeMenuV16Canvas1x: async (dataUrl: string) =>
        measureUpgradeMenuCanvas1x(dataUrl),
      formatUpgradeMenuV16Measure: (label: string, m: unknown) =>
        formatUpgradeMenuV16Measure(label, m),
      validateUpgradeMenuV16Measure: (m: unknown) => validateUpgradeMenuV16Measure(m),
      prepUpgradeMenuShot: (mode) => {
        scene.proofClearGunPoseLock();
        if (scene.menuOpen) {
          scene.toggleUpgradeMenu();
        }
        scene.carry.delete('ak47');
        scene.carry.delete('minigun');
        if (mode !== 'deagle_only') {
          const ak = scene.weaponStats('ak47');
          scene.carry.set('ak47', ammoFromEffective(ak.magSize, ak.reserve));
          const mg = scene.weaponStats('minigun');
          scene.carry.set('minigun', ammoFromEffective(mg.magSize, mg.reserve));
        }
        scene.syncOwnedWeapons();
        scene.money = mode === 'all_weapons_ak' ? 24 : 9999;
        scene.menuCursor = 0;
        if (mode === 'all_lower') {
          scene.menuCursor = 9;
        } else if (mode === 'all_weapons_ak') {
          const rows = upgradeMenuRows(scene);
          const akIdx = rows.findIndex((r) => r.weaponId === 'ak47');
          scene.menuCursor = akIdx >= 0 ? akIdx : 0;
        }
        scene.menuScrollY = 0;
        scene.physics.pause();
        scene.time.timeScale = 0;
        scene.menuOpen = true;
        scene.menuGfx.setVisible(true);
        scene.menuLabels.setVisible(true);
        drawPlayUpgradeMenu(scene);
        const cam = scene.cameras.main;
        cam.setScroll(0, 0);
        cam.stopFollow();
      },
      upgradeMenuZoomPng4x: (): Promise<string | null> => {
        const crop = { x: 8, y: 22, w: 368, h: 194 };
        return canvasCropZoomDataUrlAsync(scene, crop, 4);
      },
      validateGunGripAnchors: () => validateGunGripOnCanvas(scene),
      gunPoseContactSheetPng8x: async () => {
        for (const id of ['ak47', 'minigun'] as const) {
          if (!scene.carry.has(id)) {
            const stats = scene.weaponStats(id);
            scene.carry.set(id, ammoFromEffective(stats.magSize, stats.reserve));
          }
        }
        scene.syncOwnedWeapons();
        return buildGunPoseContactSheet8xAsync(scene);
      },
      prepAimUpWeaponShot: (id) => {
        if (!scene.carry.has(id)) {
          const stats = scene.weaponStats(id);
          scene.carry.set(id, ammoFromEffective(stats.magSize, stats.reserve));
          scene.syncOwnedWeapons();
        }
        scene.equip(id);
        const aimFrame = PLAYER_FRAMES.findIndex((f) => f.id === 'aimUp');
        scene.proofGunPoseFrame(id, aimFrame);
        scene.proofTeleport(640, null);
        const cam = scene.cameras.main;
        cam.setScroll(
          Phaser.Math.Clamp(640 - GAME_WIDTH / 2, 0, Math.max(0, scene.level.width - GAME_WIDTH)),
          0,
        );
        cam.stopFollow();
      },
      aimUpWeaponZoomPng8x: (): Promise<string | null> => {
        const base = unionGameCrop(scene, [scene.player, scene.gun]);
        if (!base) {
          return Promise.resolve(null);
        }
        const pad = 4;
        const crop = {
          x: Math.max(0, base.x - pad),
          y: Math.max(0, base.y - pad),
          w: base.w + pad * 2,
          h: base.h + pad * 2,
        };
        return canvasCropZoomDataUrlAsync(scene, crop, 4);
      },
      clearGunPoseLock: () => scene.proofClearGunPoseLock(),
  });
}
