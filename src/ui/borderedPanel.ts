import { SILKSCREEN_SIZE } from '../gameText';

export const BANNER_PAD_Y = 8;
export const BANNER_LINE_GAP = 4;

export function bannerLineStep(): number {
  return SILKSCREEN_SIZE + BANNER_LINE_GAP;
}

export function bannerPanelHeight(lineCount: number): number {
  return (
    BANNER_PAD_Y * 2 +
    lineCount * SILKSCREEN_SIZE +
    Math.max(0, lineCount - 1) * BANNER_LINE_GAP
  );
}

export type BannerPaddingMetrics = {
  padTop: number;
  padBottom: number;
};

export function measureBannerPadding(
  panelY: number,
  panelH: number,
  firstTextY: number,
  lastTextBottom: number,
): BannerPaddingMetrics {
  const innerTop = panelY + 1;
  const innerBottom = panelY + panelH - 2;
  return {
    padTop: firstTextY - innerTop,
    padBottom: innerBottom - lastTextBottom,
  };
}