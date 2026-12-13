import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4176;
const base = `http://127.0.0.1:${port}`;
const DURATION_MS = 20_000;

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} exited ${code}`));
      }
    });
  });
}

async function waitForServer(preview) {
  const deadline = Date.now() + 20_000;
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

async function stressLevel(page, level) {
  await page.goto(`${base}/?proof=1&level=${level}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window, { timeout: 10_000 });
  await page.click('canvas');
  const x = level === 1 ? 1200 : 2520;
  await page.evaluate(
    ({ px }) => {
      window.__proof.teleportTo(px);
      window.__proof.grantWeapon('minigun');
      window.__proof.equipWeapon('minigun');
      window.__proof.addMoney(9999);
    },
    { px: x },
  );
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__proof.startBenchFrameSample());
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('KeyL');
  await page.waitForTimeout(DURATION_MS);
  const stats = await page.evaluate(() => window.__proof.stopBenchFrameSample());
  await page.keyboard.up('KeyL');
  await page.keyboard.up('ArrowRight');
  return stats;
}

async function main() {
  const label = process.argv[2] ?? 'sample';
  try {
    await run('npm', ['run', 'build:proof']);
  } catch {
    // dist may exist
  }

  const preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore', detached: true },
  );
  await waitForServer(preview);

  const browser = await chromium
    .launch({ headless: true, channel: 'chrome' })
    .catch(() => chromium.launch({ headless: true }));
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });

  const out = { label, durationMs: DURATION_MS, levels: {} };
  try {
    out.levels['1'] = await stressLevel(page, 1);
    out.levels['2'] = await stressLevel(page, 2);
  } finally {
    await browser.close();
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }

  const path = process.env.BENCH_OUT ?? `bench-baselines/runtime-${label}.json`;
  await mkdir('bench-baselines', { recursive: true });
  await writeFile(path, `${JSON.stringify(out, null, 2)}\n`);
  console.log(JSON.stringify(out, null, 2));
  console.log(`wrote ${path}`);
}

await main();