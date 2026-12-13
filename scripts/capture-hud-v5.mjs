import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4180;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';
const dir = 'proof';

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' });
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

async function textureHook(page, hook, out) {
  const dataUrl = await page.evaluate(async (h) => {
    await new Promise((r) => requestAnimationFrame(r));
    return window.__proof[h]();
  }, hook);
  const path = `${dir}/${out}`;
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  await copyFile(path, `${artifacts}/${out}`);
  const buf = await readFile(`${artifacts}/${out}`);
  const md5 = createHash('md5').update(buf).digest('hex');
  console.log(`${artifacts}/${out} md5=${md5}`);
}

async function captureLevel(browser, level) {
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
  console.log(`hud-v5 ${label} top-left measure`, measure);
  const errors = await page.evaluate(async () => window.__proof.validateHudCanvasPixels());
  if (errors.length > 0) {
    throw new Error(`${label} top-left canvas:\n${errors.join('\n')}`);
  }
  await textureHook(page, 'hudLeftZoomPng4x', `hud-v5-${label}-top-left-4x.png`);

  for (const [money, tag] of [
    [0, 'money0'],
    [9999, 'money9999'],
  ]) {
    await page.evaluate((m) => window.__proof.prepHudMoneyRowShot(m), money);
    await page.waitForTimeout(80);
    const rowMeasure = await page.evaluate(async () => window.__proof.measureHudCanvasAlignment());
    console.log(`hud-v5 ${label} ${tag} measure`, rowMeasure);
    const canvasErrors = await page.evaluate(async () => window.__proof.validateHudCanvasPixels());
    if (canvasErrors.length > 0) {
      throw new Error(`${label} ${tag} canvas:\n${canvasErrors.join('\n')}`);
    }
    await textureHook(page, 'hudTopRightMoneyPng8x', `hud-v5-${label}-${tag}-top-right-8x.png`);
  }
  await page.close();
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
    await captureLevel(browser, 1);
    await captureLevel(browser, 2);
  } finally {
    await browser.close();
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