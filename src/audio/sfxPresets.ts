/** One row in the procedural SFX table. Frequencies in Hz, times in seconds. */
export type SfxPreset = {
  wave: OscillatorType | 'noise';
  freq0: number;
  freq1: number;
  duration: number;
  attack: number;
  gain: number;
};

export type SfxId =
  | 'deagle'
  | 'ak47'
  | 'minigun'
  | 'minigunSpin'
  | 'reload'
  | 'empty'
  | 'wallHit'
  | 'enemyHit'
  | 'enemyDeath'
  | 'playerHurt'
  | 'jump'
  | 'land'
  | 'coin'
  | 'heal'
  | 'shopOpen'
  | 'shopClose'
  | 'shopBuy'
  | 'shopDeny'
  | 'bossTelegraph'
  | 'bombDrop'
  | 'bombExplode'
  | 'bossDeath'
  | 'levelClear'
  | 'gameOver';

/** Original chip-style bleeps. Not based on any commercial game rip. */
export const SFX_PRESETS: Record<SfxId, SfxPreset> = {
  deagle: {
    wave: 'square',
    freq0: 95,
    freq1: 42,
    duration: 0.14,
    attack: 0.004,
    gain: 0.22,
  },
  ak47: {
    wave: 'square',
    freq0: 210,
    freq1: 130,
    duration: 0.05,
    attack: 0.002,
    gain: 0.1,
  },
  minigun: {
    wave: 'square',
    freq0: 180,
    freq1: 140,
    duration: 0.035,
    attack: 0.001,
    gain: 0.06,
  },
  minigunSpin: {
    wave: 'sawtooth',
    freq0: 120,
    freq1: 340,
    duration: 0.09,
    attack: 0.02,
    gain: 0.07,
  },
  reload: {
    wave: 'triangle',
    freq0: 420,
    freq1: 280,
    duration: 0.08,
    attack: 0.003,
    gain: 0.12,
  },
  empty: {
    wave: 'square',
    freq0: 380,
    freq1: 320,
    duration: 0.04,
    attack: 0.002,
    gain: 0.08,
  },
  wallHit: {
    wave: 'noise',
    freq0: 0,
    freq1: 0,
    duration: 0.06,
    attack: 0.002,
    gain: 0.09,
  },
  enemyHit: {
    wave: 'square',
    freq0: 260,
    freq1: 190,
    duration: 0.06,
    attack: 0.002,
    gain: 0.1,
  },
  enemyDeath: {
    wave: 'square',
    freq0: 180,
    freq1: 60,
    duration: 0.18,
    attack: 0.004,
    gain: 0.14,
  },
  playerHurt: {
    wave: 'sawtooth',
    freq0: 220,
    freq1: 90,
    duration: 0.2,
    attack: 0.005,
    gain: 0.16,
  },
  jump: {
    wave: 'square',
    freq0: 140,
    freq1: 320,
    duration: 0.08,
    attack: 0.003,
    gain: 0.09,
  },
  land: {
    wave: 'triangle',
    freq0: 90,
    freq1: 50,
    duration: 0.05,
    attack: 0.002,
    gain: 0.07,
  },
  coin: {
    wave: 'square',
    freq0: 520,
    freq1: 880,
    duration: 0.1,
    attack: 0.003,
    gain: 0.1,
  },
  heal: {
    wave: 'triangle',
    freq0: 360,
    freq1: 540,
    duration: 0.14,
    attack: 0.004,
    gain: 0.11,
  },
  shopOpen: {
    wave: 'triangle',
    freq0: 260,
    freq1: 420,
    duration: 0.1,
    attack: 0.004,
    gain: 0.1,
  },
  shopClose: {
    wave: 'triangle',
    freq0: 420,
    freq1: 260,
    duration: 0.09,
    attack: 0.004,
    gain: 0.09,
  },
  shopBuy: {
    wave: 'square',
    freq0: 440,
    freq1: 660,
    duration: 0.12,
    attack: 0.003,
    gain: 0.11,
  },
  shopDeny: {
    wave: 'square',
    freq0: 160,
    freq1: 120,
    duration: 0.1,
    attack: 0.003,
    gain: 0.09,
  },
  bossTelegraph: {
    wave: 'sawtooth',
    freq0: 70,
    freq1: 110,
    duration: 0.25,
    attack: 0.02,
    gain: 0.13,
  },
  bombDrop: {
    wave: 'triangle',
    freq0: 220,
    freq1: 140,
    duration: 0.14,
    attack: 0.005,
    gain: 0.1,
  },
  bombExplode: {
    wave: 'sawtooth',
    freq0: 90,
    freq1: 28,
    duration: 0.35,
    attack: 0.004,
    gain: 0.16,
  },
  bossDeath: {
    wave: 'square',
    freq0: 110,
    freq1: 35,
    duration: 0.55,
    attack: 0.01,
    gain: 0.18,
  },
  levelClear: {
    wave: 'triangle',
    freq0: 330,
    freq1: 660,
    duration: 0.45,
    attack: 0.01,
    gain: 0.14,
  },
  gameOver: {
    wave: 'sawtooth',
    freq0: 200,
    freq1: 55,
    duration: 0.5,
    attack: 0.01,
    gain: 0.15,
  },
};