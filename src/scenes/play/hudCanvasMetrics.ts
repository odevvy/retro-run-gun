import type { PlayScene } from '../PlayScene';
import { canvasOpaqueBox } from './hudCanvasOpaque';

export async function validateHudCanvasPixels(scene: PlayScene): Promise<string[]> {
  const errors: string[] = [];
  scene.refreshHud();
  const m = scene.hudLayoutMetrics;
  const coin = m.coinBounds;
  const money = m.moneyBounds;
  const sl = m.scoreLabelBounds;
  const sv = m.scoreValueBounds;
  if (!coin || !money || !sl || !sv) {
    return ['hud metrics missing score/money bounds'];
  }

  const pad = 1;
  const coinInk = await canvasOpaqueBox(scene, {
    x: coin.left - pad,
    y: coin.top - pad,
    w: coin.right - coin.left + 1 + pad * 2,
    h: coin.bottom - coin.top + 1 + pad * 2,
  });
  const moneyInk = await canvasOpaqueBox(scene, {
    x: money.left - pad,
    y: money.top - pad,
    w: money.right - money.left + 1 + pad * 2,
    h: money.bottom - money.top + 1 + pad * 2,
  });
  const scoreLabelInk = await canvasOpaqueBox(scene, {
    x: sl.left - pad,
    y: sl.top - pad,
    w: sl.right - sl.left + 1 + pad * 2,
    h: sl.bottom - sl.top + 1 + pad * 2,
  });
  const scoreValInk = await canvasOpaqueBox(scene, {
    x: sv.left - pad,
    y: sv.top - pad,
    w: sv.right - sv.left + 1 + pad * 2,
    h: sv.bottom - sv.top + 1 + pad * 2,
  });

  if (coinInk && moneyInk) {
    if (Math.abs(coinInk.cy - moneyInk.cy) > 0.5) {
      errors.push(
        `coin cy ${coinInk.cy.toFixed(2)} !== money digit cy ${moneyInk.cy.toFixed(2)} (canvas)`,
      );
    }
  }
  if (coinInk && moneyInk && scoreLabelInk && scoreValInk) {
    const scoreGap = scoreValInk.left - scoreLabelInk.right - 1;
    const moneyGap = moneyInk.left - coinInk.right - 1;
    if (scoreGap !== moneyGap) {
      errors.push(
        `canvas money gap ${moneyGap}px !== SCORE gap ${scoreGap}px`,
      );
    }
  }

  const heartInk = await canvasOpaqueBox(scene, {
    x: m.heartBounds.left,
    y: m.heartBounds.top,
    w: 12,
    h: m.heartBounds.bottom - m.heartBounds.top + 1,
  });
  const weaponInk =
    m.weaponBounds &&
    (await canvasOpaqueBox(scene, {
      x: m.weaponBounds.left,
      y: m.weaponBounds.top,
      w: 80,
      h: m.weaponBounds.bottom - m.weaponBounds.top + 1,
    }));
  const creditsInk =
    m.creditsBounds &&
    (await canvasOpaqueBox(scene, {
      x: m.creditsBounds.left,
      y: m.creditsBounds.top,
      w: 100,
      h: m.creditsBounds.bottom - m.creditsBounds.top + 1,
    }));

  if (heartInk && weaponInk && heartInk.left !== weaponInk.left) {
    errors.push(`weapon left opaque ${weaponInk.left} !== heart ${heartInk.left}`);
  }
  if (heartInk && creditsInk && heartInk.left !== creditsInk.left) {
    errors.push(`credits left opaque ${creditsInk.left} !== heart ${heartInk.left}`);
  }

  return errors;
}