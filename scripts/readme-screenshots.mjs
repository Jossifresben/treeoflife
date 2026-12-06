// The README's screenshots (docs/screenshots/), taken from the live site by headless Chrome over its debugging protocol,
// in the light theme at 1440×900. The home page sends a first visit to the walk, so each shot first records a walk in
// progress (localStorage tol:walk), as a returning reader has. Run `npm run readme:screenshots` after a visible change;
// SITE names another address (a local `npm run dev`, say), CHROME the browser binary if it is not at the macOS path.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SITE = (process.env.SITE ?? 'https://etzhachaim.netlify.app').replace(/\/$/, '');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9337;
const SHOTS = [
  { file: 'home-en.png', path: '/en/' },
  { file: 'walk-es.png', path: '/es/relato/veintidos-senderos/', section: 'twenty-two-paths-figure' },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function devtools() {
  for (let i = 0; i < 50; i++) {
    try { return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); }
  }
  throw new Error('Chrome did not open its debugging port');
}

function client(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, fail } = waiting.get(msg.id);
      waiting.delete(msg.id);
      msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    waiting.set(++id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return new Promise((ok) => { ws.onopen = () => ok({ send, close: () => ws.close() }); });
}

const dir = mkdtempSync(join(tmpdir(), 'readme-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
try {
  const { webSocketDebuggerUrl } = await devtools();
  const cdp = await client(webSocketDebuggerUrl);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => cdp.send(method, params, sessionId);
  const evaluate = async (expression) => (await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  const go = async (url) => {
    await page('Page.navigate', { url });
    for (let i = 0; i < 100 && (await evaluate('document.readyState')) !== 'complete'; i++) await sleep(100);
    await evaluate('document.fonts.ready.then(() => true)');
  };
  await page('Page.enable');
  await page('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await go(`${SITE}/en/sources/`);
  await evaluate(`localStorage.setItem('tol:walk', JSON.stringify({ chapter: 1, total: 4 })); localStorage.setItem('tol:theme', 'light'); true`);
  mkdirSync('docs/screenshots', { recursive: true });
  for (const shot of SHOTS) {
    await go(`${SITE}${shot.path}`);
    // A section's heading a little below the walk's bar, so no half-hidden line shows above it.
    if (shot.section) await evaluate(`scrollBy(0, document.querySelector('[data-section="${shot.section}"]').getBoundingClientRect().top - 64); true`);
    await sleep(1500);
    const { data } = await page('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join('docs/screenshots', shot.file), Buffer.from(data, 'base64'));
    console.log(`wrote docs/screenshots/${shot.file}`);
  }
  cdp.close();
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(dir, { recursive: true, force: true });
}
