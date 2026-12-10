import { spawn } from 'node:child_process';
import { copyFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4183;
const base =
  process.env.PROOF_BASE_URL && process.env.PROOF_BASE_URL.length > 0
    ? process.env.PROOF_BASE_URL
    : `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

async function waitForServer(preview) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (preview?.exitCode !== null && preview) {
      throw new Error('preview exited early');
    }
    try {
      const response = await fetch(base);
      if (response.ok) {
        return;
      }
    } catch {
      // boot
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

async function main() {
  await mkdir(outDir, { recursive: true });
  await mkdir(artifacts, { recursive: true });
  let preview;
  if (!process.env.PROOF_BASE_URL) {
    preview = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
      { stdio: 'ignore', detached: true },
    );
    await waitForServer(preview);
  }
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1152, height: 648 },
    recordVideo: { dir: outDir, size: { width: 1152, height: 648 } },
  });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window && window.__proof.prepFlatRunShot);
    await page.click('canvas');
    await page.evaluate(() => window.__proof.prepFlatRunShot(720));
    await page.waitForTimeout(200);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(200);
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    if (preview) {
      try {
        process.kill(-preview.pid, 'SIGTERM');
      } catch {
        preview.kill('SIGTERM');
      }
    }
    if (video) {
      const raw = await video.path();
      const dest = join(outDir, 'run-facing-v7.webm');
      await rename(raw, dest);
      const artifact =
        process.env.RUN_CLIP_OUT && process.env.RUN_CLIP_OUT.length > 0
          ? process.env.RUN_CLIP_OUT
          : join(artifacts, 'hud-v7-run-3s.webm');
      await copyFile(dest, artifact);
      console.log(artifact);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});