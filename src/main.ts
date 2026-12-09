import Phaser from 'phaser';
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  GRAVITY_Y,
} from './constants';
import { PlayScene } from './scenes/PlayScene';

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#6f93a4',
  render: {
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    premultipliedAlpha: false,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    autoRound: true,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: GRAVITY_Y },
      debug: false,
    },
  },
  scene: [PlayScene],
} satisfies Phaser.Types.Core.GameConfig;

new Phaser.Game(config);
