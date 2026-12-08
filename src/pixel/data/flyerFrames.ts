import type { PixelRows } from '../draw';

function row(s: string): string {
  return s;
}

/** Scout drone, 22×14. Rotor anim on top. */
export const FLYER_FRAMES: readonly PixelRows[] = [
  [
    row('......mmmmmm........'),
    row('....mmmyyyymmm......'),
    row('...mmmyyyyyymmm.....'),
    row('..mmiiiiiiiiiimm....'),
    row('.mmibbbbbbbbimmm...'),
    row('.mmibssssbssimmm...'),
    row('..mmibbbbbimmm......'),
    row('...mmmiiiiimmm.......'),
    row('....mmkkkkmm........'),
    row('.....mkkkkmm........'),
    row('......mmmm..........'),
    row('....................'),
    row('....................'),
    row('....................'),
  ],
  [
    row('...mmmmmmmmmm.......'),
    row('.....myyyym.........'),
    row('....mmyyyymm........'),
    row('..mmiiiiiiiiiimm....'),
    row('.mmibbbbbbbbimmm...'),
    row('.mmibssssbssimmm...'),
    row('..mmibbbbbimmm......'),
    row('...mmmiiiiimmm.......'),
    row('....mmkkkkmm........'),
    row('.....mkkkkmm........'),
    row('......mmmm..........'),
    row('....................'),
    row('....................'),
    row('....................'),
  ],
  [
    row('.....mmmmmm.........'),
    row('...mmyyyyyymm.......'),
    row('....mmmyyyymm.......'),
    row('..mmiiiiiiiiiimm....'),
    row('.mmibbbbbbbbimmm...'),
    row('.mmibssssbssimmm...'),
    row('..mmibbbbbimmm......'),
    row('...mmmiiiiimmm.......'),
    row('....mmkkkkmm........'),
    row('.....mkkkkmm........'),
    row('......mmmm..........'),
    row('....................'),
    row('....................'),
    row('....................'),
  ],
];