import type { PixelRows } from '../draw';

const W = 16;
const H = 24;

function pad(rows: string[]): PixelRows {
  const out = rows.map((row) => row.padEnd(W, '.').slice(0, W));
  while (out.length < H) {
    out.push('.'.repeat(W));
  }
  return out.slice(0, H);
}

const base = [
  '......kkk.......',
  '.....keeeek.....',
  '....keeeeeek....',
  '....kestseek....',
  '.....keeeek.....',
  '....keeeeeek....',
  '...kebbbbbek....',
  '...kebsbsbek....',
  '....kebbbek.....',
  '...keaaaaek.....',
  '....kebbek......',
  '.....kddk.......',
  '.....kddk.......',
  '.....k..k.......',
  '.....k..k.......',
  '....kk..kk......',
  '....kk..kk......',
  '...kk....kk.....',
  '...kk....kk.....',
  '...kk....kk.....',
  '................',
  '................',
  '................',
  '................',
];

const stand = pad(base);
const runA = pad([
  '......kkk.......',
  '.....keeeek.....',
  '....keeeeeek....',
  '....kestseek....',
  '.....keeeek.....',
  '....keeeeeek....',
  '...kebbbbbek....',
  '...kebsbsbek....',
  '....kebbbek.....',
  '...keaaaaek.....',
  '....kebbek......',
  '....kddk........',
  '...kddk.........',
  '..kddk..........',
  '..k..k..........',
  '.kk..kk.........',
  '.kk..kk.........',
  'kk....kk........',
  'k......k........',
  'k......k........',
  '................',
  '................',
  '................',
  '................',
]);
const runB = pad([
  '......kkk.......',
  '.....keeeek.....',
  '....keeeeeek....',
  '....kestseek....',
  '.....keeeek.....',
  '....keeeeeek....',
  '...kebbbbbek....',
  '...kebsbsbek....',
  '....kebbbek.....',
  '...keaaaaek.....',
  '....kebbek......',
  '.....kddk.......',
  '.....kddk.......',
  '....k..k........',
  '....k..k........',
  '...k....k.......',
  '...k....k.......',
  '..k......k......',
  '..k......k......',
  '..k......k......',
  '................',
  '................',
  '................',
  '................',
]);

const death = pad([
  '................',
  '................',
  '...kkkkkkkk.....',
  '..khhhhhhhk.....',
  '.khhhhhhhhhk....',
  '.khhhhhhhhhk....',
  '..khhhhhhhk.....',
  '...kkkkkkkk.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

export const SOLDIER_FRAMES: readonly PixelRows[] = [stand, runA, runB, runA, stand, death];

export const SOLDIER_FRAME = {
  idle: 0,
  runStart: 1,
  runEnd: 3,
  death: 5,
} as const;