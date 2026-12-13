import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4188;
const playBase = `http://127.0.0.1:${port}`;
const artifacts = '/opt/cursor/artifacts';
const PROOF_MS = 10000;
const VIEW_W = 1152;
const VIEW_H = 648;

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

  const page = await browser.newPage({ viewport: { width: VIEW_W, height: VIEW_H } });
  await page.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proofTitle' in window);
  await page.waitForTimeout(400);

  const trees = await page.evaluate(
    async (ms) => window.__proofTitle.measureTitleTreeStabilityLive(ms),
    PROOF_MS,
  );
  console.log('title tree stability:', JSON.stringify(trees));
  if (trees.treePopFrames > 0) {
    throw new Error(`tree pops on ${trees.treePopFrames} frames`);
  }
  if (trees.minFullyVisible < 1 || trees.maxFullyVisible > 3) {
    throw new Error(`fully-visible tree count out of range: min=${trees.minFullyVisible} max=${trees.maxFullyVisible}`);
  }

  const pacing = await page.evaluate(
    async (ms) => window.__proofTitle.measureTitleLoopPacingLive(ms),
    PROOF_MS,
  );
  const pacingErrors = [];
  if (pacing.backwardScrollSteps > 0) {
    pacingErrors.push(`backward scroll steps: ${pacing.backwardScrollSteps}`);
  }
  if (pacing.frozenScrollFrames > 2) {
    pacingErrors.push(`frozen scroll frames: ${pacing.frozenScrollFrames}`);
  }
  const expected = 200 / 60;
  if (pacing.maxScrollStep > expected * 4 && pacing.maxScrollStep > 8) {
    pacingErrors.push(`max scroll step ${pacing.maxScrollStep.toFixed(2)}`);
  }
  console.log('title loop pacing:', JSON.stringify({
    frames: pacing.frames,
    maxFrameDeltaMs: pacing.maxFrameDeltaMs,
    framesOver20Ms: pacing.framesOver20Ms,
    maxScrollStep: pacing.maxScrollStep,
    minScrollStep: pacing.minScrollStep,
  }));
  if (pacingErrors.length > 0) {
    throw new Error(`title loop pacing failed:\n${pacingErrors.join('\n')}`);
  }

  const context = await browser.newContext({
    recordVideo: { dir: artifacts, size: { width: VIEW_W, height: VIEW_H } },
  });
  const vPage = await context.newPage();
  await vPage.setViewportSize({ width: VIEW_W, height: VIEW_H });
  await vPage.goto(`${playBase}/?proofTitle=1`, { waitUntil: 'networkidle' });
  await vPage.waitForTimeout(PROOF_MS);
  const video = vPage.video();
  await context.close();
  await browser.close();

  if (video) {
    const raw = await video.path();
    const dest = `${artifacts}/hud-v11-title-loop-live.webm`;
    await writeFile(dest, await readFile(raw));
    const md5 = createHash('md5').update(await readFile(dest)).digest('hex');
    console.log(`${dest} md5=${md5}`);
  }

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