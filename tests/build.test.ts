import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const outs: Record<'production' | 'preview', string> = {
  production: mkdtempSync(join(tmpdir(), 'tol-prod-')),
  preview: mkdtempSync(join(tmpdir(), 'tol-prev-')),
};

function build(mode: 'production' | 'preview') {
  const r = spawnSync('npx', ['astro', 'build'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      TOL_CONTENT_DIR: 'tests/fixtures/content',
      TOL_LAYOUTS_DIR: 'tests/fixtures/layouts',
      TOL_MODE: mode,
      TOL_OUT_DIR: outs[mode],
    },
  });
  if (r.status !== 0) throw new Error(`astro build (${mode}) failed with status ${r.status}\n${r.stderr}\n${r.stdout}`);
}
const read = (m: 'production' | 'preview', p: string) => readFileSync(join(outs[m], p), 'utf8');
const html = (p: string) => read('production', p);
const exists = (p: string) => existsSync(join(outs.production, p));
const htmlPreview = (p: string) => read('preview', p);
const existsPreview = (p: string) => existsSync(join(outs.preview, p));

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);
}
function nodeAndAboutPages(m: 'production' | 'preview'): string[] {
  return ['es/arbol', 'en/tree', 'es/acerca', 'en/about'].flatMap((d) => (existsSync(join(outs[m], d)) ? htmlFiles(join(outs[m], d)) : []));
}

beforeAll(() => { build('production'); build('preview'); }, 600_000);
afterAll(() => { for (const d of Object.values(outs)) rmSync(d, { recursive: true, force: true }); });

describe('production', () => {
  test('root page offers both languages without JS', () =>
    expect(html('index.html')).toMatch(/<noscript>[\s\S]*href="\/es\/"[\s\S]*href="\/en\/"/));
  test('root page redirects by browser language', () => expect(html('index.html')).toContain('location.replace'));
  test('draft page absent', () => expect(exists('es/arbol/tiferet/index.html')).toBe(false));
  test('half-approved pair absent', () => {
    expect(exists('es/arbol/guevura/index.html')).toBe(false);
    expect(exists('en/tree/gevurah/index.html')).toBe(false);
  });
  test('html lang matches', () => {
    expect(html('en/tree/chesed/index.html')).toContain('<html lang="en"');
    expect(html('es/arbol/jesed/index.html')).toContain('<html lang="es"');
  });
  test('lens routes exist; missing lens does not', () => {
    expect(exists('es/arbol/jesed/interior/index.html')).toBe(true);
    expect(exists('en/tree/chesed/inner/index.html')).toBe(true);
    expect(exists('en/tree/aleph/western/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/occidental/index.html')).toBe(false);
  });
  test('es and en chapters with the same slug both build', () => {
    expect(html('es/camino/walk-1/index.html')).toContain('Chapter walk-1 es');
    expect(html('en/walk/walk-1/index.html')).toContain('Chapter walk-1 en');
  });
  test('chapter lists its sections in order', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(h.indexOf('Section w1-a en')).toBeGreaterThan(-1);
    expect(h.indexOf('Section w1-b en')).toBeGreaterThan(h.indexOf('Section w1-a en'));
  });
  test('chapter with a half-approved section is absent', () => {
    expect(exists('es/camino/walk-2/index.html')).toBe(false);
    expect(exists('en/walk/walk-2/index.html')).toBe(false);
  });
  test('about routes at its front-matter slug', () => {
    expect(html('es/acerca/index.html')).toContain('About es');
    expect(html('en/about/index.html')).toContain('About en');
  });
  test('home stub has the tree slot', () => {
    expect(html('es/index.html')).toContain('Árbol de la Vida');
    expect(html('en/index.html')).toContain('data-tree-slot');
  });
  test('language switch links to the same page in the other language', () => {
    expect(html('en/tree/chesed/index.html')).toContain('href="/es/arbol/jesed/"');
    expect(html('es/arbol/jesed/interior/index.html')).toContain('href="/en/tree/chesed/inner/"');
    expect(html('es/camino/walk-1/index.html')).toContain('href="/en/walk/walk-1/"');
    expect(html('es/acerca/index.html')).toContain('href="/en/about/"');
  });
  test('approved pages carry no draft banner', () => expect(html('en/tree/chesed/index.html')).not.toContain('data-draft'));
  test('hesed has jewish and inner pages, no western', () => {
    expect(exists('es/arbol/jesed/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/interior/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/occidental/index.html')).toBe(false);
  });
  test('tabs show only published lenses', () => {
    const h = html('es/arbol/jesed/index.html');
    expect(h).toContain('/es/arbol/jesed/interior/');
    expect(h).not.toContain('/es/arbol/jesed/occidental/');
    expect(h).toMatch(/<a[^>]*aria-current="page"[^>]*>/);
  });
  test('provenance lists sources', () => {
    expect(html('en/tree/chesed/index.html')).toMatch(/Where this comes from:[^<]*Pardes Rimonim/);
    expect(html('es/arbol/jesed/index.html')).toMatch(/De dónde viene esto:[^<]*Pardes Rimonim/);
    expect(html('en/tree/chesed/index.html')).toContain('Medieval');
  });
  test('provenance badge text comes from the label', () => {
    expect(html('en/tree/chesed/index.html')).toContain('Tradition');
    expect(html('es/arbol/jesed/index.html')).toContain('Tradición');
  });
  test('sefirah facts row renders present fields only', () => {
    const h = html('en/tree/chesed/index.html');
    expect(h).toContain('Loving-kindness');
    expect(h).toMatch(/<[^>]+lang="he"[^>]+dir="rtl"[^>]*>אל</);
    expect(h).not.toContain('The sensing heart');
    expect(html('en/tree/chesed/inner/index.html')).toContain('The sensing heart');
  });
  test('sefirah page names: Hebrew, language name', () => {
    expect(html('en/tree/chesed/index.html')).toContain('Chesed');
    expect(html('es/arbol/jesed/index.html')).toContain('Jésed');
  });
  test('zohar slot exists', () => expect(html('en/tree/chesed/index.html')).toContain('data-zohar-slot'));
  test('letter pages carry no zohar block', () => expect(html('en/tree/aleph/index.html')).not.toContain('zohar.digital'));
  test('zohar block on chesed links to zohar.digital and carries no per-block model label', () => {
    expect(html('en/tree/chesed/index.html')).toMatch(/href="https:\/\/zohar\.digital\/passage\/\d\.\d{3}[ab]\.\d{3}"/);
    expect(html('en/tree/chesed/index.html')).not.toContain('not reviewed');
    expect(html('en/tree/chesed/index.html')).toMatch(/href="https:\/\/zohar\.digital\/symbol\/[a-z_]+"/);
    expect(html('en/tree/chesed/index.html')).toContain('What this passage means');
  });
  test('spanish zohar block uses the /es/ links, Spanish labels and Hebrew rtl symbol names', () => {
    const h = html('es/arbol/jesed/index.html');
    expect(h).toMatch(/href="https:\/\/zohar\.digital\/es\/symbol\/[a-z_]+"/);
    expect(h).toMatch(/href="https:\/\/zohar\.digital\/es\/passage\/\d\.\d{3}[ab]\.\d{3}"/);
    expect(h).not.toContain('no revisada por especialistas');
    expect(h).toContain('Qué significa este pasaje');
    expect(h).toMatch(/<[^>]*lang="he"[^>]*dir="rtl"[^>]*>[\u0590-\u05FF ]+</);
  });
  test('aleph western shows the tarot name, jewish does not', () => {
    expect(html('en/tree/aleph/western/index.html')).toContain('The Fool');
    expect(html('en/tree/aleph/index.html')).not.toContain('The Fool');
  });
  test('letter page: glyph, class, connections from layouts', () => {
    const h = html('en/tree/aleph/index.html');
    expect(h).toContain('א');
    expect(h).toContain('Mother letter');
    expect(h).toMatch(/In the Jewish tree it joins Keter and Chokhmah/);
    expect(h).toMatch(/In the Western tree it joins Keter and Chokhmah/);
    expect(h).toContain('Air');
    expect(html('es/arbol/alef/occidental/index.html')).toMatch(/En el árbol occidental une Kéter y Jojmá/);
  });
  test('letters have no inner tab', () => {
    const h = html('en/tree/aleph/index.html');
    expect(h).toContain('/en/tree/aleph/western/');
    expect(h).not.toContain('/inner/');
  });
  test('hebrew name is rtl', () =>
    expect(html('en/tree/chesed/index.html')).toMatch(/<[^>]+lang="he"[^>]+dir="rtl"[^>]*>חסד/));
});

describe('preview', () => {
  test('draft page present with banner', () => expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('data-draft'));
  test('half-approved pair present', () => {
    expect(existsPreview('es/arbol/guevura/index.html')).toBe(true);
    expect(existsPreview('en/tree/gevurah/index.html')).toBe(true);
  });
  test('chapter with a draft section is present and lists it', () => {
    expect(htmlPreview('en/walk/walk-2/index.html')).toContain('Section w2-a en');
  });
  test('language switch pairs draft pages', () =>
    expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('href="/en/tree/tiferet/"'));
});

describe.each(['production', 'preview'] as const)('no script in %s', (m) => {
  test('every sefirah, letter and about page is script-free', () => {
    const files = nodeAndAboutPages(m);
    expect(files.length).toBeGreaterThanOrEqual(m === 'production' ? 8 : 12);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/<script/i);
  });
});

function filesWith(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? filesWith(join(dir, d.name), ext) : d.name.endsWith(ext) ? [join(dir, d.name)] : []);
}

describe.each(['production', 'preview'] as const)('no third-party requests in %s', (m) => {
  test('no page loads anything from another host', () => {
    const files = filesWith(outs[m], '.html');
    expect(files.length).toBeGreaterThan(0);
    const external = /<(?:script|img|link|iframe|source|video|audio|object|embed)\b[^>]*\b(?:src|href|srcset|data)=["']?(?:https?:)?\/\//i;
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(external);
  });
  test('no stylesheet loads anything from another host', () => {
    const files = filesWith(outs[m], '.css');
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const css = readFileSync(f, 'utf8');
      expect(css, f).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
      expect(css, f).not.toMatch(/@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i);
    }
  });
  test('every font the stylesheets name is in the build', () => {
    const urls = filesWith(outs[m], '.css').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/url\(\s*["']?(\/fonts\/[^"')]+)/g)].map((x) => x[1]));
    expect(urls.length).toBeGreaterThanOrEqual(7);
    for (const u of urls) expect(existsSync(join(outs[m], u)), u).toBe(true);
  });
});
