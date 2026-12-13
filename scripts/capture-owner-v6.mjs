import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4182;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';
const dir = 'proof';

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function waitServer() {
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

async function md5Out(path) {
  const buf = await readFile(path);
  const md5 = createHash('md5').update(buf).digest('hex');
  console.log(`${path} md5=${md5}`);
}

async function saveDataUrl(dataUrl, name) {
  const path = `${artifacts}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  await md5Out(path);
}

async function captureHud(browser, level) {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
  const qs = level === 2 ? '?proof=1&level=2' : '?proof=1';
  await page.goto(`${base}/${qs}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  await page.click('canvas');
  if (level === 2) {
    await page.evaluate(() => window.__proof.prepHudL2AlignShot());
  } else {
    await page.evaluate(() => window.__proof.prepHudReadabilityShot());
  }
  await page.waitForTimeout(120);
  const label = level === 2 ? 'l2' : 'l1';
  const measure = await page.evaluate(async () => window.__proof.measureHudCanvasAlignment());
  console.log(`hud-v6 ${label} measure`, measure);
  const errs = await page.evaluate(async () => window.__proof.validateHudCanvasPixels());
  if (errs.length > 0) {
    throw new Error(`${label} HUD:\n${errs.join('\n')}`);
  }
  const top = await page.evaluate(async () => window.__proof.hudTopZoomPng4x());
  await saveDataUrl(top, `hud-v6-${label}-top-4x.png`);
  await page.close();
}

async function captureStaticProofs(browser) {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
  await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  await page.click('canvas');
  const heartMirror = await page.evaluate(() => window.__proof.validateHudHeartMirror());
  if (heartMirror.length > 0) {
    throw new Error(heartMirror.join('\n'));
  }
  const heart = await page.evaluate(() => window.__proof.hudHeartPng16x());
  await saveDataUrl(heart, 'hud-v6-heart-16x.png');
  const idleBreath = await page.evaluate(() => window.__proof.idleBreathProofPng8x());
  if (!idleBreath?.startsWith('data:image/png')) {
    throw new Error('idle breath proof missing');
  }
  await saveDataUrl(idleBreath, 'hud-v6-idle-frames-8x.png');
  await page.close();
}

async function recordIdleClip() {
  await run('node', ['scripts/idle-l1-video.mjs'], {
    env: { ...process.env, PROOF_BASE_URL: base, IDLE_CLIP_OUT: `${artifacts}/hud-v6-idle-3s.webm` },
  });
  await md5Out(`${artifacts}/hud-v6-idle-3s.webm`);
}

async function main() {
  await mkdir(dir, { recursive: true });
  await mkdir(artifacts, { recursive: true });
  await run('npm', ['run', 'build:proof']);
  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { stdio: 'ignore', detached: true },
  );
  await waitServer();
  const browser = await chromium.launch({ headless: true });
  try {
    await captureStaticProofs(browser);
    await captureHud(browser, 1);
    await captureHud(browser, 2);
  } finally {
    await browser.close();
  }
  await recordIdleClip();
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