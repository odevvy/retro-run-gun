import { createCanvas, registerFont } from 'canvas';
import { writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ttfPath = join(root, 'assets/fonts/Silkscreen-Regular.ttf');
const outDir = join(root, 'public/fonts');

const FONT_SIZE = 8;
const PADDING = 1;
const CHARSET =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';

registerFont(ttfPath, { family: 'Silkscreen' });

await mkdir(outDir, { recursive: true });

const measureCanvas = createCanvas(1, 1);
const measureCtx = measureCanvas.getContext('2d');
measureCtx.font = `${FONT_SIZE}px Silkscreen`;

const glyphs = [];
let atlasW = 0;
let rowH = FONT_SIZE + PADDING * 2;

for (const char of CHARSET) {
  const metrics = measureCtx.measureText(char);
  const w = Math.max(1, Math.ceil(metrics.width));
  glyphs.push({ char, w, h: FONT_SIZE });
  atlasW += w + PADDING * 2;
}

atlasW = Math.max(256, Math.ceil(atlasW / 256) * 256);
const atlasH = Math.ceil((glyphs.length * (FONT_SIZE + PADDING * 2)) / atlasW) * (FONT_SIZE + PADDING * 2);
const atlas = createCanvas(atlasW, Math.max(rowH, atlasH));
const ctx = atlas.getContext('2d');
ctx.clearRect(0, 0, atlasW, atlas.height);
ctx.font = `${FONT_SIZE}px Silkscreen`;
ctx.fillStyle = '#ffffff';
ctx.textBaseline = 'top';

let cursorX = 0;
let cursorY = 0;
const lineH = FONT_SIZE + PADDING * 2;
const letters = [];

for (const glyph of glyphs) {
  const cellW = glyph.w + PADDING * 2;
  if (cursorX + cellW > atlasW) {
    cursorX = 0;
    cursorY += lineH;
  }
  ctx.fillText(glyph.char, cursorX + PADDING, cursorY + PADDING);
  letters.push({
    id: glyph.char.charCodeAt(0),
    x: cursorX,
    y: cursorY,
    width: cellW,
    height: lineH,
    xoffset: 0,
    yoffset: 0,
    xadvance: glyph.w,
  });
  cursorX += cellW;
}

const pngPath = join(outDir, 'silkscreen.png');
writeFileSync(pngPath, atlas.toBuffer('image/png'));

const lines = [
  '<?xml version="1.0"?>',
  '<font>',
  `  <info face="Silkscreen" size="${FONT_SIZE}" bold="0" italic="0" charset="" unicode="1" stretchH="100" smooth="0" aa="0" padding="0,0,0,0" spacing="0,0" outline="0"/>`,
  `  <common lineHeight="${lineH}" base="${FONT_SIZE}" scaleW="${atlasW}" scaleH="${atlas.height}" pages="1" packed="0" alphaChnl="1" redChnl="0" greenChnl="0" blueChnl="0"/>`,
  '  <pages>',
  '    <page id="0" file="silkscreen.png"/>',
  '  </pages>',
  '  <chars count="' + letters.length + '">',
];

for (const letter of letters) {
  lines.push(
    `    <char id="${letter.id}" x="${letter.x}" y="${letter.y}" width="${letter.width}" height="${letter.height}" xoffset="${letter.xoffset}" yoffset="${letter.yoffset}" xadvance="${letter.xadvance}" page="0" chnl="15"/>`,
  );
}
lines.push('  </chars>', '</font>', '');

writeFileSync(join(outDir, 'silkscreen.xml'), lines.join('\n'));
console.log(`Wrote ${pngPath} (${atlasW}x${atlas.height}) and silkscreen.xml`);