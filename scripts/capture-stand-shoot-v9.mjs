import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4187;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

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

async function saveDataUrl(dataUrl, name) {
  const path = `${artifacts}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  const buf = await readFile(path);
  console.log(`${path} md5=${createHash('md5').update(buf).digest('hex')}`);
}

async function main() {
  await mkdir(artifacts, { recursive: true });
  await run('npm', ['run', 'build:proof']);
  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { stdio: 'ignore', detached: true },
  );
  await waitServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  const headErrors = await page.evaluate(() => window.__proof.validateStandShootHeadStable());
  if (headErrors.length > 0) {
    throw new Error(headErrors.join('\n'));
  }
  console.log('validateStandShootHeadStable ok');
  const strip = await page.evaluate(() => window.__proof.standShootProofPng8x());
  await saveDataUrl(strip, 'hud-v9-stand-shoot-8x.png');

  await page.evaluate((px) => window.__proof.prepFlatRunShot(px), 720);
  await page.keyboard.down('l');
  const context = await browser.newContext({
    recordVideo: { dir: artifacts, size: { width: 320, height: 240 } },
  });
  const vPage = await context.newPage();
  await vPage.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
  await vPage.waitForFunction(() => '__proof' in window);
  await vPage.evaluate((px) => window.__proof.prepFlatRunShot(px), 720);
  await vPage.keyboard.down('l');
  await vPage.waitForTimeout(2800);
  await vPage.keyboard.up('l');
  const video = vPage.video();
  await context.close();
  await page.keyboard.up('l');
  if (video) {
    const raw = await video.path();
    const dest = `${artifacts}/hud-v9-stand-shoot.webm`;
    await writeFile(dest, await readFile(raw));
    console.log(`${dest} md5=${createHash('md5').update(await readFile(dest)).digest('hex')}`);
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