import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4187;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';
const LOOP_MS = 8500;

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function waitServer(base) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(base);
      if (r.ok) {
        return;
      }
    } catch {
      // boot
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
  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { stdio: 'ignore', detached: true },
  );
  await waitServer(playBase);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proofTitle' in window);
  await page.waitForTimeout(400);

  const promptLabel = await page.evaluate(() => window.__proofTitle.promptLabel());
  if (promptLabel !== 'PUSH ENTER TO START') {
    throw new Error(`prompt label "${promptLabel}"`);
  }
  console.log('prompt label ok');

  const gunErrors = await page.evaluate(() => window.__proofTitle.validateTitleHeroGunHandOverlapLive());
  if (gunErrors.length > 0) {
    throw new Error(`validateTitleHeroGunHandOverlapLive:\n${gunErrors.join('\n')}`);
  }
  console.log('validateTitleHeroGunHandOverlapLive ok');

  const heroStrip = await page.evaluate(async () => window.__proofTitle.titleHeroLiveStripPng8x());
  if (!heroStrip?.startsWith('data:image/png')) {
    throw new Error('titleHeroLiveStripPng8x missing');
  }
  await saveDataUrl(heroStrip, 'hud-v10-title-hero-live-8x.png');

  const pacing = await page.evaluate(async (ms) => window.__proofTitle.measureTitleLoopPacingLive(ms), LOOP_MS);
  const pacingErrors = await page.evaluate(
    (report) => {
      const errs = [];
      if (report.backwardScrollSteps > 0) {
        errs.push(`backward scroll steps: ${report.backwardScrollSteps}`);
      }
      if (report.frozenScrollFrames > 2) {
        errs.push(`frozen scroll frames: ${report.frozenScrollFrames}`);
      }
      const expected = 200 / 60;
      if (report.maxScrollStep > expected * 4 && report.maxScrollStep > 8) {
        errs.push(`max scroll step ${report.maxScrollStep.toFixed(2)}`);
      }
      return errs;
    },
    pacing,
  );
  console.log('title loop pacing:', JSON.stringify(pacing));
  if (pacingErrors.length > 0) {
    throw new Error(`title loop pacing failed:\n${pacingErrors.join('\n')}`);
  }

  const context = await browser.newContext({
    recordVideo: { dir: artifacts, size: { width: 640, height: 360 } },
  });
  const vPage = await context.newPage();
  await vPage.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await vPage.waitForTimeout(LOOP_MS);
  const video = vPage.video();
  await context.close();
  if (video) {
    const raw = await video.path();
    const dest = `${artifacts}/hud-v10-title-loop-live.webm`;
    await writeFile(dest, await readFile(raw));
    const md5 = createHash('md5').update(await readFile(dest)).digest('hex');
    console.log(`${dest} md5=${md5}`);
  }

  await browser.close();
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});