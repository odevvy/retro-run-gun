import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4189;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function waitServer(base) {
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
  const md5 = createHash('md5').update(buf).digest('hex');
  console.log(`${path} md5=${md5}`);
  return md5;
}

async function main() {
  await mkdir(artifacts, { recursive: true });
  await run('npm', ['run', 'build:proof']);
  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
    { stdio: 'ignore', detached: true },
  );
  await waitServer(playBase);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });

  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  const sheetErrors = await page.evaluate(() => window.__proof.validateIdleBlinkEyeArt());
  if (sheetErrors.length > 0) {
    throw new Error(sheetErrors.join('\n'));
  }
  console.log('validateIdleBlinkEyeArt ok');

  const colors = await page.evaluate(async () => window.__proof.idleBlinkV12EyeColorsLive());
  const colorErrors = await page.evaluate(
    (report) => window.__proof.assertIdleBlinkEyeColors(report),
    colors,
  );
  console.log('idle eye colors (live canvas):', JSON.stringify(colors));
  if (colorErrors.length > 0) {
    throw new Error(colorErrors.join('\n'));
  }

  const compare = await page.evaluate(async () => window.__proof.idleBlinkV12CompareStripLive8x());
  if (!compare?.startsWith('data:image/png')) {
    throw new Error('idleBlinkV12CompareStripLive8x missing');
  }
  await saveDataUrl(compare, 'hud-v12-idle-blink-compare-live-8x.png');

  const cycle = await page.evaluate(async () => window.__proof.idleBlinkV12CycleLive8x(2600));
  if (!cycle?.startsWith('data:image/png')) {
    throw new Error('idleBlinkV12CycleLive8x missing');
  }
  await saveDataUrl(cycle, 'hud-v12-idle-cycle-live-8x.png');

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