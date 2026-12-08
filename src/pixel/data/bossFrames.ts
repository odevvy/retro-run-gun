import type { PixelRows } from '../draw';

function pad48(rows: string[]): PixelRows {
  const out = rows.map((r) => r.padEnd(48, '.').slice(0, 48));
  while (out.length < 48) {
    out.push('.'.repeat(48));
  }
  return out.slice(0, 48);
}

const sharedTop = [
  '................mmkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
  '...............mrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrm',
  '..............kriiibbbbbbbbiiiiiiiiibbbbbbbbirk',
  '.............kriibnnnnnnnnnnnnnnnnnnnnnnnnbbirk',
  '.............kriibnbbbbbbbbbbbbbbbbbbbbbnbbirk',
  '.............kriibnbsbbbbbbbbbbbbbbbbbsbnbbirk',
  '.............kriibnbbbbkkkkkkkkkkkkbbbbbnbbirk',
  '..............kriibnnnnnnnnnnnnnnnnnnnnnbbirkk',
  '...............kkriibbbbbbbbbbbbbbbbbbbirkkkk',
];

const legs = [
  '............kkkkiiiiiiiiiiiiiiiiiiiiiiiiiiikkkk',
  '...........kiiiibbbbbbbbbbbbbbbbbbbbbbbbbiiiik',
  '..........kiiibnnnnnnnnnnnnnnnnnnnnnnnnnbbbiiik',
  '..........kiibnwwwwwwwwwwwwwwwwwwwwwwwwwnbbiiik',
  '..........kiibnwwyyyyyyyyyyyyyyyyyyyyywnbbiiik',
  '..........kiibnwwy..yyyyyyyyyyyyyyyyy.wnbbiiik',
  '..........kiibnwwyyyyyyyyyyyyyyyyyyyyywnbbiiik',
  '..........kiibnwwwwwwwwwwwwwwwwwwwwwwwwwnbbiiik',
  '...........kiiibbbbbbbbbbbbbbbbbbbbbbbbbbiiiik',
  '............kkkkiiiiiiiiiiiiiiiiiiiiiiiiiiikkkk',
  '..............kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
];

const cannon = [
  '....kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
  '....kwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwk',
  '....kwwyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyywwk',
  '....kwwyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyywwk',
  '....kwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwk',
  '....kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
];

function bossFrame(extra: string[]): PixelRows {
  return pad48([...sharedTop, ...extra, ...legs]);
}

const idleExtra = [
  '............mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
  '...........miiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiim',
  '..........miiibbbbbbbbbbbbbbbbbbbbbbbbbbbiiim',
  ...cannon.slice(0, 4),
];

const telegraphExtra = [
  '............mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
  '...........mhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhm',
  '..........mhiiyyyyyyyyyyyyyyyyyyyyyyyyyyyiihm',
  '..........mhiiyyyyyyyyyyyyyyyyyyyyyyyyyyyiihm',
  ...cannon.slice(0, 4),
];

const enragedExtra = [
  '............mrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrm',
  '...........mriiiiiiiiiiiiiiiiiiiiiiiiiiiiiirm',
  '..........mriibbbbbbbbbbbbbbbbbbbbbbbbbbbrirm',
  '..........mriibrrrrrrrrrrrrrrrrrrrrrrrrrbrirm',
  ...cannon.slice(0, 4),
];

export const BOSS_FRAMES: readonly PixelRows[] = [
  bossFrame(idleExtra),
  bossFrame(telegraphExtra),
  bossFrame(enragedExtra),
];

export const BOSS_FRAME = {
  idle: 0,
  telegraph: 1,
  enraged: 2,
} as const;