/** Pixels that belong to HUD ink (not level sky/backdrop). */
export function isHudForegroundPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 128) {
    return false;
  }
  if (r >= 220 && g >= 50 && g <= 100 && b <= 90) {
    return true;
  }
  if (r >= 240 && g >= 235 && b >= 235) {
    return true;
  }
  if (r >= 235 && g >= 180 && b <= 120) {
    return true;
  }
  if (g >= 200 && b >= 220 && r <= 180) {
    return true;
  }
  if (r >= 210 && g >= 150 && b <= 90) {
    return true;
  }
  return false;
}

export type HudInkBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
};