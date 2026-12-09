import { spawn } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const dir = 'proof-baselines';
const port = 4176;
const base = `http://127.0.0.1:${port}`;

async function waitForServer(preview) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error('preview exited');
    }
    try {
      const response = await fetch(base);
      if (response.ok) {
        return;
      }
    } catch {
      // booting
    }
    await new Promise((r) => {
      setTimeout(r, 150);
    });
  }
  throw new Error('preview timeout');
}

async function textureHookZoomShot(page, hook, name) {
  const dataUrl = await page.evaluate(async (h) => {
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
    return window.__proof[h]();
  }, hook);
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error(`${hook} did not return a PNG`);
  }
  const path = `${dir}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64'));
  console.log(path);
}

async function main() {
  await mkdir(dir, { recursive: true });
  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore', detached: true },
  );
  await waitForServer(preview);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() =>
    chromium.launch({ headless: true }),
  );
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => '__proof' in window && window.__proof.playerWeaponZoomPng8x);
    await page.click('canvas');
    await page.evaluate(() => window.__proof.prepWeaponArtShot());
    await page.waitForTimeout(250);

    const weapons = [
      ['deagle', '54-deagle-weapon-zoom-before.png'],
      ['ak47', '55-ak47-weapon-zoom-before.png'],
      ['minigun', '56-minigun-weapon-zoom-before.png'],
    ];
    for (const [id, file] of weapons) {
      await page.evaluate((weaponId) => {
        if (weaponId === 'deagle') {
          window.__proof.equipWeapon('deagle');
        } else {
          window.__proof.grantWeapon(weaponId);
          window.__proof.equipWeapon(weaponId);
        }
      }, id);
      await page.waitForTimeout(120);
      await textureHookZoomShot(page, 'gunZoomPng8x', file);
    }
  } finally {
    await browser.close();
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});