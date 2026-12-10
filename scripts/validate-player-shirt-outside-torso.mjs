import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = 4195;
const playBase = `http://127.0.0.1:${port}`;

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

async function main() {
  const build = spawn('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
  await new Promise((resolve, reject) => {
    build.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build ${code}`))));
  });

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
  const page = await browser.newPage();
  await page.goto(`${playBase}/?proof=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => '__proof' in window);
  const report = await page.evaluate(() => window.__proof.playerShirtOutsideTorsoReport());
  for (const row of report) {
    console.log(`${row.id}\tcount=${row.count}${row.leaks.length ? `\tleaks=${row.leaks.join(' ')}` : ''}`);
  }
  const bad = report.filter((r) => r.count > 0);
  await browser.close();
  if (preview) {
    try {
      process.kill(-preview.pid, 'SIGTERM');
    } catch {
      preview.kill('SIGTERM');
    }
  }
  if (bad.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});