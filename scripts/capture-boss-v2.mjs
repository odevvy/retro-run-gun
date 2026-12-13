import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4200;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

const CHANGED_STRINGS = [
  'src/scenes/PlayScene.ts: PRESS R TO RESTART → PRESS ENTER TO RESTART',
  'src/scenes/PlayScene.ts: PRESS R/ENTER → PRESS ENTER',
  'src/scenes/PlayScene.ts: PRESS R/ENTER FOR LEVEL 1 → PRESS ENTER FOR LEVEL 1',
];

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function serverReady(base) {
  try {
    const r = await fetch(base);
    return r.ok;
  } catch {
    return false;
  }
}

async function waitServer(previewProc) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (previewProc?.exitCode != null) {
      throw new Error(`preview exited ${previewProc.exitCode}`);
    }
    if (await serverReady(playBase)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

async function savePng(page, name, pngFn = () => window.__proof.bossV1CanvasPng1x()) {
  const dataUrl = await page.evaluate(pngFn);
  if (!dataUrl) {
    throw new Error(`${name}: canvas png failed`);
  }
  const path = `${artifacts}/${name}.png`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  console.log(path);
  return { path, dataUrl };
}

async function captureOnce() {
  await mkdir(artifacts, { recursive: true });
  await run('npm', ['run', 'build:proof']);

  let preview = null;
  if (!(await serverReady(playBase))) {
    preview = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
      { stdio: 'ignore', detached: true },
    );
    await waitServer(preview);
  }

  const browser = await chromium.launch({ headless: true });
  const lines = [];

  const pageBanner = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await pageBanner.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await pageBanner.waitForFunction(() => '__proof' in window);
  await pageBanner.evaluate(() => window.__proof.proofBossV2PrepBannerShot());
  await pageBanner.waitForTimeout(150);
  const { dataUrl: bannerUrl } = await savePng(pageBanner, 'boss-v2-banner');
  const measure = await pageBanner.evaluate(async (url) => {
    const m = await window.__proof.measureBossBannerV2Png(url);
    if (!m) {
      return { m: null, errors: ['banner measure returned null'] };
    }
    const errors = [];
    if (Math.abs(m.gapTop - m.gapBottom) > 1) {
      errors.push(`gap mismatch gapTop=${m.gapTop} gapBottom=${m.gapBottom}`);
    }
    if (m.gapTop < 3 || m.gapBottom < 3) {
      errors.push(`padding too small gapTop=${m.gapTop} gapBottom=${m.gapBottom}`);
    }
    return { m, errors };
  }, bannerUrl);
  if (measure.errors.length) {
    throw new Error(measure.errors.join('; '));
  }
  const b = measure.m;
  lines.push(
    '=== boss-v2-banner (1x raw rows) ===',
    `border top row: ${b.borderTop}`,
    `border bottom row: ${b.borderBottom}`,
    `text ink top row: ${b.inkTop}`,
    `text ink bottom row: ${b.inkBottom}`,
    `gap above ink (inner top): ${b.gapTop}px`,
    `gap below ink (inner bottom): ${b.gapBottom}px`,
  );

  const dialogs = [
    ['gameOver', 'dialog-v2-game-over'],
    ['advance', 'dialog-v2-advance'],
    ['win', 'dialog-v2-win'],
  ];
  for (const [kind, name] of dialogs) {
    const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
    await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window);
    await page.evaluate((k) => window.__proof.proofDialogV2Show(k), kind);
    await page.waitForTimeout(100);
    await savePng(page, name);
    const promptLine = await page.evaluate(() => {
      const lines = window.__proof.endPanelLines?.() ?? [];
      return lines.find((l) => /PRESS/i.test(l)) ?? '';
    });
    lines.push(`=== ${name} ===`, `prompt line: ${promptLine}`);
    if (/PRESS\s+R/i.test(promptLine) || /R\/ENTER/i.test(promptLine)) {
      throw new Error(`${name}: still shows R in prompt: ${promptLine}`);
    }
    await page.close();
  }

  lines.push('', '=== dialog string changes ===', ...CHANGED_STRINGS);

  const measurePath = `${artifacts}/boss-v2-measure.txt`;
  await writeFile(measurePath, `${lines.join('\n')}\n`);
  console.log(measurePath);

  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
}

let err = null;
for (let attempt = 1; attempt <= 2; attempt += 1) {
  try {
    await captureOnce();
    err = null;
    break;
  } catch (e) {
    err = e;
    console.error(`capture attempt ${attempt} failed:`, e);
  }
}

if (err) {
  console.error('Stopping after 2 failed capture attempts.');
  process.exitCode = 1;
}