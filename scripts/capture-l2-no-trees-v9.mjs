import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4188;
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

async function captureLevel(browser, level) {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
  const qs = level === 2 ? '?proof=1&level=2' : '?proof=1';
  await page.goto(`${base}/${qs}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  await page.click('canvas');
  await page.waitForTimeout(200);
  const treeErrors = await page.evaluate(() => window.__proof.validateLevelTreeCount());
  if (treeErrors.length > 0) {
    throw new Error(`${level} trees:\n${treeErrors.join('\n')}`);
  }
  console.log(`level ${level} validateLevelTreeCount ok`);
  return page;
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

  const l2 = await captureLevel(browser, 2);
  const l2Strip = await l2.evaluate(async () => window.__proof.levelFullWidthStripPng2x());
  if (!l2Strip) {
    throw new Error('L2 strip failed');
  }
  await saveDataUrl(l2Strip, 'hud-v9-l2-no-trees.png');
  await l2.close();

  const l1 = await captureLevel(browser, 1);
  const l1View = await l1.evaluate(async () => window.__proof.levelMidViewportPng2x());
  if (!l1View) {
    throw new Error('L1 viewport failed');
  }
  await saveDataUrl(l1View, 'hud-v9-l1-trees.png');
  const placed = await l1.evaluate(() => window.__proof.placedTreeCount());
  console.log(`L1 placed trees: ${placed}`);
  await l1.close();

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