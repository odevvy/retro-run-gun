import { spawn } from 'node:child_process';
import { copyFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4180;
const base = process.env.PROOF_BASE_URL && process.env.PROOF_BASE_URL.length > 0 ? process.env.PROOF_BASE_URL : `http://127.0.0.1:${port}`;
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
      // still booting
    }
    await new Promise((r) => {
      setTimeout(r, 150);
    });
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
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      { stdio: 'ignore', detached: true },
    );
    await waitForServer(preview);
  }
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() =>
    chromium.launch({ headless: true }),
  );
  const context = await browser.newContext({
    viewport: { width: 1152, height: 648 },
    recordVideo: { dir: outDir, size: { width: 1152, height: 648 } },
  });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => '__proof' in window && typeof window.__proof.prepPlayerIdleShot === 'function',
      { timeout: 12000 },
    );
    await page.evaluate(() => window.__proof.prepPlayerIdleShot());
    await page.waitForTimeout(3200);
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
      const dest = join(outDir, 'idle-l1-anim.webm');
      await rename(raw, dest);
      const artifactName =
        process.env.IDLE_CLIP_OUT && process.env.IDLE_CLIP_OUT.length > 0
          ? process.env.IDLE_CLIP_OUT
          : join(artifacts, 'idle-l1-anim.webm');
      await copyFile(dest, artifactName);
      console.log(dest);
      console.log(artifactName);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});