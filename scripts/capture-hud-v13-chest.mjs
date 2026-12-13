import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4192;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

async function serverReady(base) {
  try {
    const r = await fetch(base);
    return r.ok;
  } catch {
    return false;
  }
}

async function waitServer(base, previewProc) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (previewProc?.exitCode !== null && previewProc?.exitCode !== undefined) {
      throw new Error(`preview exited ${previewProc.exitCode} before ready`);
    }
    if (await serverReady(base)) {
      return;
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
  let preview = null;
  if (!(await serverReady(playBase))) {
    preview = spawn(
      'npm',
      ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
      { stdio: 'ignore', detached: true },
    );
    await waitServer(playBase, preview);
  }
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });

  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  const symErrors = await page.evaluate(() => window.__proof.validateWeaponChestSymmetry());
  console.log('chest symmetry:', symErrors.length === 0 ? 'ok' : symErrors);
  if (symErrors.length > 0) {
    throw new Error(symErrors.join('\n'));
  }

  const ink = await page.evaluate(() => window.__proof.chestV13Ink());
  console.log('chest footprint ink:', JSON.stringify(ink));
  if (ink.ak.opaque !== 96 || ink.ak.w !== 12 || ink.ak.h !== 8) {
    throw new Error(`pick-ak footprint changed: ${JSON.stringify(ink.ak)}`);
  }

  const live = await page.evaluate(async () => window.__proof.chestV13BesideHeroLive8x());
  if (!live?.startsWith('data:image/png')) {
    throw new Error('chestV13BesideHeroLive8x missing');
  }
  await saveDataUrl(live, 'hud-v13-chest-beside-hero-live-8x.png');

  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});