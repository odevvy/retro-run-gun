import type { PixelRows } from '../draw';

const TILE = 16;
const tileRow = (s: string): string => s.padEnd(TILE, '.').slice(0, TILE);

export const TILE_GRASS: PixelRows = Array.from({ length: TILE }, (_, i) =>
  tileRow(
    i === 0
      ? '..ppppppppppppu.'
      : i < 4
        ? '..pppppppppppp..'
        : i === 7
          ? '..uu....uu......'
          : '.uu........uu...',
  ),
);

export const TILE_DIRT: PixelRows = Array.from({ length: TILE }, (_, i) =>
  tileRow(
    i === 0
      ? '.oooooooooooooo.'
      : i % 5 === 2
        ? '..aa....aa......'
        : '.oooooooooooooo.',
  ),
);

export const TILE_STONE: PixelRows = Array.from({ length: TILE }, (_, i) =>
  tileRow(
    i % 4 === 0
      ? '.iiiiiiiiiiiiii.'
      : i % 3 === 1
        ? '.iiibbiiibbiiii.'
        : '.bbbbbbbbbbbbbb.',
  ),
);

export const TILE_PLANK: PixelRows = Array.from({ length: TILE }, () =>
  tileRow('.wwwwwwwwwwwwww.'),
);

export const TILE_PIT: PixelRows = Array.from({ length: TILE }, (_, i) =>
  tileRow(i < 2 ? '.kkkkkkkkkkkkkkk' : '.k....k....k...k'),
);

export const FLAG: PixelRows = [
  tileRow('..dd............'),
  tileRow('..dd...gggg.....'),
  tileRow('..dd...gggg.....'),
  tileRow('..dd...gggggyy..'),
  tileRow('..dd...yyyy.....'),
  tileRow('..dd...yyyy.....'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
  tileRow('..dd............'),
].slice(0, 28);

function row64(s: string): string {
  return s.padEnd(64, '.').slice(0, 64);
}

export const PARA_MOUNTAIN: PixelRows = Array.from({ length: 32 }, (_, y) => {
  const peak = Math.max(4, Math.floor((32 - y) * 1.4));
  const pad = Math.max(0, Math.floor((64 - peak) / 2));
  return row64(`${'.'.repeat(pad)}${'b'.repeat(peak)}${'.'.repeat(64 - pad - peak)}`);
});

export const PARA_TREES: PixelRows = Array.from({ length: 24 }, (_, y) => {
  if (y > 14) {
    return row64(`${'d'.repeat(10)}${'.'.repeat(44)}${'d'.repeat(10)}`);
  }
  if (y > 10) {
    return row64(`${'.'.repeat(6)}${'u'.repeat(8)}${'.'.repeat(36)}${'u'.repeat(8)}${'.'.repeat(6)}`);
  }
  return row64(`${'.'.repeat(4)}${'p'.repeat(10)}${'.'.repeat(36)}${'p'.repeat(10)}${'.'.repeat(4)}`);
});