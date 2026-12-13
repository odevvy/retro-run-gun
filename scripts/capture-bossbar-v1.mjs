import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4201;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';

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

async function waitServer(previewProc) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (previewProc?.exitCode != null) {
      throw new Error(`preview exited ${previewProc.exitCode}`);
    }
    if (await serverReady(playBase)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('preview timeout');
}

async function captureLevel(browser, level, shotName, lines) {
  const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
  const url = level === 2 ? `${playBase}/?proof=1&level=2` : `${playBase}/?proof=1`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  await page.evaluate(() => {
    window.__proof.proofPrepareBossArena();
    window.__proof.proofBossV1SkipIntroToFight();
  });
  await page.waitForFunction(() => window.__proof.bossReady(), { timeout: 8000 });
  await page.waitForTimeout(200);
  const dataUrl = await page.evaluate(() => window.__proof.bossV1CanvasPng1x());
  if (!dataUrl) {
    throw new Error(`${shotName}: canvas png failed`);
  }
  const path = `${artifacts}/${shotName}.png`;
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
  console.log(path);
  const result = await page.evaluate(async (url) => {
    const m = await window.__proof.measureBossBarV1Png(url);
    if (!m) {
      return { errors: ['measure null'] };
    }
    const barMid = m.barTop + m.barBottom;
    const inkMid = m.inkTop + m.inkBottom;
    const errors = [];
    if (Math.abs(inkMid - barMid) > 1) {
      errors.push(`inkSum=${inkMid} barSum=${barMid}`);
    }
    return { m, errors };
  }, dataUrl);
  if (result.errors.length) {
    throw new Error(`${shotName}: ${result.errors.join('; ')}`);
  }
  const m = result.m;
  lines.push(
    `=== ${shotName} ===`,
    `bar top row (border): ${m.barTop}`,
    `bar bottom row (border): ${m.barBottom}`,
    `name ink top row: ${m.inkTop}`,
    `name ink bottom row: ${m.inkBottom}`,
    `inkTop+inkBottom=${m.inkTop + m.inkBottom}  barTop+barBottom=${m.barTop + m.barBottom}`,
  );
  await page.close();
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
    await waitServer(preview);
  }

  const browser = await chromium.launch({ headless: true });
  const lines = [];
  await captureLevel(browser, 1, 'bossbar-v1-l1', lines);
  await captureLevel(browser, 2, 'bossbar-v1-l2', lines);

  const measurePath = `${artifacts}/bossbar-v1-measure.txt`;
  await writeFile(measurePath, `${lines.join('\n')}\n`);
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

let err = null;
for (let attempt = 1; attempt <= 2; attempt += 1) {
  try {
    await captureOnce();
    err = null;
    break;
  } catch (e) {
    err = e;
    console.error(`capture attempt ${attempt} failed:`, e);
  }
}

if (err) {
  console.error('Stopping after 2 failed capture attempts.');
  process.exitCode = 1;
}