/** Run canvas grip check on current build; writes failure lines for pre-fix placement. */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4174;
const base = `http://127.0.0.1:${port}`;
const outPath = '/opt/cursor/artifacts/aimup-v3-check-fail-on-main.txt';

async function waitForServer(preview) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error(`preview exited ${preview.exitCode}`);
    }
    try {
      const response = await fetch(base);
      if (response.ok) {
        return;
      }
    } catch {
      // still booting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

const preview = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, NODE_ENV: 'production' },
});

await waitForServer(preview);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto(`${base}/?proof=1&level=1`);
await page.waitForFunction(() => window.__proof?.validateGunGripAnchors);
const gripErrors = await page.evaluate(() => window.__proof.validateGunGripAnchors());
await browser.close();
preview.kill();

await mkdir('/opt/cursor/artifacts', { recursive: true });
const body =
  gripErrors.length === 0
    ? 'UNEXPECTED: legacy placement passed canvas grip check\n'
    : `Gun grip canvas (${gripErrors.length} errors on legacy/main placement):\n${gripErrors.join('\n')}\n`;
await writeFile(outPath, body, 'utf8');
console.log(body);
if (gripErrors.length === 0) {
  process.exit(1);
}