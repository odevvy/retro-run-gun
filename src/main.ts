import Phaser from 'phaser';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  GRAVITY_Y,
} from './constants';
import { PlayScene } from './scenes/PlayScene';
import { TitleScene } from './scenes/TitleScene';

const urlParams =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search)
    : new URLSearchParams();
const skipTitle =
  (urlParams.get('proof') === '1' && urlParams.get('proofTitle') !== '1') ||
  urlParams.get('level') === '2';

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#6f93a4',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  render: {
    premultipliedAlpha: false,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: GRAVITY_Y },
      debug: false,
    },
  },
  scene: skipTitle ? [PlayScene] : [TitleScene, PlayScene],
} satisfies Phaser.Types.Core.GameConfig;

new Phaser.Game(config);
