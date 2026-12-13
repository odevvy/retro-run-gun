/** Short L1 boss intro clip for artifacts (cheap adjunct to proof). */
import { spawn } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const port = 4176;
const base = `http://127.0.0.1:${port}`;
const out = '/opt/cursor/artifacts/boss-intro-l1-clip.webm';

async function waitForServer(preview) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error('preview exited');
    }
    try {
      const r = await fetch(base);
      if (r.ok) {
        return;
      }
    } catch {
      // booting
    }
    await new Promise((res) => setTimeout(res, 150));
  }
  throw new Error('timeout');
}

const preview = spawn(
  'npm',
  ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { stdio: 'ignore' },
);
await waitForServer(preview);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  recordVideo: { dir: '/opt/cursor/artifacts', size: { width: 1152, height: 648 } },
});
const page = await context.newPage();
await page.goto(`${base}/?proof=1&level=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__proof?.teleportTo);
await page.evaluate(() => window.__proof.teleportTo(3112));
await page.waitForTimeout(2800);
const video = page.video();
await context.close();
await browser.close();
preview.kill();
if (video) {
  await mkdir('/opt/cursor/artifacts', { recursive: true });
  const path = await video.path();
  await copyFile(path, out);
  console.log(out);
}