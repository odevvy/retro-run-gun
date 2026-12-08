import { spawn } from 'node:child_process';
import { access, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4174;
const base = `http://127.0.0.1:${port}`;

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

    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(180);
    await page.keyboard.up('ArrowRight');

    await page.evaluate(() => window.__proof.teleportTo(1024));
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(220);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(420);
    await page.keyboard.up('KeyJ');

    await page.evaluate(() => window.__proof.teleportTo(2840));
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(820);
    await page.keyboard.up('KeyJ');

    await page.evaluate(() => window.__proof.teleportTo(820));
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowRight');

    await page.evaluate(() => window.__proof.teleportTo(3112));
    await page.waitForFunction(() => window.__proof.bossReady(), { timeout: 8000 });
    await page.keyboard.down('KeyJ');
    for (let i = 0; i < 18; i += 1) {
      await page.waitForTimeout(110);
    }
    await page.keyboard.up('KeyJ');
    await page.waitForTimeout(500);

    await page.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window);
    await page.click('canvas');
    await page.evaluate(() => window.__proof.teleportTo(960));
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(350);
    await page.keyboard.up('KeyJ');
    await page.evaluate(() => window.__proof.teleportTo(3112));
    await page.waitForFunction(() => window.__proof.bossReady(), { timeout: 8000 });
    await page.keyboard.down('KeyJ');
    for (let i = 0; i < 28; i += 1) {
      await page.waitForTimeout(100);
    }
    await page.keyboard.up('KeyJ');
    await page.waitForTimeout(600);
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
      const dest = join(outDir, '16-feel-sound-juice.webm');
      await rename(raw, dest);
      console.log(dest);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});