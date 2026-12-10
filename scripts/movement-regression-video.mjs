import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR?.length ? process.env.PROOF_DIR : 'proof';
const port = 4176;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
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
      // booting
    }
    await new Promise((r) => setTimeout(r, 150));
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

async function recordLevel(level, fileBase) {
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
    const qs = level === 2 ? '?proof=1&level=2' : '?proof=1';
    await page.goto(`${base}/${qs}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof window.__proof?.prepMovementRegression === 'function');
    await page.click('canvas');
    await page.evaluate(() => window.__proof.prepMovementRegression());

    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(2000);
    await page.keyboard.up('ArrowRight');

    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(380);
      await page.keyboard.up('Space');
      await page.waitForTimeout(520);
    }

    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(1600);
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
      const dest = join(outDir, `${fileBase}.webm`);
      await rename(raw, dest);
      await copyFile(dest, join(artifacts, `${fileBase}.webm`));
      console.log(dest);
      console.log(join(artifacts, `${fileBase}.webm`));
    }
  }
}

async function recordTitle() {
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
    await page.goto(`${base}/?proofTitle=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proofTitle' in window);
    await page.waitForTimeout(3200);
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
      const dest = join(outDir, 'title-hero-visible.webm');
      await rename(raw, dest);
      await copyFile(dest, join(artifacts, 'title-hero-visible.webm'));
      console.log(dest);
      console.log(join(artifacts, 'title-hero-visible.webm'));
    }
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
  await recordLevel(1, 'movement-regression-l1');
  await recordLevel(2, 'movement-regression-l2');
  await recordTitle();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});