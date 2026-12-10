import type { PlayScene } from '../PlayScene';
import { canvasOpaqueBox } from './hudCanvasOpaque';

export type HudCanvasMeasurements = {
  heartLeft: number;
  weaponLeft: number;
  creditsLeft: number | null;
  heartCenterY: number;
  scoreCenterY: number;
  weaponCenterY: number;
  moneyDigitCenterY: number;
  coinCenterY: number;
  digitCenterY: number;
  coinToDigitGap: number;
  scoreGap: number;
};

const ink = { hudInk: true } as const;

export async function measureHudCanvasAlignment(
  scene: PlayScene,
): Promise<HudCanvasMeasurements> {
  scene.refreshHud();
  const m = scene.hudLayoutMetrics;

  const heartInk = await canvasOpaqueBox(
    scene,
    {
      x: m.heartBounds.left,
      y: m.heartBounds.top,
      w: 10,
      h: m.heartBounds.bottom - m.heartBounds.top + 1,
    },
    ink,
  );
  const weaponInk =
    m.weaponBounds &&
    (await canvasOpaqueBox(
      scene,
      {
        x: m.hudLeftX - 2,
        y: m.weaponRowY,
        w: 96,
        h: 12,
      },
      ink,
    ));
  let creditsInk = null;
  if (m.creditsRowY !== null) {
    creditsInk = await canvasOpaqueBox(
      scene,
      {
        x: m.hudLeftX - 2,
        y: m.creditsRowY,
        w: 72,
        h: 12,
      },
      ink,
    );
  }

  const sl = m.scoreLabelBounds!;
  const sv = m.scoreValueBounds!;
  const scoreLabelInk = await canvasOpaqueBox(
    scene,
    {
      x: sl.left - 1,
      y: sl.top,
      w: sl.right - sl.left + 3,
      h: sl.bottom - sl.top + 1,
    },
    ink,
  );
  const scoreValInk = await canvasOpaqueBox(
    scene,
    {
      x: sv.left - 1,
      y: sv.top,
      w: sv.right - sv.left + 3,
      h: sv.bottom - sv.top + 1,
    },
    ink,
  );

  const coin = m.coinBounds!;
  const money = m.moneyBounds!;
  const coinInk = await canvasOpaqueBox(
    scene,
    {
      x: coin.left - 1,
      y: coin.top - 1,
      w: coin.right - coin.left + 4,
      h: coin.bottom - coin.top + 3,
    },
    ink,
  );
  const moneyInk = await canvasOpaqueBox(
    scene,
    {
      x: money.left - 2,
      y: money.top,
      w: money.right - money.left + 4,
      h: money.bottom - money.top + 1,
    },
    ink,
  );

  if (
    !heartInk ||
    !weaponInk ||
    !scoreLabelInk ||
    !scoreValInk ||
    !coinInk ||
    !moneyInk
  ) {
    throw new Error('HUD canvas ink measure failed (crop empty)');
  }

  const scoreInkTop = Math.min(scoreLabelInk.top, scoreValInk.top);
  const scoreInkBottom = Math.max(scoreLabelInk.bottom, scoreValInk.bottom);
  const scoreCenterY = (scoreInkTop + scoreInkBottom) / 2;

  const scoreGap = scoreValInk.left - scoreLabelInk.right - 1;
  const coinToDigitGap = moneyInk.left - coinInk.right - 1;

  return {
    heartLeft: heartInk.left,
    weaponLeft: weaponInk.left,
    creditsLeft: creditsInk?.left ?? null,
    heartCenterY: heartInk.cy,
    scoreCenterY,
    weaponCenterY: weaponInk.cy,
    moneyDigitCenterY: moneyInk.cy,
    coinCenterY: coinInk.cy,
    digitCenterY: moneyInk.cy,
    coinToDigitGap,
    scoreGap,
  };
}

export async function validateHudCanvasPixels(scene: PlayScene): Promise<string[]> {
  const errors: string[] = [];
  let measured: HudCanvasMeasurements;
  try {
    measured = await measureHudCanvasAlignment(scene);
  } catch (e) {
    return [e instanceof Error ? e.message : 'HUD canvas measure failed'];
  }

  if (measured.heartLeft !== measured.weaponLeft) {
    errors.push(
      `weapon left opaque ${measured.weaponLeft} !== heart ${measured.heartLeft}`,
    );
  }
  if (measured.creditsLeft !== null && measured.heartLeft !== measured.creditsLeft) {
    errors.push(
      `credits left opaque ${measured.creditsLeft} !== heart ${measured.heartLeft}`,
    );
  }
  if (Math.round(measured.heartCenterY) !== Math.round(measured.scoreCenterY)) {
    errors.push(
      `row1 heart cy ${measured.heartCenterY.toFixed(2)} !== SCORE cy ${measured.scoreCenterY.toFixed(2)}`,
    );
  }
  if (Math.round(measured.weaponCenterY) !== Math.round(measured.moneyDigitCenterY)) {
    errors.push(
      `row2 weapon cy ${measured.weaponCenterY.toFixed(2)} !== money digit cy ${measured.moneyDigitCenterY.toFixed(2)}`,
    );
  }
  if (Math.round(measured.coinCenterY) !== Math.round(measured.digitCenterY)) {
    errors.push(
      `coin cy ${measured.coinCenterY.toFixed(2)} !== digit cy ${measured.digitCenterY.toFixed(2)}`,
    );
  }
  if (measured.coinToDigitGap !== measured.scoreGap) {
    errors.push(
      `coin→digit gap ${measured.coinToDigitGap}px !== SCORE gap ${measured.scoreGap}px`,
    );
  }

  return errors;
}