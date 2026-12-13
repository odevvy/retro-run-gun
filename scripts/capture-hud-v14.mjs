import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4194;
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
    if (previewProc?.exitCode !== null && previewProc?.exitCode !== undefined) {
      throw new Error(`preview exited ${previewProc.exitCode} before ready`);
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
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  const shirtErrors = await page.evaluate(() => window.__proof.validatePlayerShirtOutsideTorsoMask());
  const shirtReport = await page.evaluate(() => window.__proof.playerShirtOutsideTorsoReport());
  console.log(
    'shirt outside torso per frame:',
    JSON.stringify(shirtReport.map((r) => ({ id: r.id, count: r.count }))),
  );
  if (shirtErrors.length > 0) {
    throw new Error(shirtErrors.join('\n'));
  }

  const heroStrip = await page.evaluate(() => window.__proof.playerContactSheetPng8x());
  if (!heroStrip?.startsWith('data:image/png')) {
    throw new Error('playerContactSheetPng8x missing');
  }
  await saveDataUrl(heroStrip, 'hud-v14-hero-frames-live-8x.png');

  await page.evaluate(() => window.__proof.prepUpgradeMenuShot('deagle_only'));
  const deagleErrors = await page.evaluate(() => window.__proof.validateUpgradeMenuDeagleIconInk());
  const rowErrors = await page.evaluate(() => window.__proof.validateUpgradeMenuRowHighlightInk());
  const deagleInk = await page.evaluate(() => window.__proof.measureUpgradeMenuInk());
  const rowGaps = await page.evaluate(() => window.__proof.measureUpgradeMenuRowHighlightGaps());
  if (deagleErrors.length > 0) {
    throw new Error(deagleErrors.join('\n'));
  }
  if (rowErrors.length > 0) {
    throw new Error(rowErrors.join('\n'));
  }

  await page.evaluate(() => window.__proof.prepUpgradeMenuShot('all_lower'));
  const upgradePng = await page.evaluate(() => window.__proof.upgradeMenuZoomPng4x());
  if (!upgradePng?.startsWith('data:image/png')) {
    throw new Error('upgradeMenuZoomPng4x missing');
  }
  await saveDataUrl(upgradePng, 'hud-v14-upgrades-live-4x.png');
  const selectedInk = await page.evaluate(() => window.__proof.measureUpgradeMenuInk());

  const metricsPath = `${artifacts}/hud-v14-metrics.json`;
  const metrics = {
    shirtOutsideTorso: shirtReport.map((r) => ({ id: r.id, count: r.count })),
    deagleIconCenterY: deagleInk.deagleIconCenterY,
    deagleNameInkCenterY: deagleInk.deagleNameInkCenterY,
    deagleIconDeltaY: deagleInk.deagleIconDeltaY,
    rowHighlightGaps: rowGaps,
    selectedRowOnShot: selectedInk?.selectedRow ?? null,
  };
  await writeFile(metricsPath, JSON.stringify(metrics, null, 2));
  console.log(`${metricsPath}`, JSON.stringify(metrics));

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