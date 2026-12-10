import { spawn } from 'node:child_process';
import { copyFile, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4179;
const base = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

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

  const reuseBase = process.env.PROOF_BASE_URL;
  let preview;
  const pageBase = reuseBase && reuseBase.length > 0 ? reuseBase : base;
  if (!reuseBase) {
    preview = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      { stdio: 'ignore', detached: true },
    );
    await waitForServer(preview);
  }

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1152, height: 648 },
    recordVideo: { dir: outDir, size: { width: 1152, height: 648 } },
  });
  const page = await context.newPage();

  try {
    await page.goto(`${pageBase}/?proof=1&proofTitle=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () => window.__proofTitle && window.__proofTitle.active() === true,
      { timeout: 12000 },
    );
    await page.waitForTimeout(5200);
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
      const dest = join(outDir, 'title-polish-anim.webm');
      await rename(raw, dest);
      const artifactPath = join(artifacts, 'title-polish-anim.webm');
      await copyFile(dest, artifactPath);
      const legacyPath = join(artifacts, 'title-rich-anim.webm');
      await copyFile(dest, legacyPath);
      console.log(dest);
      console.log(artifactPath);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});