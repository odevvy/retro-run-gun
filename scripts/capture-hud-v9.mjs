import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4186;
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
  const page = await browser.newPage();

  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  for (const fn of ['validatePlayerHairFringe', 'validateRunHeadFacingAndTorso', 'validatePlayerTwoEyes']) {
    const errors = await page.evaluate((name) => window.__proof[name](), fn);
    if (errors.length > 0) {
      throw new Error(`${fn}:\n${errors.join('\n')}`);
    }
    console.log(`${fn} ok`);
  }
  const heads = await page.evaluate(() => window.__proof.headV9ProofPng16x());
  const right = await page.evaluate(() => window.__proof.runFacingProofPng8x(false));
  const left = await page.evaluate(() => window.__proof.runFacingProofPng8x(true));
  await saveDataUrl(heads, 'hud-v9-heads-16x.png');
  await saveDataUrl(right, 'hud-v9-run-right-8x.png');
  await saveDataUrl(left, 'hud-v9-run-left-8x.png');

  await page.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proofTitle' in window);
  const gunErrors = await page.evaluate(() => window.__proofTitle.validateTitleHeroGunHandOverlap());
  if (gunErrors.length > 0) {
    throw new Error(`title gun-hand:\n${gunErrors.join('\n')}`);
  }
  console.log('validateTitleHeroGunHandOverlap ok');
  const heroStrip = await page.evaluate(() => window.__proofTitle.titleHeroRunCycleStrip8x());
  await saveDataUrl(heroStrip, 'hud-v9-title-hero-8x.png');

  const loopFrames = Math.ceil((512 / 120) * 60) + 30;
  const loopSample = await page.evaluate(
    (n) => window.__proofTitle.sampleTitleLoopDeltas(n),
    loopFrames,
  );
  console.log('title loop delta summary:', JSON.stringify(loopSample));
  const expectedScroll = loopSample.scrollDeltas[0] ?? 0;
  if (loopSample.maxScrollJump > Math.abs(expectedScroll) * 1.05) {
    throw new Error(`scroll jump ${loopSample.maxScrollJump} > ${expectedScroll}`);
  }
  const expectedSoldier = Math.abs(loopSample.soldierDeltas[0] ?? 0);
  if (loopSample.maxSoldierJump > expectedSoldier * 1.05) {
    throw new Error(`soldier jump ${loopSample.maxSoldierJump} > ${expectedSoldier}`);
  }

  const recordMs = 11000;
  await page.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  const context = await browser.newContext({
    recordVideo: { dir: artifacts, size: { width: 640, height: 360 } },
  });
  const vPage = await context.newPage();
  await vPage.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await vPage.waitForTimeout(recordMs);
  const video = vPage.video();
  await context.close();
  if (video) {
    const raw = await video.path();
    const dest = `${artifacts}/hud-v9-title-loop.webm`;
    await writeFile(dest, await readFile(raw));
    console.log(`${dest} md5=${createHash('md5').update(await readFile(dest)).digest('hex')}`);
  }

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