import Phaser from 'phaser';
import {
  BLINK_MS,
  CAMERA_DROP,
  CAMERA_DROP_MARGIN,
  CAMERA_LERP_X,
  ENEMY_DEATH_MS,
  ENEMY_HIT_FLASH_MS,
  ENEMY_HIT_KNOCK_PX,
  BOSS_COIN_BURST,
  BOSS_GUNSHIP_COIN_BURST,
  COIN_HOME_ACCEL,
  COIN_HOME_SPEED_MAX,
  COIN_HOME_SPEED_START,
  COIN_POP_MS,
  COIN_VALUE,
  ENEMY_HITS,
  ENEMY_SPEED,
  GAME_HEIGHT,
  GAME_WIDTH,
  INVULN_MS,
  JUMP_CUT,
  JUMP_VELOCITY,
  KILL_SCORE,
  KNOCKBACK_MS,
  KNOCKBACK_X,
  KNOCKBACK_Y,
  MAX_HEALTH,
  RUN_SPEED,
  SPAWN_LEAD,
} from '../constants';
import type { BossController } from '../boss/bossController';
import { BossFight, BOSS_H, BOSS_W, ensureFoeShotTexture } from '../boss/bossFight';
import { ensureBossBombTexture, GunshipBoss } from '../boss/gunshipBoss';
import { Flyer, FLYER_LEAD } from '../enemies/flyer';
import {
  resetSoldierNavMetrics,
  soldierInAir,
  soldierNavSnapshot,
  resetSoldierNavState,
  updateSoldierNav,
  type SoldierNavMetrics,
} from '../enemies/soldierNav';
import { buildLevel } from '../levels/buildLevel';
import { levelDef, type LevelTheme } from '../levels/catalog';
import type { BossArena, BuiltLevel, FlyerTrigger, Rect, SpawnPoint, TileKind } from '../levels/types';
import { drawPixelText, pixelTextWidth } from '../pixelText';
import { attachProofHook } from '../proofHook';
import { registerWeaponChestTextures } from '../textures/weaponChestTextures';
import { HOMING_TEXTURE, type HomingLootKind } from '../pickups/homingLoot';
import {
  ammoFromEffective,
  WEAPON_ORDER,
  WEAPONS,
  weaponById,
  type WeaponAmmo,
  type WeaponId,
} from '../weapons';
import {
  CREDIT_CONTINUE_BANNER_MS,
  CREDIT_RESPAWN_INVULN_MS,
  HEART_DROP_CHANCE,
  HEART_FULL_SCORE_BONUS,
  HEART_HEAL_AMOUNT,
  LEVEL2_START_CREDITS,
} from '../tuning';
import { GameSfx } from '../audio/gameSfx';
import { JUICE } from '../juice/juiceConfig';
import { JuiceFx } from '../juice/juiceFx';
import {
  effectiveWeapon,
  emptyUpgrades,
  levelsFor,
  MAX_UPGRADE_LEVEL,
  upgradeApplies,
  upgradeCost,
  UPGRADE_KINDS,
  UPGRADE_LABEL,
  weaponName,
  type UpgradeKind,
  type UpgradeLevels,
} from '../upgrades';

type OverlapTarget =
  | Phaser.Types.Physics.Arcade.GameObjectWithBody
  | Phaser.Physics.Arcade.Body
  | Phaser.Physics.Arcade.StaticBody
  | Phaser.Tilemaps.Tile;

function asSprite(target: OverlapTarget): Phaser.Physics.Arcade.Sprite | null {
  return target instanceof Phaser.Physics.Arcade.Sprite ? target : null;
}

function readCount(
  sprite: Phaser.Physics.Arcade.Sprite,
  key: string,
  fallback: number,
): number {
  const value: unknown = sprite.getData(key);
  return typeof value === 'number' ? value : fallback;
}

/** +1 when the bullet travels right, -1 when it travels left. */
function bulletPushDir(bullet: Phaser.Physics.Arcade.Sprite): number {
  const body = bullet.body;
  if (body instanceof Phaser.Physics.Arcade.Body && body.velocity.x !== 0) {
    return body.velocity.x > 0 ? 1 : -1;
  }
  return bullet.flipX ? -1 : 1;
}

/** Horizontal bullet sprite, in game pixels. */
const BULLET_W = 6;
const BULLET_H = 2;
/** Vertical aim-up hitbox (tall and narrow; slightly wider than the rotated sprite). */
const BULLET_UP_BODY_W = 4;
const BULLET_UP_BODY_H = BULLET_W;
const PISTOL = weaponById('deagle');

type PlayBoot = {
  fresh?: boolean;
  levelIndex?: 1 | 2;
  score?: number;
  money?: number;
  weaponId?: WeaponId;
  carry?: Partial<Record<WeaponId, WeaponAmmo>>;
  upgrades?: Partial<Record<WeaponId, UpgradeLevels>>;
  credits?: number;
};

/** Soldier sprite. The body is inset so a graze on the edge does not count. */
const ENEMY_W = 16;
const ENEMY_H = 24;
const ENEMY_BODY_W = 10;
const ENEMY_BODY_H = 18;

/**
 * Two-level campaign: jungle outpost, then industrial yard.
 * Soldiers and drones come from level data. Each level ends in a boss arena.
 */
export class PlayScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyK!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private keyL!: Phaser.Input.Keyboard.Key;
  private keyJ!: Phaser.Input.Keyboard.Key;
  private keyX!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;
  private keyQ!: Phaser.Input.Keyboard.Key;
  private key1!: Phaser.Input.Keyboard.Key;
  private key2!: Phaser.Input.Keyboard.Key;
  private key3!: Phaser.Input.Keyboard.Key;
  private keyEnter!: Phaser.Input.Keyboard.Key;
  private keyTab!: Phaser.Input.Keyboard.Key;
  private keyU!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private keyM!: Phaser.Input.Keyboard.Key;
  private readonly sfx = new GameSfx();
  private readonly juice = new JuiceFx(this);
  private wasOnGround = false;
  private muteHud = '';
  /** True after an early jump release has already shortened this hop. */
  private jumpCut = false;
  private gun!: Phaser.GameObjects.Image;
  private bullets!: Phaser.Physics.Arcade.Group;
  private hud!: Phaser.GameObjects.Graphics;
  private hudState = '';
  private weaponId: WeaponId = 'deagle';
  private carry = new Map<WeaponId, WeaponAmmo>();
  private reloading = false;
  private reloadLeft = 0;
  private nextShotAt = 0;
  private recoilMs = 0;
  private spinMs = 0;
  /** True while L or X is held. Read by movement before the weapon step. */
  private fireHeld = false;
  private pickups: Phaser.Physics.Arcade.Sprite[] = [];
  private homingLoot!: Phaser.Physics.Arcade.Group;
  private healthPackSprites: Phaser.Physics.Arcade.Sprite[] = [];
  private heartsFlashLeft = 0;
  private creditsFlashLeft = 0;
  private credits = 0;
  private creditBannerLeft = 0;
  private creditBannerGfx: Phaser.GameObjects.Graphics | null = null;
  /** Proof-only: spawnBullet treats W/Up as held without keyboard. */
  private proofAimUp = false;
  private money = 0;
  private upgrades = new Map<WeaponId, UpgradeLevels>();
  private menuOpen = false;
  private menuGfx!: Phaser.GameObjects.Graphics;
  private menuCursor = 0;
  private enemies!: Phaser.Physics.Arcade.Group;
  private health = MAX_HEALTH;
  private score = 0;
  private gameOver = false;
  private levelClear = false;
  private invulnLeft = 0;
  private knockbackLeft = 0;
  private blinkAcc = 0;
  private level!: BuiltLevel;
  private pending: SpawnPoint[] = [];
  private safeX = 0;
  private safeY = 0;
  private spawnCenterY = 0;
  private camScrollY = 0;
  private camTargetY = 0;
  private arena!: BossArena;
  private levelIndex: 1 | 2 = 1;
  private theme: LevelTheme = 'jungle';
  private bossBarLabel = 'WALKER';
  private endCard: 'none' | 'advance' | 'win' = 'none';
  private boot: PlayBoot = {};
  private flyers: Flyer[] = [];
  private pendingFlyers: FlyerTrigger[] = [];
  private flyerGroup!: Phaser.Physics.Arcade.Group;
  private boss!: BossController;
  private foeShots!: Phaser.Physics.Arcade.Group;
  private bossBombs!: Phaser.Physics.Arcade.Group;
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossBarKey = '';
  private arenaLocked = false;
  private soldierNavMetrics: SoldierNavMetrics = resetSoldierNavMetrics();
  private soldierHits = ENEMY_HITS;
  private soldierSpeed = ENEMY_SPEED;
  private stuckWatch: {
    markerX: number;
    soldiers: Map<string, number>;
    flyers: Map<string, number>;
  } | null = null;

  constructor() {
    super('play');
  }

  init(data?: PlayBoot): void {
    this.boot = data ?? {};
  }

  create(): void {
    this.applyCampaignBoot();
    const def = levelDef(this.levelIndex);
    this.theme = def.theme;
    this.arena = { ...def.arena };
    this.bossBarLabel = def.bossBarLabel;
    this.soldierHits = def.soldierHits;
    this.soldierSpeed = def.soldierSpeed;
    this.level = buildLevel(def.rows());
    this.pending = this.level.spawns.map((spawn) => ({ ...spawn }));
    this.health = MAX_HEALTH;
    this.physics.world.setBounds(0, 0, this.level.width, this.level.height);
    // Holes are open. Left, right, and the top of the world still block.
    this.physics.world.checkCollision.down = false;

    this.createTextures();
    this.createBackdrop();
    this.createTiles();
    const solids = this.addStatic(this.level.solids, false);
    const oneWays = this.addStatic(this.level.oneWays, true);
    this.createPlayer(solids, oneWays);
    this.bindKeys();
    this.juice.create();
    this.createWeapon();
    this.wireBulletTerrain(solids);
    this.createHomingLoot();
    this.createHealthPacks();
    this.createUpgradeMenu();
    this.createEnemies(solids, oneWays);
    this.createFlyers();
    this.createBoss(solids, oneWays);
    this.createPits();
    this.createExit();
    this.createPickups();

    const camera = this.cameras.main;
    camera.setBounds(0, 0, this.level.width, this.level.height);
    // Horizontal follow is eased. Vertical follow is applied in holdCameraY,
    // and only after the player stands well below the trail they started on.
    camera.startFollow(this.player, true, CAMERA_LERP_X, 0);
    const onFollow = (followed: Phaser.Cameras.Scene2D.Camera): void => {
      this.holdCameraY(followed);
      this.applyCameraShake(followed);
    };
    camera.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, onFollow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      camera.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, onFollow);
    });
    attachProofHook({
      teleportTo: (x) => {
        this.proofTeleport(x, null);
      },
      toExit: () => {
        this.proofTeleport(this.level.exit.x, this.level.exit.y);
        this.finishLevel();
      },
      bossReady: () =>
        this.boss.barVisible && Math.abs(this.cameras.main.scrollX - this.arena.x) < 2,
      bossTelegraph: () => this.boss.barVisible && this.boss.sprite.isTinted,
      addMoney: (amount) => {
        this.money += amount;
        this.refreshHud();
        if (this.menuOpen) {
          this.drawUpgradeMenu();
        }
      },
      toggleMenu: () => {
        this.toggleUpgradeMenu();
      },
      dropCoins: () => {
        this.dropCoinBurst(this.player.x + 28, this.player.y - 12, 3);
      },
      wallShot: () => {
        this.proofWallShot();
      },
      aimUpShot: () => {
        this.proofAimUpShot();
      },
      soldierInAir: () => soldierInAir(this.activeChaseSoldiers()),
      resetSoldierStuckTrack: () => {
        this.soldierNavMetrics = resetSoldierNavMetrics();
      },
      maxSoldierStuckMs: () => this.soldierNavMetrics.maxStuckMs,
      bossHp: () => this.boss.health,
      bossMaxHp: () => this.boss.maxHp,
      alignUnderBoss: () => {
        this.proofTeleport(this.boss.sprite.x, null);
      },
      spawnHomingHeart: () => {
        this.spawnHomingLoot('heart', this.player.x + 40, this.player.y - 10);
      },
      setHealth: (hearts) => {
        this.health = Phaser.Math.Clamp(Math.floor(hearts), 0, MAX_HEALTH);
        this.refreshHud();
      },
      playerHealth: () => this.health,
      setCredits: (amount) => {
        this.credits = Math.max(0, Math.floor(amount));
        this.refreshHud();
      },
      creditsRemaining: () => this.credits,
      forceLethalDamage: () => {
        if (this.gameOver || this.levelClear) {
          return;
        }
        this.invulnLeft = 0;
        this.health = 1;
        this.hurtPlayer(this.player.x + 48);
      },
      grantWeapon: (id) => {
        const stats = this.weaponStats(id);
        this.carry.set(id, ammoFromEffective(stats.magSize, stats.reserve));
        this.refreshHud();
      },
      equipWeapon: (id) => {
        if (this.carry.has(id)) {
          this.equip(id);
        }
      },
      teleportToPreBossHealthPack: () => {
        const pack = [...this.level.healthPacks].sort((a, b) => a.x - b.x).at(-1);
        if (pack) {
          this.proofTeleport(pack.x, null);
        }
      },
      forceCollectHealthPack: () => {
        const sprite = [...this.healthPackSprites]
          .filter((s) => s.active)
          .sort((a, b) => b.x - a.x)[0];
        if (sprite) {
          this.collectHealthPack(sprite);
        }
      },
      refillHearts: () => {
        this.health = MAX_HEALTH;
        this.gameOver = false;
        this.levelClear = false;
        this.endCard = 'none';
        this.invulnLeft = INVULN_MS;
        this.physics.resume();
        this.time.timeScale = 1;
        this.refreshHud();
      },
      standBesideAkChest: () => {
        const pickup = this.pickups.find(
          (p) => p.active && p.getData('kind') === 'ak47',
        );
        if (!pickup) {
          return;
        }
        this.proofTeleport(Math.round(pickup.x) - 32, null);
        const cam = this.cameras.main;
        cam.stopFollow();
        cam.setZoom(1);
        const scrollX = Phaser.Math.Clamp(
          Math.round(pickup.x - GAME_WIDTH / 2),
          0,
          Math.max(0, this.level.width - GAME_WIDTH),
        );
        cam.setScroll(scrollX, 0);
      },
      resumeCameraFollow: () => {
        this.cameras.main.startFollow(this.player, true, CAMERA_LERP_X, 0);
      },
      chestZoomPng8x: (): string | null => {
        const pickup = this.pickups.find(
          (p) => p.active && p.getData('kind') === 'ak47',
        );
        if (!pickup || !this.textures.exists('pick-ak')) {
          return null;
        }
        const cam = this.cameras.main;
        const src = this.game.canvas;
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
        const frame = this.textures.getFrame('pick-ak');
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
      prepPlayerSilhouetteShot: () => {
        this.proofTeleport(400, null);
        const cam = this.cameras.main;
        const scrollX = Phaser.Math.Clamp(
          this.player.x - GAME_WIDTH / 2,
          0,
          Math.max(0, this.level.width - GAME_WIDTH),
        );
        cam.setScroll(scrollX, 0);
        cam.stopFollow();
      },
      playerZoomPng8x: (): string | null => {
        const cam = this.cameras.main;
        const src = this.game.canvas;
        const off = document.createElement('canvas');
        off.width = 16 * 8;
        off.height = 24 * 8;
        const ctx = off.getContext('2d');
        if (!ctx) {
          return null;
        }
        ctx.imageSmoothingEnabled = false;
        if (!(src instanceof HTMLCanvasElement)) {
          return null;
        }
        const scaleX = src.width / GAME_WIDTH;
        const scaleY = src.height / GAME_HEIGHT;
        const sx = Math.floor((this.player.x - 8 - cam.scrollX) * scaleX);
        const sy = Math.floor((this.player.y - 12 - cam.scrollY) * scaleY);
        const sw = Math.max(1, Math.round(16 * scaleX));
        const sh = Math.max(1, Math.round(24 * scaleY));
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, off.width, off.height);
        return off.toDataURL('image/png');
      },
      spawnMarkers: () => {
        const soldiers = this.level.spawns.map((s) => ({
          kind: 'soldier' as const,
          x: s.x,
          stand: s.stand,
        }));
        const flyers = levelDef(this.levelIndex).flyers.map((f) => ({
          kind: 'flyer' as const,
          x: f.x,
          stand: false,
        }));
        return [...soldiers, ...flyers];
      },
      prepEnemyMarker: (markerX) => {
        this.prepEnemyMarkerFromProof(markerX);
      },
      snapshotStuckWatch: (markerX) => {
        const soldiers = new Map<string, number>();
        let slot = 0;
        for (const child of this.enemies.getChildren()) {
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
        for (const flyer of this.flyers) {
          const sprite = flyer.sprite;
          if (!sprite.active || sprite.getData('dying') !== true) {
            continue;
          }
          sprite.setData('proofSlot', slot);
          flyers.set(String(slot), sprite.x);
          slot += 1;
        }
        this.stuckWatch = { markerX, soldiers, flyers };
      },
      reportStuckWatch: () => this.reportStuckWatch(),
      resetSoldierJumpProbe: () => {
        this.soldierNavMetrics = resetSoldierNavMetrics();
      },
      soldierJumpCount: () => this.soldierNavMetrics.jumpCount,
      prepFlatChaseProbe: (x) => {
        this.prepFlatChaseProbeFromProof(x);
      },
      prepRegressionStuckSpot: (x) => {
        this.proofTeleport(Math.min(this.level.width - 32, x + 200), null);
      },
    });
  }

  private prepEnemyMarkerFromProof(markerX: number): void {
    const playerX = Math.min(this.level.width - 24, markerX + 180);
    this.proofTeleport(playerX, null);
  }

  /** One chaser on level floor; no other soldiers so flat probes are not polluted by stair hops. */
  private prepFlatChaseProbeFromProof(x: number): void {
    this.soldierNavMetrics = resetSoldierNavMetrics();
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite) {
        child.disableBody(true, true);
        resetSoldierNavState(child);
      }
    }
    for (const flyer of this.flyers) {
      flyer.sprite.disableBody(true, true);
    }
    this.flyers = [];
    this.pending = [];
    this.pendingFlyers = [];

    const playerX = Phaser.Math.Clamp(Math.round(x), 80, this.level.width - 80);
    const playerCol = Math.floor(playerX / 16);
    const surface = this.proofSurface(playerCol);
    let soldierX = playerX - 112;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const soldierCol = Math.floor(soldierX / 16);
      if (Math.abs(this.proofSurface(soldierCol) - surface) <= 2) {
        break;
      }
      soldierX -= 16;
    }
    soldierX = Phaser.Math.Clamp(Math.round(soldierX), 32, playerX - 48);

    this.proofTeleport(playerX, surface);
    this.spawnSoldier({ x: soldierX, y: surface, stand: false });
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        resetSoldierNavState(child);
      }
    }
  }

  private tileContext(worldX: number, worldY: number): string {
    const c = Math.floor(worldX / 16);
    const surf = this.level.surfaceY[c];
    let plankTop: number | null = null;
    const tileX = c * 16;
    for (const ledge of this.level.oneWays) {
      if (tileX < ledge.x || tileX >= ledge.x + ledge.w) {
        continue;
      }
      plankTop = plankTop === null ? ledge.y : Math.min(plankTop, ledge.y);
    }
    return `col${c} surf=${surf ?? 'pit'} plankY=${plankTop ?? 'none'} feet≈${Math.round(worldY + 12)}`;
  }

  private reportStuckWatch(): import('../proofHook').FrozenEnemyReport[] {
    const watch = this.stuckWatch;
    this.stuckWatch = null;
    if (!watch) {
      return [];
    }
    const range = 420;
    const moveEps = 4;
    const out: import('../proofHook').FrozenEnemyReport[] = [];
    const time = this.time.now;
  const playerX = this.player.x;

    for (const child of this.enemies.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      if (child.getData('dying') === true) {
        continue;
      }
      const stand = child.getData('stand') === true;
      if (stand) {
        continue;
      }
      if (Math.abs(child.x - playerX) > range) {
        continue;
      }
      const slot = child.getData('proofSlot');
      if (typeof slot !== 'number') {
        continue;
      }
      const startX = watch.soldiers.get(String(slot));
      if (startX === undefined) {
        continue;
      }
      const deltaX = Math.abs(child.x - startX);
      if (deltaX > moveEps) {
        continue;
      }
      const body = child.body;
      if (!(body instanceof Phaser.Physics.Arcade.Body)) {
        continue;
      }
      const vx = Math.round(body.velocity.x);
      const vy = Math.round(body.velocity.y);
      const snap = soldierNavSnapshot(child, time);
      if (Math.abs(vy) > 28) {
        continue;
      }
      if (snap.stuckMs < 900) {
        continue;
      }
      out.push({
        level: this.levelIndex,
        kind: 'soldier',
        x: Math.round(child.x),
        stand: false,
        deltaX,
        tile: this.tileContext(child.x, child.y),
        nav: `mode=${snap.mode} stuckMs=${Math.round(snap.stuckMs)} vx=${vx}`,
      });
    }

    for (const flyer of this.flyers) {
      const sprite = flyer.sprite;
      if (!sprite.active || sprite.getData('dying') === true) {
        continue;
      }
      if (Math.abs(sprite.x - playerX) > range) {
        continue;
      }
      const slot = sprite.getData('proofSlot');
      if (typeof slot !== 'number') {
        continue;
      }
      const startX = watch.flyers.get(String(slot));
      if (startX === undefined) {
        continue;
      }
      const body = sprite.body;
      if (!(body instanceof Phaser.Physics.Arcade.Body)) {
        continue;
      }
      const deltaX = Math.abs(sprite.x - startX);
      if (deltaX > 8) {
        continue;
      }
      out.push({
        level: this.levelIndex,
        kind: 'flyer',
        x: Math.round(sprite.x),
        stand: false,
        deltaX,
        tile: this.tileContext(sprite.x, sprite.y),
        nav: 'flyer-cruise',
      });
    }

    return out;
  }

  update(time: number, delta: number): void {
    this.juice.update(delta);
    this.updateHomingLoot(time, delta);
    this.updateHealthPacks();
    if (this.heartsFlashLeft > 0) {
      this.heartsFlashLeft = Math.max(0, this.heartsFlashLeft - delta);
      this.refreshHud();
    }
    if (this.creditsFlashLeft > 0) {
      this.creditsFlashLeft = Math.max(0, this.creditsFlashLeft - delta);
      this.refreshHud();
    }
    if (this.creditBannerLeft > 0) {
      this.creditBannerLeft = Math.max(0, this.creditBannerLeft - delta);
      if (this.creditBannerLeft <= 0) {
        this.creditBannerGfx?.destroy();
        this.creditBannerGfx = null;
      }
    }

    if (this.gameOver || this.levelClear) {
      this.pollRestart();
      return;
    }

    this.pollMute();
    if (this.juice.consumeHitStop(delta)) {
      return;
    }

    this.pollUpgradeMenuKeys();

    if (this.menuOpen) {
      this.pollUpgradeMenuBuy();
      return;
    }

    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      return;
    }

    this.fireHeld = this.keyL.isDown || this.keyX.isDown;

    // Knockback owns horizontal speed briefly. Run and jump below are unchanged.
    if (this.knockbackLeft > 0) {
      this.knockbackLeft = Math.max(0, this.knockbackLeft - delta);
    } else {
      this.applyMove(body);
    }

    this.rememberFooting(body);
    if (this.player.y > this.level.height) {
      this.hurtFromPit();
    }

    this.updateInvuln(delta);
    this.updateEnemies(time, delta);
    this.updateSpawns();
    this.updateFlyers(time, delta);
    this.lockArena();
    this.holdArenaCamera();
    this.boss.update(delta, time, this.player.x, this.player.y);
    this.drawBossBar();
    this.cullFoeShots();
    this.cullBossBombs();
    if (this.gameOver || this.levelClear) {
      return;
    }
    this.updateWeapon(time, delta);
  }

  private weaponStats(id: WeaponId) {
    const def = weaponById(id);
    return effectiveWeapon(def, levelsFor(this.upgrades, id));
  }

  private ownedWeapons(): WeaponId[] {
    return WEAPON_ORDER.filter((id) => this.carry.has(id));
  }

  private upgradeRows(): { weaponId: WeaponId; kind: UpgradeKind }[] {
    const rows: { weaponId: WeaponId; kind: UpgradeKind }[] = [];
    for (const weaponId of this.ownedWeapons()) {
      const def = weaponById(weaponId);
      for (const kind of UPGRADE_KINDS) {
        if (upgradeApplies(def, kind)) {
          rows.push({ weaponId, kind });
        }
      }
    }
    return rows;
  }

  /** Run and jump. Same rules as before soldiers existed. */
  private applyMove(body: Phaser.Physics.Arcade.Body): void {
    const left = this.cursors.left.isDown || this.keyA.isDown;
    const right = this.cursors.right.isDown || this.keyD.isDown;
    const jumpDown = this.jumpHeld();
    const onGround = body.blocked.down || body.touching.down;

    const pace = this.runPace();
    if (left && !right) {
      body.setVelocityX(-RUN_SPEED * pace);
      this.player.setFlipX(true);
    } else if (right && !left) {
      body.setVelocityX(RUN_SPEED * pace);
      this.player.setFlipX(false);
    } else {
      body.setVelocityX(0);
    }

    const jumpPressed = this.jumpJustPressed();

    if (jumpPressed && onGround) {
      body.setVelocityY(JUMP_VELOCITY);
      this.jumpCut = false;
      this.sfx.play('jump');
    } else if (!onGround && !jumpDown && !this.jumpCut && body.velocity.y < 0) {
      body.setVelocityY(body.velocity.y * JUMP_CUT);
      this.jumpCut = true;
    }

    if (onGround && !this.wasOnGround && body.velocity.y >= 0) {
      this.sfx.play('land');
    }
    this.wasOnGround = onGround;
  }

  /**
   * 1 for every gun except the minigun while it is actually firing.
   * Jump velocity is not scaled.
   */
  private runPace(): number {
    const def = weaponById(this.weaponId);
    if (def.moveScale === 1 || !this.fireHeld) {
      return 1;
    }
    if (def.spinMs > 0 && this.spinMs < def.spinMs) {
      return 1;
    }
    const ammo = this.carry.get(this.weaponId);
    if (!ammo) {
      return 1;
    }
    const rounds = def.magSize > 0 ? ammo.mag : ammo.reserve;
    return rounds > 0 ? def.moveScale : 1;
  }

  private createTextures(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);

    // Player, 16×24. No dark silhouette outline — shirt/skin reach the edges.
    g.fillStyle(0xf0c9a0);
    g.fillRect(3, 1, 10, 8);
    g.fillStyle(0x7ee0f2);
    g.fillRect(8, 4, 4, 2);
    g.fillStyle(0xe23d3d);
    g.fillRect(2, 8, 12, 9);
    g.fillRect(1, 10, 1, 6);
    g.fillRect(14, 10, 1, 5);
    g.fillStyle(0xf4f4f4);
    g.fillRect(4, 12, 3, 2);
    g.fillStyle(0x2a3142);
    g.fillRect(4, 17, 3, 7);
    g.fillRect(9, 17, 3, 7);
    g.generateTexture('player', 16, 24);
    g.clear();

    // Aim-up pose: arms raised, visor still reads when flipX.
    g.fillStyle(0xf0c9a0);
    g.fillRect(3, 1, 10, 8);
    g.fillStyle(0x7ee0f2);
    g.fillRect(8, 4, 4, 2);
    g.fillStyle(0xe23d3d);
    g.fillRect(2, 8, 12, 9);
    g.fillStyle(0xf4f4f4);
    g.fillRect(4, 12, 3, 2);
    g.fillStyle(0x2a3142);
    g.fillRect(2, 5, 3, 7);
    g.fillRect(11, 3, 3, 9);
    g.fillRect(4, 17, 3, 7);
    g.fillRect(9, 17, 3, 7);
    g.generateTexture('player-aim-up', 16, 24);
    g.clear();

    // Grass cap. A darker right edge keeps neighboring tiles readable.
    g.fillStyle(0x4d6b38);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x8fce62);
    g.fillRect(0, 0, 15, 4);
    g.fillStyle(0x3a522c);
    g.fillRect(15, 0, 1, 16);
    g.fillStyle(0x3e5730);
    g.fillRect(2, 8, 4, 3);
    g.fillRect(9, 11, 3, 2);
    g.generateTexture('grass', 16, 16);
    g.clear();

    g.fillStyle(0x3a4a26);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x31401f);
    g.fillRect(0, 0, 16, 1);
    g.fillStyle(0x5a4630);
    g.fillRect(3, 5, 4, 2);
    g.fillRect(10, 10, 3, 2);
    g.generateTexture('dirt', 16, 16);
    g.clear();

    g.fillStyle(0x8a5a32);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0xc48a4a);
    g.fillRect(0, 2, 16, 3);
    g.fillStyle(0x6b4424);
    g.fillRect(0, 0, 16, 2);
    g.fillRect(0, 8, 16, 1);
    g.fillStyle(0x3a2414);
    g.fillRect(4, 4, 2, 2);
    g.fillRect(11, 11, 2, 2);
    g.generateTexture('plank', 16, 16);
    g.clear();

    g.fillStyle(0x12160e);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x1c2414);
    g.fillRect(2, 4, 3, 2);
    g.fillRect(9, 10, 4, 2);
    g.generateTexture('pit', 16, 16);
    g.clear();

    g.fillStyle(0x1e3a22);
    g.fillRect(6, 10, 36, 10);
    g.fillRect(12, 4, 24, 8);
    g.fillStyle(0x2f5a34);
    g.fillRect(14, 6, 20, 4);
    g.generateTexture('canopy', 48, 20);
    g.clear();

    g.fillStyle(0x4a3422);
    g.fillRect(2, 0, 4, 48);
    g.fillStyle(0x6b4a30);
    g.fillRect(2, 0, 1, 48);
    g.generateTexture('trunk', 8, 48);
    g.clear();

    g.fillStyle(0x7a5230);
    g.fillRect(0, 2, 14, 10);
    g.fillStyle(0xc49a55);
    g.fillRect(0, 2, 14, 3);
    g.fillStyle(0x3a2416);
    g.fillRect(6, 2, 2, 10);
    g.generateTexture('crate', 14, 12);
    g.clear();

    // Gate flag. Brown pole, green pennant, gold stripe. Our own marker.
    g.fillStyle(0x6b4a30);
    g.fillRect(1, 0, 2, 28);
    g.fillStyle(0x2f6a38);
    g.fillRect(3, 2, 9, 6);
    g.fillStyle(0xd7c15a);
    g.fillRect(3, 8, 7, 3);
    g.generateTexture('flag', 14, 28);
    g.clear();

    // Pistol, facing right. A slide, a barrel, and a short grip.
    g.fillStyle(0x2c3138);
    g.fillRect(0, 1, PISTOL.gunW, 3);
    g.fillStyle(0x8b929a);
    g.fillRect(0, 0, PISTOL.gunW - 2, 2);
    g.fillStyle(0x16181c);
    g.fillRect(1, 4, 3, 2);
    g.generateTexture(PISTOL.texture, PISTOL.gunW, PISTOL.gunH);
    g.clear();

    // Rifle, facing right. Wood stock, dark barrel, brass magazine.
    g.fillStyle(0x6b4424);
    g.fillRect(0, 2, 5, 3);
    g.fillStyle(0x2c332c);
    g.fillRect(4, 1, 8, 3);
    g.fillStyle(0x141816);
    g.fillRect(12, 1, 6, 2);
    g.fillStyle(0xc4a05a);
    g.fillRect(6, 4, 3, 2);
    g.fillStyle(0x9aa09a);
    g.fillRect(12, 0, 5, 1);
    g.generateTexture('ak47', 18, 6);
    g.clear();

    const drawMinigun = (spin: boolean): void => {
      g.fillStyle(0x8a6a28);
      g.fillRect(0, 3, 5, 4);
      g.fillStyle(0xd7c15a);
      g.fillRect(1, 4, 3, 2);
      g.fillStyle(0x3a4044);
      g.fillRect(4, 1, 8, 6);
      g.fillStyle(0x1c2024);
      const shift = spin ? 1 : 0;
      g.fillRect(12, 1 + shift, 8, 2);
      g.fillRect(12, 5 - shift, 8, 2);
      g.fillStyle(0x8d98a0);
      g.fillRect(14, 2 + shift, 4, 1);
    };
    drawMinigun(false);
    g.generateTexture('minigun', 20, 8);
    g.clear();

    registerWeaponChestTextures(this.textures);

    g.fillStyle(0xf2c14a);
    g.fillRect(0, 1, 6, 4);
    g.fillStyle(0xd9a82e);
    g.fillRect(1, 2, 4, 2);
    g.fillStyle(0xfff3b0);
    g.fillRect(2, 2, 2, 1);
    g.generateTexture('coin', 6, 6);
    g.clear();

    g.fillStyle(0xe23d3d);
    g.fillRect(1, 0, 2, 1);
    g.fillRect(4, 0, 2, 1);
    g.fillRect(0, 1, 7, 2);
    g.fillRect(1, 3, 5, 1);
    g.fillRect(2, 4, 3, 1);
    g.fillRect(3, 5, 1, 1);
    g.generateTexture('heart-drop', 7, 6);
    g.clear();

    g.fillStyle(0xffffff, 1);
    g.fillRect(1, 0, 6, 8);
    g.fillStyle(0xe23d3d, 1);
    g.fillRect(2, 1, 4, 1);
    g.fillRect(1, 2, 6, 3);
    g.fillRect(2, 5, 4, 1);
    g.fillRect(3, 6, 2, 1);
    g.generateTexture('heart-pack', 8, 8);
    g.clear();

    g.fillStyle(0xf2d56b);
    g.fillRect(0, 0, BULLET_W, BULLET_H);
    g.generateTexture('bullet', BULLET_W, BULLET_H);
    g.clear();

    // Soldier, facing right. Olive kit, so it does not read as the player.
    g.fillStyle(0x1c2214);
    g.fillRect(2, 1, 12, 22);
    g.fillStyle(0x3f4d22);
    g.fillRect(2, 0, 12, 5);
    g.fillStyle(0xc4a06a);
    g.fillRect(5, 5, 7, 5);
    g.fillStyle(0x14110c);
    g.fillRect(9, 6, 2, 2);
    g.fillStyle(0x7d9340);
    g.fillRect(3, 10, 10, 7);
    g.fillStyle(0x243018);
    g.fillRect(11, 12, 5, 2);
    g.fillStyle(0x2a2416);
    g.fillRect(3, 16, 10, 2);
    g.fillStyle(0x4a3b24);
    g.fillRect(4, 18, 3, 4);
    g.fillRect(9, 18, 3, 4);
    g.fillStyle(0x14110e);
    g.fillRect(3, 22, 4, 2);
    g.fillRect(9, 22, 4, 2);
    g.generateTexture('enemy', ENEMY_W, ENEMY_H);
    g.clear();

    // Level 2 yard — concrete, steel catwalks, dusk sky band on pits.
    g.fillStyle(0x5a5e66);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x7a8088);
    g.fillRect(0, 0, 15, 4);
    g.fillStyle(0x3a3e44);
    g.fillRect(15, 0, 1, 16);
    g.fillStyle(0x4a4e54);
    g.fillRect(2, 9, 5, 2);
    g.generateTexture('concrete-cap', 16, 16);
    g.clear();

    g.fillStyle(0x424650);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x383c44);
    g.fillRect(0, 0, 16, 1);
    g.fillStyle(0x6a5a48);
    g.fillRect(4, 6, 3, 2);
    g.generateTexture('concrete-fill', 16, 16);
    g.clear();

    g.fillStyle(0x6a7078);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x9aa4b0);
    g.fillRect(0, 2, 16, 2);
    g.fillStyle(0x3a4048);
    g.fillRect(0, 0, 16, 2);
    g.fillRect(0, 7, 16, 1);
    g.fillStyle(0x2a3038);
    g.fillRect(3, 4, 2, 2);
    g.fillRect(11, 11, 2, 2);
    g.generateTexture('catwalk', 16, 16);
    g.clear();

    g.fillStyle(0x1a1420);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x3a2840);
    g.fillRect(0, 0, 16, 3);
    g.fillStyle(0x242018);
    g.fillRect(3, 6, 4, 2);
    g.generateTexture('pit-yard', 16, 16);
    g.clear();

    g.fillStyle(0x5a5a60);
    g.fillRect(1, 0, 2, 28);
    g.fillStyle(0xd74a32);
    g.fillRect(3, 2, 9, 6);
    g.fillStyle(0xf0c14a);
    g.fillRect(3, 8, 7, 3);
    g.generateTexture('flag-yard', 14, 28);
    g.clear();

    g.fillStyle(0x4a5868);
    g.fillRect(8, 8, 36, 64);
    g.fillStyle(0x6a7888);
    g.fillRect(10, 10, 32, 12);
    g.fillStyle(0x2a3440);
    g.fillRect(14, 24, 24, 40);
    g.fillStyle(0x3a4858);
    g.fillRect(6, 72, 40, 8);
    g.generateTexture('yard-silo', 52, 80);
    g.clear();

    g.destroy();
  }

  private createBackdrop(): void {
    if (this.theme === 'jungle') {
      const treeScroll = 0.3;
      const trunkH = 48;
      const surfaces = this.level.surfaceY;
      for (let col = 2; col < surfaces.length; col += 9) {
        const ground = surfaces[col];
        if (ground === null || ground === undefined) {
          continue;
        }
        const x = col * 16 + 8;
        const trunkTop = ground - trunkH;
        this.add
          .image(x, trunkTop, 'canopy')
          .setOrigin(0.5, 1)
          .setScrollFactor(treeScroll)
          .setDepth(0);
        this.add
          .image(x, ground, 'trunk')
          .setOrigin(0.5, 1)
          .setScrollFactor(treeScroll)
          .setDepth(1);
        if (col % 18 === 2) {
          this.add.image(x + 18, ground, 'crate').setOrigin(0.5, 1).setDepth(1);
        }
      }
      return;
    }

    const dusk = this.add.graphics().setScrollFactor(0).setDepth(0);
    dusk.fillStyle(0x2a2840, 1);
    dusk.fillRect(0, 0, GAME_WIDTH, 72);
    dusk.fillStyle(0x4a3848, 1);
    dusk.fillRect(0, 48, GAME_WIDTH, 24);
    for (let x = 24; x < this.level.width; x += 120) {
      this.add.image(x, 62, 'yard-silo').setScrollFactor(0.22).setDepth(0).setAlpha(0.85);
    }
    const surfaces = this.level.surfaceY;
    for (let col = 3; col < surfaces.length; col += 11) {
      const ground = surfaces[col];
      if (ground === null || ground === undefined) {
        continue;
      }
      const x = col * 16 + 8;
      this.add.image(x, ground, 'crate').setOrigin(0.5, 1).setDepth(1);
    }
  }

  private tileTexture(kind: TileKind): string {
    if (this.theme === 'jungle') {
      return kind;
    }
    const map: Record<TileKind, string> = {
      grass: 'concrete-cap',
      dirt: 'concrete-fill',
      plank: 'catwalk',
      pit: 'pit-yard',
    };
    return map[kind];
  }

  private createTiles(): void {
    for (const tile of this.level.tiles) {
      const depth = tile.kind === 'pit' ? 1 : 2;
      this.add
        .image(tile.x, tile.y, this.tileTexture(tile.kind))
        .setOrigin(0, 0)
        .setDepth(depth);
    }
  }

  /** Full blocks, or platforms that only catch the player from above. */
  private addStatic(rects: readonly Rect[], oneWay: boolean): Phaser.Physics.Arcade.StaticGroup {
    const group = this.physics.add.staticGroup();
    for (const rect of rects) {
      const zone = this.add.rectangle(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h);
      zone.setVisible(false);
      group.add(zone);
      if (!oneWay) {
        continue;
      }
      const body = zone.body;
      if (body instanceof Phaser.Physics.Arcade.StaticBody) {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
    }
    return group;
  }

  private createPlayer(
    solids: Phaser.Physics.Arcade.StaticGroup,
    oneWays: Phaser.Physics.Arcade.StaticGroup,
  ): void {
    const half = 12;
    this.spawnCenterY = this.level.player.y - half;
    this.player = this.physics.add.sprite(this.level.player.x, this.spawnCenterY, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.setMaxVelocity(RUN_SPEED, 800);
    this.player.setDepth(5);
    this.safeX = this.player.x;
    this.safeY = this.player.y;

    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error('Player is missing an arcade body');
    }
    body.setSize(12, 24);

    this.physics.add.collider(this.player, solids);
    this.physics.add.collider(this.player, oneWays);
  }

  /**
   * Proof-only placement. `feet` is the surface y, or null to use the
   * solid ground in that column. The camera jumps there so a screenshot
   * does not wait on the follow lerp.
   */
  /** Face a step on screen 2 and fire once for the wall-impact proof shot. */
  private proofWallShot(): void {
    this.proofTeleport(592, null);
    this.player.setFlipX(false);
    const def = weaponById(this.weaponId);
    const stats = this.weaponStats(this.weaponId);
    this.spawnBullet(def, stats.damage);
  }

  private proofAimUpShot(): void {
    this.proofTeleport(592, null);
    this.player.setFlipX(false);
    const def = weaponById(this.weaponId);
    const stats = this.weaponStats(this.weaponId);
    this.proofAimUp = true;
    this.spawnBullet(def, stats.damage);
    this.proofAimUp = false;
  }

  private proofTeleport(x: number, feet: number | null): void {
    const clamped = Phaser.Math.Clamp(Math.round(x), 16, this.level.width - 16);
    const col = Phaser.Math.Clamp(
      Math.floor(clamped / 16),
      0,
      this.level.surfaceY.length - 1,
    );
    const surface = feet ?? this.proofSurface(col);
    const y = surface - 12;
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(clamped, y);
    }
    this.safeX = clamped;
    this.safeY = y;
    const maxScroll = Math.max(0, this.level.width - GAME_WIDTH);
    this.cameras.main.scrollX = Phaser.Math.Clamp(clamped - GAME_WIDTH / 2, 0, maxScroll);
  }

  private proofSurface(col: number): number {
    const direct = this.level.surfaceY[col];
    if (typeof direct === 'number') {
      return direct;
    }
    for (let distance = 1; distance < this.level.surfaceY.length; distance += 1) {
      const left = this.level.surfaceY[col - distance];
      const right = this.level.surfaceY[col + distance];
      if (typeof left === 'number') {
        return left;
      }
      if (typeof right === 'number') {
        return right;
      }
    }
    return this.level.player.y;
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      throw new Error('Keyboard input is not available');
    }

    this.cursors = keyboard.createCursorKeys();
    this.keyA = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyK = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K);
    this.keyW = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyS = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyL = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.L);
    this.keyJ = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J);
    this.keyX = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.keyR = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.keyQ = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.key1 = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    this.key2 = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    this.key3 = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE);
    this.keyEnter = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.keyTab = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TAB);
    this.keyU = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.U);
    this.keyEsc = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.keyM = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M);
    const unlockAudio = (): void => {
      this.sfx.unlock();
    };
    keyboard.on('keydown', unlockAudio);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard.off('keydown', unlockAudio);
    });
    keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.K,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.S,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.D,
      Phaser.Input.Keyboard.KeyCodes.L,
      Phaser.Input.Keyboard.KeyCodes.J,
      Phaser.Input.Keyboard.KeyCodes.X,
      Phaser.Input.Keyboard.KeyCodes.R,
      Phaser.Input.Keyboard.KeyCodes.Q,
      Phaser.Input.Keyboard.KeyCodes.ONE,
      Phaser.Input.Keyboard.KeyCodes.TWO,
      Phaser.Input.Keyboard.KeyCodes.THREE,
      Phaser.Input.Keyboard.KeyCodes.ENTER,
      Phaser.Input.Keyboard.KeyCodes.TAB,
      Phaser.Input.Keyboard.KeyCodes.U,
      Phaser.Input.Keyboard.KeyCodes.ESC,
      Phaser.Input.Keyboard.KeyCodes.M,
    ]);
  }

  private pollMute(): void {
    if (!Phaser.Input.Keyboard.JustDown(this.keyM)) {
      return;
    }
    const muted = this.sfx.toggleMute();
    this.muteHud = muted ? 'MUTED' : '';
    this.hudState = '';
    this.refreshHud();
  }

  private createWeapon(): void {
    this.bullets = this.physics.add.group({
      defaultKey: 'bullet',
      maxSize: 48,
      allowGravity: false,
    });
    this.gun = this.add.image(0, 0, PISTOL.texture).setOrigin(0.5, 0.5).setDepth(6);
    this.placeGun();

    this.hud = this.add.graphics().setScrollFactor(0).setDepth(20);
    this.refreshHud();
  }

  /**
   * One overlap hook against full solids, not one-way planks.
   * Player rounds and boss bolts both use it, so both puff and disappear.
   */
  private wireBulletTerrain(
    solids: Phaser.Physics.Arcade.StaticGroup,
    shots: Phaser.Physics.Arcade.Group = this.bullets,
  ): void {
    this.physics.add.overlap(shots, solids, (bullet) => {
      this.onBulletHitTerrain(bullet);
    });
  }

  private onBulletHitTerrain(bulletObj: OverlapTarget): void {
    const bullet = asSprite(bulletObj);
    if (!bullet || !bullet.active) {
      return;
    }
    const { x, y } = bullet;
    bullet.disableBody(true, true);
    this.spawnImpact(x, y);
    this.sfx.play('wallHit');
  }

  private spawnImpact(x: number, y: number): void {
    const puff = this.add.graphics().setDepth(8).setPosition(x, y);
    puff.fillStyle(0xffffff, 1);
    puff.fillRect(-3, -3, 6, 6);
    puff.fillStyle(0xf4d35e, 1);
    puff.fillRect(-1, -3, 2, 1);
    puff.fillRect(3, -1, 1, 2);
    puff.fillRect(-4, -1, 1, 2);
    this.tweens.add({
      targets: puff,
      alpha: 0,
      scale: 1.4,
      duration: 90,
      ease: 'Quad.easeOut',
      onComplete: () => {
        puff.destroy();
      },
    });
  }

  private createPickups(): void {
    this.pickups = [];
    for (const pickup of this.level.pickups) {
      const key = pickup.id === 'ak47' ? 'pick-ak' : 'pick-mini';
      const icon = this.physics.add.sprite(
        Math.round(pickup.x),
        Math.round(pickup.y),
        key,
      );
      icon.setOrigin(0.5, 1);
      icon.setDepth(4);
      icon.setData('kind', pickup.id);
      const body = icon.body;
      if (body instanceof Phaser.Physics.Arcade.Body) {
        body.setAllowGravity(false);
        body.setImmovable(true);
      }
      this.pickups.push(icon);
      this.physics.add.overlap(this.player, icon, () => {
        this.collectPickup(icon);
      });
    }
  }

  private collectPickup(icon: Phaser.Physics.Arcade.Sprite): void {
    if (!icon.active) {
      return;
    }
    const kind = icon.getData('kind');
    if (kind !== 'ak47' && kind !== 'minigun') {
      return;
    }
    icon.disableBody(true, true);
    const def = weaponById(kind);
    if (!this.upgrades.has(kind)) {
      this.upgrades.set(kind, emptyUpgrades());
    }
    const stats = effectiveWeapon(def, levelsFor(this.upgrades, kind));
    this.carry.set(kind, ammoFromEffective(stats.magSize, stats.reserve));
    this.equip(kind);
  }

  /**
   * Shooting, reload, and the gun sprite. Recoil offsets the gun image only.
   * A held restart key repeats into the new scene; that repeat is not a reload.
   */
  private updateWeapon(time: number, delta: number): void {
    this.pollWeaponSwitch();

    if (
      Phaser.Input.Keyboard.JustDown(this.keyR) &&
      !this.keyR.originalEvent?.repeat
    ) {
      this.startReload();
    }

    const def = weaponById(this.weaponId);
    if (def.spinMs > 0) {
      this.spinMs = this.fireHeld ? this.spinMs + delta : 0;
    } else {
      this.spinMs = 0;
    }

    const pressed =
      Phaser.Input.Keyboard.JustDown(this.keyL) ||
      Phaser.Input.Keyboard.JustDown(this.keyX);
    const spunUp = def.spinMs <= 0 || this.spinMs >= def.spinMs;
    const wantsShot = def.auto ? this.fireHeld && spunUp : pressed;
    if (wantsShot) {
      this.tryFire(time);
    } else if (pressed) {
      const ammo = this.carry.get(this.weaponId);
      const stats = this.weaponStats(this.weaponId);
      if (ammo && stats.magSize > 0 && ammo.mag <= 0) {
        this.sfx.play('empty');
      }
    }

    if (def.spinMs > 0 && this.fireHeld && this.spinMs > 0 && this.spinMs < def.spinMs) {
      this.sfx.play('minigunSpin');
    }

    const miniAmmo = this.carry.get('minigun');
    if (
      def.id === 'minigun' &&
      this.fireHeld &&
      spunUp &&
      miniAmmo &&
      miniAmmo.reserve > 0
    ) {
      this.juice.addShake(JUICE.shakeMinigun, 40);
    }

    if (this.reloading) {
      this.reloadLeft -= delta;
      if (this.reloadLeft <= 0) {
        this.finishReload();
      }
    }

    this.recoilMs = Math.max(0, this.recoilMs - delta);
    this.placeGun();
    this.updatePlayerPose();
    this.cullBullets();
    this.refreshHud();
  }

  private pollWeaponSwitch(): void {
    if (Phaser.Input.Keyboard.JustDown(this.keyQ)) {
      const owned = WEAPON_ORDER.filter((id) => this.carry.has(id));
      const index = owned.indexOf(this.weaponId);
      const next = owned[(index + 1) % owned.length];
      if (next) {
        this.equip(next);
      }
    }

    const slot = Phaser.Input.Keyboard.JustDown(this.key1)
      ? 1
      : Phaser.Input.Keyboard.JustDown(this.key2)
        ? 2
        : Phaser.Input.Keyboard.JustDown(this.key3)
          ? 3
          : 0;
    if (slot === 0) {
      return;
    }
    const picked = WEAPONS.find((weapon) => weapon.slot === slot && this.carry.has(weapon.id));
    if (picked) {
      this.equip(picked.id);
    }
  }

  private equip(id: WeaponId): void {
    if (!this.carry.has(id) || this.weaponId === id) {
      return;
    }
    this.weaponId = id;
    this.reloading = false;
    this.reloadLeft = 0;
    this.spinMs = 0;
    this.recoilMs = 0;
    this.refreshHud();
  }

  private tryFire(time: number): void {
    const def = weaponById(this.weaponId);
    const stats = this.weaponStats(this.weaponId);
    const ammo = this.carry.get(this.weaponId);
    if (!ammo || this.reloading) {
      return;
    }
    if (stats.magSize > 0 && ammo.mag <= 0) {
      if (ammo.reserve > 0) {
        this.startReload();
      } else {
        this.sfx.play('empty');
      }
      return;
    }
    if (stats.magSize <= 0 && ammo.reserve <= 0) {
      this.sfx.play('empty');
      return;
    }
    if (time < this.nextShotAt) {
      return;
    }
    if (!this.spawnBullet(def, stats.damage)) {
      return;
    }

    if (stats.magSize > 0) {
      ammo.mag -= 1;
    } else {
      ammo.reserve -= 1;
    }
    this.nextShotAt = time + stats.cooldownMs;
    this.recoilMs = def.recoilMs;
    this.refreshHud();
  }

  private startReload(): void {
    const stats = this.weaponStats(this.weaponId);
    const ammo = this.carry.get(this.weaponId);
    if (!ammo || stats.reloadMs <= 0 || this.reloading || ammo.mag >= stats.magSize) {
      return;
    }
    if (ammo.reserve <= 0) {
      return;
    }
    this.reloading = true;
    this.reloadLeft = stats.reloadMs;
    this.sfx.play('reload');
    this.refreshHud();
  }

  private finishReload(): void {
    const stats = this.weaponStats(this.weaponId);
    const ammo = this.carry.get(this.weaponId);
    this.reloading = false;
    this.reloadLeft = 0;
    if (!ammo) {
      this.refreshHud();
      return;
    }
    const need = stats.magSize - ammo.mag;
    if (ammo.reserve === Number.POSITIVE_INFINITY) {
      ammo.mag = stats.magSize;
    } else {
      const take = Math.min(need, ammo.reserve);
      ammo.reserve -= take;
      ammo.mag += take;
    }
    this.refreshHud();
  }

  private jumpHeld(): boolean {
    return this.cursors.space.isDown || this.keyK.isDown;
  }

  private jumpJustPressed(): boolean {
    return (
      Phaser.Input.Keyboard.JustDown(this.cursors.space) ||
      Phaser.Input.Keyboard.JustDown(this.keyK)
    );
  }

  private aimHeld(): boolean {
    return this.proofAimUp || this.cursors.up.isDown || this.keyW.isDown;
  }

  private updatePlayerPose(): void {
    const tex = this.aimHeld() ? 'player-aim-up' : 'player';
    if (this.player.texture.key !== tex) {
      this.player.setTexture(tex);
    }
  }

  /** Spawns one pooled bullet at the muzzle, flying the way the player faces or straight up. */
  private spawnBullet(def: ReturnType<typeof weaponById>, damage: number): boolean {
    const aimUp = this.aimHeld();
    const dir = this.player.flipX ? -1 : 1;
    let x: number;
    let y: number;
    if (aimUp) {
      x = Math.round(this.player.x + dir * 2);
      y = Math.round(this.player.y - 10);
    } else {
      x = Math.round(
        this.player.x + dir * (def.offsetX + def.gunW / 2 + BULLET_W / 2),
      );
      y = Math.round(this.player.y + def.offsetY);
      if (def.spreadPx > 0) {
        const pixels = 1 + Math.floor(Math.random() * def.spreadPx);
        y += Math.random() < 0.5 ? -pixels : pixels;
      }
    }
    const spawned = this.bullets.get(x, y, 'bullet') as Phaser.GameObjects.GameObject | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return false;
    }

    spawned.setDepth(4);
    spawned.setAngle(aimUp ? -90 : 0);
    spawned.setData('damage', damage);
    spawned.setData('vertical', aimUp);
    spawned.enableBody(true, x, y, true, true);
    const body = spawned.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      spawned.disableBody(true, true);
      return false;
    }
    body.setAllowGravity(false);
    if (aimUp) {
      body.setSize(BULLET_UP_BODY_W, BULLET_UP_BODY_H, true);
      body.setVelocity(0, -def.bulletSpeed);
    } else {
      body.setSize(BULLET_W, BULLET_H, true);
      body.setVelocity(dir * def.bulletSpeed, 0);
    }

    const flashDir: number | 'up' = aimUp ? 'up' : dir;
    const muzzleX = aimUp ? x : x - dir * 2;
    const muzzleY = aimUp ? y - 2 : y;
    if (def.id === 'deagle') {
      this.sfx.play('deagle');
      this.juice.muzzleFlash(muzzleX, muzzleY, JUICE.muzzleDeagle, flashDir);
      this.juice.addShake(JUICE.shakeDeagle, 90);
    } else if (def.id === 'ak47') {
      this.sfx.play('ak47');
      this.juice.muzzleFlash(muzzleX, muzzleY, JUICE.muzzleAk47, flashDir);
      this.juice.addShake(JUICE.shakeAk47, 50);
    } else {
      this.sfx.play('minigun');
      this.juice.muzzleFlash(muzzleX, muzzleY, JUICE.muzzleMinigun, flashDir);
      this.juice.addShake(JUICE.shakeMinigun, 35);
    }
    if (aimUp) {
      this.juice.ejectShellUp(
        Math.round(this.player.x - dir * 5),
        Math.round(this.player.y - 6),
        dir,
      );
    } else {
      this.juice.ejectShell(
        Math.round(this.player.x - dir * 4),
        Math.round(this.player.y + def.offsetY - 2),
        dir,
      );
    }
    return true;
  }

  private placeGun(): void {
    const def = weaponById(this.weaponId);
    const dir = this.player.flipX ? -1 : 1;
    const kick =
      this.recoilMs > def.recoilMs / 2 ? def.recoilPx : this.recoilMs > 0 ? 1 : 0;
    const spinning = def.spinMs > 0 && this.fireHeld && this.spinMs < def.spinMs;
    const wobble = spinning && Math.floor(this.time.now / 70) % 2 === 1 ? 1 : 0;
    if (this.gun.texture.key !== def.texture) {
      this.gun.setTexture(def.texture);
    }
    if (this.aimHeld()) {
      this.gun.setAngle(-90);
      this.gun.setFlipX(false);
      this.gun.setFlipY(false);
      this.gun.setPosition(
        Math.round(this.player.x + dir * 3),
        Math.round(this.player.y - 10 - kick),
      );
      return;
    }
    this.gun.setAngle(0);
    this.gun.setFlipX(dir < 0);
    this.gun.setPosition(
      Math.round(this.player.x + dir * (def.offsetX - kick)),
      Math.round(this.player.y + def.offsetY + wobble),
    );
  }

  private cullBullets(): void {
    const view = this.cameras.main.worldView;

    for (const child of this.bullets.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const vertical = child.getData('vertical') === true;
      const halfW = (vertical ? BULLET_UP_BODY_W : BULLET_W) / 2;
      const halfH = (vertical ? BULLET_UP_BODY_H : BULLET_H) / 2;
      const outsideWorld =
        child.x + halfW < 0 ||
        child.x - halfW > this.level.width ||
        child.y + halfH < 0 ||
        child.y - halfH > this.level.height;
      const outsideCamera =
        child.x + halfW < view.x ||
        child.x - halfW > view.right ||
        child.y + halfH < view.y ||
        child.y - halfH > view.bottom;
      if (outsideWorld || outsideCamera) {
        child.disableBody(true, true);
      }
    }
  }

  private ammoLabel(): string {
    const def = weaponById(this.weaponId);
    const stats = this.weaponStats(this.weaponId);
    const ammo = this.carry.get(this.weaponId);
    if (!ammo) {
      return def.name;
    }
    if (stats.magSize <= 0) {
      return `${def.name} ${ammo.reserve}`;
    }
    if (ammo.reserve === Number.POSITIVE_INFINITY) {
      return `${def.name} ${ammo.mag}/${stats.magSize}`;
    }
    return `${def.name} ${ammo.mag}/${ammo.reserve}`;
  }

  private refreshHud(): void {
    const def = weaponById(this.weaponId);
    const spinning = def.spinMs > 0 && this.fireHeld && this.spinMs < def.spinMs;
    const label = this.ammoLabel();
    const moneyLabel = `$${this.money}`;
    const heartBlink =
      this.heartsFlashLeft > 0 ? Math.floor(this.time.now / 80) % 2 : 0;
    const creditsBlink =
      this.creditsFlashLeft > 0 ? Math.floor(this.time.now / 80) % 2 : 0;
    const state = `${label}|${moneyLabel}|${this.reloading ? 1 : 0}|${spinning ? 1 : 0}|${this.health}|${this.score}|${this.muteHud}|${heartBlink}|${this.levelIndex}|${this.credits}|${creditsBlink}`;
    if (state === this.hudState) {
      return;
    }
    this.hudState = state;
    this.hud.clear();
    drawPixelText(this.hud, label, 6, 6, 0xf4f4f4);
    const heartsX = 8 + pixelTextWidth(label);
    const heartFlash = heartBlink === 1;
    for (let i = 0; i < MAX_HEALTH; i += 1) {
      this.drawHeart(heartsX + i * 9, 5, i < this.health, heartFlash);
    }
    const scoreLabel = `SCORE ${this.score}`;
    drawPixelText(
      this.hud,
      scoreLabel,
      GAME_WIDTH - 6 - pixelTextWidth(scoreLabel),
      6,
      0xf4f4f4,
    );
    drawPixelText(
      this.hud,
      moneyLabel,
      GAME_WIDTH - 6 - pixelTextWidth(moneyLabel),
      16,
      0xf2c14a,
    );
    if (this.reloading) {
      drawPixelText(this.hud, 'RELOADING', 6, 14, 0xf0c14a);
    } else if (spinning) {
      drawPixelText(this.hud, 'SPIN', 6, 14, 0xf0c14a);
    }
    if (this.levelIndex >= 2) {
      const creditsLabel = `CREDITS ${this.credits}`;
      const creditsColor = creditsBlink === 1 ? 0xffffff : 0x7ee0f2;
      drawPixelText(this.hud, creditsLabel, 6, 26, creditsColor);
    }
    if (this.muteHud.length > 0) {
      const muteY = this.levelIndex >= 2 ? 36 : 26;
      drawPixelText(this.hud, this.muteHud, GAME_WIDTH - 6 - pixelTextWidth(this.muteHud), muteY, 0x8aa0b5);
    }
  }

  /** 7×6 heart. Filled while that heart remains, dim once it is lost. */
  private drawHeart(x: number, y: number, filled: boolean, flash = false): void {
    let color = filled ? 0xe23d3d : 0x3a2c32;
    if (flash && filled) {
      color = 0xffffff;
    } else if (flash && !filled) {
      color = 0x8fce62;
    }
    this.hud.fillStyle(color, 1);
    this.hud.fillRect(x + 1, y, 2, 1);
    this.hud.fillRect(x + 4, y, 2, 1);
    this.hud.fillRect(x, y + 1, 7, 2);
    this.hud.fillRect(x + 1, y + 3, 5, 1);
    this.hud.fillRect(x + 2, y + 4, 3, 1);
    this.hud.fillRect(x + 3, y + 5, 1, 1);
  }

  private applyCampaignBoot(): void {
    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();
    const debugL2 = params.get('level') === '2';

    if (this.boot.fresh) {
      this.resetRun();
      if (debugL2) {
        this.levelIndex = 2;
        this.credits = LEVEL2_START_CREDITS;
      } else {
        this.levelIndex = 1;
      }
      return;
    }

    if (this.boot.levelIndex === 2 && typeof this.boot.score === 'number') {
      this.resetRun();
      this.levelIndex = 2;
      this.restoreCampaign(this.boot);
      return;
    }

    this.resetRun();
    if (debugL2) {
      this.levelIndex = 2;
      this.credits = LEVEL2_START_CREDITS;
    } else {
      this.levelIndex = 1;
    }
  }

  private restoreCampaign(boot: PlayBoot): void {
    this.score = boot.score ?? 0;
    this.money = boot.money ?? 0;
    if (boot.weaponId) {
      this.weaponId = boot.weaponId;
    }
    if (boot.carry) {
      this.carry = new Map();
      for (const id of WEAPON_ORDER) {
        const ammo = boot.carry[id];
        if (ammo) {
          this.carry.set(id, { mag: ammo.mag, reserve: ammo.reserve });
        }
      }
    }
    if (boot.upgrades) {
      this.upgrades = new Map();
      for (const id of WEAPON_ORDER) {
        const levels = boot.upgrades[id];
        if (levels) {
          this.upgrades.set(id, { ...levels });
        }
      }
    }
    this.credits =
      typeof boot.credits === 'number' ? boot.credits : LEVEL2_START_CREDITS;
  }

  private serializeCarry(): PlayBoot['carry'] {
    const out: PlayBoot['carry'] = {};
    for (const [id, ammo] of this.carry) {
      out[id] = { mag: ammo.mag, reserve: ammo.reserve };
    }
    return out;
  }

  private serializeUpgrades(): PlayBoot['upgrades'] {
    const out: PlayBoot['upgrades'] = {};
    for (const [id, levels] of this.upgrades) {
      out[id] = { ...levels };
    }
    return out;
  }

  private resetRun(): void {
    this.jumpCut = false;
    this.hudState = '';
    this.weaponId = 'deagle';
    this.upgrades = new Map([['deagle', emptyUpgrades()]]);
    this.money = 0;
    this.menuOpen = false;
    this.menuCursor = 0;
    this.carry = new Map([
      ['deagle', ammoFromEffective(PISTOL.magSize, PISTOL.reserve)],
    ]);
    this.reloading = false;
    this.reloadLeft = 0;
    this.nextShotAt = 0;
    this.recoilMs = 0;
    this.spinMs = 0;
    this.fireHeld = false;
    this.pickups = [];
    this.health = MAX_HEALTH;
    this.score = 0;
    this.gameOver = false;
    this.levelClear = false;
    this.invulnLeft = 0;
    this.knockbackLeft = 0;
    this.blinkAcc = 0;
    this.pending = [];
    this.flyers = [];
    this.pendingFlyers = [];
    this.bossBarKey = '';
    this.arenaLocked = false;
    this.endCard = 'none';
    this.soldierNavMetrics = resetSoldierNavMetrics();
    this.heartsFlashLeft = 0;
    this.creditsFlashLeft = 0;
    this.credits = 0;
    this.healthPackSprites = [];
    this.levelIndex = 1;
    this.theme = 'jungle';
    this.bossBarLabel = 'WALKER';
    this.camScrollY = 0;
    this.camTargetY = 0;
    this.wasOnGround = false;
  }

  private createEnemies(
    solids: Phaser.Physics.Arcade.StaticGroup,
    oneWays: Phaser.Physics.Arcade.StaticGroup,
  ): void {
    this.enemies = this.physics.add.group({
      defaultKey: 'enemy',
      allowGravity: true,
    });
    this.physics.add.collider(this.enemies, solids);
    this.physics.add.collider(this.enemies, oneWays);
    this.physics.add.overlap(this.bullets, this.enemies, (bullet, enemy) => {
      this.onBulletHitEnemy(bullet, enemy);
    });
    this.physics.add.overlap(this.player, this.enemies, (player, enemy) => {
      this.onEnemyTouch(player, enemy);
    });
  }

  /** Places each soldier once the player has walked close to that marker. */
  private updateSpawns(): void {
    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const spawn = this.pending[i];
      if (!spawn || this.player.x < spawn.x - SPAWN_LEAD) {
        continue;
      }
      if (this.spawnSoldier(spawn)) {
        this.pending.splice(i, 1);
      }
    }
  }

  /** Spawns one soldier standing on the surface recorded in the level. */
  private spawnSoldier(spawn: SpawnPoint): boolean {
    const x = spawn.x;
    const y = spawn.y - ENEMY_H / 2;
    const spawned = this.enemies.get(x, y, 'enemy') as Phaser.GameObjects.GameObject | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return false;
    }

    spawned.setDepth(4);
    spawned.clearTint();
    spawned.setData('dying', false);
    spawned.setData('hp', this.soldierHits);
    spawned.setData('flash', 0);
    spawned.setData('stand', spawn.stand);
    spawned.setFlipX(x > this.player.x);
    spawned.enableBody(true, x, y, true, true);
    const body = spawned.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      spawned.disableBody(true, true);
      return false;
    }
    body.setAllowGravity(true);
    body.setSize(ENEMY_BODY_W, ENEMY_BODY_H, false);
    body.setOffset((ENEMY_W - ENEMY_BODY_W) / 2, ENEMY_H - ENEMY_BODY_H);
    body.setCollideWorldBounds(true);
    return true;
  }

  private activeChaseSoldiers(): Phaser.Physics.Arcade.Sprite[] {
    const out: Phaser.Physics.Arcade.Sprite[] = [];
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        out.push(child);
      }
    }
    return out;
  }

  private updateEnemies(time: number, delta: number): void {
    for (const child of this.enemies.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      if (child.getData('dying') === true) {
        continue;
      }
      const body = child.body;
      if (!(body instanceof Phaser.Physics.Arcade.Body)) {
        continue;
      }
      if (child.getData('stand') === true) {
        body.setVelocityX(0);
        child.setFlipX(child.x > this.player.x);
        continue;
      }
      updateSoldierNav(
        child,
        body,
        this.player.x,
        this.player.y,
        this.level,
        delta,
        time,
        this.soldierNavMetrics,
        this.soldierSpeed,
      );
    }
  }

  private onBulletHitEnemy(bulletObj: OverlapTarget, enemyObj: OverlapTarget): void {
    const bullet = asSprite(bulletObj);
    const enemy = asSprite(enemyObj);
    if (!bullet || !enemy || !bullet.active) {
      return;
    }

    bullet.disableBody(true, true);
    if (!enemy.active || enemy.getData('dying') === true) {
      return;
    }

    const damage = readCount(bullet, 'damage', 1);
    const hp = readCount(enemy, 'hp', ENEMY_HITS) - damage;
    enemy.setData('hp', hp);
    if (hp > 0) {
      this.reactToHit(enemy, bullet);
      return;
    }

    this.killEnemy(enemy);
  }

  /**
   * A non-lethal hit. The soldier keeps chasing; the flash and the
   * one-or-two pixel shove are the only change.
   */
  private reactToHit(
    enemy: Phaser.Physics.Arcade.Sprite,
    bullet: Phaser.Physics.Arcade.Sprite,
  ): void {
    const body = enemy.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.x += bulletPushDir(bullet) * ENEMY_HIT_KNOCK_PX;
      body.updateCenter();
    }

    enemy.setTintFill(0xffffff);
    this.sfx.play('enemyHit');
    const token = readCount(enemy, 'flash', 0) + 1;
    enemy.setData('flash', token);
    this.time.delayedCall(ENEMY_HIT_FLASH_MS, () => {
      if (!enemy.scene || !enemy.active || enemy.getData('dying') === true) {
        return;
      }
      if (enemy.getData('flash') !== token) {
        return;
      }
      enemy.clearTint();
    });
  }

  /** Score, coins, and anything else that should run on every enemy kill. */
  private onEnemyDeath(enemy: Phaser.Physics.Arcade.Sprite): void {
    const burst = readCount(enemy, 'coinBurst', 1);
    const x = enemy.x;
    const y = enemy.y - 8;
    this.dropCoinBurst(x, y, burst);
    if (Math.random() < HEART_DROP_CHANCE) {
      this.spawnHomingLoot('heart', x, y);
    }
  }

  /** Any enemy type should call this once its health reaches zero. */
  private killEnemy(enemy: Phaser.Physics.Arcade.Sprite): void {
    this.onEnemyDeath(enemy);
    this.sfx.play('enemyDeath');
    this.juice.triggerHitStop();
    this.juice.deathPuff(enemy.x, enemy.y - 4);
    enemy.setData('dying', true);
    const body = enemy.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
      body.enable = false;
    }
    enemy.setTintFill(0xffffff);
    this.score += readCount(enemy, 'points', KILL_SCORE);
    this.refreshHud();

    this.time.delayedCall(ENEMY_DEATH_MS, () => {
      if (!enemy.scene || !enemy.active) {
        return;
      }
      enemy.clearTint();
      enemy.setData('dying', false);
      enemy.disableBody(true, true);
    });
  }

  private onEnemyTouch(playerObj: OverlapTarget, enemyObj: OverlapTarget): void {
    if (playerObj !== this.player || this.gameOver || this.levelClear || this.invulnLeft > 0) {
      return;
    }
    const enemy = asSprite(enemyObj);
    if (!enemy || !enemy.active || enemy.getData('dying') === true) {
      return;
    }

    this.hurtPlayer(enemy.x);
  }

  /** One heart, a shove away from `sourceX`, then a blink. Enemy shots use this too. */
  private hurtPlayer(sourceX: number): void {
    if (this.gameOver || this.levelClear || this.invulnLeft > 0) {
      return;
    }

    this.health -= 1;
    this.sfx.play('playerHurt');
    this.juice.addShake(JUICE.shakeHurt, 180);
    this.refreshHud();

    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      const dir = this.player.x < sourceX ? -1 : 1;
      body.setVelocity(dir * KNOCKBACK_X, KNOCKBACK_Y);
    }
    // Do not let the jump-cut rule shorten this hop.
    this.jumpCut = true;

    if (this.health <= 0) {
      this.onPlayerLethalDamage(this.player.x, this.player.y);
      return;
    }

    this.invulnLeft = INVULN_MS;
    this.knockbackLeft = KNOCKBACK_MS;
    this.blinkAcc = BLINK_MS;
  }

  /** Level 1 always game over; level 2+ spends a credit to continue when any remain. */
  private onPlayerLethalDamage(deathX: number, deathY: number): void {
    if (this.levelIndex >= 2 && this.credits > 0) {
      this.spendCreditAndRespawn(deathX, deathY);
      return;
    }
    this.enterGameOver();
  }

  private spendCreditAndRespawn(deathX: number, deathY: number): void {
    this.credits -= 1;
    this.creditsFlashLeft = 1400;
    this.health = MAX_HEALTH;
    this.sfx.play('playerHurt');
    this.juice.addShake(JUICE.shakeHurt * 0.9, 160);
    this.juice.flashWhite(140);
    this.showCreditContinueBanner();

    let x = deathX;
    let y = deathY;
    if (this.deathSpotUnsafe(deathX, deathY)) {
      const safe = this.findSafeRespawnBehind(deathX);
      x = safe.x;
      y = safe.y;
    } else {
      const col = Phaser.Math.Clamp(
        Math.floor(deathX / 16),
        0,
        this.level.surfaceY.length - 1,
      );
      const surface = this.level.surfaceY[col];
      if (typeof surface === 'number') {
        y = surface - 12;
      }
    }

    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(x, y);
      body.setVelocity(0, 0);
    }
    this.safeX = x;
    this.safeY = y;
    this.invulnLeft = CREDIT_RESPAWN_INVULN_MS;
    this.knockbackLeft = 0;
    this.jumpCut = true;
    this.blinkAcc = 0;
    this.player.setAlpha(1);
    this.gun.setAlpha(1);
    this.juice.respawnSparkle(x, y - 4);
    const maxScroll = Math.max(0, this.level.width - GAME_WIDTH);
    this.cameras.main.scrollX = Phaser.Math.Clamp(x - GAME_WIDTH / 2, 0, maxScroll);
    this.refreshHud();
  }

  private showCreditContinueBanner(): void {
    this.creditBannerGfx?.destroy();
    this.creditBannerLeft = CREDIT_CONTINUE_BANNER_MS;
    const lines = [
      { text: 'CONTINUE', color: 0x8fce62 },
      { text: `CREDITS ${this.credits}`, color: 0x7ee0f2 },
    ];
    const lineH = 12;
    const top = 78;
    let widest = 0;
    for (const line of lines) {
      widest = Math.max(widest, pixelTextWidth(line.text));
    }
    const panelW = widest + 20;
    const panelH = lines.length * lineH + 12;
    const panelX = Math.round((GAME_WIDTH - panelW) / 2);
    const panelY = top - 8;
    const g = this.add.graphics().setScrollFactor(0).setDepth(38);
    g.fillStyle(0x0e1016, 0.92);
    g.fillRect(panelX, panelY, panelW, panelH);
    g.lineStyle(1, 0xf4f4f4, 1);
    g.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line) {
        continue;
      }
      drawPixelText(
        g,
        line.text,
        Math.round((GAME_WIDTH - pixelTextWidth(line.text)) / 2),
        top + i * lineH,
        line.color,
      );
    }
    this.creditBannerGfx = g;
  }

  private deathSpotUnsafe(x: number, y: number): boolean {
    const feet = y + 12;
    if (feet > this.level.height - 16) {
      return true;
    }
    const col = Math.floor(x / 16);
    if (col < 0 || col >= this.level.surfaceY.length) {
      return true;
    }
    const surface = this.level.surfaceY[col];
    if (surface === null || surface === undefined) {
      return true;
    }
    if (this.playerOverlapsPit(x, feet)) {
      return true;
    }
    if (feet > surface + 20) {
      return true;
    }
    return false;
  }

  private playerOverlapsPit(x: number, feet: number): boolean {
    for (const pit of this.level.pits) {
      if (x < pit.x || x >= pit.x + pit.w) {
        continue;
      }
      if (feet >= pit.y) {
        return true;
      }
    }
    return false;
  }

  /** Walk left from the death column until footing exists outside pit triggers. */
  private findSafeRespawnBehind(deathX: number): { x: number; y: number } {
    let col = Math.floor(deathX / 16);
    col = Phaser.Math.Clamp(col, 0, this.level.surfaceY.length - 1);
    for (let c = col; c >= 0; c -= 1) {
      const surface = this.level.surfaceY[c];
      if (typeof surface !== 'number') {
        continue;
      }
      const x = c * 16 + 8;
      const y = surface - 12;
      if (!this.playerOverlapsPit(x, surface)) {
        return { x, y };
      }
    }
    return { x: this.safeX, y: this.safeY };
  }

  private updateInvuln(delta: number): void {
    if (this.invulnLeft <= 0) {
      return;
    }
    this.invulnLeft -= delta;
    this.blinkAcc += delta;
    while (this.blinkAcc >= BLINK_MS) {
      this.blinkAcc -= BLINK_MS;
      const alpha = this.player.alpha > 0.5 ? 0 : 1;
      this.player.setAlpha(alpha);
      this.gun.setAlpha(alpha);
    }
    if (this.invulnLeft <= 0) {
      this.invulnLeft = 0;
      this.blinkAcc = 0;
      this.player.setAlpha(1);
      this.gun.setAlpha(1);
    }
  }

  private enterGameOver(): void {
    if (this.menuOpen) {
      this.toggleUpgradeMenu();
    }
    this.settleHomingLoot();
    this.gameOver = true;
    this.invulnLeft = 0;
    this.knockbackLeft = 0;
    this.reloading = false;
    this.player.setAlpha(1);
    this.gun.setAlpha(1);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
    }
    this.physics.pause();
    this.sfx.play('gameOver');
    this.refreshHud();
    this.drawBanner([
      { text: 'GAME OVER', color: 0xe23d3d },
      { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
      { text: 'PRESS R TO RESTART', color: 0xf0c14a },
    ]);
  }

  private finishLevel(): void {
    if (this.levelIndex === 1) {
      this.enterAdvanceToLevel2();
    } else {
      this.enterYouWin();
    }
  }

  private pauseForCard(): void {
    if (this.menuOpen) {
      this.toggleUpgradeMenu();
    }
    this.settleHomingLoot();
    this.levelClear = true;
    this.invulnLeft = 0;
    this.knockbackLeft = 0;
    this.reloading = false;
    this.player.setAlpha(1);
    this.gun.setAlpha(1);
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
    }
    this.physics.pause();
    this.refreshHud();
  }

  private enterAdvanceToLevel2(): void {
    if (this.levelClear || this.gameOver) {
      return;
    }
    this.pauseForCard();
    this.endCard = 'advance';
    this.sfx.play('levelClear');
    this.drawBanner([
      { text: 'LEVEL 2', color: 0x7ee0f2 },
      { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
      { text: 'PRESS R/ENTER', color: 0xf0c14a },
    ]);
  }

  private enterYouWin(): void {
    if (this.levelClear || this.gameOver) {
      return;
    }
    this.pauseForCard();
    this.endCard = 'win';
    this.sfx.play('levelClear');
    this.drawBanner([
      { text: 'YOU WIN', color: 0x8fce62 },
      { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
      { text: 'PRESS R/ENTER FOR LEVEL 1', color: 0xf0c14a },
    ]);
  }

  private drawBanner(lines: readonly { text: string; color: number }[]): void {
    const lineH = 12;
    const top = 86;
    let widest = 0;
    for (const line of lines) {
      widest = Math.max(widest, pixelTextWidth(line.text));
    }
    const panelW = widest + 16;
    const panelH = lines.length * lineH + 10;
    const panelX = Math.round((GAME_WIDTH - panelW) / 2);
    const panelY = top - 10;

    const g = this.add.graphics().setScrollFactor(0).setDepth(30);
    g.fillStyle(0xf4f4f4, 1);
    g.fillRect(panelX, panelY, panelW, panelH);
    g.fillStyle(0x0e1016, 1);
    g.fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line) {
        continue;
      }
      drawPixelText(
        g,
        line.text,
        Math.round((GAME_WIDTH - pixelTextWidth(line.text)) / 2),
        top + i * lineH,
        line.color,
      );
    }
  }

  private createPits(): void {
    const zones = this.addStatic(this.level.pits, false);
    this.physics.add.overlap(this.player, zones, () => {
      this.hurtFromPit();
    });
    this.physics.add.overlap(this.enemies, zones, (enemy) => {
      const sprite = asSprite(enemy);
      if (!sprite || !sprite.active || sprite.getData('dying') === true) {
        return;
      }
      sprite.disableBody(true, true);
    });
  }

  /**
   * Last ground the player was actually standing on. A plank over a hole
   * and the bottom of a pit do not count, so a fall cannot save itself.
   */
  private rememberFooting(body: Phaser.Physics.Arcade.Body): void {
    if (!(body.blocked.down || body.touching.down)) {
      return;
    }
    const col = Math.floor(this.player.x / 16);
    const surface = this.level.surfaceY[col];
    if (surface === null || surface === undefined) {
      return;
    }
    const feet = this.player.y + 12;
    if (Math.abs(feet - surface) > 8) {
      return;
    }
    this.safeX = this.player.x;
    this.safeY = this.player.y;
  }

  private hurtFromPit(): void {
    if (this.gameOver || this.levelClear) {
      return;
    }
    // A second fall while blinking does not cost another heart, but the
    // player is still put back. Otherwise they drop out of the world.
    if (this.invulnLeft > 0) {
      this.putOnSafeGround();
      return;
    }
    this.health -= 1;
    this.refreshHud();
    if (this.health <= 0) {
      this.onPlayerLethalDamage(this.player.x, this.player.y);
      return;
    }
    this.invulnLeft = INVULN_MS;
    this.knockbackLeft = 0;
    this.jumpCut = true;
    this.blinkAcc = BLINK_MS;
    this.putOnSafeGround();
  }

  private putOnSafeGround(): void {
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(this.safeX, this.safeY);
    }
  }

  /** The flag stays at the back of the arena. The boss, not the flag, ends the level. */
  private createExit(): void {
    const tex = this.theme === 'yard' ? 'flag-yard' : 'flag';
    const flag = this.add.image(this.level.exit.x, this.level.exit.y, tex);
    flag.setOrigin(0.5, 1).setDepth(3);
  }

  private createFlyers(): void {
    this.pendingFlyers = levelDef(this.levelIndex).flyers.map((flyer) => ({ ...flyer }));
    this.flyerGroup = this.physics.add.group({
      defaultKey: 'flyer',
      allowGravity: false,
    });
    this.physics.add.overlap(this.bullets, this.flyerGroup, (bullet, flyer) => {
      this.onBulletHitEnemy(bullet, flyer);
    });
    this.physics.add.overlap(this.player, this.flyerGroup, (player, flyer) => {
      this.onEnemyTouch(player, flyer);
    });
  }

  private updateFlyers(time: number, delta: number): void {
    for (let i = this.pendingFlyers.length - 1; i >= 0; i -= 1) {
      const spec = this.pendingFlyers[i];
      if (!spec || this.player.x < spec.x - FLYER_LEAD) {
        continue;
      }
      const flyer = Flyer.spawn(this, this.flyerGroup, spec);
      if (!flyer) {
        continue;
      }
      this.flyers.push(flyer);
      this.pendingFlyers.splice(i, 1);
    }
    for (const flyer of this.flyers) {
      flyer.update(delta, time, this.player.x, this.player.y, this.flightFloor(flyer.sprite.x));
    }
  }

  /** Solid ground, or a plank when that column has one. Null over an open pit. */
  private flightFloor(x: number): number | null {
    const col = Math.floor(x / 16);
    if (col < 0 || col >= this.level.surfaceY.length) {
      return null;
    }
    const ground = this.level.surfaceY[col];
    let top: number | null = ground === undefined ? null : ground;
    const tileX = col * 16;
    for (const ledge of this.level.oneWays) {
      if (tileX < ledge.x || tileX >= ledge.x + ledge.w) {
        continue;
      }
      if (top === null || ledge.y < top) {
        top = ledge.y;
      }
    }
    return top;
  }

  private createBoss(
    solids: Phaser.Physics.Arcade.StaticGroup,
    oneWays: Phaser.Physics.Arcade.StaticGroup,
  ): void {
    ensureFoeShotTexture(this);
    ensureBossBombTexture(this);
    this.foeShots = this.physics.add.group({
      defaultKey: 'foe-shot',
      maxSize: 14,
      allowGravity: false,
    });
    this.bossBombs = this.physics.add.group({
      defaultKey: 'boss-bomb',
      maxSize: 4,
      allowGravity: true,
    });
    this.wireBulletTerrain(solids, this.foeShots);
    this.physics.add.overlap(this.foeShots, solids, (shot) => {
      const sprite = asSprite(shot);
      if (sprite?.active) {
        sprite.disableBody(true, true);
        this.spawnImpact(sprite.x, sprite.y);
      }
    });
    this.physics.add.overlap(this.foeShots, oneWays, (shot) => {
      const sprite = asSprite(shot);
      if (sprite?.active) {
        sprite.disableBody(true, true);
        this.spawnImpact(sprite.x, sprite.y);
      }
    });
    this.physics.add.overlap(this.foeShots, this.enemies, (shot) => {
      const sprite = asSprite(shot);
      if (sprite?.active) {
        sprite.disableBody(true, true);
      }
    });
    this.physics.add.overlap(this.player, this.foeShots, (_player, shot) => {
      const sprite = asSprite(shot);
      if (!sprite?.active) {
        return;
      }
      sprite.disableBody(true, true);
      this.hurtPlayer(sprite.x);
    });

    const terrainHitBomb = (bombObj: OverlapTarget): void => {
      const bomb = asSprite(bombObj);
      if (!bomb?.active || bomb.getData('done') === true) {
        return;
      }
      this.detonateBossBomb(bomb);
    };
    this.physics.add.overlap(this.bossBombs, solids, terrainHitBomb);
    this.physics.add.overlap(this.bossBombs, oneWays, terrainHitBomb);

    const def = levelDef(this.levelIndex);
    const sharedHooks = {
      onCollapse: () => {
        this.clearFoes();
      },
      onTelegraph: () => {
        this.sfx.play('bossTelegraph');
      },
      onBossHit: () => {
        this.sfx.play('enemyHit');
        this.juice.addShake(JUICE.shakeBossHit, 110);
      },
      onBossDying: () => {
        this.sfx.play('bossDeath');
        this.juice.addShake(JUICE.shakeBossDeath, 420);
      },
      onDefeated: (points: number) => {
        const burst = def.boss === 'gunship' ? BOSS_GUNSHIP_COIN_BURST : BOSS_COIN_BURST;
        this.dropCoinBurst(this.boss.sprite.x, this.boss.sprite.y, burst);
        this.spawnHomingLoot('heart', this.boss.sprite.x, this.boss.sprite.y - 4);
        this.score += points;
        this.refreshHud();
        this.finishLevel();
      },
    };

    if (def.boss === 'gunship') {
      this.boss = new GunshipBoss(this, this.arena, {
        fire: (sx, sy, vx, vy) => {
          this.spawnFoeShot(sx, sy, vx, vy);
        },
        dropBomb: (bx, by) => {
          this.spawnBossBomb(bx, by);
        },
        summonFlyers: (count) => {
          this.spawnArenaFlyers(count);
        },
        ...sharedHooks,
      });
    } else {
      const x = this.arena.x + this.arena.width - BOSS_W / 2 - 4;
      const y = this.arena.floorY - BOSS_H / 2;
      this.boss = new BossFight(this, x, y, {
        fire: (sx, sy, vx, vy) => {
          this.spawnFoeShot(sx, sy, vx, vy);
        },
        summon: () => {
          this.spawnArenaSoldiers(2);
        },
        ...sharedHooks,
      });
      this.physics.add.collider(this.enemies, this.boss.sprite);
    }

    this.physics.add.collider(this.player, this.boss.sprite);
    this.physics.add.overlap(this.boss.sprite, this.bullets, (_boss, bullet) => {
      const shot = asSprite(bullet);
      if (!shot?.active || shot === this.boss.sprite) {
        return;
      }
      if (!this.boss.absorb()) {
        return;
      }
      shot.disableBody(true, true);
    });
    this.physics.add.overlap(this.player, this.boss.sprite, () => {
      if (!this.boss.dangerous) {
        return;
      }
      this.hurtPlayer(this.boss.sprite.x);
    });

    this.bossBar = this.add.graphics().setScrollFactor(0).setDepth(22);
  }

  private spawnFoeShot(x: number, y: number, vx: number, vy: number): void {
    const shot = this.foeShots.get(x, y, 'foe-shot') as Phaser.GameObjects.GameObject | null;
    if (!(shot instanceof Phaser.Physics.Arcade.Sprite)) {
      return;
    }
    shot.setDepth(5);
    shot.enableBody(true, Math.round(x), Math.round(y), true, true);
    const body = shot.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      shot.disableBody(true, true);
      return;
    }
    body.setAllowGravity(false);
    body.setVelocity(vx, vy);
  }

  private spawnBossBomb(x: number, y: number): void {
    const bomb = this.bossBombs.get(x, y, 'boss-bomb') as Phaser.GameObjects.GameObject | null;
    if (!(bomb instanceof Phaser.Physics.Arcade.Sprite)) {
      return;
    }
    bomb.setDepth(5);
    bomb.setData('done', false);
    bomb.enableBody(true, Math.round(x), Math.round(y), true, true);
    const body = bomb.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      bomb.disableBody(true, true);
      return;
    }
    body.setAllowGravity(true);
    body.setVelocity(0, 100);
    body.setSize(6, 6, true);
    this.sfx.play('bombDrop');
  }

  private detonateBossBomb(bomb: Phaser.Physics.Arcade.Sprite): void {
    if (bomb.getData('done') === true) {
      return;
    }
    bomb.setData('done', true);
    const { x, y } = bomb;
    bomb.disableBody(true, true);
    this.sfx.play('bombExplode');
    this.juice.addShake(JUICE.shakeBossHit, 160);
    const blast = this.add.graphics().setDepth(7).setPosition(x, y);
    blast.fillStyle(0xfff0c4, 1);
    blast.fillCircle(0, 0, 14);
    blast.fillStyle(0xff5a32, 1);
    blast.fillCircle(0, 0, 8);
    this.tweens.add({
      targets: blast,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        blast.destroy();
      },
    });
    if (Math.hypot(this.player.x - x, this.player.y - y) < 28) {
      this.hurtPlayer(x);
    }
  }

  private cullBossBombs(): void {
    for (const child of this.bossBombs.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const body = child.body;
      if (body instanceof Phaser.Physics.Arcade.Body && body.blocked.down) {
        this.detonateBossBomb(child);
        continue;
      }
      if (child.y > this.level.height + 24) {
        child.disableBody(true, true);
      }
    }
  }

  private spawnArenaFlyers(count: number): void {
    const spots = [this.arena.x + 72, this.arena.x + 210];
    for (let i = 0; i < count; i += 1) {
      const x = spots[i] ?? this.arena.x + 140;
      const from: FlyerTrigger['from'] = this.player.x > x ? 'right' : 'left';
      const flyer = Flyer.spawn(this, this.flyerGroup, { x, y: 96, from });
      if (flyer) {
        this.flyers.push(flyer);
      }
    }
  }

  private soldiersInArena(): number {
    let count = 0;
    for (const child of this.enemies.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      if (child.getData('dying') === true || child.x < this.arena.x) {
        continue;
      }
      count += 1;
    }
    return count;
  }

  private spawnArenaSoldiers(count: number): void {
    const n = Math.min(count, Math.max(0, 2 - this.soldiersInArena()));
    const spots = [this.arena.x + 96, this.arena.x + 176];
    for (let i = 0; i < n; i += 1) {
      const spot = spots[i] ?? this.arena.x + 140;
      const x = Math.abs(this.player.x - spot) < 22 ? spot + 40 : spot;
      this.spawnSoldier({ x, y: this.arena.floorY, stand: false });
    }
  }

  /** Drop leftover shots and soldiers so the death flash cannot end the run. */
  private clearFoes(): void {
    for (const child of this.foeShots.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        child.disableBody(true, true);
      }
    }
    for (const child of this.bossBombs.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        child.disableBody(true, true);
      }
    }
    for (const child of this.enemies.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        child.disableBody(true, true);
      }
    }
    for (const flyer of this.flyers) {
      if (flyer.sprite.active) {
        flyer.sprite.disableBody(true, true);
      }
    }
    this.flyers = [];
  }

  private cullFoeShots(): void {
    const view = this.cameras.main.worldView;
    for (const child of this.foeShots.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const outside =
        child.x < view.x - 12 ||
        child.x > view.right + 12 ||
        child.y < -12 ||
        child.y > this.level.height + 12;
      if (outside) {
        child.disableBody(true, true);
      }
    }
  }

  private lockArena(): void {
    if (this.arenaLocked || this.gameOver || this.levelClear) {
      return;
    }
    if (this.player.x < this.arena.x + 20) {
      return;
    }
    this.arenaLocked = true;
    this.cameras.main.stopFollow();
    this.boss.activate();

    const height = this.level.height;
    const wall = this.add.rectangle(this.arena.x - 12, height / 2, 16, height);
    wall.setVisible(false);
    this.physics.add.existing(wall, true);
    const body = wall.body;
    if (body instanceof Phaser.Physics.Arcade.StaticBody) {
      body.updateFromGameObject();
    }
    this.physics.add.collider(this.player, wall);
    this.physics.add.collider(this.enemies, wall);
  }

  /**
   * Follow is off, so nothing else writes scroll. Step at least one pixel
   * or the camera's whole-pixel rounding stalls short of the arena.
   */
  private holdArenaCamera(): void {
    if (!this.arenaLocked) {
      return;
    }
    const cam = this.cameras.main;
    const target = this.arena.x;
    const deltaX = target - cam.scrollX;
    if (Math.abs(deltaX) <= 1) {
      cam.scrollX = target;
    } else {
      const step = Math.max(1, Math.round(Math.abs(deltaX) * 0.22));
      cam.scrollX += Math.sign(deltaX) * step;
    }
    cam.scrollY = 0;
    this.applyCameraShake(cam);
  }

  private applyCameraShake(camera: Phaser.Cameras.Scene2D.Camera): void {
    const shake = this.juice.cameraOffset();
    if (shake.x !== 0 || shake.y !== 0) {
      camera.scrollX = Math.round(camera.scrollX + shake.x);
      camera.scrollY = Math.round(camera.scrollY + shake.y);
    }
  }

  private drawBossBar(): void {
    const visible = this.boss.barVisible;
    const key = visible ? `${this.boss.health}:${this.boss.raging ? 1 : 0}` : '';
    if (key === this.bossBarKey) {
      return;
    }
    this.bossBarKey = key;
    this.bossBar.clear();
    if (!visible) {
      return;
    }

    const label = this.bossBarLabel;
    const barW = 84;
    const barH = 5;
    const gap = 3;
    const total = pixelTextWidth(label) + gap + barW;
    const left = Math.round((GAME_WIDTH - total) / 2);
    const barX = left + pixelTextWidth(label) + gap;
    const barY = 5;
    this.bossBar.fillStyle(0xf4f4f4, 1);
    this.bossBar.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    this.bossBar.fillStyle(0x2a2418, 1);
    this.bossBar.fillRect(barX, barY, barW, barH);
    const fillW = Math.round(barW * (this.boss.health / this.boss.maxHp));
    if (fillW > 0) {
      this.bossBar.fillStyle(this.boss.raging ? 0xe23d3d : 0x8fce62, 1);
      this.bossBar.fillRect(barX, barY, fillW, barH);
    }
    drawPixelText(this.bossBar, label, left, 5, 0xf4f4f4);
  }

  /**
   * Jumps and the trail stay in frame. The view eases down only when the
   * player is standing in the trench, well below where they started.
   */
  private holdCameraY(camera: Phaser.Cameras.Scene2D.Camera): void {
    const body = this.player.body;
    const grounded =
      body instanceof Phaser.Physics.Arcade.Body && (body.blocked.down || body.touching.down);
    if (grounded && !this.gameOver && !this.levelClear) {
      const drop = this.player.y - this.spawnCenterY;
      const maxScroll = Math.max(0, this.level.height - GAME_HEIGHT);
      if (drop > CAMERA_DROP) {
        this.camTargetY = Math.min(maxScroll, Math.round(drop - CAMERA_DROP_MARGIN));
      } else {
        this.camTargetY = 0;
      }
    }
    this.camScrollY += (this.camTargetY - this.camScrollY) * 0.12;
    camera.scrollY = Math.round(this.camScrollY);
  }

  private createHomingLoot(): void {
    this.homingLoot = this.physics.add.group({
      maxSize: 56,
      allowGravity: false,
    });
  }

  private createHealthPacks(): void {
    for (const pack of this.level.healthPacks) {
      const sprite = this.physics.add.sprite(pack.x, pack.y, 'heart-pack');
      sprite.setDepth(3);
      sprite.setData('baseY', pack.y);
      const body = sprite.body;
      if (body instanceof Phaser.Physics.Arcade.Body) {
        body.setAllowGravity(false);
        body.setSize(10, 10, true);
      }
      this.physics.add.overlap(this.player, sprite, () => {
        this.collectHealthPack(sprite);
      });
      this.healthPackSprites.push(sprite);
    }
  }

  private updateHealthPacks(): void {
    if (this.gameOver || this.levelClear) {
      return;
    }
    const t = this.time.now;
    for (const sprite of this.healthPackSprites) {
      if (!sprite.active) {
        continue;
      }
      const baseY = readCount(sprite, 'baseY', sprite.y);
      const y = baseY + Math.sin(t / 220) * 2;
      sprite.y = y;
      const body = sprite.body;
      if (body instanceof Phaser.Physics.Arcade.Body) {
        body.reset(sprite.x, y);
      }
      const dx = Math.abs(this.player.x - sprite.x);
      const dy = Math.abs(this.player.y + 4 - sprite.y);
      if (dx < 16 && dy < 40) {
        this.collectHealthPack(sprite);
      }
    }
  }

  private collectHealthPack(sprite: Phaser.Physics.Arcade.Sprite): void {
    if (!sprite.active || this.gameOver || this.levelClear) {
      return;
    }
    sprite.disableBody(true, true);
    sprite.setVisible(false);
    this.grantHeart(HEART_HEAL_AMOUNT);
  }

  private grantHeart(amount: number): void {
    if (this.health >= MAX_HEALTH) {
      this.score += HEART_FULL_SCORE_BONUS;
    } else {
      this.health = Math.min(MAX_HEALTH, this.health + amount);
      this.heartsFlashLeft = 320;
    }
    this.sfx.play('heal');
    this.refreshHud();
  }

  private dropCoinBurst(x: number, y: number, count: number): void {
    const n = Math.max(1, Math.floor(count));
    for (let i = 0; i < n; i += 1) {
      const spread = (i - (n - 1) / 2) * 5;
      const lift = (i % 2) * -3;
      this.spawnHomingLoot('coin', x + spread, y + lift);
    }
  }

  private spawnHomingLoot(kind: HomingLootKind, x: number, y: number): void {
    const tex = HOMING_TEXTURE[kind];
    const spawned = this.homingLoot.get(x, y, tex) as Phaser.GameObjects.GameObject | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return;
    }
    const now = this.time.now;
    spawned.setDepth(3);
    spawned.setAlpha(1);
    spawned.setData('kind', kind);
    spawned.setData('spawned', now);
    spawned.setData('speed', COIN_HOME_SPEED_START);
    if (kind === 'coin') {
      spawned.setData('value', COIN_VALUE);
    }
    spawned.enableBody(true, x, y, true, true);
    const body = spawned.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setAllowGravity(false);
      body.setVelocity((Math.random() - 0.5) * 30, -48 - Math.random() * 20);
    }
  }

  private collectHomingLoot(loot: Phaser.Physics.Arcade.Sprite): void {
    if (!loot.active) {
      return;
    }
    const kind = loot.getData('kind') as HomingLootKind | undefined;
    loot.disableBody(true, true);
    if (kind === 'heart') {
      this.grantHeart(HEART_HEAL_AMOUNT);
      return;
    }
    this.money += readCount(loot, 'value', COIN_VALUE);
    this.sfx.play('coin');
    this.refreshHud();
    if (this.menuOpen) {
      this.drawUpgradeMenu();
    }
  }

  /** Game over and level clear skip the homing tween; loot still lands. */
  private settleHomingLoot(): void {
    for (const child of this.homingLoot.getChildren()) {
      if (child instanceof Phaser.Physics.Arcade.Sprite && child.active) {
        this.collectHomingLoot(child);
      }
    }
  }

  private updateHomingLoot(time: number, delta: number): void {
    if (this.gameOver || this.levelClear) {
      return;
    }
    const scale = Math.min(delta, 50) / 1000;
    const targetX = this.player.x;
    const targetY = this.player.y - 4;

    for (const child of this.homingLoot.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const spawned = readCount(child, 'spawned', time);
      const age = time - spawned;
      const body = child.body;
      if (!(body instanceof Phaser.Physics.Arcade.Body)) {
        continue;
      }

      if (age < COIN_POP_MS) {
        child.setAlpha(1);
        continue;
      }

      body.setVelocity(0, 0);
      const dx = targetX - child.x;
      const dy = targetY - child.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        this.collectHomingLoot(child);
        continue;
      }

      let speed = readCount(child, 'speed', COIN_HOME_SPEED_START);
      speed = Math.min(COIN_HOME_SPEED_MAX, speed + COIN_HOME_ACCEL * scale);
      child.setData('speed', speed);
      const step = speed * scale;
      child.x += (dx / dist) * step;
      child.y += (dy / dist) * step;
      body.reset(child.x, child.y);
    }
  }

  private createUpgradeMenu(): void {
    this.menuGfx = this.add.graphics().setScrollFactor(0).setDepth(28).setVisible(false);
  }

  private toggleUpgradeMenu(): void {
    if (this.gameOver || this.levelClear) {
      return;
    }
    this.menuOpen = !this.menuOpen;
    if (this.menuOpen) {
      this.menuCursor = 0;
      this.physics.pause();
      this.time.timeScale = 0;
      this.menuGfx.setVisible(true);
      this.drawUpgradeMenu();
      this.sfx.play('shopOpen');
      return;
    }
    this.menuGfx.setVisible(false);
    this.menuGfx.clear();
    this.time.timeScale = 1;
    this.physics.resume();
    this.sfx.play('shopClose');
  }

  private pollUpgradeMenuKeys(): void {
    const toggle =
      Phaser.Input.Keyboard.JustDown(this.keyTab) ||
      Phaser.Input.Keyboard.JustDown(this.keyU);
    if (toggle) {
      this.toggleUpgradeMenu();
      return;
    }
    if (this.menuOpen && Phaser.Input.Keyboard.JustDown(this.keyEsc)) {
      this.toggleUpgradeMenu();
    }
  }

  private pollUpgradeMenuBuy(): void {
    const rows = this.upgradeRows();
    if (rows.length === 0) {
      return;
    }
    this.menuCursor = Phaser.Math.Clamp(this.menuCursor, 0, rows.length - 1);
    const up =
      Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
      Phaser.Input.Keyboard.JustDown(this.keyW);
    const down =
      Phaser.Input.Keyboard.JustDown(this.cursors.down) ||
      Phaser.Input.Keyboard.JustDown(this.keyS);
    if (up) {
      this.menuCursor = (this.menuCursor - 1 + rows.length) % rows.length;
      this.drawUpgradeMenu();
    }
    if (down) {
      this.menuCursor = (this.menuCursor + 1) % rows.length;
      this.drawUpgradeMenu();
    }
    const buy =
      Phaser.Input.Keyboard.JustDown(this.keyJ) ||
      Phaser.Input.Keyboard.JustDown(this.keyEnter);
    if (buy) {
      this.tryBuyUpgrade();
    }
  }

  private tryBuyUpgrade(): void {
    const rows = this.upgradeRows();
    const row = rows[this.menuCursor];
    if (!row) {
      return;
    }
    const def = weaponById(row.weaponId);
    const levels = levelsFor(this.upgrades, row.weaponId);
    const level = levels[row.kind];
    const cost = upgradeCost(row.kind, level + 1);
    if (level >= MAX_UPGRADE_LEVEL || this.money < cost) {
      this.sfx.play('shopDeny');
      return;
    }
    const prev = effectiveWeapon(def, levels);
    this.money -= cost;
    levels[row.kind] = level + 1;
    this.upgrades.set(row.weaponId, levels);
    const next = effectiveWeapon(def, levels);
    const ammo = this.carry.get(row.weaponId);
    if (ammo && row.kind === 'mag') {
      if (next.magSize > 0) {
        ammo.mag = Math.min(ammo.mag + (next.magSize - prev.magSize), next.magSize);
      } else {
        ammo.reserve = next.reserve;
      }
    }
    if (ammo && row.kind === 'reload' && this.weaponId === row.weaponId && this.reloading) {
      this.reloadLeft = next.reloadMs;
    }
    this.sfx.play('shopBuy');
    this.refreshHud();
    this.drawUpgradeMenu();
  }

  private drawUpgradeMenu(): void {
    const g = this.menuGfx;
    g.clear();
    const panelX = 16;
    const panelY = 36;
    const panelW = GAME_WIDTH - 32;
    const panelH = 152;
    g.fillStyle(0xf4f4f4, 1);
    g.fillRect(panelX, panelY, panelW, panelH);
    g.fillStyle(0x0e1016, 1);
    g.fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);

    const title = 'UPGRADES';
    drawPixelText(
      g,
      title,
      Math.round((GAME_WIDTH - pixelTextWidth(title)) / 2),
      panelY + 6,
      0x8fce62,
    );
    const money = `$${this.money}`;
    drawPixelText(g, money, panelX + panelW - 6 - pixelTextWidth(money), panelY + 6, 0xf2c14a);

    const rows = this.upgradeRows();
    let y = panelY + 22;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row) {
        continue;
      }
      const levels = levelsFor(this.upgrades, row.weaponId);
      const level = levels[row.kind];
      const next = level + 1;
      const cost = upgradeCost(row.kind, next);
      const maxed = level >= MAX_UPGRADE_LEVEL;
      const afford = !maxed && this.money >= cost;
      const picked = i === this.menuCursor;
      const name = weaponName(row.weaponId);
      const label = UPGRADE_LABEL[row.kind];
      const line = `${name} ${label} L${level}/${MAX_UPGRADE_LEVEL} ${maxed ? 'MAX' : cost}`;
      const color = maxed ? 0x5a5a5a : afford ? (picked ? 0xf0c14a : 0xf4f4f4) : 0x5a5a5a;
      if (picked) {
        g.fillStyle(0x2a3142, 1);
        g.fillRect(panelX + 4, y - 1, panelW - 8, 11);
      }
      drawPixelText(g, picked ? `> ${line}` : `  ${line}`, panelX + 8, y, color);
      y += 12;
      if (y > panelY + panelH - 18) {
        break;
      }
    }

    const hint = 'W/S  J BUY  TAB/U CLOSE';
    drawPixelText(
      g,
      hint,
      Math.round((GAME_WIDTH - pixelTextWidth(hint)) / 2),
      panelY + panelH - 12,
      0x8aa0b5,
    );
  }

  /** R or Enter rebuilds the scene. Reload is not handled on this path. */
  private pollRestart(): void {
    const restart =
      Phaser.Input.Keyboard.JustDown(this.keyR) ||
      Phaser.Input.Keyboard.JustDown(this.keyEnter);
    if (!restart) {
      return;
    }
    if (this.endCard === 'advance') {
      this.scene.restart({
        levelIndex: 2,
        score: this.score,
        money: this.money,
        weaponId: this.weaponId,
        carry: this.serializeCarry(),
        upgrades: this.serializeUpgrades(),
        credits: LEVEL2_START_CREDITS,
      });
      return;
    }
    this.scene.restart({ fresh: true });
  }
}
