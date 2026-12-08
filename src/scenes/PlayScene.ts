import Phaser from 'phaser';
import {
  BLINK_MS,
  BULLET_SPEED,
  CAMERA_LERP_X,
  ENEMY_DEATH_MS,
  ENEMY_HIT_FLASH_MS,
  ENEMY_HIT_KNOCK_PX,
  ENEMY_HITS,
  ENEMY_SPAWN_MS,
  ENEMY_SPEED,
  FIRE_COOLDOWN_MS,
  GAME_HEIGHT,
  GAME_WIDTH,
  GROUND_HEIGHT,
  GROUND_TOP,
  INVULN_MS,
  JUMP_CUT,
  JUMP_VELOCITY,
  KILL_SCORE,
  KNOCKBACK_MS,
  KNOCKBACK_X,
  KNOCKBACK_Y,
  MAG_SIZE,
  MAX_ENEMIES,
  MAX_HEALTH,
  RECOIL_MS,
  RECOIL_PX,
  RELOAD_MS,
  RUN_SPEED,
  WORLD_WIDTH,
} from '../constants';
import { drawPixelText, pixelTextWidth } from '../pixelText';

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

/** Placeholder pistol and bullet, in game pixels. Both face right. */
const GUN_W = 12;
const GUN_H = 6;
const BULLET_W = 6;
const BULLET_H = 2;
/** Gun center relative to the player center, before facing and recoil. */
const GUN_OFFSET_X = 9;
const GUN_OFFSET_Y = 2;

/** Soldier sprite. The body is inset so a graze on the edge does not count. */
const ENEMY_W = 16;
const ENEMY_H = 24;
const ENEMY_BODY_W = 10;
const ENEMY_BODY_H = 18;
/** Whole sprite sits just outside the camera, still inside the world. */
const SPAWN_MARGIN = 12;

/**
 * Run, jump, and a heavy starting pistol.
 * Soldiers chase along the ground. Placeholder sprites are drawn in code.
 */
export class PlayScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyJ!: Phaser.Input.Keyboard.Key;
  private keyX!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;
  private keyEnter!: Phaser.Input.Keyboard.Key;
  /** True after an early jump release has already shortened this hop. */
  private jumpCut = false;
  private gun!: Phaser.GameObjects.Image;
  private bullets!: Phaser.Physics.Arcade.Group;
  private hud!: Phaser.GameObjects.Graphics;
  private hudState = '';
  private ammo = MAG_SIZE;
  private reloading = false;
  private reloadLeft = 0;
  private nextShotAt = 0;
  private recoilMs = 0;
  private enemies!: Phaser.Physics.Arcade.Group;
  private health = MAX_HEALTH;
  private score = 0;
  private gameOver = false;
  private invulnLeft = 0;
  private knockbackLeft = 0;
  private blinkAcc = 0;
  private spawnAcc = 0;

  constructor() {
    super('play');
  }

  create(): void {
    // Scene restart keeps this instance, so every run begins from these values.
    this.resetRun();
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);

    this.createTextures();
    this.createBackdrop();
    const ground = this.createGround();
    this.createPlayer(ground);
    this.bindKeys();
    this.createWeapon();
    this.createEnemies(ground);

    const camera = this.cameras.main;
    camera.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);
    // Whole-pixel scroll avoids sub-pixel shimmer. Horizontal lerp still eases
    // the follow; vertical tracking stays locked so jumps do not shift the view.
    camera.startFollow(this.player, true, CAMERA_LERP_X, 0);
    camera.on(
      Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE,
      (followed: Phaser.Cameras.Scene2D.Camera) => {
        followed.scrollY = 0;
      },
    );
  }

  update(time: number, delta: number): void {
    if (this.gameOver) {
      this.pollRestart();
      return;
    }

    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      return;
    }

    // Knockback owns horizontal speed briefly. Run and jump below are unchanged.
    if (this.knockbackLeft > 0) {
      this.knockbackLeft = Math.max(0, this.knockbackLeft - delta);
    } else {
      this.applyMove(body);
    }

    this.updateInvuln(delta);
    this.updateEnemies();
    this.updateSpawns(delta);
    this.updateWeapon(time, delta);
  }

  /** Run and jump. Same rules as before soldiers existed. */
  private applyMove(body: Phaser.Physics.Arcade.Body): void {
    const left = this.cursors.left.isDown || this.keyA.isDown;
    const right = this.cursors.right.isDown || this.keyD.isDown;
    const jumpDown =
      this.cursors.up.isDown || this.cursors.space.isDown || this.keyW.isDown;
    const onGround = body.blocked.down || body.touching.down;

    if (left && !right) {
      body.setVelocityX(-RUN_SPEED);
      this.player.setFlipX(true);
    } else if (right && !left) {
      body.setVelocityX(RUN_SPEED);
      this.player.setFlipX(false);
    } else {
      body.setVelocityX(0);
    }

    const jumpPressed =
      Phaser.Input.Keyboard.JustDown(this.cursors.up) ||
      Phaser.Input.Keyboard.JustDown(this.cursors.space) ||
      Phaser.Input.Keyboard.JustDown(this.keyW);

    if (jumpPressed && onGround) {
      body.setVelocityY(JUMP_VELOCITY);
      this.jumpCut = false;
    } else if (!onGround && !jumpDown && !this.jumpCut && body.velocity.y < 0) {
      body.setVelocityY(body.velocity.y * JUMP_CUT);
      this.jumpCut = true;
    }
  }

  private createTextures(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);

    // Player, 16×24. Visor sits on the right so flipX reads as facing.
    g.fillStyle(0x1b1f2a);
    g.fillRect(1, 0, 13, 23);
    g.fillStyle(0x2a3142);
    g.fillRect(1, 9, 4, 6);
    g.fillStyle(0xf0c9a0);
    g.fillRect(4, 2, 8, 7);
    g.fillStyle(0x7ee0f2);
    g.fillRect(8, 4, 4, 2);
    g.fillStyle(0xe23d3d);
    g.fillRect(3, 9, 10, 8);
    g.fillStyle(0xf4f4f4);
    g.fillRect(4, 12, 3, 2);
    g.fillStyle(0x2a3142);
    g.fillRect(4, 17, 3, 6);
    g.fillRect(9, 17, 3, 6);
    g.generateTexture('player', 16, 24);
    g.clear();

    // Ground tile. A darker right edge makes scrolling tiles readable.
    g.fillStyle(0x4d6b38);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x8fce62);
    g.fillRect(0, 0, 15, 4);
    g.fillStyle(0x3a522c);
    g.fillRect(15, 0, 1, 16);
    g.fillStyle(0x3e5730);
    g.fillRect(2, 8, 4, 3);
    g.fillRect(9, 11, 3, 2);
    g.generateTexture('ground', 16, 16);
    g.clear();

    // Foreground post.
    g.fillStyle(0x6b442c);
    g.fillRect(3, 6, 4, 58);
    g.fillStyle(0xd7b15a);
    g.fillRect(0, 0, 10, 7);
    g.fillStyle(0x8a6238);
    g.fillRect(3, 6, 1, 58);
    g.generateTexture('post', 10, 64);
    g.clear();

    // Distant silhouette, scrolled slower than the posts.
    g.fillStyle(0x3d5166);
    g.fillRect(0, 10, 14, 30);
    g.fillStyle(0x2c3c4d);
    g.fillRect(3, 0, 8, 14);
    g.fillStyle(0x8aa0b5);
    g.fillRect(5, 16, 2, 3);
    g.fillRect(9, 22, 2, 3);
    g.generateTexture('far-marker', 14, 40);
    g.clear();

    g.fillStyle(0xf2d16b);
    g.fillRect(4, 0, 8, 16);
    g.fillRect(0, 4, 16, 8);
    g.fillStyle(0xfff3c4);
    g.fillRect(5, 5, 6, 6);
    g.generateTexture('sun', 16, 16);
    g.clear();

    // Pistol, facing right. A slide, a barrel, and a short grip.
    g.fillStyle(0x2c3138);
    g.fillRect(0, 1, GUN_W, 3);
    g.fillStyle(0x8b929a);
    g.fillRect(0, 0, GUN_W - 2, 2);
    g.fillStyle(0x16181c);
    g.fillRect(1, 4, 3, 2);
    g.generateTexture('gun', GUN_W, GUN_H);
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

    g.destroy();
  }

  private createBackdrop(): void {
    this.add.image(312, 36, 'sun').setScrollFactor(0).setDepth(0);

    for (let x = 70; x < WORLD_WIDTH; x += 150) {
      this.add.image(x, 108, 'far-marker').setScrollFactor(0.35).setDepth(0);
    }

    for (let x = 96; x < WORLD_WIDTH; x += 128) {
      this.add.image(x, GROUND_TOP, 'post').setOrigin(0.5, 1).setDepth(1);
    }
  }

  private createGround(): Phaser.GameObjects.Rectangle {
    this.add
      .tileSprite(
        WORLD_WIDTH / 2,
        GROUND_TOP + GROUND_HEIGHT / 2,
        WORLD_WIDTH,
        GROUND_HEIGHT,
        'ground',
      )
      .setDepth(2);

    const solid = this.add.rectangle(
      WORLD_WIDTH / 2,
      GROUND_TOP + GROUND_HEIGHT / 2,
      WORLD_WIDTH,
      GROUND_HEIGHT,
    );
    solid.setVisible(false);
    this.physics.add.existing(solid, true);
    const body = solid.body;
    if (body instanceof Phaser.Physics.Arcade.StaticBody) {
      body.updateFromGameObject();
    }
    return solid;
  }

  private createPlayer(ground: Phaser.GameObjects.Rectangle): void {
    this.player = this.physics.add.sprite(64, GROUND_TOP - 12, 'player');
    this.player.setCollideWorldBounds(true);
    this.player.setMaxVelocity(RUN_SPEED, 800);
    this.player.setDepth(5);

    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      throw new Error('Player is missing an arcade body');
    }
    body.setSize(12, 24);

    this.physics.add.collider(this.player, ground);
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      throw new Error('Keyboard input is not available');
    }

    this.cursors = keyboard.createCursorKeys();
    this.keyA = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyJ = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J);
    this.keyX = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
    this.keyR = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.keyEnter = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.D,
      Phaser.Input.Keyboard.KeyCodes.J,
      Phaser.Input.Keyboard.KeyCodes.X,
      Phaser.Input.Keyboard.KeyCodes.R,
      Phaser.Input.Keyboard.KeyCodes.ENTER,
    ]);
  }

  private createWeapon(): void {
    this.bullets = this.physics.add.group({
      defaultKey: 'bullet',
      maxSize: 16,
      allowGravity: false,
    });
    this.gun = this.add.image(0, 0, 'gun').setOrigin(0.5, 0.5).setDepth(6);
    this.placeGun();

    this.hud = this.add.graphics().setScrollFactor(0).setDepth(20);
    this.refreshHud();
  }

  /**
   * Shooting, reload, and the gun sprite. Run and jump are left alone.
   * Recoil offsets the gun image only.
   * A held restart key repeats into the new scene; that repeat is not a reload.
   */
  private updateWeapon(time: number, delta: number): void {
    if (
      Phaser.Input.Keyboard.JustDown(this.keyR) &&
      !this.keyR.originalEvent?.repeat
    ) {
      this.startReload();
    }

    const shoot =
      Phaser.Input.Keyboard.JustDown(this.keyJ) ||
      Phaser.Input.Keyboard.JustDown(this.keyX);
    if (shoot) {
      this.tryFire(time);
    }

    if (this.reloading) {
      this.reloadLeft -= delta;
      if (this.reloadLeft <= 0) {
        this.reloading = false;
        this.ammo = MAG_SIZE;
        this.refreshHud();
      }
    }

    this.recoilMs = Math.max(0, this.recoilMs - delta);
    this.placeGun();
    this.cullBullets();
  }

  private tryFire(time: number): void {
    if (this.reloading) {
      return;
    }
    if (this.ammo <= 0) {
      this.startReload();
      return;
    }
    if (time < this.nextShotAt) {
      return;
    }
    if (!this.spawnBullet()) {
      return;
    }

    this.ammo -= 1;
    this.nextShotAt = time + FIRE_COOLDOWN_MS;
    this.recoilMs = RECOIL_MS;
    this.refreshHud();
  }

  private startReload(): void {
    if (this.reloading || this.ammo >= MAG_SIZE) {
      return;
    }
    this.reloading = true;
    this.reloadLeft = RELOAD_MS;
    this.refreshHud();
  }

  /** Spawns one pooled bullet at the muzzle, flying the way the player faces. */
  private spawnBullet(): boolean {
    const dir = this.player.flipX ? -1 : 1;
    const x = Math.round(
      this.player.x + dir * (GUN_OFFSET_X + GUN_W / 2 + BULLET_W / 2),
    );
    const y = Math.round(this.player.y + GUN_OFFSET_Y);
    const spawned = this.bullets.get(x, y, 'bullet') as
      | Phaser.GameObjects.GameObject
      | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return false;
    }

    spawned.setDepth(4);
    spawned.enableBody(true, x, y, true, true);
    const body = spawned.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      spawned.disableBody(true, true);
      return false;
    }
    body.setAllowGravity(false);
    body.setVelocity(dir * BULLET_SPEED, 0);
    return true;
  }

  private placeGun(): void {
    const dir = this.player.flipX ? -1 : 1;
    const kick =
      this.recoilMs > RECOIL_MS / 2 ? RECOIL_PX : this.recoilMs > 0 ? 1 : 0;
    this.gun.setFlipX(dir < 0);
    this.gun.setPosition(
      Math.round(this.player.x + dir * (GUN_OFFSET_X - kick)),
      Math.round(this.player.y + GUN_OFFSET_Y),
    );
  }

  private cullBullets(): void {
    const view = this.cameras.main.worldView;
    const halfW = BULLET_W / 2;
    const halfH = BULLET_H / 2;

    for (const child of this.bullets.getChildren()) {
      if (!(child instanceof Phaser.Physics.Arcade.Sprite) || !child.active) {
        continue;
      }
      const outsideWorld =
        child.x + halfW < 0 ||
        child.x - halfW > WORLD_WIDTH ||
        child.y + halfH < 0 ||
        child.y - halfH > GAME_HEIGHT;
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

  private refreshHud(): void {
    const state = `${this.ammo}/${MAG_SIZE}|${this.reloading ? 1 : 0}|${this.health}|${this.score}`;
    if (state === this.hudState) {
      return;
    }
    this.hudState = state;
    this.hud.clear();
    drawPixelText(this.hud, `${this.ammo}/${MAG_SIZE}`, 6, 6, 0xf4f4f4);
    for (let i = 0; i < MAX_HEALTH; i += 1) {
      this.drawHeart(24 + i * 9, 5, i < this.health);
    }
    const scoreLabel = `SCORE ${this.score}`;
    drawPixelText(
      this.hud,
      scoreLabel,
      GAME_WIDTH - 6 - pixelTextWidth(scoreLabel),
      6,
      0xf4f4f4,
    );
    if (this.reloading) {
      drawPixelText(this.hud, 'RELOADING', 6, 14, 0xf0c14a);
    }
  }

  /** 7×6 heart. Filled while that heart remains, dim once it is lost. */
  private drawHeart(x: number, y: number, filled: boolean): void {
    this.hud.fillStyle(filled ? 0xe23d3d : 0x3a2c32, 1);
    this.hud.fillRect(x + 1, y, 2, 1);
    this.hud.fillRect(x + 4, y, 2, 1);
    this.hud.fillRect(x, y + 1, 7, 2);
    this.hud.fillRect(x + 1, y + 3, 5, 1);
    this.hud.fillRect(x + 2, y + 4, 3, 1);
    this.hud.fillRect(x + 3, y + 5, 1, 1);
  }

  private resetRun(): void {
    this.jumpCut = false;
    this.hudState = '';
    this.ammo = MAG_SIZE;
    this.reloading = false;
    this.reloadLeft = 0;
    this.nextShotAt = 0;
    this.recoilMs = 0;
    this.health = MAX_HEALTH;
    this.score = 0;
    this.gameOver = false;
    this.invulnLeft = 0;
    this.knockbackLeft = 0;
    this.blinkAcc = 0;
    this.spawnAcc = 0;
  }

  private createEnemies(ground: Phaser.GameObjects.Rectangle): void {
    this.enemies = this.physics.add.group({
      defaultKey: 'enemy',
      maxSize: MAX_ENEMIES,
      allowGravity: true,
    });
    this.physics.add.collider(this.enemies, ground);
    this.physics.add.overlap(this.bullets, this.enemies, (bullet, enemy) => {
      this.onBulletHitEnemy(bullet, enemy);
    });
    this.physics.add.overlap(this.player, this.enemies, (player, enemy) => {
      this.onEnemyTouch(player, enemy);
    });
  }

  private updateSpawns(delta: number): void {
    this.spawnAcc += delta;
    if (this.spawnAcc < ENEMY_SPAWN_MS) {
      return;
    }
    if (this.enemies.countActive() >= MAX_ENEMIES) {
      return;
    }
    if (!this.spawnEnemy()) {
      return;
    }
    this.spawnAcc = 0;
  }

  /** Spawns one soldier just off the left or right edge of the camera. */
  private spawnEnemy(): boolean {
    const view = this.cameras.main.worldView;
    const half = ENEMY_W / 2;
    const candidates: number[] = [];
    const left = view.x - SPAWN_MARGIN;
    const right = view.right + SPAWN_MARGIN;
    if (left - half >= 0) {
      candidates.push(left);
    }
    if (right + half <= WORLD_WIDTH) {
      candidates.push(right);
    }
    const x = candidates[Math.floor(Math.random() * candidates.length)];
    if (x === undefined) {
      return false;
    }

    const y = GROUND_TOP - ENEMY_H / 2;
    const spawned = this.enemies.get(x, y, 'enemy') as
      | Phaser.GameObjects.GameObject
      | null;
    if (!(spawned instanceof Phaser.Physics.Arcade.Sprite)) {
      return false;
    }

    spawned.setDepth(3);
    spawned.clearTint();
    spawned.setData('dying', false);
    spawned.setData('hp', ENEMY_HITS);
    spawned.setData('flash', 0);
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

  private updateEnemies(): void {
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
      const dir = child.x <= this.player.x ? 1 : -1;
      body.setVelocityX(dir * ENEMY_SPEED);
      child.setFlipX(dir < 0);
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

    const hp = readCount(enemy, 'hp', ENEMY_HITS) - 1;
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

  /** Second hit. Same removal, flash, and score as a kill used to be. */
  private killEnemy(enemy: Phaser.Physics.Arcade.Sprite): void {
    enemy.setData('dying', true);
    const body = enemy.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      body.setVelocity(0, 0);
      body.enable = false;
    }
    enemy.setTintFill(0xffffff);
    this.score += KILL_SCORE;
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
    if (playerObj !== this.player || this.gameOver || this.invulnLeft > 0) {
      return;
    }
    const enemy = asSprite(enemyObj);
    if (!enemy || !enemy.active || enemy.getData('dying') === true) {
      return;
    }

    this.health -= 1;
    this.refreshHud();

    const body = this.player.body;
    if (body instanceof Phaser.Physics.Arcade.Body) {
      const dir = this.player.x < enemy.x ? -1 : 1;
      body.setVelocity(dir * KNOCKBACK_X, KNOCKBACK_Y);
    }
    // Do not let the jump-cut rule shorten this hop.
    this.jumpCut = true;

    if (this.health <= 0) {
      this.enterGameOver();
      return;
    }

    this.invulnLeft = INVULN_MS;
    this.knockbackLeft = KNOCKBACK_MS;
    this.blinkAcc = BLINK_MS;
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
    this.refreshHud();
    this.drawGameOver();
  }

  private drawGameOver(): void {
    const lines = [
      { text: 'GAME OVER', y: 86, color: 0xe23d3d },
      { text: `SCORE ${this.score}`, y: 98, color: 0xf4f4f4 },
      { text: 'PRESS R TO RESTART', y: 110, color: 0xf0c14a },
    ];
    let widest = 0;
    for (const line of lines) {
      widest = Math.max(widest, pixelTextWidth(line.text));
    }
    const panelW = widest + 16;
    const panelH = 46;
    const panelX = Math.round((GAME_WIDTH - panelW) / 2);
    const panelY = 76;

    const g = this.add.graphics().setScrollFactor(0).setDepth(30);
    g.fillStyle(0xf4f4f4, 1);
    g.fillRect(panelX, panelY, panelW, panelH);
    g.fillStyle(0x0e1016, 1);
    g.fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);
    for (const line of lines) {
      drawPixelText(
        g,
        line.text,
        Math.round((GAME_WIDTH - pixelTextWidth(line.text)) / 2),
        line.y,
        line.color,
      );
    }
  }

  /** R or Enter rebuilds the scene. Reload is not handled on this path. */
  private pollRestart(): void {
    const restart =
      Phaser.Input.Keyboard.JustDown(this.keyR) ||
      Phaser.Input.Keyboard.JustDown(this.keyEnter);
    if (!restart) {
      return;
    }
    this.scene.restart();
  }
}
