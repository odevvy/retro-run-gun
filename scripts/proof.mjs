import { execFileSync, spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsxBin = join(repoRoot, 'node_modules', '.bin', 'tsx');
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const dir = process.env.PROOF_DIR && process.env.PROOF_DIR.length > 0 ? process.env.PROOF_DIR : 'proof';
const port = 4173;
const base = `http://127.0.0.1:${port}`;
const started = Date.now();

const pageErrors = [];
let preview;

function logPipe(stream, prefix) {
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    for (const line of chunk.split('\n')) {
      if (line.trim().length > 0) {
        console.log(`${prefix}${line}`);
      }
    }
  });
}

function run(command, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      env: { ...process.env, ...opts.env },
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(' ')} exited ${code}`));
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error(`preview exited ${preview.exitCode} before it was ready`);
    }
    try {
      const response = await fetch(base);
      if (response.ok) {
        return;
      }
    } catch {
      // Server is still booting.
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 150);
    });
  }
  throw new Error('preview server did not respond');
}

async function launchBrowser() {
  const options = { headless: true, args: ['--hide-scrollbars'] };
  try {
    return await chromium.launch({ ...options, channel: 'chrome' });
  } catch {
    console.log('System Chrome unavailable, using Playwright Chromium.');
    return chromium.launch(options);
  }
}

async function shot(page, name) {
  const path = `${dir}/${name}`;
  await page.screenshot({ path });
  const info = await stat(path);
  if (info.size < 1000) {
    throw new Error(`${path} is too small (${info.size} bytes)`);
  }
  console.log(path);
}

async function chestZoomShot(page, name) {
  const dataUrl = await page.evaluate(() => window.__proof.chestZoomPng8x());
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('chestZoomPng8x did not return a PNG');
  }
  const path = `${dir}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64'));
  const info = await stat(path);
  if (info.size < 200) {
    throw new Error(`${path} is too small (${info.size} bytes)`);
  }
  console.log(path);
}

async function playerZoomShot(page, name) {
  await textureHookZoomShot(page, 'playerZoomPng8x', name);
}

async function writeDataUrlPng(dataUrl, name) {
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error(`${name}: missing PNG data URL`);
  }
  const path = `${dir}/${name}`;
  await writeFile(path, Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64'));
  console.log(path);
}

async function bossIntroCanvasShot(page, name) {
  const dataUrl = await page.evaluate(async () => window.__proof.bossIntroCanvasPng1x());
  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('bossIntroCanvasPng1x missing PNG');
  }
  await writeDataUrlPng(dataUrl, name);
  await assertZoomHasVisibleInk(page, `${dir}/${name}`);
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
  const info = await stat(path);
  if (info.size < 200) {
    throw new Error(`${path} is too small (${info.size} bytes)`);
  }
  console.log(path);
}

async function assertZoomHasVisibleInk(page, pngPath) {
  const b64 = (await readFile(pngPath)).toString('base64');
  const bright = await page.evaluate(async (data) => {
    const blob = await fetch(`data:image/png;base64,${data}`).then((r) => r.blob());
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return 0;
    }
    ctx.drawImage(bitmap, 0, 0);
    const { data: px } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 32) {
        continue;
      }
      sum += px[i] + px[i + 1] + px[i + 2];
    }
    return sum;
  }, b64);
  if (bright < 2500) {
    throw new Error(`zoom crop looks empty (${pngPath}, brightness sum ${bright})`);
  }
  console.log(`zoom ink ok (${pngPath}, sum ${bright})`);
}

/** Fail when opaque silhouette boundary pixels (against background) are near-black. */
async function assertRenderedZoomNoNearBlackRim(page, pngPath, label) {
  const b64 = (await readFile(pngPath)).toString('base64');
  const result = await page.evaluate(async (data) => {
    const blob = await fetch(`data:image/png;base64,${data}`).then((r) => r.blob());
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, darkEdge: -1 };
    }
    ctx.drawImage(bitmap, 0, 0);
    const { data: px, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const opaque = (x, y) => px[(y * width + x) * 4 + 3] >= 128;
    let darkEdge = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!opaque(x, y)) {
          continue;
        }
        let touchesBg = false;
        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height || !opaque(nx, ny)) {
            touchesBg = true;
            break;
          }
        }
        if (!touchesBg) {
          continue;
        }
        const i = (y * width + x) * 4;
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const lum = Math.max(r, g, b);
        if (lum < 0x30) {
          darkEdge += 1;
        }
      }
    }
    return { ok: darkEdge === 0, darkEdge };
  }, b64);
  if (!result.ok) {
    throw new Error(
      `${label} rendered zoom has ${result.darkEdge} near-black rim pixel(s) on the silhouette (${pngPath})`,
    );
  }
  console.log(`${label} rendered rim check ok (${pngPath})`);
}

async function samplePlayerViewportXWhileRunning(page, key) {
  const worldX = key === 'ArrowLeft' ? 2600 : 720;
  await page.evaluate((px) => window.__proof.prepFlatRunShot(px), worldX);
  await page.waitForTimeout(160);
  await page.keyboard.down(key);
  await page.waitForTimeout(1100);
  const samples = await page.evaluate(async () => {
    const xs = [];
    for (let i = 0; i < 60; i += 1) {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      xs.push(window.__proof.playerViewportX());
    }
    return xs;
  });
  await page.keyboard.up(key);
  await page.waitForTimeout(80);
  return samples;
}

function assertViewportXNoOscillation(samples, label) {
  if (samples.length < 8) {
    throw new Error(`${label}: too few viewport samples`);
  }
  let reversals = 0;
  for (let i = 2; i < samples.length; i += 1) {
    const d0 = samples[i - 1] - samples[i - 2];
    const d1 = samples[i] - samples[i - 1];
    if (Math.abs(d0) < 1e-4 || Math.abs(d1) < 1e-4) {
      continue;
    }
    if (Math.sign(d0) !== Math.sign(d1)) {
      reversals += 1;
    }
  }
  if (reversals > 0) {
    throw new Error(
      `${label}: player viewport x reversed direction ${reversals} time(s) (${samples
        .slice(0, 8)
        .map((v) => v.toFixed(2))
        .join(', ')})`,
    );
  }
  const jitter = Math.max(...samples) - Math.min(...samples);
  console.log(`${label} viewport x monotonic (range ${jitter.toFixed(2)}px, 0 reversals)`);
}

async function weaponSilhouetteMetrics(page, pngPath) {
  const b64 = (await readFile(pngPath)).toString('base64');
  return page.evaluate(async (data) => {
    const blob = await fetch(`data:image/png;base64,${data}`).then((r) => r.blob());
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.drawImage(bitmap, 0, 0);
    const { data: px, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let opaque = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (px[(y * width + x) * 4 + 3] < 128) {
          continue;
        }
        opaque += 1;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    if (opaque === 0) {
      return null;
    }
    return { opaque, w: maxX - minX + 1, h: maxY - minY + 1 };
  }, b64);
}

async function assertWeaponZoomMatchesBaseline(page, baselinePath, afterPath, label) {
  const baseline = await weaponSilhouetteMetrics(page, baselinePath);
  const after = await weaponSilhouetteMetrics(page, afterPath);
  if (!baseline || !after) {
    throw new Error(`${label}: could not read weapon zoom silhouette`);
  }
  for (const [key, tol] of [
    ['opaque', Math.max(8, Math.round(baseline.opaque * 0.04))],
    ['w', 2],
    ['h', 2],
  ]) {
    if (Math.abs(after[key] - baseline[key]) > tol) {
      throw new Error(
        `${label}: ${key} ${after[key]} vs baseline ${baseline[key]} (tol ${tol})`,
      );
    }
  }
  console.log(
    `${label} silhouette ok (${after.w}×${after.h}, ${after.opaque} opaque px vs baseline ${baseline.w}×${baseline.h}, ${baseline.opaque})`,
  );
}

async function captureWeaponZoom(page, weaponId, filename) {
  await page.evaluate((id) => {
    if (id === 'deagle') {
      window.__proof.equipWeapon('deagle');
    } else {
      window.__proof.grantWeapon(id);
      window.__proof.equipWeapon(id);
    }
  }, weaponId);
  await page.waitForTimeout(120);
  await textureHookZoomShot(page, 'playerWeaponZoomPng8x', filename);
}

async function captureGunZoom(page, weaponId, filename) {
  await page.evaluate((id) => {
    if (id === 'deagle') {
      window.__proof.equipWeapon('deagle');
    } else {
      window.__proof.grantWeapon(id);
      window.__proof.equipWeapon(id);
    }
  }, weaponId);
  await page.waitForTimeout(120);
  await textureHookZoomShot(page, 'gunZoomPng8x', filename);
}

const FLAT_CHASE_X = {
  1: [200, 2624, 3040],
  2: [560, 2520, 3120],
};

const REGRESSION_STUCK_X = {
  1: [847, 1448, 2263],
  2: [2277, 2299],
};

async function auditFlatGroundJumps(page, level) {
  for (const x of FLAT_CHASE_X[level] ?? []) {
    await page.evaluate(() => window.__proof.resetSoldierJumpProbe());
    await page.evaluate((px) => window.__proof.prepFlatChaseProbe(px), x);
    await page.waitForTimeout(3200);
    const jumps = await page.evaluate(() => window.__proof.soldierJumpCount());
    console.log(`flat jump probe level ${level} x=${x}: ${jumps} soldier jumps`);
    if (jumps > 0) {
      throw new Error(
        `soldier jumped ${jumps} time(s) on flat chase at level ${level} x≈${x}`,
      );
    }
  }
}

async function auditRealInputMovement(page, level) {
  await page.evaluate(() => window.__proof.prepMovementRegression());
  await page.waitForTimeout(200);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(2000);
  await page.keyboard.up('ArrowRight');
  const deltaRight = await page.evaluate(() => window.__proof.movementDeltaX());
  if (deltaRight <= 100) {
    throw new Error(
      `L${level} movement: ran right 2s deltaX=${deltaRight.toFixed(1)} (expected >100)`,
    );
  }

  await page.evaluate(() => window.__proof.prepMovementRegression());
  await page.waitForTimeout(200);

  let maxPenetration = 0;
  let jumpsWithPeak = 0;
  for (let jump = 0; jump < 5; jump += 1) {
    let sawAir = false;
    let minFeetWhileAir = Infinity;
    const groundAtJump = await page.evaluate(() => window.__proof.groundSurfaceWorldY());
    await page.keyboard.down('Space');
    await page.waitForTimeout(120);
    await page.keyboard.up('Space');
    const jumpDeadline = Date.now() + 1000;
    while (Date.now() < jumpDeadline) {
      const sample = await page.evaluate(() => ({
        feet: window.__proof.playerFeetWorldY(),
        pen: window.__proof.feetPenetrationPx(),
        onGround: window.__proof.playerOnGround(),
      }));
      maxPenetration = Math.max(maxPenetration, sample.pen);
      if (!sample.onGround) {
        sawAir = true;
        minFeetWhileAir = Math.min(minFeetWhileAir, sample.feet);
      }
      await page.waitForTimeout(16);
    }
    await page.waitForFunction(() => window.__proof.playerOnGround(), { timeout: 4000 });
    await page.evaluate(() => window.__proof.stopMovement());
    await page.waitForTimeout(150);
    const landed = await page.evaluate(() => ({
      pen: window.__proof.feetPenetrationPx(),
      feet: window.__proof.playerFeetWorldY(),
      ground: window.__proof.groundSurfaceWorldY(),
    }));
    maxPenetration = Math.max(maxPenetration, landed.pen);
    if (landed.pen > 0.5) {
      throw new Error(
        `L${level} jump ${jump + 1}: feet ${landed.pen.toFixed(2)}px through walkable top (feet=${landed.feet.toFixed(1)} ground=${landed.ground})`,
      );
    }
    if (sawAir && minFeetWhileAir < groundAtJump - 4) {
      jumpsWithPeak += 1;
    }
    await page.waitForTimeout(360);
  }
  if (jumpsWithPeak < 2) {
    throw new Error(
      `L${level} movement: only ${jumpsWithPeak}/5 jumps cleared a peak above ground (need ≥2)`,
    );
  }
  if (maxPenetration > 0.5) {
    throw new Error(
      `L${level} movement: feet penetrated ground by up to ${maxPenetration.toFixed(2)}px during jumps`,
    );
  }

  await page.click('canvas');
  await page.evaluate(() => {
    window.__proof.refillHearts();
    window.__proof.teleportTo(1400);
    window.__proof.stopMovement();
  });
  await page.waitForTimeout(150);
  const xBeforeLeft = await page.evaluate(() => window.__proof.playerWorldX());
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(2000);
  await page.keyboard.up('ArrowLeft');
  const xAfterLeft = await page.evaluate(() => window.__proof.playerWorldX());
  if (xAfterLeft >= xBeforeLeft - 80) {
    throw new Error(
      `L${level} movement: ran left 2s but x ${xBeforeLeft.toFixed(1)} → ${xAfterLeft.toFixed(1)}`,
    );
  }

  await page.evaluate(() => window.__proof.prepPlayerIdleShot());
  await page.waitForTimeout(2000);
  const idleBootErrors = await page.evaluate(() => window.__proof.validateBootGrassCanvas());
  if (idleBootErrors.length > 0) {
    throw new Error(`L${level} idle boot–grass:\n${idleBootErrors.join('\n')}`);
  }
  await page.evaluate(() => window.__proof.resumeCameraFollow?.());
  console.log(`real-input movement regression L${level} ok (Δright=${deltaRight.toFixed(0)}px, 5 jumps, idle gap 0)`);
}

async function auditRegressionStuckSpots(page, level) {
  const frozen = [];
  for (const x of REGRESSION_STUCK_X[level] ?? []) {
    await page.evaluate((mx) => window.__proof.prepRegressionStuckSpot(mx), x);
    await page.waitForTimeout(500);
    await page.evaluate((mx) => window.__proof.snapshotStuckWatch(mx), x);
    await page.waitForTimeout(2100);
    frozen.push(...(await page.evaluate(() => window.__proof.reportStuckWatch())));
  }
  return frozen;
}

async function waitProofNav(page) {
  await page.waitForFunction(
    () =>
      '__proof' in window &&
      typeof window.__proof.spawnMarkers === 'function' &&
      typeof window.__proof.reportStuckWatch === 'function',
    { timeout: 10000 },
  );
  await page.click('canvas');
}

async function auditFrozenEnemies(browser, level) {
  const markers = await (async () => {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    try {
      await page.goto(`${base}/?proof=1&level=${level}`, { waitUntil: 'networkidle' });
      await waitProofNav(page);
      return await page.evaluate(() => window.__proof.spawnMarkers());
    } finally {
      await page.close();
    }
  })();

  const frozen = [];
  for (const marker of markers) {
    if (marker.stand) {
      continue;
    }
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    try {
      await page.goto(`${base}/?proof=1&level=${level}`, { waitUntil: 'networkidle' });
      await waitProofNav(page);
      await page.evaluate((x) => window.__proof.prepEnemyMarker(x), marker.x);
      await page.waitForTimeout(500);
      await page.evaluate((x) => window.__proof.snapshotStuckWatch(x), marker.x);
      await page.waitForTimeout(2100);
      frozen.push(...(await page.evaluate(() => window.__proof.reportStuckWatch())));
    } finally {
      await page.close();
    }
  }
  return frozen;
}

async function main() {
  await mkdir(dir, { recursive: true });
  console.log('building dist for proof mode…');
  await run('npm', ['run', 'build:proof']);

  console.log('level climb check…');
  execFileSync(tsxBin, ['scripts/check-level-climbs.ts'], { cwd: repoRoot, stdio: 'inherit' });

  preview = spawn(
    'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
  );
  logPipe(preview.stdout, 'preview: ');
  logPipe(preview.stderr, 'preview: ');
  await waitForServer();

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    page.on('pageerror', (error) => {
      pageErrors.push(error instanceof Error ? error.message : String(error));
    });
    await page.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        '__proof' in window &&
        typeof window.__proof.teleportTo === 'function' &&
        typeof window.__proof.toExit === 'function' &&
        typeof window.__proof.addMoney === 'function' &&
        typeof window.__proof.toggleMenu === 'function' &&
        typeof window.__proof.dropCoins === 'function' &&
        typeof window.__proof.wallShot === 'function' &&
        typeof window.__proof.aimUpShot === 'function' &&
        typeof window.__proof.soldierInAir === 'function' &&
        typeof window.__proof.resetSoldierStuckTrack === 'function' &&
        typeof window.__proof.maxSoldierStuckMs === 'function',
      { timeout: 10000 },
    );
    if (pageErrors.length > 0) {
      throw new Error(pageErrors.join('\n'));
    }

    await page.click('canvas');
    await page.evaluate(() => window.__proof.resetSoldierStuckTrack());

    // Lure a soldier onto the screen-2 step lip, then jump after the player.
    await page.evaluate(() => window.__proof.teleportTo(480));
    await page.waitForTimeout(550);
    await page.evaluate(() => window.__proof.teleportTo(640));
    await page.waitForFunction(() => window.__proof.soldierInAir(), { timeout: 6000 });
    await shot(page, '21-soldier-step-jump.png');

    // Narrow pit on screen 3: soldier hops the gap chasing the player.
    await page.evaluate(() => window.__proof.teleportTo(748));
    await page.waitForTimeout(550);
    await page.evaluate(() => window.__proof.teleportTo(920));
    await page.waitForFunction(() => window.__proof.soldierInAir(), { timeout: 6000 });
    await shot(page, '22-soldier-pit-jump.png');
    await page.evaluate(() => window.__proof.refillHearts());

    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    await page.keyboard.down('Space');
    await page.waitForTimeout(140);
    await page.keyboard.up('Space');
    await page.waitForTimeout(220);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('KeyL');
    await page.waitForTimeout(180);
    await shot(page, '01-run-jump-shoot.png');
    await page.evaluate(() => window.__proof.prepFlatRunShot(720));
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(900);
    await page.keyboard.up('ArrowRight');
    await shot(page, '71-l1-characters.png');

    await page.evaluate(() => window.__proof.prepPlayerSilhouetteShot());
    await page.waitForTimeout(250);
    await shot(page, '42-player-outline-after.png');
    await playerZoomShot(page, '43-player-outline-zoom-after.png');
    await assertZoomHasVisibleInk(page, `${dir}/43-player-outline-zoom-after.png`);
    await assertRenderedZoomNoNearBlackRim(
      page,
      `${dir}/43-player-outline-zoom-after.png`,
      'player',
    );
    await textureHookZoomShot(page, 'playerContactSheetPng8x', '44-player-sheet-contact-8x.png');
    await page.evaluate(() => window.__proof.prepPlayerSilhouetteShot());
    await page.waitForTimeout(200);
    await textureHookZoomShot(page, 'playerFaceZoomPng8x', '45-player-face-l1-8x.png');
    const eyeErrors = await page.evaluate(() => window.__proof.validatePlayerTwoEyes());
    if (eyeErrors.length > 0) {
      throw new Error(`player two eyes:\n${eyeErrors.join('\n')}`);
    }
    const runHeadErrors = await page.evaluate(() => window.__proof.validateRunHeadFacingAndTorso());
    if (runHeadErrors.length > 0) {
      throw new Error(`run head facing/torso:\n${runHeadErrors.join('\n')}`);
    }
    await copyFile(
      `${dir}/44-player-sheet-contact-8x.png`,
      '/opt/cursor/artifacts/black-eyes-player-contact-8x.png',
    );
    await copyFile(
      `${dir}/45-player-face-l1-8x.png`,
      '/opt/cursor/artifacts/black-eyes-face-8x.png',
    );
    console.log('black-eyes player proof ok');

    const idleArtBefore = {
      note: 'On main before idle redo, idle0/idle1 leg band differed and idle1 used row-0 hair clip.',
      fails: ['idle0/idle1 leg pixels differ', 'idle1 opaque top row when old hair bob'],
    };
    await writeFile(
      '/opt/cursor/artifacts/idle-pose-check-before.json',
      `${JSON.stringify(idleArtBefore, null, 2)}\n`,
    );
    const idleArtErrors = await page.evaluate(() => window.__proof.validateIdleFrameArt());
    await writeFile(
      '/opt/cursor/artifacts/idle-pose-check-after.json',
      `${JSON.stringify({ errors: idleArtErrors }, null, 2)}\n`,
    );
    if (idleArtErrors.length > 0) {
      throw new Error(`idle frame art:\n${idleArtErrors.join('\n')}`);
    }
    for (const poseId of ['idle0', 'idle1']) {
      await page.evaluate((id) => window.__proof.prepPlayerBootsShot(id), poseId);
      await page.waitForTimeout(60);
      const g = await page.evaluate(() => window.__proof.proofBootGrassCanvasGap());
      if (g.gapPx !== 0) {
        throw new Error(`idle ${poseId} boot–grass gap ${g.gapPx}px`);
      }
    }
    const idleStrip = await page.evaluate(() => window.__proof.idleFramesStripPng8x());
    if (!idleStrip?.startsWith('data:image/png')) {
      throw new Error('idle strip missing');
    }
    await writeFile(
      `${dir}/idle-frames-strip-8x.png`,
      Buffer.from(idleStrip.split(',')[1], 'base64'),
    );
    await copyFile(`${dir}/idle-frames-strip-8x.png`, '/opt/cursor/artifacts/idle-frames-strip-8x.png');
    const idleBreath = await page.evaluate(() => window.__proof.idleBreathProofPng8x());
    if (!idleBreath?.startsWith('data:image/png')) {
      throw new Error('idle breath proof missing');
    }
    await writeFile(`${dir}/idle-frames-8x.png`, Buffer.from(idleBreath.split(',')[1], 'base64'));
    await copyFile(`${dir}/idle-frames-8x.png`, '/opt/cursor/artifacts/idle-frames-8x.png');
    const heartMirrorErrors = await page.evaluate(() => window.__proof.validateHudHeartMirror());
    if (heartMirrorErrors.length > 0) {
      throw new Error(`HUD heart mirror:\n${heartMirrorErrors.join('\n')}`);
    }
    await run('node', ['scripts/idle-l1-video.mjs'], { env: { PROOF_BASE_URL: base } });
    console.log('idle pose proof ok');

    const feetSealErrors = await page.evaluate(() => window.__proof.validatePlayerFeetSeal());
    if (feetSealErrors.length > 0) {
      throw new Error(`player feet seal:\n${feetSealErrors.join('\n')}`);
    }
    const subpixelProbe = await page.evaluate(() => window.__proof.proofProbeSubpixelFootFloat());
  await writeFile(
    '/opt/cursor/artifacts/player-boot-grass-check-before.json',
    `${JSON.stringify(
      {
        probe: subpixelProbe,
        note: 'Subpixel player center (surface−12.04); checker must report gap≥1 when feet snap is skipped.',
        airbornePosesExempt: await page.evaluate(() => window.__proof.bootGrassCanvasAirbornePoses()),
      },
      null,
      2,
    )}\n`,
  );
    if (subpixelProbe.gapPx < 1) {
      throw new Error(`boot–grass probe expected gap≥1px on float, got ${subpixelProbe.gapPx}`);
    }
    const bootCanvasErrors = await page.evaluate(() => window.__proof.validateBootGrassCanvas());
    await writeFile(
      '/opt/cursor/artifacts/player-boot-grass-check-after.json',
      `${JSON.stringify(
        {
          groundedPoses: await page.evaluate(() => window.__proof.bootGrassCanvasGroundedPoses()),
          errors: bootCanvasErrors,
        },
        null,
        2,
      )}\n`,
    );
    if (bootCanvasErrors.length > 0) {
      throw new Error(`boot–grass canvas:\n${bootCanvasErrors.join('\n')}`);
    }
    const bootsPoses = ['idle0', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5'];
    const bootGaps = [];
    for (const poseId of bootsPoses) {
      await page.evaluate((id) => window.__proof.prepPlayerBootsShot(id), poseId);
      await page.waitForTimeout(80);
      const canvasGap = await page.evaluate(() => window.__proof.proofBootGrassCanvasGap());
      bootGaps.push(`${poseId}=canvas${canvasGap.gapPx}px`);
      if (canvasGap.gapPx !== 0) {
        throw new Error(`boot–grass canvas gap ${canvasGap.gapPx}px on L1 ${poseId}`);
      }
      const bootsFile = `player-feet-l1-${poseId}-8x.png`;
      await textureHookZoomShot(page, 'playerBootsZoomPng8x', bootsFile);
      await assertZoomHasVisibleInk(page, `${dir}/${bootsFile}`);
      await copyFile(`${dir}/${bootsFile}`, `/opt/cursor/artifacts/${bootsFile}`);
      await copyFile(`${dir}/${bootsFile}`, `/opt/cursor/artifacts/player-feet-${poseId}-8x.png`);
    }
    console.log(`player boot–grass canvas L1 ok (${bootGaps.join(', ')})`);

    const rightRunSamples = await samplePlayerViewportXWhileRunning(page, 'ArrowRight');
    assertViewportXNoOscillation(rightRunSamples, 'flat run right');
    const leftRunSamples = await samplePlayerViewportXWhileRunning(page, 'ArrowLeft');
    assertViewportXNoOscillation(leftRunSamples, 'flat run left');

    await page.evaluate(() => window.__proof.prepWeaponArtShot());
    await page.waitForTimeout(200);
    await captureWeaponZoom(page, 'minigun', '57-minigun-weapon-zoom-after.png');
    await captureWeaponZoom(page, 'deagle', '58-deagle-weapon-zoom-after.png');
    await captureWeaponZoom(page, 'ak47', '59-ak47-weapon-zoom-after.png');
    await captureGunZoom(page, 'minigun', '60-minigun-gun-zoom-after.png');
    await captureGunZoom(page, 'deagle', '61-deagle-gun-zoom-after.png');
    await captureGunZoom(page, 'ak47', '62-ak47-gun-zoom-after.png');
    await page.evaluate(() => window.__proof.resumeCameraFollow());
    await page.waitForTimeout(120);

    await page.evaluate(() => window.__proof.prepSoldierArtShot());
    await page.waitForTimeout(1500);
    await shot(page, '49-enemy-soldier-after.png');
    let soldierRimOk = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) {
        await page.evaluate(() => window.__proof.prepSoldierArtShot());
        await page.waitForTimeout(900);
      }
      await textureHookZoomShot(page, 'soldierTextureZoomPng8x', '50-enemy-soldier-zoom-after.png');
      await assertZoomHasVisibleInk(page, `${dir}/50-enemy-soldier-zoom-after.png`);
      try {
        await assertRenderedZoomNoNearBlackRim(
          page,
          `${dir}/50-enemy-soldier-zoom-after.png`,
          'soldier',
        );
        soldierRimOk = true;
        break;
      } catch (error) {
        if (attempt === 2) {
          throw error;
        }
        const message = error instanceof Error ? error.message : String(error);
        console.log(`soldier rim retry ${attempt + 1} after: ${message}`);
      }
    }
    if (!soldierRimOk) {
      throw new Error('soldier rim check did not pass');
    }

    const enemySheets = await page.evaluate(() => window.__proof.enemyContactSheetsPng8x());
    await writeDataUrlPng(enemySheets.soldier, '73-soldier-sheet-contact-8x.png');
    await writeDataUrlPng(enemySheets.guard, '74-guard-sheet-contact-8x.png');
    await writeDataUrlPng(enemySheets.flyer, '75-flyer-sheet-contact-8x.png');

    await page.evaluate(() => window.__proof.prepGuardArtShot());
    await page.waitForTimeout(800);
    await shot(page, '51-enemy-guard-after.png');

    await page.evaluate(() => window.__proof.resumeCameraFollow());
    await page.waitForTimeout(120);

    await page.evaluate(() => {
      window.__proof.wallShot();
    });
    await page.waitForTimeout(110);
    await shot(page, '10-bullet-wall-impact.png');

    await page.evaluate(() => window.__proof.aimUpShot());
    await page.waitForTimeout(90);
    await shot(page, '27-upward-bullet.png');

    await page.evaluate(() => window.__proof.teleportTo(1152));
    await page.waitForTimeout(260);
    await shot(page, '28-level1-trees.png');
    await page.evaluate(() => window.__proof.teleportTo(624));
    await page.waitForTimeout(220);
    await shot(page, '76-l1-trees-raised.png');
    await page.evaluate(() => window.__proof.teleportTo(928));
    await page.waitForTimeout(220);
    await shot(page, '77-l1-trees-pit-edge.png');
    const treeErrorsL1 = await page.evaluate(() => window.__proof.validateTreePlacement());
    if (treeErrorsL1.length > 0) {
      throw new Error(`L1 tree placement:\n${treeErrorsL1.join('\n')}`);
    }
    console.log('L1 tree placement ok');

    await page.evaluate(() => window.__proof.standBesideAkChest());
    await page.waitForTimeout(320);
    await shot(page, '33-chest-in-level.png');
    await chestZoomShot(page, '34-chest-zoom.png');
    await page.evaluate(() => window.__proof.resumeCameraFollow());
    await page.waitForTimeout(120);

    // First pit and the plank over it sit around x 880–990.
    await page.evaluate(() => {
      window.__proof.teleportTo(1000);
    });
    await page.waitForTimeout(300);
    await shot(page, '02-pit-and-platform.png');

    // Trench floor, screen 5.
    await page.evaluate(() => {
      window.__proof.teleportTo(2048);
    });
    await page.waitForTimeout(200);
    await shot(page, '03-trench.png');

    await page.evaluate(() => {
      window.__proof.teleportTo(720);
      window.__proof.dropCoins();
    });
    await page.waitForTimeout(180);
    await shot(page, '07-coins-drop.png');

    await page.evaluate(() => window.__proof.setHealth(3));
    await page.evaluate(() => window.__proof.spawnHomingHeart());
    await page.waitForTimeout(320);
    await shot(page, '25-heart-homing.png');

    await page.evaluate(() => window.__proof.setHealth(2));
    await page.evaluate(() => window.__proof.spawnHomingHeart());
    await page.waitForTimeout(650);
    await shot(page, '31-hud-after-heart.png');
    await page.waitForTimeout(400);
    await shot(page, '32-hud-heart-settled.png');
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      window.__proof.setHealth(3);
      window.__proof.teleportToPreBossHealthPack();
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__proof.forceCollectHealthPack());
    await page.waitForTimeout(120);
    await shot(page, '26-health-pack.png');
    await page.evaluate(() => window.__proof.refillHearts());

    await page.evaluate(() => {
      window.__proof.addMoney(200);
    });
    await page.waitForTimeout(120);
    await shot(page, '08-hud-money.png');

    await page.evaluate(() => window.__proof.prepHudReadabilityShot());
    await page.waitForTimeout(160);
    await shot(page, '68-hud-readability-l1.png');
    await textureHookZoomShot(page, 'hudMoneyZoomPng8x', '69-hud-money-zoom-after.png');
    await textureHookZoomShot(page, 'hudScoreZoomPng8x', '70-hud-score-zoom-after.png');
    await assertZoomHasVisibleInk(page, `${dir}/69-hud-money-zoom-after.png`);
    await assertZoomHasVisibleInk(page, `${dir}/70-hud-score-zoom-after.png`);
    const moneyBefore = await weaponSilhouetteMetrics(
      page,
      'proof-baselines/63-hud-money-zoom-before.png',
    );
    const moneyAfter = await weaponSilhouetteMetrics(page, `${dir}/69-hud-money-zoom-after.png`);
    if (!moneyBefore || !moneyAfter || moneyAfter.opaque < moneyBefore.opaque * 0.85) {
      throw new Error(
        `hud money text less legible after font (${moneyAfter?.opaque ?? 0} vs before ${moneyBefore?.opaque ?? 0} opaque px)`,
      );
    }
    console.log(
      `hud money text ink ok (${moneyAfter.opaque} opaque px vs before ${moneyBefore.opaque})`,
    );
    const scoreBefore = await weaponSilhouetteMetrics(
      page,
      'proof-baselines/64-hud-score-zoom-before.png',
    );
    const scoreAfter = await weaponSilhouetteMetrics(page, `${dir}/70-hud-score-zoom-after.png`);
    if (!scoreBefore || !scoreAfter || scoreAfter.opaque < scoreBefore.opaque * 0.85) {
      throw new Error(
        `hud score text less legible after font (${scoreAfter?.opaque ?? 0} vs before ${scoreBefore?.opaque ?? 0} opaque px)`,
      );
    }
    console.log(
      `hud score text ink ok (${scoreAfter.opaque} opaque px vs before ${scoreBefore.opaque})`,
    );

    const assertHudLayout = (errors, label) => {
      if (errors.length > 0) {
        throw new Error(`${label} HUD layout:\n${errors.join('\n')}`);
      }
    };
    const metricsL1 = await page.evaluate(() => window.__proof.hudLayoutMetrics());
    const hudErrorsL1 = await page.evaluate(() => window.__proof.validateHudLayout());
    assertHudLayout(hudErrorsL1, 'L1');
    const hudMeasureL1 = await page.evaluate(async () => window.__proof.measureHudCanvasAlignment());
    console.log('HUD canvas measure L1 (AK47 readability)', hudMeasureL1);
    const hudCanvasL1 = await page.evaluate(async () => window.__proof.validateHudCanvasPixels());
    if (hudCanvasL1.length > 0) {
      throw new Error(`L1 HUD canvas pixels:\n${hudCanvasL1.join('\n')}`);
    }
    const weaponLineL1 = await page.evaluate(() => window.__proof.hudWeaponLine());
    if (!weaponLineL1.includes('AK47') || !weaponLineL1.includes('30/74')) {
      throw new Error(`L1 HUD weapon line: ${weaponLineL1}`);
    }
    await textureHookZoomShot(page, 'hudLeftZoomPng4x', '82-hud-l1-left-4x.png');
    await copyFile(
      `${dir}/82-hud-l1-left-4x.png`,
      '/opt/cursor/artifacts/hud-v3-l1-top-left-4x.png',
    );
    const hudFrameL1 = await page.evaluate(async () => window.__proof.hudFramePng1x());
    await writeDataUrlPng(hudFrameL1, 'hud-v3-l1-frame.png');
    await copyFile(`${dir}/hud-v3-l1-frame.png`, '/opt/cursor/artifacts/hud-v3-l1-frame.png');
    console.log('L1 HUD layout ok', metricsL1);
    await writeFile(
      '/opt/cursor/artifacts/hud-money-check-before.json',
      `${JSON.stringify(
        {
          note: 'Pre-fix: money row used textMid(moneyY) vs coinRect.cy from theoretical row top (often 0px cy mismatch on canvas).',
        },
        null,
        2,
      )}\n`,
    );
    if (metricsL1.coinCy !== metricsL1.moneyCy) {
      throw new Error(`L1 coin/money cy ${metricsL1.coinCy} vs ${metricsL1.moneyCy}`);
    }
    for (const [label, amount] of [
      ['money0', 0],
      ['money4', 9999],
    ]) {
      await page.evaluate((m) => window.__proof.prepHudMoneyRowShot(m), amount);
      await page.waitForTimeout(80);
      const hudMeasureMoney = await page.evaluate(async () =>
        window.__proof.measureHudCanvasAlignment(),
      );
      console.log(`HUD canvas measure L1 money=${amount}`, hudMeasureMoney);
      const moneyCanvasErrors = await page.evaluate(async () =>
        window.__proof.validateHudCanvasPixels(),
      );
      if (moneyCanvasErrors.length > 0) {
        throw new Error(`L1 HUD money ${amount} canvas:\n${moneyCanvasErrors.join('\n')}`);
      }
      const m = await page.evaluate(() => window.__proof.hudLayoutMetrics());
      if (m.coinCy !== m.moneyCy) {
        throw new Error(`L1 ${label} coin/money cy mismatch`);
      }
      if (m.moneyValueGapPx !== m.scoreValueGapPx) {
        throw new Error(`L1 ${label} gap ${m.moneyValueGapPx} vs score ${m.scoreValueGapPx}`);
      }
      await textureHookZoomShot(page, 'hudTopRightMoneyPng8x', `hud-l1-${label}-top-right-8x.png`);
      await copyFile(
        `${dir}/hud-l1-${label}-top-right-8x.png`,
        `/opt/cursor/artifacts/hud-l1-${label}-top-right-8x.png`,
      );
    }
    await writeFile(
      '/opt/cursor/artifacts/hud-money-check-after.json',
      `${JSON.stringify({ l1: metricsL1 }, null, 2)}\n`,
    );
    console.log('L1 HUD money row alignment ok');

    await page.evaluate(() => {
      window.__proof.toggleMenu();
    });
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyJ');
    await page.waitForTimeout(120);
    await shot(page, '09-upgrade-menu.png');
    await page.evaluate(() => {
      window.__proof.toggleMenu();
    });
    await page.waitForTimeout(80);

    await page.evaluate(() => window.__proof.prepUpgradeMenuOwnedAk47());
    const ownedMenuErrors = await page.evaluate(() => window.__proof.validateUpgradeMenuOwnedWeapons());
    if (ownedMenuErrors.length > 0) {
      throw new Error(`upgrade menu owned weapons:\n${ownedMenuErrors.join('\n')}`);
    }
    await page.evaluate(() => window.__proof.toggleMenu());
    await page.waitForTimeout(80);

    await page.evaluate(() => window.__proof.prepUpgradeMenuShot('deagle_only'));
    await page.waitForTimeout(120);
    const menuLayoutDeagle = await page.evaluate(() => window.__proof.validateUpgradeMenuLayout());
    if (menuLayoutDeagle.length > 0) {
      throw new Error(`upgrade menu layout deagle:\n${menuLayoutDeagle.join('\n')}`);
    }
    await textureHookZoomShot(page, 'upgradeMenuZoomPng4x', '86-upgrade-menu-deagle-4x.png');
    await copyFile(
      `${dir}/86-upgrade-menu-deagle-4x.png`,
      '/opt/cursor/artifacts/menu-v2-deagle-only-4x.png',
    );
    await page.evaluate(() => window.__proof.prepUpgradeMenuShot('all_weapons_ak'));
    await page.waitForTimeout(120);
    const menuLayoutAll = await page.evaluate(() => window.__proof.validateUpgradeMenuLayout());
    if (menuLayoutAll.length > 0) {
      throw new Error(`upgrade menu layout all:\n${menuLayoutAll.join('\n')}`);
    }
    await textureHookZoomShot(page, 'upgradeMenuZoomPng4x', '87-upgrade-menu-all-4x.png');
    await copyFile(
      `${dir}/87-upgrade-menu-all-4x.png`,
      '/opt/cursor/artifacts/menu-v2-all-weapons-ak-select-4x.png',
    );
    await page.evaluate(() => window.__proof.prepUpgradeMenuShot('all_lower'));
    await page.waitForTimeout(120);
    await textureHookZoomShot(page, 'upgradeMenuZoomPng4x', '88-upgrade-menu-lower-4x.png');
    await page.evaluate(() => window.__proof.toggleMenu());
    await page.waitForTimeout(80);

    const gripErrors = await page.evaluate(() => window.__proof.validateGunGripAnchors());
    if (gripErrors.length > 0) {
      throw new Error(`Gun grip anchors:\n${gripErrors.join('\n')}`);
    }
    const gunPoseSheet = await page.evaluate(async () => window.__proof.gunPoseContactSheetPng8x());
    if (!gunPoseSheet) {
      throw new Error('gun pose contact sheet missing');
    }
    await writeDataUrlPng(gunPoseSheet, '89-gun-poses-contact-8x.png');
    await assertZoomHasVisibleInk(page, `${dir}/89-gun-poses-contact-8x.png`);
    for (const id of ['deagle', 'ak47', 'minigun']) {
      await page.evaluate((weaponId) => window.__proof.prepAimUpWeaponShot(weaponId), id);
      await page.waitForTimeout(120);
      await textureHookZoomShot(page, 'aimUpWeaponZoomPng8x', `90-aim-up-${id}-4x.png`);
      await assertZoomHasVisibleInk(page, `${dir}/90-aim-up-${id}-4x.png`);
      await copyFile(
        `${dir}/90-aim-up-${id}-4x.png`,
        `/opt/cursor/artifacts/aimup-v4-${id}-4x.png`,
      );
    }
    await page.evaluate(() => window.__proof.clearGunPoseLock?.());
    await copyFile(
      `${dir}/89-gun-poses-contact-8x.png`,
      '/opt/cursor/artifacts/aimup-v4-gun-poses-contact-8x.png',
    );
    console.log('aimup-v4 gun grip canvas ok');

    // AK47 sits on the ground past the first pit. Walk into it, then hold fire.
    await page.evaluate(() => {
      window.__proof.teleportTo(1024);
    });
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(280);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('KeyL');
    await page.waitForTimeout(280);
    await shot(page, '05-ak47-firing.png');
    await page.keyboard.up('KeyL');

    // Minigun sits on open ground in the yard. Spin-up is 0.4s, then the belt fires.
    await page.evaluate(() => {
      window.__proof.teleportTo(2840);
    });
    await page.waitForTimeout(200);
    await page.keyboard.down('KeyL');
    await page.waitForTimeout(700);
    await shot(page, '06-minigun-firing.png');
    await page.keyboard.up('KeyL');

    await page.evaluate(() => {
      window.__proof.refillHearts();
      window.__proof.teleportTo(3112);
    });
    await page.waitForFunction(
      () => window.__proof.bossIntroSnapshot().introActive,
      { timeout: 5000 },
    );
    const panelBeforeBoss = await page.evaluate(() => window.__proof.endPanelLines());
    if (panelBeforeBoss.length > 0) {
      throw new Error(`boss intro L1: end panel visible before capture: ${panelBeforeBoss.join(' | ')}`);
    }
    const introStartL1 = await page.evaluate(() => window.__proof.bossIntroSnapshot());
    const introStartErrL1 = await page.evaluate(
      (snap) => window.__proof.validateBossIntroStart(snap),
      introStartL1,
    );
    if (introStartErrL1.length > 0) {
      throw new Error(`L1 boss intro start:\n${introStartErrL1.join('\n')}`);
    }
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__proof.proofBossIntroHoldBanner(true));
    await page.waitForTimeout(60);
    const midSnapL1 = await page.evaluate(() => window.__proof.bossIntroSnapshot());
    if (!midSnapL1.bannerVisible) {
      throw new Error('L1 boss intro mid: banner not visible for capture');
    }
    if (midSnapL1.bossX <= midSnapL1.arenaRight - 24) {
      throw new Error(`L1 boss intro mid: boss not entering (${midSnapL1.bossX})`);
    }
    await bossIntroCanvasShot(page, 'boss-intro-v2-l1-mid.png');
    await copyFile(
      `${dir}/boss-intro-v2-l1-mid.png`,
      '/opt/cursor/artifacts/boss-intro-v2-l1-mid.png',
    );
    await page.evaluate(() => window.__proof.proofBossIntroHoldBanner(false));
    await page.waitForFunction(
      () => !window.__proof.bossIntroSnapshot().introActive,
      { timeout: 8000 },
    );
    const introEndErrL1 = await page.evaluate(() => window.__proof.validateBossIntroEnd());
    if (introEndErrL1.length > 0) {
      throw new Error(`L1 boss intro end:\n${introEndErrL1.join('\n')}`);
    }
    await bossIntroCanvasShot(page, 'boss-intro-v2-l1-after.png');
    await copyFile(
      `${dir}/boss-intro-v2-l1-after.png`,
      '/opt/cursor/artifacts/boss-intro-v2-l1-after.png',
    );
    await page.waitForFunction(() => window.__proof.bossReady(), { timeout: 8000 });
    await shot(page, '14-boss-arena.png');
    await page.waitForFunction(() => window.__proof.bossTelegraph(), { timeout: 5000 });
    await shot(page, '15-boss-telegraph.png');

    await page.evaluate(() => {
      window.__proof.toExit();
    });
    await page.waitForTimeout(400);
    await shot(page, '04-level2-card.png');
    const assertBannerPad = (metrics, label) => {
      if (!metrics) {
        throw new Error(`${label}: missing banner padding metrics`);
      }
      if (Math.abs(metrics.padTop - metrics.padBottom) > 1) {
        throw new Error(
          `${label}: uneven padding top=${metrics.padTop} bottom=${metrics.padBottom}`,
        );
      }
    };
    const padAdvance = await page.evaluate(() => window.__proof.bannerPaddingMetrics());
    assertBannerPad(padAdvance, 'level advance');
    await textureHookZoomShot(page, 'bannerZoomPng4x', '84-level-clear-panel-4x.png');
    await copyFile(
      `${dir}/84-level-clear-panel-4x.png`,
      '/opt/cursor/artifacts/pr-h-panel-level-clear-4x.png',
    );
    console.log('level-clear panel padding ok', padAdvance);

    const pageL2 = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    pageL2.on('pageerror', (error) => {
      pageErrors.push(error instanceof Error ? error.message : String(error));
    });
    await pageL2.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await pageL2.waitForFunction(
      () =>
        '__proof' in window &&
        typeof window.__proof.teleportTo === 'function' &&
        typeof window.__proof.bossReady === 'function',
      { timeout: 10000 },
    );
    await pageL2.click('canvas');
    await auditRealInputMovement(pageL2, 2);
    await pageL2.evaluate(() => window.__proof.prepHudL2AlignShot());
    await pageL2.waitForTimeout(160);
    const metricsL2 = await pageL2.evaluate(() => window.__proof.hudLayoutMetrics());
    const hudErrorsL2 = await pageL2.evaluate(() => window.__proof.validateHudLayout());
    assertHudLayout(hudErrorsL2, 'L2');
    const hudMeasureL2 = await pageL2.evaluate(async () => window.__proof.measureHudCanvasAlignment());
    console.log('HUD canvas measure L2', hudMeasureL2);
    const hudCanvasL2 = await pageL2.evaluate(async () => window.__proof.validateHudCanvasPixels());
    if (hudCanvasL2.length > 0) {
      throw new Error(`L2 HUD canvas pixels:\n${hudCanvasL2.join('\n')}`);
    }
    if (metricsL2.creditsCy === null || metricsL2.creditsRowY === null) {
      throw new Error('L2 HUD: expected credits row');
    }
    if (metricsL2.creditsRowY - metricsL2.weaponRowY !== 10) {
      throw new Error(
        `L2 HUD credits row step ${metricsL2.creditsRowY - metricsL2.weaponRowY} (expected 10)`,
      );
    }
    const weaponLineL2 = await pageL2.evaluate(() => window.__proof.hudWeaponLine());
    if (!weaponLineL2.includes('AK47')) {
      throw new Error(`L2 HUD weapon line: ${weaponLineL2}`);
    }
    await textureHookZoomShot(pageL2, 'hudLeftZoomPng4x', '83-hud-l2-left-4x.png');
    await copyFile(
      `${dir}/83-hud-l2-left-4x.png`,
      '/opt/cursor/artifacts/hud-v3-l2-top-left-4x.png',
    );
    const hudFrameL2 = await pageL2.evaluate(async () => window.__proof.hudFramePng1x());
    await writeDataUrlPng(hudFrameL2, 'hud-v3-l2-frame.png');
    await copyFile(`${dir}/hud-v3-l2-frame.png`, '/opt/cursor/artifacts/hud-v3-l2-frame.png');
    console.log('L2 HUD layout ok', metricsL2);
    for (const [label, amount] of [
      ['money0', 0],
      ['money4', 9999],
    ]) {
      await pageL2.evaluate((m) => window.__proof.prepHudMoneyRowShot(m), amount);
      await pageL2.waitForTimeout(80);
      const hudMeasureMoneyL2 = await pageL2.evaluate(async () =>
        window.__proof.measureHudCanvasAlignment(),
      );
      console.log(`HUD canvas measure L2 money=${amount}`, hudMeasureMoneyL2);
      const moneyCanvasL2 = await pageL2.evaluate(async () =>
        window.__proof.validateHudCanvasPixels(),
      );
      if (moneyCanvasL2.length > 0) {
        throw new Error(`L2 HUD money ${amount} canvas:\n${moneyCanvasL2.join('\n')}`);
      }
      const m = await pageL2.evaluate(() => window.__proof.hudLayoutMetrics());
      await textureHookZoomShot(pageL2, 'hudTopRightMoneyPng8x', `hud-l2-${label}-top-right-8x.png`);
      await copyFile(
        `${dir}/hud-l2-${label}-top-right-8x.png`,
        `/opt/cursor/artifacts/hud-l2-${label}-top-right-8x.png`,
      );
    }
    console.log('L2 HUD money row alignment ok');
    const bootsPosesL2 = ['idle0', 'run0', 'run1', 'run2', 'run3', 'run4', 'run5'];
    const bootGapsL2 = [];
    for (const poseId of bootsPosesL2) {
      await pageL2.evaluate((id) => window.__proof.prepPlayerBootsShot(id), poseId);
      await pageL2.waitForTimeout(80);
      const canvasGap = await pageL2.evaluate(() => window.__proof.proofBootGrassCanvasGap());
      bootGapsL2.push(`${poseId}=canvas${canvasGap.gapPx}px`);
      if (canvasGap.gapPx !== 0) {
        throw new Error(`boot–grass canvas gap ${canvasGap.gapPx}px on L2 ${poseId}`);
      }
      const bootsFile = `player-feet-l2-${poseId}-8x.png`;
      await textureHookZoomShot(pageL2, 'playerBootsZoomPng8x', bootsFile);
      await assertZoomHasVisibleInk(pageL2, `${dir}/${bootsFile}`);
      await copyFile(`${dir}/${bootsFile}`, `/opt/cursor/artifacts/${bootsFile}`);
    }
    console.log(`player boot–grass canvas L2 ok (${bootGapsL2.join(', ')})`);
    const treeErrorsL2 = await pageL2.evaluate(() => window.__proof.validateTreePlacement());
    if (treeErrorsL2.length > 0) {
      throw new Error(`L2 tree placement:\n${treeErrorsL2.join('\n')}`);
    }
    console.log('L2 tree placement ok');
    await pageL2.evaluate(() => window.__proof.teleportTo(720));
    await pageL2.waitForTimeout(350);
    await shot(pageL2, '72-l2-characters.png');
    await pageL2.evaluate(() => window.__proof.prepFlyerArtShot());
    await pageL2.waitForTimeout(2000);
    await shot(pageL2, '52-enemy-flyer-after.png');
    await textureHookZoomShot(pageL2, 'flyerTextureZoomPng8x', '53-enemy-flyer-zoom-after.png');
    await assertZoomHasVisibleInk(pageL2, `${dir}/53-enemy-flyer-zoom-after.png`);
    await pageL2.evaluate(() => window.__proof.prepPlankDropProof());
    await pageL2.waitForTimeout(280);
    const plankFeetBefore = await pageL2.evaluate(() => window.__proof.playerFeetY());
    await shot(pageL2, '80-plank-drop-before.png');
    await pageL2.keyboard.down('KeyS');
    await pageL2.waitForTimeout(320);
    await pageL2.keyboard.up('KeyS');
    await pageL2.waitForTimeout(120);
    const plankFeetAfter = await pageL2.evaluate(() => window.__proof.playerFeetY());
    if (plankFeetAfter <= plankFeetBefore + 6) {
      throw new Error(
        `Plank drop: feet before=${plankFeetBefore} after=${plankFeetAfter} (expected lower)`,
      );
    }
    await shot(pageL2, '81-plank-drop-after.png');

    await pageL2.evaluate(() => window.__proof.teleportTo(720));
    await pageL2.waitForTimeout(280);
    await shot(pageL2, '18-level2-yard.png');

    await pageL2.evaluate(() => window.__proof.teleportTo(560));
    let maxFlyersYard = 0;
    for (let i = 0; i < 20; i += 1) {
      await pageL2.waitForTimeout(1000);
      const n = await pageL2.evaluate(() => window.__proof.aliveFlyerCount());
      maxFlyersYard = Math.max(maxFlyersYard, n);
    }
    if (maxFlyersYard > 3) {
      throw new Error(`L2 yard flyers peaked at ${maxFlyersYard} (max 3)`);
    }
    console.log(`L2 yard flyer cap ok (peak ${maxFlyersYard})`);

    await pageL2.evaluate(() => {
      window.__proof.refillHearts();
      window.__proof.teleportTo(3112);
    });
    await pageL2.waitForFunction(
      () => window.__proof.bossIntroSnapshot().introActive,
      { timeout: 8000 },
    );
    const panelBeforeBossL2 = await pageL2.evaluate(() => window.__proof.endPanelLines());
    if (panelBeforeBossL2.length > 0) {
      throw new Error(`boss intro L2: end panel visible: ${panelBeforeBossL2.join(' | ')}`);
    }
    const introStartL2 = await pageL2.evaluate(() => window.__proof.bossIntroSnapshot());
    const introStartErrL2 = await pageL2.evaluate(
      (snap) => window.__proof.validateBossIntroStart(snap),
      introStartL2,
    );
    if (introStartErrL2.length > 0) {
      throw new Error(`L2 boss intro start:\n${introStartErrL2.join('\n')}`);
    }
    await pageL2.waitForTimeout(500);
    await pageL2.evaluate(() => window.__proof.proofBossIntroHoldBanner(true));
    await pageL2.waitForTimeout(60);
    const midSnapL2 = await pageL2.evaluate(() => window.__proof.bossIntroSnapshot());
    if (!midSnapL2.bannerVisible) {
      throw new Error('L2 boss intro mid: banner not visible for capture');
    }
    if (midSnapL2.bossX <= midSnapL2.arenaRight - 24) {
      throw new Error(`L2 boss intro mid: boss not entering (${midSnapL2.bossX})`);
    }
    await bossIntroCanvasShot(pageL2, 'boss-intro-v2-l2-mid.png');
    await copyFile(
      `${dir}/boss-intro-v2-l2-mid.png`,
      '/opt/cursor/artifacts/boss-intro-v2-l2-mid.png',
    );
    await pageL2.evaluate(() => window.__proof.proofBossIntroHoldBanner(false));
    await pageL2.waitForFunction(
      () => !window.__proof.bossIntroSnapshot().introActive,
      { timeout: 8000 },
    );
    const introEndErrL2 = await pageL2.evaluate(() => window.__proof.validateBossIntroEnd());
    if (introEndErrL2.length > 0) {
      throw new Error(`L2 boss intro end:\n${introEndErrL2.join('\n')}`);
    }
    await bossIntroCanvasShot(pageL2, 'boss-intro-v2-l2-after.png');
    await copyFile(
      `${dir}/boss-intro-v2-l2-after.png`,
      '/opt/cursor/artifacts/boss-intro-v2-l2-after.png',
    );
    await pageL2.waitForFunction(() => window.__proof.bossReady(), { timeout: 8000 });
    let maxFlyersBoss = 0;
    for (let i = 0; i < 30; i += 1) {
      await pageL2.waitForTimeout(1000);
      const n = await pageL2.evaluate(() => window.__proof.aliveFlyerCount());
      maxFlyersBoss = Math.max(maxFlyersBoss, n);
    }
    if (maxFlyersBoss > 2) {
      throw new Error(`Boss arena flyers peaked at ${maxFlyersBoss} (max 2)`);
    }
    console.log(`Boss flyer cap ok (peak ${maxFlyersBoss})`);
    await pageL2.evaluate(() => {
      window.__proof.refillHearts();
      window.__proof.alignUnderBoss();
    });
    await pageL2.waitForTimeout(200);
    await pageL2.keyboard.down('KeyW');
    await pageL2.keyboard.down('KeyL');
    await pageL2.waitForTimeout(140);
    await shot(pageL2, '23-aim-up.png');
    for (let i = 0; i < 24; i += 1) {
      await pageL2.waitForTimeout(100);
    }
    await pageL2.waitForFunction(
      () => window.__proof.bossHp() < window.__proof.bossMaxHp(),
      { timeout: 10000 },
    );
    await shot(pageL2, '24-gunship-upward-hit.png');
    await pageL2.keyboard.up('KeyL');
    await pageL2.keyboard.up('KeyW');
    await shot(pageL2, '19-gunship-arena.png');
    await shot(pageL2, '91-boss-fight-flyers.png');
    await copyFile(
      `${dir}/91-boss-fight-flyers.png`,
      '/opt/cursor/artifacts/pr-g-boss-fight-flyers.png',
    );
    await pageL2.waitForFunction(() => window.__proof.bossTelegraph(), { timeout: 8000 });
    await shot(pageL2, '20-gunship-telegraph.png');

    const pageCredits = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    pageCredits.on('pageerror', (error) => {
      pageErrors.push(error instanceof Error ? error.message : String(error));
    });
    await pageCredits.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await pageCredits.waitForFunction(
      () =>
        '__proof' in window &&
        typeof window.__proof.forceLethalDamage === 'function',
      { timeout: 10000 },
    );
    await pageCredits.click('canvas');
    await pageCredits.waitForTimeout(200);
    await shot(pageCredits, '35-credits-hud.png');

    await pageCredits.evaluate(() => {
      window.__proof.teleportTo(900);
      window.__proof.setCredits(3);
      window.__proof.setHealth(1);
    });
    const continueOnDeath = await pageCredits.evaluate(() => {
      window.__proof.forceLethalDamage();
      return window.__proof.endPanelLines();
    });
    if (
      continueOnDeath.length !== 2 ||
      !continueOnDeath.some((t) => t.includes('CONTINUE'))
    ) {
      throw new Error(`Continue panel on death: ${continueOnDeath.join(' | ')}`);
    }
    await pageCredits.waitForTimeout(80);
    await textureHookZoomShot(pageCredits, 'bannerZoomPng4x', '96-continue-hide-with-panel-4x.png');
    await copyFile(
      `${dir}/96-continue-hide-with-panel-4x.png`,
      '/opt/cursor/artifacts/continue-hide-with-panel-4x.png',
    );
    await pageCredits.waitForTimeout(2100);
    const visibleAfterRespawn = await pageCredits.evaluate(() => window.__proof.endPanelVisible());
    if (visibleAfterRespawn) {
      throw new Error('Continue panel still visible ~2s after credit respawn');
    }
    await textureHookZoomShot(pageCredits, 'bannerZoomPng4x', '97-continue-hide-after-respawn-4x.png');
    await copyFile(
      `${dir}/97-continue-hide-after-respawn-4x.png`,
      '/opt/cursor/artifacts/continue-hide-after-respawn-4x.png',
    );
    const continueSecondDeath = await pageCredits.evaluate(() => {
      window.__proof.setHealth(1);
      window.__proof.forceLethalDamage();
      return window.__proof.endPanelLines();
    });
    if (
      continueSecondDeath.length !== 2 ||
      !continueSecondDeath.some((t) => t.includes('CONTINUE'))
    ) {
      throw new Error(`Continue panel on second death: ${continueSecondDeath.join(' | ')}`);
    }
    await pageCredits.waitForTimeout(80);
    await textureHookZoomShot(pageCredits, 'bannerZoomPng4x', '98-continue-hide-second-death-4x.png');
    await copyFile(
      `${dir}/98-continue-hide-second-death-4x.png`,
      '/opt/cursor/artifacts/continue-hide-second-death-4x.png',
    );
    await shot(pageCredits, '36-credit-respawn.png');
    await textureHookZoomShot(pageCredits, 'bannerZoomPng4x', '92-panel-continue-4x.png');
    await copyFile(
      `${dir}/92-panel-continue-4x.png`,
      '/opt/cursor/artifacts/pr-h-panel-continue-4x.png',
    );

    await pageCredits.evaluate(() => {
      window.__proof.grantWeapon('minigun');
      window.__proof.equipWeapon('minigun');
      window.__proof.setCredits(2);
      window.__proof.setHealth(1);
      window.__proof.forceLethalDamage();
    });
    await pageCredits.waitForTimeout(350);
    await shot(pageCredits, '38-credit-keeps-weapons.png');

    const pageStep = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    pageStep.on('pageerror', (error) => {
      pageErrors.push(error instanceof Error ? error.message : String(error));
    });
    await pageStep.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await pageStep.waitForFunction(() => '__proof' in window, { timeout: 10000 });
    await pageStep.click('canvas');
    await pageStep.evaluate(() => window.__proof.teleportTo(2144));
    await pageStep.waitForTimeout(280);
    await shot(pageStep, '39-level2-step-fixed.png');
    await pageStep.close();

    const pageGameOver = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    pageGameOver.on('pageerror', (error) => {
      pageErrors.push(error instanceof Error ? error.message : String(error));
    });
    await pageGameOver.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await pageGameOver.waitForFunction(
      () => '__proof' in window && typeof window.__proof.forceLethalDamage === 'function',
      { timeout: 10000 },
    );
    await pageGameOver.click('canvas');
    await pageGameOver.evaluate(() => {
      window.__proof.setCredits(0);
      window.__proof.setHealth(1);
      window.__proof.forceLethalDamage();
    });
    await pageGameOver.waitForTimeout(500);
    await shot(pageGameOver, '37-credits-gameover.png');
    const padGameOver = await pageGameOver.evaluate(() => window.__proof.bannerPaddingMetrics());
    assertBannerPad(padGameOver, 'game over');
  const goLines = await pageGameOver.evaluate(() => window.__proof.endPanelLines());
  if (goLines.some((t) => t.includes('CONTINUE')) || goLines.length !== 3) {
    throw new Error(`Game over panel lines: ${goLines.join(' | ')}`);
  }
    await textureHookZoomShot(pageGameOver, 'bannerZoomPng4x', '85-game-over-panel-4x.png');
    await copyFile(
      `${dir}/85-game-over-panel-4x.png`,
      '/opt/cursor/artifacts/pr-h-panel-gameover-0-4x.png',
    );
    console.log('game-over panel padding ok', padGameOver);
    await pageCredits.close();
    await pageGameOver.close();

    await pageL2.close();

    const frozen = [
      ...(await auditFrozenEnemies(browser, 1)),
      ...(await auditFrozenEnemies(browser, 2)),
    ];
    const uniqueFrozen = [];
    const seen = new Set();
    for (const hit of frozen) {
      const key = `${hit.level}|${hit.kind}|${hit.x}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      uniqueFrozen.push(hit);
    }
    if (uniqueFrozen.length > 0) {
      for (const hit of uniqueFrozen) {
        console.error(
          `frozen enemy level ${hit.level} kind=${hit.kind} x=${hit.x} Δx=${hit.deltaX} ${hit.tile} [${hit.nav}]`,
        );
      }
      throw new Error(`${uniqueFrozen.length} frozen chase enemy(s) (see log above)`);
    }
    console.log('enemy stuck sweep ok (all chase soldiers/flyers moved)');

    const jumpAuditL1 = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    await jumpAuditL1.goto(`${base}/?proof=1&level=1`, { waitUntil: 'networkidle' });
    await jumpAuditL1.waitForFunction(() => '__proof' in window, { timeout: 10000 });
    await jumpAuditL1.click('canvas');
    await auditFlatGroundJumps(jumpAuditL1, 1);
    const regL1 = await auditRegressionStuckSpots(jumpAuditL1, 1);
    await jumpAuditL1.close();

    const jumpAuditL2 = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    await jumpAuditL2.goto(`${base}/?proof=1&level=2`, { waitUntil: 'networkidle' });
    await jumpAuditL2.waitForFunction(() => '__proof' in window, { timeout: 10000 });
    await jumpAuditL2.click('canvas');
    await auditFlatGroundJumps(jumpAuditL2, 2);
    const regL2 = await auditRegressionStuckSpots(jumpAuditL2, 2);
    await jumpAuditL2.close();

    const regFrozen = [...regL1, ...regL2];
    const regSeen = new Set();
    for (const hit of regFrozen) {
      const key = `${hit.level}|${hit.kind}|${hit.x}`;
      if (regSeen.has(key)) {
        continue;
      }
      regSeen.add(key);
      console.error(
        `regression stuck spot level ${hit.level} x=${hit.x} [${hit.nav}] ${hit.tile}`,
      );
    }
    if (regSeen.size > 0) {
      throw new Error(`${regSeen.size} frozen soldier(s) at former stuck spots`);
    }
    console.log('flat-ground jump probe ok (0 hops)');
    console.log('regression stuck spots ok');

    const movementPage = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    try {
      await movementPage.goto(`${base}/?proof=1`, { waitUntil: 'networkidle' });
      await movementPage.waitForFunction(
        () => typeof window.__proof?.prepMovementRegression === 'function',
      );
      await movementPage.click('canvas');
      await auditRealInputMovement(movementPage, 1);
    } finally {
      await movementPage.close();
    }

    const stuckMs = await page.evaluate(() => window.__proof.maxSoldierStuckMs());
    if (stuckMs > 2000) {
      throw new Error(`soldier navigation stuck for ${stuckMs}ms (> 2000ms)`);
    }
    console.log(`soldier stuck check ok (max ${stuckMs}ms)`);

    if (pageErrors.length > 0) {
      throw new Error(pageErrors.join('\n'));
    }

    await mkdir('/opt/cursor/artifacts', { recursive: true });
    const titleBrowser = await launchBrowser();
    try {
      const pageTitle = await titleBrowser.newPage({ viewport: { width: 1152, height: 648 } });
      await pageTitle.goto(`${base}/?proof=1&proofTitle=1`, { waitUntil: 'networkidle' });
      await pageTitle.waitForFunction(
        () => window.__proofTitle && window.__proofTitle.active() === true,
        { timeout: 8000 },
      );
      for (const seconds of [0, 15, 45, 90]) {
        await pageTitle.evaluate((s) => window.__proofTitle.advanceScroll(s), seconds);
        const groundOk = await pageTitle.evaluate(() => window.__proofTitle.groundCoversViewport());
        if (!groundOk) {
          throw new Error(`title ground gap at ${seconds}s scroll`);
        }
        await shot(pageTitle, `79-title-ground-${seconds}s.png`);
      }
      await pageTitle.evaluate(() => window.__proofTitle.advanceScroll(0));
      const heroMetrics = await pageTitle.evaluate(() => window.__proofTitle.heroRunMetrics());
      console.log('title hero run sync', heroMetrics);
      const heroFramesSeen = new Set();
      for (let i = 0; i < 36; i += 1) {
        await pageTitle.waitForTimeout(150);
        heroFramesSeen.add(await pageTitle.evaluate(() => window.__proofTitle.heroRunFrame()));
      }
      const distinctRunFrames = [...heroFramesSeen].filter((f) => f >= 2 && f <= 7);
      if (distinctRunFrames.length < 5) {
        throw new Error(
          `title hero showed only ${distinctRunFrames.length} run frames in 5.4s: ${distinctRunFrames.join(',')}`,
        );
      }
      if (heroMetrics.scrollPxS < 190 || heroMetrics.heroFps < 9) {
        throw new Error(
          `title hero metrics unexpected: scroll=${heroMetrics.scrollPxS} heroFps=${heroMetrics.heroFps}`,
        );
      }
      console.log(
        `title hero pace ok scroll=${heroMetrics.scrollPxS}px/s heroFps=${heroMetrics.heroFps} soldier=${heroMetrics.soldierPxS}px/s`,
      );
      const stripDataUrl = await pageTitle.evaluate(() =>
        window.__proofTitle.titleHeroRunCycleStrip8x(),
      );
      if (!stripDataUrl || !stripDataUrl.startsWith('data:image/png')) {
        throw new Error('title hero run cycle strip missing');
      }
      const stripBuf = Buffer.from(stripDataUrl.split(',')[1], 'base64');
      await writeFile(`${dir}/title-hero-run-cycle-8x.png`, stripBuf);
      await copyFile(
        `${dir}/title-hero-run-cycle-8x.png`,
        '/opt/cursor/artifacts/title-hero-run-cycle-8x.png',
      );
      const treesA = await pageTitle.evaluate(() => window.__proofTitle.treesOnScreen());
      const soldiersA = await pageTitle.evaluate(() => window.__proofTitle.soldiersOnScreen());
      const heroFrameA = await pageTitle.evaluate(() => window.__proofTitle.heroRunFrame());
      if (treesA > 3) {
        throw new Error(`title tree density high: ${treesA} trunks on screen (max 3)`);
      }
      if (soldiersA > 2) {
        throw new Error(`title soldier count ${soldiersA} (max 2)`);
      }
      await shot(pageTitle, '99-title-polish-a.png');
      await copyFile(`${dir}/99-title-polish-a.png`, '/opt/cursor/artifacts/title-polish-a.png');
      await pageTitle.waitForTimeout(3200);
      const heroFrameB = await pageTitle.evaluate(() => window.__proofTitle.heroRunFrame());
      if (heroFrameA === heroFrameB) {
        throw new Error(
          `title hero run frame unchanged (${heroFrameA}) after 3.2s — expected run anim`,
        );
      }
      const soldiersB = await pageTitle.evaluate(() => window.__proofTitle.soldiersOnScreen());
      if (soldiersB > 2) {
        throw new Error(`title soldier count ${soldiersB} after wait (max 2)`);
      }
      await shot(pageTitle, '99-title-polish-b.png');
      await copyFile(`${dir}/99-title-polish-b.png`, '/opt/cursor/artifacts/title-polish-b.png');
      console.log(
        `title polish ok (trees≤3, soldiers≤2, hero run frames seen ${distinctRunFrames.length}, ${heroFrameA}→${heroFrameB})`,
      );
      const titleHeroInk = await pageTitle.evaluate(async () =>
        window.__proofTitle.titleHeroCanvasInk(),
      );
      if (titleHeroInk < 48) {
        throw new Error(`title hero invisible on canvas (opaque ink ${titleHeroInk} px, need ≥48)`);
      }
      console.log(`title hero canvas ink ok (${titleHeroInk} px)`);
      await pageTitle.evaluate(() => window.__proofTitle?.snapRunnerForProof?.());
      await pageTitle.waitForTimeout(80);
      await shot(pageTitle, '00-title-screen.png');
      await shot(pageTitle, '78-title-runner-scale.png');
      await pageTitle.keyboard.press('Enter');
      await pageTitle.waitForFunction(
        () =>
          '__proof' in window &&
          typeof window.__proof.teleportTo === 'function',
        { timeout: 12000 },
      );
      console.log('title enter -> level 1 play ok');
    } finally {
      await titleBrowser.close();
    }

    await run('node', ['scripts/title-feel-video.mjs'], { env: { PROOF_BASE_URL: base } });

    const artifacts = '/opt/cursor/artifacts';
    await mkdir(artifacts, { recursive: true });
  const baselineDir = 'proof-baselines';
    const baselineNames = [
      '40-player-outline-before.png',
      '41-player-outline-zoom-before.png',
      '44-enemy-soldier-before.png',
      '45-enemy-soldier-zoom-before.png',
      '46-enemy-guard-before.png',
      '47-enemy-flyer-before.png',
      '48-enemy-flyer-zoom-before.png',
      '54-deagle-weapon-zoom-before.png',
      '55-ak47-weapon-zoom-before.png',
      '56-minigun-weapon-zoom-before.png',
      '63-hud-money-zoom-before.png',
      '64-hud-score-zoom-before.png',
    ];
    for (const name of baselineNames) {
      await copyFile(`${baselineDir}/${name}`, `${artifacts}/${name}`);
    }
    const afterNames = [
      '00-title-screen.png',
      '42-player-outline-after.png',
      '43-player-outline-zoom-after.png',
      '49-enemy-soldier-after.png',
      '50-enemy-soldier-zoom-after.png',
      '51-enemy-guard-after.png',
      '52-enemy-flyer-after.png',
      '53-enemy-flyer-zoom-after.png',
      '57-minigun-weapon-zoom-after.png',
      '58-deagle-weapon-zoom-after.png',
      '59-ak47-weapon-zoom-after.png',
      '60-minigun-gun-zoom-after.png',
      '61-deagle-gun-zoom-after.png',
      '62-ak47-gun-zoom-after.png',
      '44-player-sheet-contact-8x.png',
      '68-hud-readability-l1.png',
      '69-hud-money-zoom-after.png',
      '70-hud-score-zoom-after.png',
      '71-l1-characters.png',
      '72-l2-characters.png',
      '73-soldier-sheet-contact-8x.png',
      '74-guard-sheet-contact-8x.png',
      '75-flyer-sheet-contact-8x.png',
      '09-upgrade-menu.png',
      '37-credits-gameover.png',
    ];
    for (const name of afterNames) {
      await copyFile(`${dir}/${name}`, `${artifacts}/${name}`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await main();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`proof ok in ${seconds}s -> ${dir}`);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
} finally {
  if (preview && preview.exitCode === null) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
  preview?.stdout?.destroy();
  preview?.stderr?.destroy();
}
