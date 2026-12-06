// The Open Graph images: public/og/es.png and public/og/en.png (one per language), and public/og/both.png for the
// root page, which speaks both. Each is 1200×630, drawn by headless Chrome from an HTML card that uses the site's own
// fonts (EB Garamond and Frank Ruhl Libre from public/fonts, inlined), its light colours and lens colours (src/styles/tokens.css), its mark (public/favicon.svg)
// and its words (src/i18n). The PNGs are committed, so a build never needs Chrome: run `npm run og:images` again after
// changing any of those. CHROME names the browser binary if it is not at the usual macOS path.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { imageSize } from './image-lib.mjs';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_CARDS = ['es', 'en', 'both'];

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const read = (p) => readFileSync(p, 'utf8');
const i18n = { es: JSON.parse(read('src/i18n/es.json')), en: JSON.parse(read('src/i18n/en.json')) };
const tokens = read('src/styles/tokens.css');
// The light value of a light-dark() token: the card is drawn on the light ground.
const light = (name) => {
  const m = tokens.match(new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{6}),`, 'i'));
  if (!m) throw new Error(`tokens.css has no light-dark() value for --${name}`);
  return m[1];
};
const font = (file) => `url(data:font/woff2;base64,${readFileSync(join('public/fonts', file)).toString('base64')}) format('woff2-variations')`;
// The mark as the favicon draws it, without its style block and metadata: the card sets its colour.
const favicon = read('public/favicon.svg');
const mark = favicon.slice(favicon.indexOf('<g class="i">'), favicon.indexOf('<metadata>')).replace('class="i"', '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function card(which) {
  const ink = light('ink'), ink2 = light('ink-2');
  const lenses = (lang) => ['jewish', 'inner', 'western']
    .map((l) => `<span style="--c:${light(`lens-${l}`)}">${esc(i18n[lang][`lens.${l}`])}</span>`).join('');
  const text = which === 'both'
    ? `<h1 lang="es">${esc(i18n.es['site.title'])}</h1><h1 lang="en" class="second">${esc(i18n.en['site.title'])}</h1>`
    : `<h1 lang="${which}">${esc(i18n[which]['site.title'])}</h1>`;
  const below = which === 'both' ? '' : `<p class="lenses" lang="${which}">${lenses(which)}</p>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'EB Garamond'; font-weight: 400 800; src: ${font('eb-garamond-latin-wght-normal.woff2')}; unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: 'EB Garamond'; font-weight: 400 800; src: ${font('eb-garamond-latin-ext-wght-normal.woff2')}; unicode-range: U+0100-02BA; }
@font-face { font-family: 'Frank Ruhl Libre'; font-weight: 300 900; src: ${font('frank-ruhl-libre-hebrew-wght-normal.woff2')}; }
html, body { margin: 0; width: ${OG_WIDTH}px; height: ${OG_HEIGHT}px; overflow: hidden; background: ${light('bg')}; color: ${ink}; }
.card { box-sizing: border-box; height: 100%; display: flex; align-items: center; gap: 72px; padding: 0 88px; border-bottom: 10px solid ${light('rule')}; }
.mark { flex: none; width: 400px; height: 400px; color: ${ink}; }
h1 { margin: 0; font: 500 88px/1.05 'EB Garamond', serif; letter-spacing: -0.005em; }
h1.second { color: ${ink2}; font-weight: 400; font-size: 76px; margin-top: 12px; }
.he { margin: 28px 0 0; text-align: left; font: 500 64px/1 'Frank Ruhl Libre', serif; color: ${ink2}; }
/* The lens names as the site's labels: EB Garamond capitals at 0.78 of a 32px label, spaced (tokens.css --caps). */
.lenses { margin: 48px 0 0; display: flex; gap: 32px; font: 500 25px/1 'EB Garamond', serif; letter-spacing: 0.1em; text-transform: uppercase; color: ${ink2}; }
.lenses span { display: flex; align-items: center; gap: 12px; }
.lenses span::before { content: ''; width: 16px; height: 16px; border-radius: 50%; background: var(--c); }
</style></head><body><div class="card">
<svg class="mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">${mark}</svg>
<div>${text}<p class="he" lang="he" dir="rtl">עץ החיים</p>${below}</div>
</div></body></html>`;
}

function shoot(which, out, dir) {
  const page = join(dir, `${which}.html`);
  writeFileSync(page, card(which));
  const r = spawnSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run',
    `--window-size=${OG_WIDTH},${OG_HEIGHT}`, '--virtual-time-budget=3000', `--user-data-dir=${join(dir, 'profile')}`,
    `--screenshot=${out}`, pathToFileURL(page).href,
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Chrome failed on ${which} (status ${r.status}): ${r.stderr}`);
  const size = imageSize(readFileSync(out));
  if (size.width !== OG_WIDTH || size.height !== OG_HEIGHT) throw new Error(`${out} is ${size.width}×${size.height}, not ${OG_WIDTH}×${OG_HEIGHT}`);
  console.log(`wrote ${out}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = mkdtempSync(join(tmpdir(), 'og-'));
  try {
    mkdirSync('public/og', { recursive: true });
    for (const which of OG_CARDS) shoot(which, `public/og/${which}.png`, dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
