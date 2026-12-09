import type Phaser from 'phaser';
import { weaponById } from '../weapons';
import { solidifyGameplaySpriteTextures } from './solidifyTextureAlpha';
import { registerWeaponChestTextures } from './weaponChestTextures';

const PISTOL = weaponById('deagle');
const BULLET_W = 6;
const BULLET_H = 2;
const ENEMY_W = 16;
const ENEMY_H = 24;

/** Procedural placeholder textures drawn once at boot. */
export function registerPlaceholderTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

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

  // Pistol, facing right. Mid-tones only on exterior pixels (gun draws beside player in-world).
  g.fillStyle(0x5a626c);
  g.fillRect(0, 1, PISTOL.gunW, 3);
  g.fillStyle(0x8b929a);
  g.fillRect(0, 0, PISTOL.gunW - 2, 2);
  g.fillStyle(0x4a525c);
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

  registerWeaponChestTextures(scene.textures);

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

  // Soldier / G guard, facing right. Olive kit without a dark silhouette rim.
  g.fillStyle(0x3f4d22);
  g.fillRect(2, 0, 12, 5);
  g.fillStyle(0xc4a06a);
  g.fillRect(4, 5, 9, 6);
  g.fillStyle(0x14110c);
  g.fillRect(9, 6, 2, 2);
  g.fillStyle(0x7d9340);
  g.fillRect(2, 10, 12, 7);
  g.fillRect(1, 11, 1, 5);
  g.fillRect(14, 11, 1, 4);
  g.fillStyle(0x243018);
  g.fillRect(11, 12, 5, 2);
  g.fillStyle(0x2a2416);
  g.fillRect(3, 16, 10, 2);
  g.fillStyle(0x4a3b24);
  g.fillRect(4, 18, 3, 6);
  g.fillRect(9, 18, 3, 6);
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
  solidifyGameplaySpriteTextures(scene);
}
