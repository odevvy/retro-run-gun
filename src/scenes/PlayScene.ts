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
import {
  BossArenaIntro,
  gunshipEntranceSpec,
  walkerEntranceSpec,
} from '../boss/bossArenaIntro';
import type { BossController } from '../boss/bossController';
import { BossFight, BOSS_H, BOSS_W, ensureFoeShotTexture } from '../boss/bossFight';
import {
  BOSS_INTRO_BANNER_FONT_SIZE,
  bossIntroBannerY,
} from '../boss/bossIntroProof';
import {
  bossBarCaptionY,
  bossBarHorizontalLayout,
  BOSS_BAR_FONT_SIZE,
  BOSS_BAR_H,
  BOSS_BAR_W,
} from '../boss/bossBarLayout';
import { ensureBossBombTexture, GUNSHIP_CRUISE_Y, GunshipBoss } from '../boss/gunshipBoss';
import { Flyer, FLYER_LEAD } from '../enemies/flyer';
import {
  resetSoldierNavMetrics,
  soldierNavSnapshot,
  resetSoldierNavState,
  updateSoldierNav,
  type SoldierNavMetrics,
} from '../enemies/soldierNav';
import { buildLevel } from '../levels/buildLevel';
import { levelDef, type LevelTheme } from '../levels/catalog';
import { placeLevelTrees, type PlacedTree } from '../levels/placeTrees';
import type { BossArena, BuiltLevel, FlyerTrigger, Rect, SpawnPoint, TileKind } from '../levels/types';
import { addGameText, gameTextWidth, SILKSCREEN_SIZE } from '../gameText';
import {
  bannerLineStep,
  bannerPanelHeight,
  BANNER_PAD_Y,
  measureBannerPadding,
  type BannerPaddingMetrics,
} from '../ui/borderedPanel';
import { refreshPlayHud } from './play/hud';
import { attachPlayProof, readDebugStartLevel2 } from '#proof-runtime';
import { playWeaponStats } from './play/playWeaponStats';
import {
  createPlayUpgradeMenu,
  drawPlayUpgradeMenu,
  pollPlayUpgradeMenuBuy,
  pollPlayUpgradeMenuKeys,
  togglePlayUpgradeMenu,
} from './play/upgradeMenu';
import { registerPlaceholderTextures } from '../textures/placeholderTextures';
import {
  FLYER_SHEET_KEY,
  GUARD_SHEET_KEY,
  SOLDIER_SHEET_KEY,
  updateGuardAnim,
  updateSoldierAnim,
} from '../textures/enemySprites';
import { weaponGripOriginNorm } from '../textures/gunGripCanvasProof';
import {
  GUN_ANCHOR_BASE,
  PLAYER_FRAMES,
  PLAYER_H,
  PLAYER_SHEET_KEY,
  PLAYER_W,
  playerGunAnchor,
  playerSpriteBottomPaddingPx,
} from '../textures/playerSprites';
import { measureBootGrassCanvasGap } from './play/playerGroundCanvas';
import { configurePlayerPhysicsBody } from './play/playerPhysicsBody';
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
  FLYER_MAX_ALIVE_BOSS,
  FLYER_MAX_ALIVE_L2,
  FLYER_SPAWN_INTERVAL_BOSS_MS,
  FLYER_SPAWN_INTERVAL_L2_MS,
} from '../tuning';
import { GameSfx } from '../audio/gameSfx';
import { JUICE } from '../juice/juiceConfig';
import { JuiceFx } from '../juice/juiceFx';
import {
  effectiveWeapon,
  emptyUpgrades,
  levelsFor,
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
  private playerOneWayCollider!: Phaser.Physics.Arcade.Collider;
  private dropThroughUntil = 0;
  private dropThroughPlankTop = 0;
  private muteHud = '';
  /** True after an early jump release has already shortened this hop. */
  private jumpCut = false;
  private gun!: Phaser.GameObjects.Image;
  private bullets!: Phaser.Physics.Arcade.Group;
  private hud!: Phaser.GameObjects.Graphics;
  hudLabels!: Phaser.GameObjects.Container;
  hudLayoutMetrics!: import('./play/hud').HudLayoutMetrics;
  lastBannerPadding: BannerPaddingMetrics | null = null;
  menuLabels!: Phaser.GameObjects.Container;
  private bossBarCaption!: Phaser.GameObjects.BitmapText;
  private hudState = '';
  private weaponId: WeaponId = 'deagle';
  private carry = new Map<WeaponId, WeaponAmmo>();
  private ownedWeaponIds: WeaponId[] = ['deagle'];
  lastUpgradeMenuLayout: {
    panelX: number;
    panelY: number;
    panelW: number;
    panelH: number;
    innerBottom: number;
    minPad: number;
  } | null = null;
  menuProofHideSelection = false;
  lastUpgradeMenuV15Layout: {
    deagleHeaderLineY: number | null;
    deagleIconY: number | null;
    selectedRowLineY: number | null;
  } | null = null;
  private readonly impactPool: Phaser.GameObjects.Graphics[] = [];
  private benchFrameDeltas: number[] = [];
  private benchSampling = false;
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
  private creditBannerTimer: Phaser.Time.TimerEvent | null = null;
  private endPanelGfx: Phaser.GameObjects.Graphics | null = null;
  private endPanelTexts: Phaser.GameObjects.BitmapText[] = [];
  /** Proof-only: spawnBullet treats W/Up as held without keyboard. */
  private proofAimUp = false;
  /** Keeps aim-up gun pose during proof screenshots and contact sheets. */
  private proofGunAimUpLocked = false;
  private money = 0;
  private upgrades = new Map<WeaponId, UpgradeLevels>();
  private menuOpen = false;
  private menuGfx!: Phaser.GameObjects.Graphics;
  private menuCursor = 0;
  menuScrollY = 0;
  private enemies!: Phaser.Physics.Arcade.Group;
  private health = MAX_HEALTH;
  private score = 0;
  private gameOver = false;
  private levelClear = false;
  private invulnLeft = 0;
  private knockbackLeft = 0;
  private blinkAcc = 0;
  private level!: BuiltLevel;
  placedTrees: PlacedTree[] = [];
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
  private flyerSpawnCooldownMs = 0;
  private arenaFlyerQueue = 0;
  private arenaFlyerSpot = 0;
  private flyerGroup!: Phaser.Physics.Arcade.Group;
  private boss!: BossController;
  private foeShots!: Phaser.Physics.Arcade.Group;
  private bossBombs!: Phaser.Physics.Arcade.Group;
  private bossBar!: Phaser.GameObjects.Graphics;
  private bossBarKey = '';
  private arenaLocked = false;
  /** Level trigger spawns only (not boss arena summons). */
  private levelSpawnSoldierCount = 0;
  private readonly bossArenaIntro = new BossArenaIntro();
  private bossIntroBannerStrip!: Phaser.GameObjects.Graphics;
  private bossIntroBannerLayer!: Phaser.GameObjects.Container;
  private proofBossV1Overlay: Phaser.GameObjects.BitmapText | null = null;
  private bossIntroActivated = false;
  private bossHomeX = 0;
  private bossHomeY = 0;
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
    createPlayUpgradeMenu(this);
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
      const maxScroll = Math.max(0, this.level.width - GAME_WIDTH);
      const ideal = Phaser.Math.Clamp(this.player.x - GAME_WIDTH / 2, 0, maxScroll);
      followed.scrollX = Math.floor(ideal);
      this.holdCameraY(followed);
      this.applyCameraShake(followed);
      this.snapCameraPixels(followed);
    };
    camera.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, onFollow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      camera.off(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, onFollow);
    });
    attachPlayProof(this, {
      prepEnemyMarkerFromProof: (markerX) => this.prepEnemyMarkerFromProof(markerX),
      prepFlatChaseProbeFromProof: (x) => this.prepFlatChaseProbeFromProof(x),
      reportStuckWatch: () => this.reportStuckWatch(),
      proofWallShot: () => this.proofWallShot(),
      proofAimUpShot: () => this.proofAimUpShot(),
      activeChaseSoldiers: () => this.activeChaseSoldiers(),
    });
    this.retainPlaySplitBindings();
  }

  /** Keeps HUD / upgrade modules able to read scene fields without widening visibility. */
  private retainPlaySplitBindings(): void {
    void [
      this.hud,
      this.hudState,
      this.muteHud,
      this.ownedWeaponIds,
      this.menuGfx,
      this.menuCursor,
      this.keyTab,
      this.keyU,
      this.keyEsc,
      this.keyJ,
      this.keyS,
    ];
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
    if (this.benchSampling) {
      this.benchFrameDeltas.push(delta);
    }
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
    if (this.gameOver || this.levelClear) {
      this.pollRestart();
      return;
    }

    this.pollMute();
    if (this.juice.consumeHitStop(delta)) {
      return;
    }

    pollPlayUpgradeMenuKeys(this);

    if (this.menuOpen) {
      pollPlayUpgradeMenuBuy(this);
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
      this.pollDropThrough(body);
      this.applyMove(body);
      this.updateDropThroughCollider();
    }

    this.updatePlayerAnim(body);
    this.placeGun();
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
    this.updateBossArenaIntro(delta);
    if (!this.bossArenaIntro.isActive) {
      this.boss.update(delta, time, this.player.x, this.player.y);
    }
    this.drawBossBar();
    this.cullFoeShots();
    this.cullBossBombs();
    if (this.gameOver || this.levelClear) {
      return;
    }
    this.updateWeapon(time, delta);
  }

  syncOwnedWeapons(): void {
    this.ownedWeaponIds = WEAPON_ORDER.filter((id) => this.carry.has(id));
  }

  listOwnedWeaponIds(): WeaponId[] {
    this.syncOwnedWeapons();
    return this.ownedWeaponIds;
  }

  weaponStats(id: WeaponId) {
    return playWeaponStats(this.upgrades, id);
  }

  private playerFeetY(): number {
    return this.player.y + PLAYER_H / 2;
  }

  private movementProofStartX = 0;
  private movementProofGroundY = 0;
  private proofMovementSandbox = false;

  private clearLivingEnemiesForProof(): void {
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
  }

  private prepMovementProofCommon(worldX: number): void {
    this.proofMovementSandbox = true;
    this.dismissEndPanel();
    this.gameOver = false;
    this.levelClear = false;
    this.endCard = 'none';
    this.health = MAX_HEALTH;
    this.invulnLeft = 0;
    this.knockbackLeft = 0;
    this.blinkAcc = 0;
    this.player.setAlpha(1);
    this.gun.setAlpha(1);
    this.physics.resume();
    this.time.timeScale = 1;
    this.clearLivingEnemiesForProof();
    this.refreshHud();
    this.proofTeleport(worldX, null);
    this.movementProofStartX = this.player.x;
    this.movementProofGroundY = this.walkableTopUnderFeet();
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
    }
  }

  /** Playwright: fixed camera at spawn column. */
  proofPrepMovementRegression(): void {
    this.prepMovementProofCommon(720);
    const cam = this.cameras.main;
    cam.setZoom(1);
    cam.setScroll(
      Phaser.Math.Clamp(this.player.x - GAME_WIDTH / 2, 0, Math.max(0, this.level.width - GAME_WIDTH)),
      0,
    );
    cam.stopFollow();
  }

  /** Webm demo: follow camera, no enemies, no damage. */
  proofPrepMovementVideo(atX = 720): void {
    this.prepMovementProofCommon(atX);
    const cam = this.cameras.main;
    cam.setZoom(1);
    cam.startFollow(this.player, true, 1, 0);
    cam.setScroll(
      Phaser.Math.Clamp(this.player.x - GAME_WIDTH / 2, 0, Math.max(0, this.level.width - GAME_WIDTH)),
      0,
    );
  }

  proofStopMovement(): void {
    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
    }
  }

  proofMovementDeltaX(): number {
    return this.player.x - this.movementProofStartX;
  }

  proofMovementGroundY(): number {
    return this.movementProofGroundY;
  }

  private walkableTopUnderFeet(): number {
    const feet = this.playerFeetY();
    const col = Math.floor(this.player.x / 16);
    const candidates: number[] = [];
    const surface = this.level.surfaceY[col];
    if (typeof surface === 'number') {
      candidates.push(surface);
    }
    for (const rect of this.level.oneWays) {
      if (this.player.x < rect.x - 2 || this.player.x > rect.x + rect.w + 2) {
        continue;
      }
      candidates.push(rect.y);
    }
    if (candidates.length === 0) {
      return this.proofGroundSurfaceY();
    }
    let best = candidates[0];
    let bestDist = Math.abs(feet - best);
    for (let i = 1; i < candidates.length; i += 1) {
      const y = candidates[i];
      const dist = Math.abs(feet - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = y;
      }
    }
    return best;
  }

  proofWalkableSurfaceY(): number {
    return this.walkableTopUnderFeet();
  }

  proofFeetPenetrationPx(): number {
    return this.playerFeetY() - this.walkableTopUnderFeet();
  }

  /** Proof: stand on the upper of two stacked one-way planks in level 2. */
  prepPlankDropProof(): void {
    const planks = [...this.level.oneWays].sort((a, b) => a.y - b.y);
    for (const upper of planks) {
      const midX = upper.x + upper.w / 2;
      let lowerFeet: number | null = null;
      for (const lower of planks) {
        if (lower.y <= upper.y + 2) {
          continue;
        }
        if (midX < lower.x || midX > lower.x + lower.w) {
          continue;
        }
        lowerFeet = lowerFeet === null ? lower.y : Math.min(lowerFeet, lower.y);
      }
      if (lowerFeet === null) {
        continue;
      }
      this.dropThroughUntil = 0;
      this.playerOneWayCollider.active = true;
      this.proofTeleport(midX, upper.y);
      const cam = this.cameras.main;
      cam.setScroll(
        Phaser.Math.Clamp(midX - GAME_WIDTH / 2, 0, Math.max(0, this.level.width - GAME_WIDTH)),
        0,
      );
      cam.stopFollow();
      return;
    }
    throw new Error('No stacked one-way planks for drop proof');
  }

  proofPlayerFeetY(): number {
    return this.playerFeetY();
  }

  /** Proof: set weapon + animation frame and refresh gun placement. */
  proofPlayerPoseFrame(frameIndex: number): void {
    const clamped = Phaser.Math.Clamp(frameIndex, 0, PLAYER_FRAMES.length - 1);
    this.player.setFrame(clamped);
    this.player.anims.stop();
    this.placeGun();
  }

  proofPlayerGroundGapPx(): number {
    return playerSpriteBottomPaddingPx(this.playerFrameIndex());
  }

  proofSnapPlayerFeetForCanvas(): void {
    const col = Phaser.Math.Clamp(
      Math.floor(this.player.x / 16),
      0,
      this.level.surfaceY.length - 1,
    );
    const top = this.level.surfaceY[col];
    if (typeof top === 'number') {
      this.player.y = top - PLAYER_H / 2;
    }
  }

  proofBootGrassCanvasGap() {
    return measureBootGrassCanvasGap(this, this.player, this.proofGroundSurfaceY());
  }

  /** Subpixel center triggers a 1px canvas gap (used to prove the checker). */
  proofProbeSubpixelFootFloat() {
    const top = this.proofGroundSurfaceY();
    this.player.y = top - PLAYER_H / 2 - 1;
    return measureBootGrassCanvasGap(this, this.player, top);
  }

  proofGroundSurfaceY(): number {
    const col = Phaser.Math.Clamp(
      Math.floor(this.player.x / 16),
      0,
      this.level.surfaceY.length - 1,
    );
    return this.level.surfaceY[col] ?? this.player.y + 12;
  }

  proofGunPoseFrame(weaponId: WeaponId, frameIndex: number): void {
    if (this.carry.has(weaponId)) {
      this.equip(weaponId);
    }
    const clamped = Phaser.Math.Clamp(frameIndex, 0, PLAYER_FRAMES.length - 1);
    this.player.setFrame(clamped);
    const aimUpPose = PLAYER_FRAMES[clamped]?.id === 'aimUp';
    this.proofGunAimUpLocked = aimUpPose;
    this.proofAimUp = aimUpPose;
    this.placeGun();
    this.proofAimUp = false;
    if (!aimUpPose) {
      this.proofGunAimUpLocked = false;
    }
  }

  proofClearGunPoseLock(): void {
    this.proofGunAimUpLocked = false;
  }

  private standingOnOneWay(): import('../levels/types').Rect | null {
    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      return null;
    }
    if (!(body.blocked.down || body.touching.down)) {
      return null;
    }
    const feet = this.playerFeetY();
    for (const rect of this.level.oneWays) {
      if (this.player.x < rect.x - 1 || this.player.x > rect.x + rect.w + 1) {
        continue;
      }
      if (Math.abs(feet - rect.y) <= 4) {
        return rect;
      }
    }
    return null;
  }

  private pollDropThrough(body: Phaser.Physics.Arcade.Body): void {
    const pressed =
      Phaser.Input.Keyboard.JustDown(this.keyS) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.down);
    if (!pressed) {
      return;
    }
    const plank = this.standingOnOneWay();
    if (!plank) {
      return;
    }
    this.playerOneWayCollider.active = false;
    this.dropThroughUntil = this.time.now + 200;
    this.dropThroughPlankTop = plank.y;
    body.setVelocityY(Math.max(body.velocity.y, 90));
  }

  private updateDropThroughCollider(): void {
    if (this.playerOneWayCollider.active) {
      return;
    }
    if (
      this.time.now >= this.dropThroughUntil ||
      this.playerFeetY() > this.dropThroughPlankTop + 4
    ) {
      this.playerOneWayCollider.active = true;
    }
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
    registerPlaceholderTextures(this);
  }


  private createBackdrop(): void {
    const treeScroll = 0.3;
    if (this.theme === 'jungle') {
      this.placedTrees = placeLevelTrees(this, this.level, {
        scrollFactor: treeScroll,
        startCol: 2,
        stepCol: 9,
        withCrates: true,
      });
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
    this.placedTrees = [];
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
    this.player = this.physics.add.sprite(
      this.level.player.x,
      this.spawnCenterY,
      PLAYER_SHEET_KEY,
      0,
    );
    this.player.play('player-idle');
    this.player.setName('__play_player__');
    this.player.setCollideWorldBounds(true);
    this.player.setMaxVelocity(RUN_SPEED, 800);
    this.player.setDepth(5);
    this.safeX = this.player.x;
    this.safeY = this.player.y;

    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error('Player is missing an arcade body');
    }
    configurePlayerPhysicsBody(body);

    this.physics.add.collider(this.player, solids);
    this.playerOneWayCollider = this.physics.add.collider(this.player, oneWays);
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
    this.placeGun();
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
    this.gun = this.add
      .image(0, 0, PISTOL.texture)
      .setOrigin(0.5, 0.5)
      .setDepth(6)
      .setName('__play_gun__');
    this.placeGun();

    this.hud = this.add.graphics().setScrollFactor(0).setDepth(20);
    this.hudLabels = this.add.container(0, 0).setScrollFactor(0).setDepth(21);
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

  private acquireImpactGfx(): Phaser.GameObjects.Graphics {
    const pooled = this.impactPool.pop();
    if (pooled) {
      pooled.clear();
      pooled.setAlpha(1);
      pooled.setScale(1);
      pooled.setVisible(true);
      return pooled;
    }
    return this.add.graphics().setDepth(8);
  }

  private releaseImpactGfx(puff: Phaser.GameObjects.Graphics): void {
    puff.setVisible(false);
    if (this.impactPool.length < 24) {
      this.impactPool.push(puff);
    } else {
      puff.destroy();
    }
  }

  private spawnImpact(x: number, y: number): void {
    const puff = this.acquireImpactGfx().setPosition(x, y);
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
        this.releaseImpactGfx(puff);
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
    this.syncOwnedWeapons();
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
    return (
      this.proofAimUp ||
      this.proofGunAimUpLocked ||
      this.cursors.up.isDown ||
      this.keyW.isDown
    );
  }

  private playPlayerAnim(key: string): void {
    if (this.player.anims.currentAnim?.key !== key) {
      this.player.play(key, true);
    }
  }

  private shootPoseActive(): boolean {
    if (this.recoilMs > 0) {
      return true;
    }
    if (!this.fireHeld || this.reloading) {
      return false;
    }
    const def = weaponById(this.weaponId);
    if (def.spinMs > 0 && this.spinMs < def.spinMs) {
      return false;
    }
    const ammo = this.carry.get(this.weaponId);
    if (!ammo) {
      return false;
    }
    if (def.id === 'minigun') {
      return ammo.reserve > 0;
    }
    return false;
  }

  private updatePlayerAnim(body: Phaser.Physics.Arcade.Body): void {
    const onGround = body.blocked.down || body.touching.down;
    const moving = Math.abs(body.velocity.x) > 8;
    if (this.aimHeld()) {
      this.playPlayerAnim('player-aim-up');
      return;
    }
    if (!onGround) {
      const vy = body.velocity.y;
      const key =
        vy < -60 ? 'player-jump-up' : vy > 60 ? 'player-jump-fall' : 'player-jump-mid';
      this.playPlayerAnim(key);
      return;
    }
    if (this.shootPoseActive()) {
      this.playPlayerAnim('player-shoot');
      return;
    }
    if (moving) {
      this.playPlayerAnim('player-run');
      return;
    }
    this.playPlayerAnim('player-idle');
  }

  /** Spawns one pooled bullet at the muzzle, flying the way the player faces or straight up. */
  private spawnBullet(def: ReturnType<typeof weaponById>, damage: number): boolean {
    const aimUp = this.aimHeld();
    const dir = this.player.flipX ? -1 : 1;
    let x: number;
    let y: number;
    if (aimUp) {
      const anchor = playerGunAnchor(this.playerFrameIndex());
      const tlX = this.player.x - PLAYER_W / 2;
      const tlY = this.player.y - PLAYER_H / 2;
      const gripX = dir > 0 ? tlX + anchor.gunX : tlX + (PLAYER_W - anchor.gunX);
      const gripY = tlY + anchor.gunY;
      x = Math.round(gripX);
      y = Math.round(gripY - def.gunW);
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

  private playerFrameIndex(): number {
    const cutX = this.player.frame?.cutX;
    if (typeof cutX === 'number' && cutX >= 0) {
      return Math.floor(cutX / PLAYER_W);
    }
    return this.player.anims.currentFrame?.index ?? 0;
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
    const frameIndex = this.playerFrameIndex();
    const anchor = playerGunAnchor(frameIndex);
    const poseDx = anchor.gunX - GUN_ANCHOR_BASE.gunX;
    const poseDy = anchor.gunY - GUN_ANCHOR_BASE.gunY;
    if (this.aimHeld()) {
      const gripNorm = weaponGripOriginNorm(def);
      const tlX = this.player.x - PLAYER_W / 2;
      const tlY = this.player.y - PLAYER_H / 2;
      const gripX =
        dir > 0 ? tlX + anchor.gunX : tlX + (PLAYER_W - anchor.gunX);
      const gripY = tlY + anchor.gunY - kick;
      this.gun.setOrigin(gripNorm.ox, gripNorm.oy);
      this.gun.setAngle(-90);
      this.gun.setFlipX(false);
      this.gun.setFlipY(false);
      this.gun.setDepth(7);
      this.gun.setPosition(Math.round(gripX), Math.round(gripY));
      return;
    }
    this.gun.setOrigin(0.5, 0.5);
    this.gun.setDepth(6);
    this.gun.setAngle(0);
    this.gun.setFlipX(dir < 0);
    this.gun.setPosition(
      Math.round(this.player.x + dir * (def.offsetX - kick + poseDx)),
      Math.round(this.player.y + def.offsetY + poseDy + wobble),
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

  refreshHud(): void {
    refreshPlayHud(this);
  }

  private applyCampaignBoot(): void {
    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();
    const debugL2 = readDebugStartLevel2(params);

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
    this.syncOwnedWeapons();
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
    this.flyerSpawnCooldownMs = 0;
    this.arenaFlyerQueue = 0;
    this.arenaFlyerSpot = 0;
    this.bossBarKey = '';
    this.arenaLocked = false;
    this.bossArenaIntro.stop();
    if (this.bossIntroBannerLayer) {
      this.setBossIntroBannerVisible(false);
    }
    this.bossIntroActivated = false;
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
      defaultKey: SOLDIER_SHEET_KEY,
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
  private regularLevelSpawnsBlocked(): boolean {
    return this.arenaLocked && !this.gameOver && !this.levelClear;
  }

  private updateSpawns(): void {
    if (this.proofMovementSandbox || this.regularLevelSpawnsBlocked()) {
      return;
    }
    for (let i = this.pending.length - 1; i >= 0; i -= 1) {
      const spawn = this.pending[i];
      if (!spawn || this.player.x < spawn.x - SPAWN_LEAD) {
        continue;
      }
      if (this.spawnSoldier(spawn)) {
        this.levelSpawnSoldierCount += 1;
        this.pending.splice(i, 1);
      }
    }
  }

  /** Spawns one soldier standing on the surface recorded in the level. */
  private spawnSoldier(spawn: SpawnPoint): boolean {
    const x = spawn.x;
    const y = spawn.y - ENEMY_H / 2;
    const spawned = this.enemies.get(x, y, SOLDIER_SHEET_KEY) as Phaser.GameObjects.GameObject | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return false;
    }

    spawned.setDepth(4);
    spawned.clearTint();
    spawned.setData('dying', false);
    spawned.setData('hp', this.soldierHits);
    spawned.setData('flash', 0);
    spawned.setData('stand', spawn.stand);
    if (spawn.stand) {
      spawned.setTexture(GUARD_SHEET_KEY, 0);
      spawned.play('guard-idle');
    } else {
      spawned.setTexture(SOLDIER_SHEET_KEY, 0);
      spawned.play('soldier-idle');
    }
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
        updateGuardAnim(child, this.player.x);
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
      updateSoldierAnim(child, body);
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
    if (
      playerObj !== this.player ||
      this.proofMovementSandbox ||
      this.gameOver ||
      this.levelClear ||
      this.invulnLeft > 0
    ) {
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
    if (this.proofMovementSandbox || this.gameOver || this.levelClear || this.invulnLeft > 0) {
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
    this.dismissEndPanel();
    this.credits -= 1;
    this.creditsFlashLeft = 1400;
    this.health = MAX_HEALTH;
    this.sfx.play('playerHurt');
    this.juice.addShake(JUICE.shakeHurt * 0.9, 160);
    this.juice.flashWhite(140);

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
    this.showCreditContinueBanner();
    this.hideContinuePanelOnRespawn();
  }

  /** Continue banner is end-panel state only; cleared on the next frame when play resumes. */
  private hideContinuePanelOnRespawn(): void {
    this.time.delayedCall(0, () => this.dismissEndPanel());
  }

  private showCreditContinueBanner(): void {
    this.presentEndPanel(
      [
        { text: 'CONTINUE', color: 0x8fce62 },
        { text: `CREDITS ${this.credits}`, color: 0x7ee0f2 },
      ],
      88,
      { darkTranslucent: true, autoHideMs: CREDIT_CONTINUE_BANNER_MS },
    );
  }

  proofEndPanelLines(): string[] {
    return this.endPanelTexts
      .filter((label) => label.active)
      .map((label) => label.text);
  }

  proofEndPanelVisible(): boolean {
    if (this.endPanelGfx?.active) {
      return true;
    }
    return this.endPanelTexts.some((label) => label.active);
  }

  /** Clears continue / game-over banner graphics (also used when resuming play). */
  dismissEndPanel(): void {
    if (this.creditBannerTimer) {
      this.creditBannerTimer.remove(false);
      this.creditBannerTimer = null;
    }
    this.endPanelGfx?.destroy();
    this.endPanelGfx = null;
    for (const label of this.endPanelTexts) {
      label.destroy();
    }
    this.endPanelTexts = [];
  }

  private presentEndPanel(
    lines: readonly { text: string; color: number }[],
    centerY: number,
    opts: { darkTranslucent?: boolean; autoHideMs?: number } = {},
  ): void {
    this.dismissEndPanel();
    const gfxDepth = opts.darkTranslucent ? 38 : 30;
    const textDepth = opts.darkTranslucent ? 39 : 31;
    this.endPanelGfx = this.paintCenteredBorderPanel(
      lines,
      centerY,
      gfxDepth,
      textDepth,
      { darkTranslucent: opts.darkTranslucent === true },
    );
    if (opts.autoHideMs !== undefined) {
      this.creditBannerTimer?.remove(false);
      this.creditBannerTimer = this.time.delayedCall(opts.autoHideMs, () => {
        this.creditBannerTimer = null;
        this.dismissEndPanel();
      });
    }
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
    if (this.proofMovementSandbox) {
      this.player.setAlpha(1);
      this.gun.setAlpha(1);
      return;
    }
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
      togglePlayUpgradeMenu(this);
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
    this.presentEndPanel(
      [
        { text: 'GAME OVER', color: 0xe23d3d },
        { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
        { text: 'PRESS ENTER TO RESTART', color: 0xf0c14a },
      ],
      100,
    );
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
      togglePlayUpgradeMenu(this);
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
    this.presentEndPanel(
      [
        { text: 'LEVEL 2', color: 0x7ee0f2 },
        { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
        { text: 'PRESS ENTER', color: 0xf0c14a },
      ],
      100,
    );
  }

  private enterYouWin(): void {
    if (this.levelClear || this.gameOver) {
      return;
    }
    this.pauseForCard();
    this.endCard = 'win';
    this.sfx.play('levelClear');
    this.presentEndPanel(
      [
        { text: 'YOU WIN', color: 0x8fce62 },
        { text: `SCORE ${this.score}`, color: 0xf4f4f4 },
        { text: 'PRESS ENTER FOR LEVEL 1', color: 0xf0c14a },
      ],
      100,
    );
  }

  private paintCenteredBorderPanel(
    lines: readonly { text: string; color: number }[],
    centerY: number,
    gfxDepth: number,
    textDepth: number,
    style: { darkTranslucent?: boolean } = {},
  ): Phaser.GameObjects.Graphics {
    const lineStep = bannerLineStep();
    const panelH = bannerPanelHeight(lines.length);
    let widest = 0;
    for (const line of lines) {
      widest = Math.max(widest, gameTextWidth(this, line.text));
    }
    const panelW = widest + 16;
    const panelX = Math.round((GAME_WIDTH - panelW) / 2);
    const panelY = Math.round(centerY - panelH / 2);
    const firstY = panelY + BANNER_PAD_Y;

    const g = this.add.graphics().setScrollFactor(0).setDepth(gfxDepth);
    if (style.darkTranslucent) {
      g.fillStyle(0x0e1016, 0.92);
      g.fillRect(panelX, panelY, panelW, panelH);
      g.lineStyle(1, 0xf4f4f4, 1);
      g.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);
    } else {
      g.fillStyle(0xf4f4f4, 1);
      g.fillRect(panelX, panelY, panelW, panelH);
      g.fillStyle(0x0e1016, 1);
      g.fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);
    }
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line) {
        continue;
      }
      const label = addGameText(
        this,
        Math.round((GAME_WIDTH - gameTextWidth(this, line.text)) / 2),
        firstY + i * lineStep,
        line.text,
        line.color,
      );
      label.setScrollFactor(0).setDepth(textDepth);
      this.endPanelTexts.push(label);
    }
    const lastBottom = firstY + (lines.length - 1) * lineStep + SILKSCREEN_SIZE;
    this.lastBannerPadding = measureBannerPadding(panelY, panelH, firstY, lastBottom);
    return g;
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
      defaultKey: FLYER_SHEET_KEY,
      allowGravity: false,
    });
    this.physics.add.overlap(this.bullets, this.flyerGroup, (bullet, flyer) => {
      this.onBulletHitEnemy(bullet, flyer);
    });
    this.physics.add.overlap(this.player, this.flyerGroup, (player, flyer) => {
      this.onEnemyTouch(player, flyer);
    });
  }

  proofAliveFlyerCount(): number {
    return this.countAliveFlyers();
  }

  private countAliveFlyers(): number {
    let count = 0;
    for (const flyer of this.flyers) {
      const sprite = flyer.sprite;
      if (sprite.active && sprite.getData('dying') !== true) {
        count += 1;
      }
    }
    return count;
  }

  private flyerAliveCap(): number {
    if (this.levelIndex < 2) {
      return 0;
    }
    return this.arenaLocked ? FLYER_MAX_ALIVE_BOSS : FLYER_MAX_ALIVE_L2;
  }

  private flyerSpawnIntervalMs(): number {
    return this.arenaLocked ? FLYER_SPAWN_INTERVAL_BOSS_MS : FLYER_SPAWN_INTERVAL_L2_MS;
  }

  /** Shared gate for level triggers, arena queue, and boss summons. */
  private tryReleaseFlyer(spec: FlyerTrigger): boolean {
    if (this.levelIndex < 2) {
      return false;
    }
    if (this.flyerSpawnCooldownMs > 0) {
      return false;
    }
    if (this.countAliveFlyers() >= this.flyerAliveCap()) {
      return false;
    }
    const flyer = Flyer.spawn(this, this.flyerGroup, spec);
    if (!flyer) {
      return false;
    }
    this.flyers.push(flyer);
    this.flyerSpawnCooldownMs = this.flyerSpawnIntervalMs();
    this.trimFlyersToCap();
    return true;
  }

  private trimFlyersToCap(): void {
    while (this.countAliveFlyers() > this.flyerAliveCap()) {
      let culled = false;
      for (const flyer of this.flyers) {
        const sprite = flyer.sprite;
        if (sprite.active && sprite.getData('dying') !== true) {
          sprite.disableBody(true, true);
          culled = true;
          break;
        }
      }
      if (!culled) {
        break;
      }
    }
  }

  private drainArenaFlyerQueue(): void {
    if (!this.arenaLocked || this.arenaFlyerQueue <= 0) {
      return;
    }
    const spots = [this.arena.x + 72, this.arena.x + 210];
    const x = spots[this.arenaFlyerSpot % spots.length] ?? this.arena.x + 140;
    const from: FlyerTrigger['from'] = this.player.x > x ? 'right' : 'left';
    if (this.tryReleaseFlyer({ x, y: 96, from })) {
      this.arenaFlyerQueue -= 1;
      this.arenaFlyerSpot += 1;
    }
  }

  private updateFlyers(time: number, delta: number): void {
    if (this.levelIndex < 2) {
      return;
    }
    if (this.flyerSpawnCooldownMs > 0) {
      this.flyerSpawnCooldownMs = Math.max(0, this.flyerSpawnCooldownMs - delta);
    }
    this.drainArenaFlyerQueue();
    if (!this.regularLevelSpawnsBlocked()) {
      for (let i = this.pendingFlyers.length - 1; i >= 0; i -= 1) {
        const spec = this.pendingFlyers[i];
        if (!spec || this.player.x < spec.x - FLYER_LEAD) {
          continue;
        }
        if (this.tryReleaseFlyer(spec)) {
          this.pendingFlyers.splice(i, 1);
        }
      }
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
      this.bossHomeX = this.boss.sprite.x;
      this.bossHomeY = this.boss.sprite.y;
    } else {
      const x = this.arena.x + this.arena.width - BOSS_W / 2 - 4;
      const y = this.arena.floorY - BOSS_H / 2;
      this.bossHomeX = x;
      this.bossHomeY = y;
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
      if (!this.boss.dangerous || this.bossArenaIntro.isActive) {
        return;
      }
      this.hurtPlayer(this.boss.sprite.x);
    });

    this.bossBar = this.add.graphics().setScrollFactor(0).setDepth(22);
    this.bossBarCaption = this.add
      .bitmapText(0, bossBarCaptionY(), 'silkscreen', '', BOSS_BAR_FONT_SIZE)
      .setScrollFactor(0)
      .setDepth(23)
      .setVisible(false);
    this.bossIntroBannerStrip = this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(23)
      .setVisible(false);
    this.bossIntroBannerLayer = this.add
      .container(GAME_WIDTH / 2, bossIntroBannerY() + BOSS_INTRO_BANNER_FONT_SIZE / 2)
      .setScrollFactor(0)
      .setDepth(24)
      .setVisible(false);
    this.rebuildBossIntroBanner();
  }

  private bossIntroLabel(): string {
    return 'BOSS FIGHT';
  }

  private rebuildBossIntroBanner(): void {
    const label = this.bossIntroLabel();
    const size = BOSS_INTRO_BANNER_FONT_SIZE;
    const textW = gameTextWidth(this, label, size);
    const left = Math.round((GAME_WIDTH - textW) / 2);
    const padX = 8;
    const boxTop = 5;
    const boxBottom = 31;
    const innerTop = boxTop + 1;
    const innerBottom = boxBottom - 1;
    const inkTopOff = 10;
    const inkBottomOff = 19;
    const inkH = inkBottomOff - inkTopOff + 1;
    const innerH = innerBottom - innerTop + 1;
    const padTop = Math.round((innerH - inkH) / 2);
    const textTop = innerTop + padTop - inkTopOff;
    const cx = GAME_WIDTH / 2;
    const cy = Math.round((boxTop + boxBottom) / 2);
    this.bossIntroBannerLayer.setPosition(cx, cy);
    this.bossIntroBannerLayer.removeAll(true);
    const outline: [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [ox, oy] of outline) {
      const edge = this.add.bitmapText(left + ox - cx, textTop + oy - cy, 'silkscreen', label, size);
      edge.setTint(0x0e1016);
      edge.setOrigin(0, 0);
      this.bossIntroBannerLayer.add(edge);
    }
    const main = this.add.bitmapText(left - cx, textTop - cy, 'silkscreen', label, size);
    main.setTint(0xfff0a8);
    main.setOrigin(0, 0);
    this.bossIntroBannerLayer.add(main);
    this.bossIntroBannerStrip.clear();
    this.bossIntroBannerStrip.fillStyle(0x0e1016, 0.94);
    this.bossIntroBannerStrip.fillRect(left - padX, boxTop, textW + padX * 2, boxBottom - boxTop + 1);
    this.bossIntroBannerStrip.lineStyle(1, 0xf0c14a, 1);
    this.bossIntroBannerStrip.strokeRect(left - padX, boxTop, textW + padX * 2, boxBottom - boxTop + 1);
  }

  private setBossIntroBannerVisible(visible: boolean): void {
    this.bossIntroBannerStrip.setVisible(visible);
    this.bossIntroBannerLayer.setVisible(visible);
    if (!visible) {
      this.bossIntroBannerLayer.setScale(1);
    }
  }

  bossIntroActive(): boolean {
    return this.bossArenaIntro.isActive;
  }

  bossIntroBannerVisible(): boolean {
    return (
      this.bossArenaIntro.isActive &&
      this.bossArenaIntro.bannerVisible() &&
      this.bossIntroBannerLayer.visible
    );
  }

  proofBossIntroHoldBanner(on: boolean): void {
    this.bossArenaIntro.proofHoldBannerOn = on;
    if (this.bossArenaIntro.isActive) {
      this.setBossIntroBannerVisible(this.bossArenaIntro.bannerVisible());
    }
  }

  proofBossCanTakeDamage(): boolean {
    return this.boss.isDamageable();
  }

  proofBossHome(): { x: number; y: number } {
    return { x: this.bossHomeX, y: this.bossHomeY };
  }

  proofPrepareBossArena(): void {
    this.proofTeleport(this.arena.x + 48, null);
    this.lockArena();
  }

  private startBossArenaIntro(): void {
    const arenaRight = this.arena.x + this.arena.width;
    const def = levelDef(this.levelIndex);
    const spec =
      def.boss === 'gunship'
        ? gunshipEntranceSpec(arenaRight, this.bossHomeX, this.bossHomeY)
        : walkerEntranceSpec(arenaRight, this.bossHomeX, this.bossHomeY);
    this.bossIntroActivated = false;
    this.boss.sprite.setPosition(spec.startX, spec.startY);
    const body = this.boss.sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      this.boss.sprite.enableBody(true, spec.startX, spec.startY, true, true);
      body.reset(spec.startX, spec.startY);
      body.setVelocity(0, 0);
      body.setImmovable(true);
    }
    this.bossArenaIntro.start(spec);
    this.setBossIntroBannerVisible(true);
  }

  private updateBossArenaIntro(delta: number): void {
    if (!this.bossArenaIntro.isActive) {
      return;
    }
    const step = this.bossArenaIntro.update(delta, this.boss.sprite);
    const showBanner = this.bossArenaIntro.bannerVisible();
    this.setBossIntroBannerVisible(showBanner);
    if (showBanner) {
      const pulse = this.bossArenaIntro.bannerPulseScale();
      this.bossIntroBannerLayer.setScale(pulse, pulse);
    }
    if (step.entranceComplete && !this.bossIntroActivated) {
      this.boss.sprite.setPosition(this.bossHomeX, this.bossHomeY);
      const body = this.boss.sprite.body;
      if (body instanceof Phaser.Physics.Arcade.Body) {
        body.reset(this.bossHomeX, this.bossHomeY);
      }
      this.boss.activate();
      this.bossIntroActivated = true;
    }
    if (this.bossArenaIntro.introFinished()) {
      this.boss.sprite.setPosition(this.bossHomeX, this.bossHomeY);
      const settled = this.boss.sprite.body;
      if (settled instanceof Phaser.Physics.Arcade.Body) {
        settled.reset(this.bossHomeX, this.bossHomeY);
        settled.setVelocity(0, 0);
      }
      this.bossArenaIntro.stop();
      this.setBossIntroBannerVisible(false);
    }
  }

  proofBossV1LevelSpawnCount(): number {
    return this.levelSpawnSoldierCount;
  }

  proofBossV1ActiveChaseSoldiers(): number {
    let count = 0;
    for (const child of this.enemies.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      if (child.getData('dying') === true || child.getData('stand') === true) {
        continue;
      }
      count += 1;
    }
    return count;
  }

  proofBossSpriteY(): number {
    return Math.round(this.boss.sprite.y);
  }

  proofGunshipAltitudeReport(): { cruiseYAfter: number; cruiseYBefore: number } {
    return {
      cruiseYAfter: GUNSHIP_CRUISE_Y,
      cruiseYBefore: this.arena.floorY - 56,
    };
  }

  proofBossV1SkipIntroToFight(): void {
    this.boss.sprite.setPosition(this.bossHomeX, this.bossHomeY);
    const body = this.boss.sprite.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.reset(this.bossHomeX, this.bossHomeY);
      body.setVelocity(0, 0);
    }
    this.boss.activate();
    this.bossIntroActivated = true;
    this.bossArenaIntro.stop();
    this.setBossIntroBannerVisible(false);
  }

  proofBossV1SetOverlay(text: string): void {
    if (!this.proofBossV1Overlay) {
      this.proofBossV1Overlay = this.add
        .bitmapText(8, GAME_HEIGHT - 28, 'silkscreen', '', 8)
        .setScrollFactor(0)
        .setDepth(30)
        .setTint(0xf4f4f4);
    }
    this.proofBossV1Overlay.setText(text);
    this.proofBossV1Overlay.setVisible(text.length > 0);
  }

  proofBossV1PrepBannerShot(): void {
    this.proofPrepareBossArena();
    this.proofBossIntroHoldBanner(true);
    this.setBossIntroBannerVisible(true);
    this.bossIntroBannerLayer.setScale(1, 1);
  }

  proofBossV2PrepBannerShot(): void {
    this.proofBossV1PrepBannerShot();
  }

  proofDialogV2Show(kind: 'gameOver' | 'advance' | 'win'): void {
    this.dismissEndPanel();
    this.physics.pause();
    if (kind === 'gameOver') {
      this.presentEndPanel(
        [
          { text: 'GAME OVER', color: 0xe23d3d },
          { text: 'SCORE 0', color: 0xf4f4f4 },
          { text: 'PRESS ENTER TO RESTART', color: 0xf0c14a },
        ],
        100,
      );
      return;
    }
    if (kind === 'advance') {
      this.presentEndPanel(
        [
          { text: 'LEVEL 2', color: 0x7ee0f2 },
          { text: 'SCORE 0', color: 0xf4f4f4 },
          { text: 'PRESS ENTER', color: 0xf0c14a },
        ],
        100,
      );
      return;
    }
    this.presentEndPanel(
      [
        { text: 'YOU WIN', color: 0x8fce62 },
        { text: 'SCORE 0', color: 0xf4f4f4 },
        { text: 'PRESS ENTER FOR LEVEL 1', color: 0xf0c14a },
      ],
      100,
    );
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
    this.arenaFlyerQueue += count;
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

  private cullOffscreenSoldiersForBoss(): void {
    const view = this.cameras.main.worldView;
    for (const child of this.enemies.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const outside =
        child.x < view.x - 20 ||
        child.x > view.right + 20 ||
        child.y < view.y - 24 ||
        child.y > view.bottom + 24;
      if (outside) {
        child.disableBody(true, true);
        resetSoldierNavState(child);
      }
    }
    const culled: typeof this.flyers = [];
    for (const flyer of this.flyers) {
      const sprite = flyer.sprite;
      if (
        !sprite.active ||
        sprite.x < view.x - 24 ||
        sprite.x > view.right + 24 ||
        sprite.y < view.y - 24
      ) {
        sprite.disableBody(true, true);
        continue;
      }
      culled.push(flyer);
    }
    this.flyers = culled;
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
    this.levelSpawnSoldierCount = 0;
    this.pending = [];
    this.pendingFlyers = [];
    this.cullOffscreenSoldiersForBoss();
    this.trimFlyersToCap();
    this.cameras.main.stopFollow();
    this.startBossArenaIntro();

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
      camera.scrollX = Math.floor(camera.scrollX + shake.x);
      camera.scrollY = Math.floor(camera.scrollY + shake.y);
    }
  }

  /** Match roundPixels rendering: scroll on whole pixels (Phaser floors sprite draws). */
  snapCameraPixels(camera: Phaser.Cameras.Scene2D.Camera): void {
    camera.scrollX = Math.floor(camera.scrollX);
    camera.scrollY = Math.floor(camera.scrollY);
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
      this.bossBarCaption.setVisible(false);
      return;
    }

    const label = this.bossBarLabel;
    const barW = BOSS_BAR_W;
    const barH = BOSS_BAR_H;
    const { left, barX, barY } = bossBarHorizontalLayout(this, label);
    const captionY = bossBarCaptionY();
    this.bossBar.fillStyle(0xf4f4f4, 1);
    this.bossBar.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    this.bossBar.fillStyle(0x2a2418, 1);
    this.bossBar.fillRect(barX, barY, barW, barH);
    const fillW = Math.round(barW * (this.boss.health / this.boss.maxHp));
    if (fillW > 0) {
      this.bossBar.fillStyle(this.boss.raging ? 0xe23d3d : 0x8fce62, 1);
      this.bossBar.fillRect(barX, barY, fillW, barH);
    }
    this.bossBarCaption.setText(label);
    this.bossBarCaption.setPosition(left, captionY);
    this.bossBarCaption.setTint(0xf4f4f4);
    this.bossBarCaption.setVisible(true);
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
      drawPlayUpgradeMenu(this);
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

  toggleUpgradeMenu(): void {
    togglePlayUpgradeMenu(this);
  }

  drawUpgradeMenu(): void {
    drawPlayUpgradeMenu(this);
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
