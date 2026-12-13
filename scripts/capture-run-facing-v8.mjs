import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4185;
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
  await waitServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  const runErrors = await page.evaluate(() => window.__proof.validateRunHeadFacingAndTorso());
  if (runErrors.length > 0) {
    throw new Error(`run head facing:\n${runErrors.join('\n')}`);
  }
  console.log('validateRunHeadFacingAndTorso ok');
  const eyeErrors = await page.evaluate(() => window.__proof.validatePlayerTwoEyes());
  if (eyeErrors.length > 0) {
    throw new Error(`player eyes:\n${eyeErrors.join('\n')}`);
  }
  console.log('validatePlayerTwoEyes ok');
  const heads = await page.evaluate(() => window.__proof.headV8ProofPng16x());
  const right = await page.evaluate(() => window.__proof.runFacingProofPng8x(false));
  const left = await page.evaluate(() => window.__proof.runFacingProofPng8x(true));
  await saveDataUrl(heads, 'hud-v8-heads-16x.png');
  await saveDataUrl(right, 'hud-v8-run-right-8x.png');
  await saveDataUrl(left, 'hud-v8-run-left-8x.png');
  await browser.close();
  try {
    process.kill(-preview.pid, 'SIGTERM');
  } catch {
    preview.kill('SIGTERM');
  }
  await run('node', ['scripts/run-facing-v7-video.mjs'], {
    env: { ...process.env, PROOF_BASE_URL: base, RUN_CLIP_OUT: `${artifacts}/hud-v8-run-3s.webm` },
  });
  const clipBuf = await readFile(`${artifacts}/hud-v8-run-3s.webm`);
  console.log(`${artifacts}/hud-v8-run-3s.webm md5=${createHash('md5').update(clipBuf).digest('hex')}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});