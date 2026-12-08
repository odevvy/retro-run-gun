import Phaser from 'phaser';
import {
  BULLET_SPEED,
  CAMERA_LERP_X,
  FIRE_COOLDOWN_MS,
  GAME_HEIGHT,
  GROUND_HEIGHT,
  GROUND_TOP,
  JUMP_CUT,
  JUMP_VELOCITY,
  MAG_SIZE,
  RECOIL_MS,
  RECOIL_PX,
  RELOAD_MS,
  RUN_SPEED,
  WORLD_WIDTH,
} from '../constants';
import { drawPixelText } from '../pixelText';

/** Placeholder pistol and bullet, in game pixels. Both face right. */
const GUN_W = 12;
const GUN_H = 6;
const BULLET_W = 6;
const BULLET_H = 2;
/** Gun center relative to the player center, before facing and recoil. */
const GUN_OFFSET_X = 9;
const GUN_OFFSET_Y = 2;

/**
 * Run, jump, and a heavy starting pistol.
 * Placeholder sprites are drawn in code.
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

  constructor() {
    super('play');
  }

  create(): void {
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, GAME_HEIGHT);

    this.createTextures();
    this.createBackdrop();
    const ground = this.createGround();
    this.createPlayer(ground);
    this.bindKeys();
    this.createWeapon();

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
    const body = this.player.body;
    if (!(body instanceof Phaser.Physics.Arcade.Body)) {
      return;
    }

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

    this.updateWeapon(time, delta);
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
   * Shooting, reload, and the gun sprite. Run and jump above are left alone.
   * Recoil offsets the gun image only.
   */
  private updateWeapon(time: number, delta: number): void {
    if (Phaser.Input.Keyboard.JustDown(this.keyR)) {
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
    const state = `${this.ammo}/${MAG_SIZE}${this.reloading ? ':R' : ''}`;
    if (state === this.hudState) {
      return;
    }
    this.hudState = state;
    this.hud.clear();
    drawPixelText(this.hud, `${this.ammo}/${MAG_SIZE}`, 6, 6, 0xf4f4f4);
    if (this.reloading) {
      drawPixelText(this.hud, 'RELOADING', 6, 14, 0xf0c14a);
    }
  }
}
