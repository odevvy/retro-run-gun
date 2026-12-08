import type { PixelRows } from '../draw';

export const GUN_DEAGLE: PixelRows = [
  '................',
  '....mmmmm.......',
  '...mmyyyymm.....',
  '...mbbbbmmm.....',
  '...mddddm.......',
  '................',
];

export const GUN_AK47: PixelRows = [
  '................',
  '..wwwmmm........',
  '.wwmmmmm.......',
  '.mmmmmmyyy.....',
  '..www..........',
  '................',
];

export const GUN_MINIGUN: PixelRows = [
  '................',
  '....yyy.........',
  '...mmmmmm.......',
  '.mmmmmmmmmm.....',
  '...mmmmmm.......',
  '....yyy.........',
  '................',
  '................',
];

export const PICK_AK: PixelRows = [
  '................',
  '.kkkkkkkkkk.....',
  '.kyyyyyyyk......',
  '.kwwwwwmk.......',
  '.kkkkkkk........',
  '................',
  '................',
  '................',
];

export const PICK_MINI: PixelRows = [
  '................',
  '.kkkkkkkkkk.....',
  '.kyyyyyyyk......',
  '.kmmmmmmmk......',
  '.kkkkkkk........',
  '................',
  '................',
  '................',
];

export const COIN_FRAMES: readonly PixelRows[] = [
  ['......', '......', '.yyyy.', '.yyyy.', '.yyyy.', '......'],
  ['......', '.yy...', '.yyyy.', '.yyyy.', '..yy..', '......'],
  ['......', '......', '.yyyy.', '.yyyy.', '.yyyy.', '......'],
  ['......', '...yy.', '.yyyy.', '.yyyy.', '..yy..', '......'],
].map((rows) => rows.map((r) => r.padEnd(6, '.')));

export const BULLET_DEAGLE: PixelRows = ['yy..', 'yy..'];
export const BULLET_AK: PixelRows = ['yyyy', 'yyyy'];
export const BULLET_MINI: PixelRows = ['yyyyyy', 'yyyyyy'];

export const FOE_SHOT: PixelRows = [
  '.....',
  '.yry.',
  '.yyy.',
  '.yry.',
  '.....',
];

export const MUZZLE_FLASH: PixelRows = [
  '........',
  '..yyyy..',
  '.yhhhyy.',
  '.yhhhy..',
  '..yyyy..',
  '........',
];

export const CASING: PixelRows = [
  '..',
  'yy',
  'ya',
];