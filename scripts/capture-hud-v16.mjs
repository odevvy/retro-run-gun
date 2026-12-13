import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4198;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

const shots = [
  { file: 'hud-v16-deagle-dmg', weapon: 'deagle', kind: 'damage' },
  { file: 'hud-v16-deagle-rate', weapon: 'deagle', kind: 'fireRate' },
  { file: 'hud-v16-deagle-mag', weapon: 'deagle', kind: 'mag' },
  { file: 'hud-v16-deagle-reload', weapon: 'deagle', kind: 'reload' },
  { file: 'hud-v16-ak47-dmg', weapon: 'ak47', kind: 'damage' },
];

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' });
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
    if (previewProc?.exitCode != null) {
      throw new Error(`preview exited ${previewProc.exitCode}`);
    }
    if (await serverReady(base)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

async function saveDataUrl(dataUrl, name) {
  const path = `${artifacts}/${name}.png`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  console.log(path);
  return path;
}

async function captureOnce() {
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
  const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  const frameWait = () =>
    page.evaluate(
      () =>
        new Promise((r) => {
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)));
        }),
    );

  const measureLines = [];

  for (const shot of shots) {
    await page.evaluate(
      ({ weapon, kind }) => window.__proof.prepUpgradeMenuV16Selection(weapon, kind),
      shot,
    );
    await frameWait();
    const png1x = await page.evaluate(() => window.__proof.hudV15FullCanvasPng1x());
    if (!png1x) {
      throw new Error(`${shot.file}: missing 1x png`);
    }
  await saveDataUrl(png1x, shot.file);
    const m = await page.evaluate(
      async (url) => window.__proof.measureUpgradeMenuV16Canvas1x(url),
      png1x,
    );
    if (!m) {
      throw new Error(`${shot.file}: measure failed`);
    }
    const errors = await page.evaluate((mm) => window.__proof.validateUpgradeMenuV16Measure(mm), m);
    const text = await page.evaluate(
      ([label, mm]) => window.__proof.formatUpgradeMenuV16Measure(label, mm),
      [shot.file, m],
    );
    measureLines.push(text);
    if (errors.length > 0) {
      throw new Error(`${shot.file}: ${errors.join('; ')}`);
    }
  }

  const measurePath = `${artifacts}/hud-v16-measure.txt`;
  await writeFile(measurePath, `${measureLines.join('\n\n')}\n`);
  console.log(measurePath);

  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
}

let lastError = null;
for (let attempt = 1; attempt <= 2; attempt += 1) {
  try {
    await captureOnce();
    lastError = null;
    break;
  } catch (e) {
    lastError = e;
    console.error(`capture attempt ${attempt} failed:`, e);
  }
}

if (lastError) {
  console.error('Stopping after 2 failed capture attempts.');
  process.exitCode = 1;
}