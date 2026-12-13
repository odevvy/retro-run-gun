import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4197;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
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

async function waitServer(base, previewProc) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (previewProc?.exitCode != null) {
      throw new Error(`preview exited ${previewProc.exitCode}`);
    }
    if (await serverReady(base)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

async function saveDataUrl(dataUrl, name) {
  const path = `${artifacts}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  const buf = await readFile(path);
  const md5 = createHash('md5').update(buf).digest('hex');
  console.log(`${path} md5=${md5}`);
  return md5;
}

async function main() {
  await mkdir(artifacts, { recursive: true });
  await run('npm', ['run', 'build:proof']);
  let preview = null;
  if (!(await serverReady(playBase))) {
    preview = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
      { stdio: 'ignore', detached: true },
    );
    await waitServer(playBase, preview);
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  const shirtErrors = await page.evaluate(() => window.__proof.validateShirtScrubbedOutsideTorso());
  const scrubDiff = await page.evaluate(() => window.__proof.playerV15ShirtScrubPixelDiff());
  if (shirtErrors.length > 0) {
    throw new Error(shirtErrors.join('\n'));
  }

  const frameWait = () =>
    page.evaluate(
      () =>
        new Promise((r) => {
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)));
        }),
    );

  await page.evaluate(() => window.__proof.prepUpgradeMenuHeaderProof());
  await frameWait();
  const header1x = await page.evaluate(() => window.__proof.hudV15FullCanvasPng1x());
  const header6x = await page.evaluate(() => window.__proof.upgradeMenuHeaderCrop6x());
  const headerMetrics = await page.evaluate(() => window.__proof.measureUpgradeHeaderCanvasRows());
  if (!headerMetrics) {
    throw new Error('measureUpgradeHeaderCanvasRows returned null');
  }
  const headerErrors = await page.evaluate(
    (m) => window.__proof.validateUpgradeHeaderCanvasMetrics(m),
    headerMetrics,
  );
  await saveDataUrl(header1x, 'hud-v15-upgrades-header-live-1x.png');
  await saveDataUrl(header6x, 'hud-v15-upgrades-header-live-6x.png');
  if (headerErrors.length > 0) {
    throw new Error(headerErrors.join('\n'));
  }

  await page.evaluate(() => window.__proof.prepUpgradeMenuShot('deagle_only'));
  await frameWait();
  const row1x = await page.evaluate(() => window.__proof.hudV15FullCanvasPng1x());
  const row6x = await page.evaluate(() => window.__proof.upgradeMenuSelectedRowCrop6x());
  const rowMetrics = await page.evaluate(() => window.__proof.measureUpgradeSelectedRowCanvasRows());
  if (!rowMetrics) {
    throw new Error('measureUpgradeSelectedRowCanvasRows returned null');
  }
  const rowErrors = await page.evaluate(
    (m) => window.__proof.validateUpgradeRowCanvasMetrics(m),
    rowMetrics,
  );
  await saveDataUrl(row1x, 'hud-v15-upgrades-row-live-1x.png');
  await saveDataUrl(row6x, 'hud-v15-upgrades-row-live-6x.png');
  if (rowErrors.length > 0) {
    throw new Error(rowErrors.join('\n'));
  }

  const metricsPath = `${artifacts}/hud-v15-metrics.json`;
  const metrics = {
    shirtScrubDiff: scrubDiff.map((f) => ({ id: f.id, changeCount: f.changes.length, changes: f.changes })),
    upgradeHeaderCanvasRows: headerMetrics,
    upgradeRowCanvasRows: rowMetrics,
  };
  await writeFile(metricsPath, JSON.stringify(metrics, null, 2));
  console.log(metricsPath, JSON.stringify(metrics));

  await page.evaluate(() => window.__proof.prepHudV15HeroIdleShot());
  await frameWait();
  const idle1x = await page.evaluate(() => window.__proof.hudV15FullCanvasPng1x());
  const idle6x = await page.evaluate(() => window.__proof.hudV15HeroIdleCrop6x());
  await saveDataUrl(idle1x, 'hud-v15-hero-idle-live-1x.png');
  await saveDataUrl(idle6x, 'hud-v15-hero-idle-live-6x.png');

  await page.evaluate(() => window.__proof.prepHudV15HeroShootShot());
  await frameWait();
  const shoot1x = await page.evaluate(() => window.__proof.hudV15FullCanvasPng1x());
  const shoot6x = await page.evaluate(() => window.__proof.hudV15HeroShootCrop6x());
  await saveDataUrl(shoot1x, 'hud-v15-hero-shoot-live-1x.png');
  await saveDataUrl(shoot6x, 'hud-v15-hero-shoot-live-6x.png');

  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});