import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR?.length ? process.env.PROOF_DIR : 'proof';
const port = 4176;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(command, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...opts });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)),
    );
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

async function tapJump(page) {
  await page.keyboard.down('Space');
  await page.waitForTimeout(120);
  await page.keyboard.up('Space');
  await page.waitForTimeout(520);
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
    await page.waitForFunction(() => typeof window.__proof?.prepMovementVideo === 'function');
    await page.click('canvas');
    const startX = level === 2 ? 720 : 480;
    await page.evaluate((x) => window.__proof.prepMovementVideo(x), startX);
    await page.waitForTimeout(400);

    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(level === 2 ? 2000 : 1200);
    await page.keyboard.up('ArrowRight');

    for (let i = 0; i < 4; i += 1) {
      await tapJump(page);
    }

    if (level === 2) {
      await page.evaluate(() => {
        window.__proof.prepPlankDropProof();
        window.__proof.resumeCameraFollow();
      });
      await page.waitForTimeout(400);
      await tapJump(page);
      await page.waitForTimeout(350);
      await page.keyboard.down('KeyS');
      await page.waitForTimeout(700);
      await page.keyboard.up('KeyS');
      await page.waitForTimeout(900);
      await tapJump(page);
    }

    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(1200);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(300);

    await page.evaluate(() => window.__proof.prepPlayerIdleShot());
    await page.waitForTimeout(2000);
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
      return dest;
    }
  }
  return null;
}

async function buildContactSheet(webmPath, sheetName) {
  const framesDir = join(outDir, `frames-${sheetName}`);
  await rm(framesDir, { recursive: true, force: true });
  await mkdir(framesDir, { recursive: true });
  await run('ffmpeg', [
    '-y',
    '-i',
    webmPath,
    '-vf',
    'fps=4',
    join(framesDir, 'f_%04d.png'),
  ]);
  const sheetPath = join(artifacts, `${sheetName}-4fps-contact.png`);
  const proofSheet = join(outDir, `${sheetName}-4fps-contact.png`);
  await run('ffmpeg', [
    '-y',
    '-i',
    join(framesDir, 'f_%04d.png'),
    '-filter_complex',
    'scale=iw*0.5:ih*0.5,tile=8x8',
    '-frames:v',
    '1',
    '-update',
    '1',
    proofSheet,
  ]);
  await copyFile(proofSheet, sheetPath);
  console.log(sheetPath);
  return { framesDir, sheetPath };
}

async function validateFrames(framesDir, label) {
  const { readdir } = await import('node:fs/promises');
  const { createCanvas, loadImage } = await import('canvas');
  const names = (await readdir(framesDir)).filter((n) => n.endsWith('.png')).sort();
  const fails = [];
  for (const name of names) {
    const img = await loadImage(join(framesDir, name));
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const x0 = Math.floor(img.width * 0.28);
    const x1 = Math.floor(img.width * 0.72);
    const y0 = Math.floor(img.height * 0.42);
    const y1 = Math.floor(img.height * 0.92);
    const { data, width } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0);
    let ink = 0;
    let gunOnlyEdge = 0;
    for (let y = 0; y < y1 - y0; y += 1) {
      for (let x = 0; x < x1 - x0; x += 1) {
        const a = data[(y * (x1 - x0) + x) * 4 + 3] ?? 0;
        if (a < 160) {
          continue;
        }
        ink += 1;
        if (x < (x1 - x0) * 0.08) {
          gunOnlyEdge += 1;
        }
      }
    }
    if (ink < 400) {
      fails.push(`${name}: player band ink ${ink} (need ≥400)`);
    }
    if (ink < 120 && gunOnlyEdge > 30) {
      fails.push(`${name}: floating gun edge ink without body`);
    }
  }
  if (fails.length > 0) {
    throw new Error(`${label} frame audit:\n${fails.slice(0, 12).join('\n')}`);
  }
  console.log(`${label}: ${names.length} frames @4fps — player visible in all`);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  await mkdir(artifacts, { recursive: true });
  try {
    await access('dist/index.html');
  } catch {
    await run('npm', ['run', 'build:proof']);
  }
  const l1 = await recordLevel(1, 'movement-regression-l1');
  const l2 = await recordLevel(2, 'movement-regression-l2');
  if (l1) {
    const { framesDir } = await buildContactSheet(l1, 'movement-regression-l1');
    await validateFrames(framesDir, 'L1');
  }
  if (l2) {
    const { framesDir } = await buildContactSheet(l2, 'movement-regression-l2');
    await validateFrames(framesDir, 'L2');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});