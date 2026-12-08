import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4174;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} exited ${code}`));
    });
  });
}

async function waitForServer(preview) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error('preview exited early');
    }
    try {
      const response = await fetch(base);
      if (response.ok) {
        return;
      }
    } catch {
      // still booting
    }
    await new Promise((r) => {
      setTimeout(r, 150);
    });
  }
  throw new Error('preview timeout');
}

async function launchBrowser() {
  const options = { headless: true, args: ['--autoplay-policy=no-user-gesture-required'] };
  try {
    return await chromium.launch({ ...options, channel: 'chrome' });
  } catch {
    return chromium.launch(options);
  }
}

async function main() {
  await mkdir(outDir, { recursive: true });
  await mkdir(artifacts, { recursive: true });
  try {
    await access('dist/index.html');
  } catch {
    await run('npm', ['run', 'build']);
  }

  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore', detached: true },
  );
  await waitForServer(preview);

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1152, height: 648 },
    recordVideo: { dir: outDir, size: { width: 1152, height: 648 } },
  });
  const page = await context.newPage();

  try {
    await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window);
    await page.click('canvas');

    await page.evaluate(() => window.__proof.teleportTo(640));
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(2200);
    await page.keyboard.up('ArrowLeft');

    await page.evaluate(() => window.__proof.teleportTo(880));
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(1800);
    await page.keyboard.up('ArrowLeft');

    await page.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window);
    await page.click('canvas');

    await page.evaluate(() => window.__proof.teleportTo(960));
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(2000);
    await page.keyboard.up('ArrowLeft');

    await page.evaluate(() => window.__proof.teleportTo(2144));
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(2400);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(400);
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
    if (video) {
      const raw = await video.path();
      const dest = join(outDir, 'enemy-chase-flat-and-stairs.webm');
      await rename(raw, dest);
      const artifactPath = join(artifacts, 'enemy-chase-flat-and-stairs.webm');
      await copyFile(dest, artifactPath);
      console.log(dest);
      console.log(artifactPath);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});