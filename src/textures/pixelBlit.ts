/** Shared 1×1 blit helpers for code-drawn sprite atlases. */

export function blitPixelRows(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Record<string, number>,
  width: number,
): void {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y] ?? '';
    for (let x = 0; x < width; x += 1) {
      const ch = row[x] ?? '.';
      const color = palette[ch];
      if (color === undefined) {
        continue;
      }
      ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export function stampNearest(textures: Phaser.Textures.TextureManager, key: string): void {
  if (!textures.exists(key)) {
    return;
  }
  textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
}