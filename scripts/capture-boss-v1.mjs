import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4199;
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

async function savePng(page, name) {
  const dataUrl = await page.evaluate(() => window.__proof.bossV1CanvasPng1x());
  if (!dataUrl) {
    throw new Error(`${name}: canvas png failed`);
  }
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
    await waitServer(preview);
  }

  const browser = await chromium.launch({ headless: true });
  const lines = [];

  const page = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);

  await page.evaluate(() => {
    window.__proof.proofPrepareBossArena();
    window.__proof.proofBossV1SkipIntroToFight();
  });
  const spawn0 = await page.evaluate(() => window.__proof.proofBossV1LevelSpawnCount());
  await page.waitForTimeout(10_000);
  const metricsL1 = await page.evaluate(() => ({
    regularSpawns: window.__proof.proofBossV1LevelSpawnCount(),
    chaseSoldiers: window.__proof.proofBossV1ActiveChaseSoldiers(),
    bossY: window.__proof.proofBossSpriteY(),
    bossHp: window.__proof.bossHp(),
  }));
  if (metricsL1.regularSpawns !== 0) {
    throw new Error(`L1 regular spawns during 10s fight: ${metricsL1.regularSpawns} (expected 0)`);
  }
  await page.evaluate(
    ([spawns, chase]) => {
      window.__proof.proofBossV1SetOverlay(
        `regular spawns 10s: ${spawns}  chase: ${chase}  start: ${spawns}`,
      );
    },
    [metricsL1.regularSpawns, metricsL1.chaseSoldiers],
  );
  await savePng(page, 'boss-v1-l1');
  lines.push(
    `=== boss-v1-l1 ===`,
    `regular level spawns during 10s boss fight: ${metricsL1.regularSpawns} (start ${spawn0})`,
    `active chase soldiers on screen: ${metricsL1.chaseSoldiers}`,
    `boss sprite y: ${metricsL1.bossY}`,
  );

  const page2 = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await page2.goto(`${playBase}/?proof=1&level=2`, { waitUntil: 'networkidle' });
  await page2.waitForFunction(() => '__proof' in window);
  await page2.evaluate(() => {
    window.__proof.proofPrepareBossArena();
    window.__proof.proofBossV1SkipIntroToFight();
  });
  await page2.waitForTimeout(200);
  const alt = await page2.evaluate(() => ({
    bossY: window.__proof.proofBossSpriteY(),
    report: window.__proof.proofGunshipAltitudeReport(),
  }));
  await page2.evaluate(([y, before, after]) => {
    window.__proof.proofBossV1SetOverlay(`boss y ${y}  cruise ${before} -> ${after}`);
  }, [alt.bossY, alt.report.cruiseYBefore, alt.report.cruiseYAfter]);
  await savePng(page2, 'boss-v1-l2');
  lines.push(
    `=== boss-v1-l2 ===`,
    `boss sprite y: ${alt.bossY}`,
    `cruise altitude before (floorY-56): ${alt.report.cruiseYBefore}`,
    `cruise altitude after (GAME_HEIGHT*0.27): ${alt.report.cruiseYAfter}`,
  );

  const page3 = await browser.newPage({ viewport: { width: 384, height: 216 } });
  await page3.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page3.waitForFunction(() => '__proof' in window);
  await page3.evaluate(() => window.__proof.proofBossV1PrepBannerShot());
  await page3.waitForTimeout(100);
  await page3.evaluate(() => window.__proof.proofBossV1SetOverlay('BOSS FIGHT banner 2x'));
  await savePng(page3, 'boss-v1-banner');
  lines.push(`=== boss-v1-banner ===`, `banner held for proof capture`);

  const measurePath = `${artifacts}/boss-v1-measure.txt`;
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