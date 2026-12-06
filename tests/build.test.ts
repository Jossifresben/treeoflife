import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { parse as parseYaml } from 'yaml';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import gra from '../src/data/layouts/gra.json';
import letters from '../src/data/letters.json';
import names from '../src/data/names.json';
import places from '../src/data/places.json';
import sefirot from '../src/data/sefirot.json';
import { excerptPath, missingExcerpts } from '../src/lib/excerpts';
import { t } from '../src/lib/i18n';
import { brokenLinks } from '../src/lib/links';
import { loadWorks, workById } from '../src/lib/works';
import { labelAnchor, project, STRETCH, VIEW, VIEWBOX } from '../src/lib/map';
import { nodeUrl } from '../src/lib/routes';
import { versesDiffer } from '../scripts/excerpt-lib.mjs';
import { READING_LINE } from '../src/components/walk';
import { cameFromSite, homeShouldRedirect } from '../src/lib/walk-progress';
import { memStorage, readOnlyStorage, throwingStorage } from './helpers/storage';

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
// An attribute value with its HTML entities decoded.
const decode = (v: string) => {
  const ents: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'", '#x27': "'" };
  return v.replace(/&(quot|amp|lt|gt|#39|#x27);/g, (_, e) => ents[e]);
};
// The JSON in the first data-<name> attribute of a page, decoded.
function dataAttr(h: string, name: string) {
  const m = h.match(new RegExp(`data-${name}="([^"]*)"`));
  if (!m) throw new Error(`no data-${name} attribute`);
  return JSON.parse(decode(m[1]));
}

// A chapter's section ids, in page order.
const order = (h: string) => [...h.matchAll(/data-section="([^"]+)"/g)].map((m) => m[1]);
// The visual a chapter section carries, parsed.
function visualOf(h: string, section: string) {
  const m = h.match(new RegExp(`data-section="${section}"[^>]*data-visual="([^"]*)"`));
  if (!m) throw new Error(`no data-visual on section ${section}`);
  return JSON.parse(decode(m[1]));
}
// The scenes in a chapter's pane, in page order.
const scenes = (h: string) => [...h.matchAll(/<div[^>]*\bdata-scene="([a-z]+)"/g)].map((m) => m[1]);
// The unfold scene's steps, each with the attributes of the SVG elements it draws, by class (unfold-vessel, unfold-path, …).
function unfoldLayers(h: string) {
  const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  return h.split(/<div class="unfold-step[^"]*" data-step="/).slice(1).map((s) => {
    const svg = s.slice(0, s.indexOf('</svg>'));
    const els = (cls: string) => [...svg.matchAll(/<(?:circle|line|path|rect)\b[^>]*>/g)].map((m) => attrs(m[0]))
      .filter((a) => (a.class ?? '').split(' ').includes(cls));
    return { n: Number(/^\d+/.exec(s)![0]), els };
  });
}
// The sentinel that marks the end of the walk (the inlined stylesheet also names the attribute).
const END = /<div[^>]*\bdata-walk-end\b/;
// The walk's progress dots on a chapter page.
function dots(h: string) {
  const ol = h.match(/<ol[^>]*class="walk-dots"[^>]*>([\s\S]*?)<\/ol>/);
  if (!ol) throw new Error('no progress dots');
  return [...ol[1].matchAll(/<a\b([^>]*)>/g)].map(([, a]) => ({
    href: a.match(/href="([^"]*)"/)?.[1], label: a.match(/aria-label="([^"]*)"/)?.[1], current: /aria-current="page"/.test(a),
  }));
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);
}
function nodeAndAboutPages(m: 'production' | 'preview'): string[] {
  return ['es/arbol', 'en/tree', 'es/acerca', 'en/about', 'es/fuentes', 'en/sources'].flatMap((d) => (existsSync(join(outs[m], d)) ? htmlFiles(join(outs[m], d)) : []));
}

beforeAll(() => { build('production'); build('preview'); }, 600_000);
afterAll(() => { for (const d of Object.values(outs)) rmSync(d, { recursive: true, force: true }); });

describe('production', () => {
  test('root page offers both languages without JS', () =>
    expect(html('index.html')).toMatch(/<noscript>[\s\S]*href="\/es\/"[\s\S]*href="\/en\/"/));
  test('root page has a viewport meta', () => expect(html('index.html')).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1"/));
  test('404.html is bilingual, links to both homes, and ships only the theme script', () => {
    const h = html('404.html');
    expect(h).toMatch(/<section lang="es">[\s\S]*Página no encontrada[\s\S]*<a href="\/es\/"[^>]*>Árbol de la Vida<\/a>/);
    expect(h).toMatch(/<section lang="en">[\s\S]*Page not found[\s\S]*<a href="\/en\/"[^>]*>Tree of Life<\/a>/);
    expect(h).toMatch(/<meta name="viewport"/);
    expect(themeScripts(h)).toHaveLength(1);
    expect(h.match(/<script/gi)).toHaveLength(1);
  });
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
    expect(exists('es/arbol/jesed/jasidismo/index.html')).toBe(true);
    expect(exists('en/tree/chesed/hasidism/index.html')).toBe(true);
    expect(exists('en/tree/aleph/hermetic/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/hermetica/index.html')).toBe(false);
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
  test('chapter lists published sections in order', () => expect(order(html('es/camino/walk-1/index.html'))).toEqual(['w1-a', 'w1-b', 'w1-c']));
  test('each section carries its visual as JSON, or null', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(visualOf(h, 'w1-a')).toEqual({ kind: 'tree', show: ['keter', 'hokhmah', 'binah', 'aleph'], highlight: ['hokhmah'], layout: 'kircher' });
    expect(visualOf(h, 'w1-b')).toEqual({ kind: 'scene', scene: 'map' });
    expect(h).toMatch(/<div data-visual="null">/);
  });
  test('the chapter and each section carry the provenance line: label, period, sources', () => {
    for (const [file, lang, where] of [['en/walk/walk-1', 'en', 'Where this comes from:'], ['es/camino/walk-1', 'es', 'De dónde viene esto:']] as const) {
      const h = html(`${file}/index.html`);
      expect(h.match(/<aside class="provenance">/g), file).toHaveLength(4); // the chapter and its three sections
      expect(h.match(new RegExp(`${where} Zohar`, 'g')), file).toHaveLength(4);
      expect(h, file).toContain(`>${t(lang, 'label.tradition')}</span> <span class="period">Medieval`);
      const chapter = h.slice(0, h.indexOf('data-section="w1-a"'));
      expect(chapter, file).toMatch(/Body of chapter walk-1[\s\S]*<aside class="provenance">/);
    }
  });
  test('an authorial section is a set-apart card with the signature and its label; others are not', () => {
    for (const [file, lang] of [['en/walk/walk-1', 'en'], ['es/camino/walk-1', 'es']] as const) {
      const h = html(`${file}/index.html`);
      const sections = Object.fromEntries([...h.matchAll(/<section\b([^>]*data-section="([^"]+)"[^>]*)>([\s\S]*?)<\/section>/g)].map((m) => [m[2], { attrs: m[1], body: m[3] }]));
      expect(sections['w1-c'].attrs, file).toMatch(/class="is-authorial"/);
      expect(sections['w1-c'].body, file).toContain('<p class="signature">— Jossi Fresco</p>');
      expect(decode(sections['w1-c'].body), file).toContain(`data-label="authorial">${t(lang, 'label.authorial')}</span>`);
      for (const id of ['w1-a', 'w1-b']) {
        expect(sections[id].attrs, id).not.toMatch(/is-authorial/);
        expect(sections[id].body, id).not.toContain('signature');
      }
    }
  });
  test('scenes render without JS', () => expect(html('es/camino/walk-1/index.html')).toMatch(/data-scene="map"[\s\S]*<svg/));
  test('the pane holds the tree, then only the scenes the chapter uses, none hidden', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(scenes(h)).toEqual(['map']);
    expect(h).toMatch(/<div[^>]*class="walk-pane"[^>]*>\s*<div[^>]*data-tree-mount="manual"[\s\S]*<div[^>]*data-scene="map"/);
    expect(h).not.toMatch(/<[^>]*data-scene="[a-z]+"[^>]*\bhidden\b/);
  });
  test('the map: the land narrowed to 40°N, each place at its projected point, names and eras in the page language, the credit', () => {
    const en = html('en/walk/walk-1/index.html');
    const es = html('es/camino/walk-1/index.html');
    expect(en).toContain(`<svg class="map-svg" viewBox="${VIEWBOX}"`);
    expect(en).toMatch(new RegExp(`<g class="map-land" transform="scale\\(${STRETCH} 1\\)">\\s*<path d="M`));
    for (const p of places) {
      const point = project(p.lon, p.lat);
      const [x, y] = point.map((v, i) => +(v / [VIEW.width, VIEW.height][i] * 100).toFixed(2));
      const { side, level } = labelAnchor(point);
      const li = en.match(new RegExp(`<li[^>]*data-qid="${p.qid}"[^>]*>[\\s\\S]*?</li>`))?.[0] ?? '';
      expect(li, p.qid).toContain(`left:${x}%`);
      expect(li, p.qid).toContain(`top:${y}%`);
      expect(li, p.qid).toContain(`data-side="${side}" data-level="${level}"`);
      expect(li, p.qid).toContain(p.name.en);
      expect(li, p.qid).toContain(t('en', `era.${p.era}`));
      expect(es, p.qid).toContain(p.name.es);
      expect(es, p.qid).toContain(t('es', `era.${p.era}`));
    }
    expect(en).toContain('Map: Natural Earth');
    expect(es).toContain('Mapa: Natural Earth');
  });
  test('live, the text leaves room after the last section, more than the reading line’s distance from the bottom', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const room = css.match(/\.walk-page\[data-live\] \.walk-text\{[^}]*padding-bottom:(\d+)vh/);
    expect(room, 'a padding-bottom in vh on the live walk text').not.toBeNull();
    const fromBottom = Number(READING_LINE.match(/^-?\d+% \S+ -(\d+)% /)![1]);
    expect(Number(room![1])).toBeGreaterThan(fromBottom);
  });
  test('running text breaks only at need; only code may break anywhere', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(css).toMatch(/main\{[^}]*overflow-wrap:break-word/);
    expect(css).not.toMatch(/main\{[^}]*overflow-wrap:anywhere/);
    expect(css).toMatch(/code\{[^}]*overflow-wrap:anywhere/);
  });
  test('the chapter pane is the bare tree, mounted by the walk', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(h).toMatch(/<div[^>]*data-tree-mount="manual"[^>]*>\s*<svg[^>]*class="tree-svg"/);
    expect(h).not.toMatch(/<div[^>]*\bdata-tree-lenses\b/);
    expect(h).not.toMatch(/<ul[^>]*\bdata-tree-list\b/);
    expect(h).toMatch(/<script[^>]*type="module"/);
  });
  test('a lone chapter is chapter 1 of 1 and ends on the tree', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(dots(h)).toEqual([{ href: '/en/walk/walk-1/', label: 'Chapter 1 of 1', current: true }]);
    expect(dots(html('es/camino/walk-1/index.html'))[0].label).toBe('Capítulo 1 de 1');
    expect(h).not.toContain('rel="prev"');
    expect(h).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/"/);
    expect(h).toMatch(END);
  });
  test('home offers the walk, and the continue line for each chapter', () => {
    expect(html('en/index.html')).toMatch(/data-continue-slot[^>]*>\s*<a href="\/en\/walk\/walk-1\/">Take the walk<\/a>/);
    expect(html('es/index.html')).toMatch(/data-continue-slot[^>]*>\s*<a href="\/es\/camino\/walk-1\/">Recorrer el camino<\/a>/);
    expect(dataAttr(html('es/index.html'), 'continue')).toEqual([{ href: '/es/camino/walk-1/', text: 'Continuar el camino (1/1)' }]);
  });
  test('about routes at its front-matter slug', () => {
    expect(html('es/acerca/index.html')).toContain('About es');
    expect(html('en/about/index.html')).toContain('About en');
  });
  test('home renders the tree, its hidden lens buttons and the continue slot', () => {
    const h = html('en/index.html');
    expect(html('es/index.html')).toContain('Árbol de la Vida');
    expect(h).toMatch(/<svg[^>]*class="tree-svg"/);
    expect(h).toMatch(/<div[^>]*data-tree-lenses[^>]*\bhidden\b/);
    expect(h).toContain('data-continue-slot');
    expect(h).toMatch(/<script[^>]*type="module"/);
  });
  test('home links only to published pages', () => {
    const h = html('es/index.html');
    expect(h).toContain('href="/es/arbol/jesed/"');
    expect(h).not.toContain('href="/es/arbol/guevura/"');
    expect(h).not.toContain('href="/es/arbol/tiferet/"');
  });
  test('unpublished paths have a title, not a link', () => {
    const h = html('en/index.html');
    expect(h).toMatch(/<title>[^<]*Bet[^<]*Keter[^<]*Binah/);
    expect(h).toMatch(/<g class="path" data-id="bet">\s*<title>/);
    expect(h).toMatch(/<a class="path" data-id="aleph" href="\/en\/tree\/aleph\/">/);
  });
  test('text alternative lists published nodes', () =>
    expect(html('en/index.html')).toMatch(/<ul[^>]*data-tree-list[\s\S]*\/en\/tree\/chesed\//));
  test('hebrew labels are rtl', () =>
    expect(html('es/index.html')).toMatch(/lang="he"[^>]*direction="rtl"|direction="rtl"[^>]*lang="he"/));
  test('sefirah labels in the page language', () => {
    expect(html('es/index.html')).toMatch(/<text[^>]*class="name"[^>]*>Jésed</);
    expect(html('en/index.html')).toMatch(/<text[^>]*class="name"[^>]*>Chesed</);
  });
  test('the island gets both layouts', () =>
    expect(Object.keys(dataAttr(html('en/index.html'), 'layouts')).sort()).toEqual(['gra', 'kircher']));
  test('link tables follow the rules for every lens', () => {
    const lenses = dataAttr(html('en/index.html'), 'lenses');
    expect(lenses.jewish.layout).toBe('gra');
    expect(lenses.western.layout).toBe('kircher');
    expect(lenses.jewish.links.hesed).toBe('/en/tree/chesed/');
    expect(lenses.inner.links.hesed).toBe('/en/tree/chesed/hasidism/');
    expect(lenses.western.links.hesed).toBe('/en/tree/chesed/');
    expect(lenses.western.links.aleph).toBe('/en/tree/aleph/hermetic/');
    expect(lenses.inner.links.aleph).toBe('/en/tree/aleph/');
    for (const l of ['jewish', 'inner', 'western']) {
      expect(lenses[l].links.gevurah).toBeNull();
      expect(lenses[l].links.tiferet).toBeNull();
      expect(lenses[l].links.bet).toBeNull();
    }
  });
  test('path texts follow each layout’s wiring, in the page language, and name the tree once', () => {
    const texts = dataAttr(html('es/index.html'), 'texts');
    expect(texts.jewish.gra.he.title).toMatch(/árbol del Gra.*Biná y Tiféret/);
    expect(texts.jewish.kircher.he.title).toMatch(/árbol de Kircher.*Jojmá y Tiféret/);
    expect(texts.jewish.kircher.he.title).toContain('Aries');
    for (const lens of ['jewish', 'inner', 'western'])
      for (const layout of ['gra', 'kircher'])
        for (const [id, { title }] of Object.entries<{ title: string }>(texts[lens][layout]))
          expect(title.match(/árbol de(l Gra| Kircher)/g), `${lens} ${layout} ${id}`).toHaveLength(1);
  });
  test('the Hermetic lens names each path’s tarot card in its title and list line; the others do not', () => {
    for (const [lang, fool] of [['en', 'The Fool'], ['es', 'El Loco']] as const) {
      const texts = dataAttr(html(`${lang}/index.html`), 'texts');
      expect(texts.western.kircher.aleph.title).toContain(fool);
      expect(texts.western.kircher.aleph.line).toContain(fool);
      expect(texts.western.kircher.tav.title).toContain(t(lang, 'tarot.world'));
      for (const lens of ['jewish', 'inner'])
        for (const layout of ['gra', 'kircher']) {
          expect(texts[lens][layout].aleph.title).not.toContain(fool);
          expect(texts[lens][layout].aleph.line).not.toContain(fool);
        }
    }
  });
  test('the server draws the Kabbalah texts, without a tarot name', () => {
    const h = html('en/index.html');
    expect(h).not.toMatch(/<(?:title|span class="line")>[^<]*The Fool/);
    expect(h).toMatch(/<title>Aleph\. In the Gra’s tree it joins Keter and Chokhmah and is attributed to Air\.<\/title>/);
  });
  test('language switch links to the same page in the other language', () => {
    expect(html('en/tree/chesed/index.html')).toContain('href="/es/arbol/jesed/"');
    expect(html('es/arbol/jesed/jasidismo/index.html')).toContain('href="/en/tree/chesed/hasidism/"');
    expect(html('es/camino/walk-1/index.html')).toContain('href="/en/walk/walk-1/"');
    expect(html('es/acerca/index.html')).toContain('href="/en/about/"');
  });
  test('approved pages carry no draft banner', () => expect(html('en/tree/chesed/index.html')).not.toContain('data-draft'));
  test('hesed has jewish and inner pages, no western', () => {
    expect(exists('es/arbol/jesed/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/jasidismo/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/hermetica/index.html')).toBe(false);
  });
  test('tabs show only published lenses', () => {
    const h = html('es/arbol/jesed/index.html');
    expect(h).toContain('/es/arbol/jesed/jasidismo/');
    expect(h).not.toContain('/es/arbol/jesed/hermetica/');
    // The lens names (Jossi, 2026-12-06): Cabalá · Jasidismo · Hermética / Kabbalah · Hasidism · Hermetic.
    expect(h).toMatch(/data-lens="inner"[^>]*>Jasidismo</);
    expect(html('en/tree/chesed/index.html')).toMatch(/data-lens="inner"[^>]*>Hasidism</);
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
    expect(html('en/tree/chesed/hasidism/index.html')).toContain('The sensing heart');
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
    expect(html('en/tree/aleph/hermetic/index.html')).toContain('The Fool');
    expect(html('en/tree/aleph/index.html')).not.toContain('The Fool');
  });
  test('letter page: glyph, class, connections from layouts', () => {
    const h = html('en/tree/aleph/index.html');
    expect(h).toContain('א');
    expect(h).toContain('Mother letter');
    expect(h).toMatch(/In the Gra’s tree it joins Keter and Chokhmah/);
    expect(h).toMatch(/In Kircher’s tree it joins Keter and Chokhmah/);
    expect(h).toContain('Air');
    expect(html('es/arbol/alef/hermetica/index.html')).toMatch(/En el árbol de Kircher une Kéter y Jojmá/);
  });
  test('letters have no inner tab', () => {
    const h = html('en/tree/aleph/index.html');
    expect(h).toContain('/en/tree/aleph/hermetic/');
    expect(h).not.toContain('/hasidism/');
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
  test('the walk counts every chapter in the build; the last one ends on the tree', () => {
    const one = htmlPreview('en/walk/walk-1/index.html');
    const two = htmlPreview('en/walk/walk-2/index.html');
    expect(dots(one).map((d) => d.current)).toEqual([true, false]);
    expect(dots(two)).toEqual([
      { href: '/en/walk/walk-1/', label: 'Chapter 1 of 2', current: false },
      { href: '/en/walk/walk-2/', label: 'Chapter 2 of 2', current: true },
    ]);
    expect(one).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/walk\/walk-2\/"/);
    expect(one).not.toMatch(END);
    expect(two).toMatch(/<a[^>]*rel="prev"[^>]*href="\/en\/walk\/walk-1\/"/);
    expect(two).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/"/);
    expect(two).toMatch(END);
  });
  test('the walk bar at the top carries the way on: previous, the dots, next and skip, before the text', () => {
    const one = htmlPreview('en/walk/walk-1/index.html');
    const two = htmlPreview('en/walk/walk-2/index.html');
    const bar = (h: string) => {
      const m = h.match(/<div class="walk-bar"[^>]*>([\s\S]*?)<div class="walk">/);
      if (!m) throw new Error('no walk bar before the text');
      return m[1];
    };
    const b2 = bar(two);
    expect(b2).toMatch(/<nav[^>]*aria-label="Chapters"/);
    expect(b2).toMatch(/<a[^>]*href="\/en\/walk\/walk-1\/"[^>]*aria-label="Previous chapter: Chapter walk-1 en"/);
    expect(b2).toMatch(/<a[^>]*href="\/en\/"[^>]*aria-label="Next: the tree"/);
    expect(b2).toMatch(/<ol[^>]*class="walk-dots"/);
    expect(b2).toContain('Chapter 2 of 2');
    expect(b2).toMatch(/data-skip[^>]*href="\/en\/"/);
    const b1 = bar(one);
    expect(b1).toMatch(/<a[^>]*href="\/en\/walk\/walk-2\/"[^>]*aria-label="Next chapter: Chapter walk-2 en"/);
    expect(b1).not.toMatch(/<a[^>]*aria-label="Previous chapter/);
    expect(bar(htmlPreview('es/camino/walk-2/index.html'))).toMatch(/aria-label="Capítulo anterior: Chapter walk-1 es"/);
    // One set of dots per page; the end of the chapter keeps previous and next with their titles.
    expect(two.match(/class="walk-dots"/g)).toHaveLength(1);
    expect(two).toMatch(/<nav class="walk-nav"[\s\S]*rel="prev"[^>]*href="\/en\/walk\/walk-1\/"/);
  });
  test('a chapter with unfold and body sections carries those scenes, in that order', () =>
    expect(scenes(htmlPreview('en/walk/walk-2/index.html'))).toEqual(['unfold', 'body']));
  test('unfold: seven steps, the last one shown without JS, each labelled with its Hebrew term', () => {
    const h = htmlPreview('en/walk/walk-2/index.html');
    const steps = [...h.matchAll(/<div class="unfold-step( is-current)?" data-step="(\d)"/g)].map((m) => [Number(m[2]), !!m[1]]);
    expect(steps).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => [n, n === 6]));
    expect(h).toMatch(/Tzimtzum, the withdrawal[\s\S]*?<span lang="he" dir="rtl">צמצום<\/span>/);
    expect(h).toMatch(/The breaking of the vessels, Shevirat ha-kelim[\s\S]*?<span lang="he" dir="rtl">שבירת הכלים<\/span>/);
    for (const he of ['אצילות', 'בריאה', 'יצירה', 'עשיה']) expect(h).toContain(`<span lang="he" dir="rtl">${he}</span>`);
    expect(htmlPreview('es/camino/walk-2/index.html')).toContain('Los cuatro mundos');
  });
  test('body maps: two figures with their regions, sefirah names from names.json', () => {
    const en = htmlPreview('en/walk/walk-2/index.html');
    const es = htmlPreview('es/camino/walk-2/index.html');
    const nm = (l: 'es' | 'en', id: string) => (names as Record<string, Record<string, { name: string }>>)[id][l].name;
    const figures = [...en.matchAll(/<figure class="body-figure"[\s\S]*?<\/figure>/g)].map((m) => m[0]);
    expect(figures).toHaveLength(2);
    expect(figures[0]).toContain('Adam Kadmon');
    expect(figures[0]).toMatch(new RegExp(`Right arm</dt>\\s*<dd>${nm('en', 'hesed')}</dd>`));
    expect(figures[0]).toMatch(new RegExp(`Left arm</dt>\\s*<dd>${nm('en', 'gevurah')}</dd>`));
    expect(figures[0]).toMatch(new RegExp(`Trunk</dt>\\s*<dd>${nm('en', 'tiferet')}</dd>`));
    expect(figures[1]).toContain('Rudolf Steiner, GA 353 (1924)');
    expect(figures[1]).toMatch(new RegExp(`Head</dt>\\s*<dd>${['keter', 'hokhmah', 'binah'].map((id) => nm('en', id)).join(', ')}</dd>`));
    expect(figures[1]).toMatch(new RegExp(`Earth</dt>\\s*<dd>${nm('en', 'malkhut')}</dd>`));
    expect(es).toMatch(new RegExp(`Pecho</dt>\\s*<dd>${['hesed', 'gevurah', 'tiferet'].map((id) => nm('es', id)).join(', ')}</dd>`));
    expect(en).toContain('seen from behind');
  });
  test('body maps: each legend region is numbered, and the same number marks its shaded parts on the figure', () => {
    for (const h of [htmlPreview('en/walk/walk-2/index.html'), htmlPreview('es/camino/walk-2/index.html')]) {
      const figures = [...h.matchAll(/<figure class="body-figure"[\s\S]*?<\/figure>/g)].map((m) => m[0]);
      const legends = figures.map((fig) => [...fig.matchAll(/<dt data-region="([a-z-]+)"><span class="body-mark"[^>]*>(\d+)<\/span>/g)]
        .map((m) => ({ region: m[1], n: Number(m[2]) })));
      expect(legends.map((l) => l.map((r) => r.region))).toEqual([['right-arm', 'left-arm', 'trunk'], ['head', 'chest', 'limbs', 'earth']]);
      figures.forEach((fig, i) => {
        expect(legends[i].map((r) => r.n)).toEqual(legends[i].map((_, k) => k + 1));
        for (const { region, n } of legends[i]) {
          expect(fig, region).toMatch(new RegExp(`<path class="body-part[^"]*\\bis-marked\\b[^"]*" data-region="${region}"`));
          expect(fig, region).toMatch(new RegExp(`<span class="body-mark" data-region="${region}"[^>]*>${n}</span>`));
        }
      });
    }
  });
  test('language switch pairs draft pages', () =>
    expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('href="/en/tree/tiferet/"'));
  test('home links to draft pages', () => {
    expect(htmlPreview('es/index.html')).toContain('href="/es/arbol/guevura/"');
    expect(htmlPreview('es/index.html')).toContain('href="/es/arbol/tiferet/"');
  });
});

describe.each(['production', 'preview'] as const)('walk in %s', (m) => {
  test('skip control on every chapter', () => {
    const pages = (['es/camino', 'en/walk'] as const).flatMap((d) => htmlFiles(join(outs[m], d)));
    expect(pages.length).toBe(m === 'production' ? 2 : 4);
    for (const f of pages) {
      const lang = f.slice(outs[m].length + 1, outs[m].length + 3);
      expect(readFileSync(f, 'utf8'), f).toMatch(new RegExp(`data-skip[^>]*href="/${lang}/"`));
    }
  });
});

describe('first-visit redirect', () => {
  // The inline script in the <head> of the built home page, run in a sandbox with this localStorage.
  function run(localStorage: () => Storage | null, referrer = ''): string | null {
    const head = html('es/index.html').split('</head>')[0];
    const scripts = [...head.matchAll(/<script(?![^>]*type="module")[^>]*>([\s\S]*?)<\/script>/g)]
      .map((x) => x[1]).filter((c) => c.includes('location.replace'));
    expect(scripts).toHaveLength(1);
    let to: string | null = null;
    const location = { origin: ORIGIN, replace: (u: string) => { to = u; } };
    runInNewContext(scripts[0], { location, document: { referrer }, URL, window: { location, get localStorage() { return localStorage(); } } });
    return to;
  }
  const ORIGIN = 'https://tree.example';
  const progress = (p: object) => memStorage({ 'tol:walk': JSON.stringify(p) });

  test('empty working storage goes to chapter 1', () => expect(run(() => memStorage())).toBe('/es/camino/walk-1/'));
  test('stored progress stays on the tree', () => expect(run(() => progress({ chapter: 1, total: 1 }))).toBeNull());
  test('a localStorage getter that throws stays on the tree', () =>
    expect(run(() => { throw new Error('SecurityError'); })).toBeNull());
  test('it decides exactly as cameFromSite, for a first visit with empty storage', () => {
    const referrers: Array<[string, string]> = [
      ['no referrer', ''], ['an external site', 'https://other.example/es/arbol/jesed/'], ['the root redirect', `${ORIGIN}/`],
      ['a node page', `${ORIGIN}/es/arbol/jesed/`], ['sources', `${ORIGIN}/en/sources/`], ['the other language’s home', `${ORIGIN}/en/`],
      ['a look-alike host', 'https://tree.example.evil.test/es/'], ['malformed', 'ht!tp:// not a url'], ['a path that only starts like one', `${ORIGIN}/espanol/`],
    ];
    for (const [name, r] of referrers) {
      expect(run(() => memStorage(), r) === null, name).toBe(cameFromSite(r, ORIGIN));
      expect(() => cameFromSite(r, ORIGIN), name).not.toThrow();
    }
    expect(run(() => memStorage(), `${ORIGIN}/es/arbol/jesed/`)).toBeNull();
    expect(run(() => memStorage(), `${ORIGIN}/`)).toBe('/es/camino/walk-1/');
    expect(run(() => memStorage(), '')).toBe('/es/camino/walk-1/');
  });
  test('it decides exactly as homeShouldRedirect', () => {
    const cases: Array<[string, () => Storage | null]> = [
      ['none', () => null], ['blocked', () => throwingStorage], ['empty', () => memStorage()],
      ['refuses writes', () => readOnlyStorage()], ['bad JSON', () => memStorage({ 'tol:walk': '{"chapter":' })],
      ['not progress', () => memStorage({ 'tol:walk': '[]' })], ['chapter 0', () => progress({ chapter: 0, total: 6 })],
      ['past the end', () => progress({ chapter: 7, total: 6 })], ['fraction', () => progress({ chapter: 1.5, total: 6 })],
      ['midway', () => progress({ chapter: 3, total: 6, skipped: true })], ['done', () => progress({ chapter: 6, total: 6, done: true })],
    ];
    for (const [name, s] of cases) expect(run(s) !== null, name).toBe(homeShouldRedirect(s()));
  });
});

// The inline theme scripts of a page: no src, not a module, and about the stored theme.
const themeScripts = (h: string) => [...h.matchAll(/<script(?![^>]*\b(?:src|type)=)[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((c) => c.includes('tol:theme'));

describe.each(['production', 'preview'] as const)('scripts in %s', (m) => {
  test('every sefirah, letter, about and sources page ships exactly one script: the inline theme script', () => {
    const files = nodeAndAboutPages(m);
    expect(files.length).toBeGreaterThanOrEqual(m === 'production' ? 8 : 12);
    const theme = themeScripts(html('index.html'))[0];
    expect(theme).toBeTruthy();
    for (const f of files) {
      const h = readFileSync(f, 'utf8');
      expect(h.match(/<script/gi), f).toHaveLength(1);
      expect(h, f).not.toMatch(/<script[^>]*\b(?:src|type)=/i);
      expect(themeScripts(h), f).toEqual([theme]);
      expect(h.split('</head>')[0], f).toContain('tol:theme');
    }
  });
});

describe.each(['production', 'preview'] as const)('the header controls in %s', (m) => {
  const header = (p: string) => read(m, p).match(/<header[\s\S]*?<\/header>/)![0];
  const link = (h: string) => h.match(/<a [^>]*\bhreflang="[^"]*"[^>]*>[\s\S]*?<\/a>/)![0];
  test.each([
    ['en/tree/chesed/index.html', '/es/arbol/jesed/', 'es', 'Español', 'ES'],
    ['es/arbol/jesed/index.html', '/en/tree/chesed/', 'en', 'English', 'EN'],
    ['en/sources/index.html', '/es/fuentes/', 'es', 'Español', 'ES'],
    ['es/fuentes/index.html', '/en/sources/', 'en', 'English', 'EN'],
    ['en/walk/walk-1/index.html', '/es/camino/walk-1/', 'es', 'Español', 'ES'],
    ['es/camino/walk-1/index.html', '/en/walk/walk-1/', 'en', 'English', 'EN'],
    ['en/index.html', '/es/', 'es', 'Español', 'ES'],
    ['es/index.html', '/en/', 'en', 'English', 'EN'],
  ])('%s carries the language link to %s', (page, href, other, label, code) => {
    const a = link(header(page));
    expect(a).toContain(`href="${href}"`);
    expect(a).toContain(`hreflang="${other}"`);
    expect(a).toMatch(new RegExp(`\\slang="${other}"`));
    expect(a).toContain(`aria-label="${label}"`);
    expect(a).toContain(`>${code}</span>`);
    expect(a).toMatch(/<svg[^>]*aria-hidden="true"[^>]*focusable="false"/);
  });
  test('the theme button renders hidden, named, and with aria-pressed', () => {
    const b = header('en/tree/chesed/index.html').match(/<button[^>]*>/)![0];
    expect(b).toMatch(/\bhidden\b/);
    expect(b).toContain('aria-pressed="false"');
    expect(b).toContain('aria-label="Dark theme"');
    expect(b).toContain('type="button"');
    expect(header('es/arbol/jesed/index.html')).toContain('aria-label="Tema oscuro"');
    expect(header('en/tree/chesed/index.html')).toMatch(/<button[\s\S]*<svg[^>]*aria-hidden="true"[^>]*focusable="false"[\s\S]*<svg[^>]*aria-hidden="true"/);
  });
  test('the body of a page no longer carries its own language switch', () => {
    for (const p of ['en/tree/chesed/index.html', 'en/sources/index.html', 'en/walk/walk-1/index.html', 'en/index.html']) {
      const h = read(m, p);
      expect(h.match(/hreflang=/g), p).toHaveLength(1);
    }
  });
});

describe('the theme script', () => {
  const src = () => themeScripts(html('es/arbol/jesed/index.html'))[0];
  type Handler = (e?: unknown) => void;
  // A fake page: the root element, a button, storage, matchMedia; returns what the script did.
  function run(opts: { stored?: string | null; storage?: 'ok' | 'throws' | 'readonly'; dark?: boolean; ready?: boolean }) {
    const attrs = new Map<string, string>();
    const doc: Record<string, Handler[]> = {};
    const btn = { hidden: true, attrs: new Map<string, string>(), setAttribute(k: string, v: string) { this.attrs.set(k, v); }, closest(sel: string) { return sel.includes('data-theme-toggle') ? this : null; } };
    const mem = memStorage(opts.stored ? { 'tol:theme': opts.stored } : {});
    const storage = opts.storage === 'throws' ? throwingStorage : opts.storage === 'readonly' ? readOnlyStorage(opts.stored ? { 'tol:theme': opts.stored } : {}) : mem;
    const order: string[] = [];
    const root = { setAttribute: (k: string, v: string) => { order.push(`${k}=${v}`); attrs.set(k, v); }, getAttribute: (k: string) => attrs.get(k) ?? null };
    const document = {
      documentElement: root,
      readyState: opts.ready ? 'complete' : 'loading',
      querySelector: (sel: string) => (sel.includes('data-theme-toggle') ? btn : null),
      addEventListener: (t: string, f: Handler) => { (doc[t] ??= []).push(f); },
    };
    const sandbox = {
      document,
      matchMedia: () => ({ matches: !!opts.dark, addEventListener: () => {} }),
      get localStorage() { if (opts.storage === 'throws') throw new Error('SecurityError'); return storage; },
    };
    runInNewContext(src(), sandbox);
    return {
      attrs, btn, order, storage: mem, doc,
      parsed: () => (doc.DOMContentLoaded ?? []).forEach((f) => f()),
      click: () => (doc.click ?? []).forEach((f) => f({ target: btn })),
    };
  }
  test('a stored "dark" is applied before anything else runs', () => {
    const r = run({ stored: 'dark', dark: false });
    expect(r.order[0]).toBe('data-theme=dark');
  });
  test('a stored "light" wins over a dark system', () => expect(run({ stored: 'light', dark: true }).attrs.get('data-theme')).toBe('light'));
  test('nothing stored leaves the system theme alone', () => expect(run({ dark: true }).attrs.has('data-theme')).toBe(false));
  test('a stored value that is neither is ignored', () => expect(run({ stored: 'blue' }).attrs.has('data-theme')).toBe(false));
  test('storage that throws leaves no data-theme and throws nothing', () => {
    expect(() => run({ storage: 'throws' })).not.toThrow();
    expect(run({ storage: 'throws' }).attrs.has('data-theme')).toBe(false);
  });
  test('the button is revealed once the page is parsed, with aria-pressed for the theme in effect', () => {
    const r = run({ dark: true });
    r.parsed();
    expect(r.btn.hidden).toBe(false);
    expect(r.btn.attrs.get('aria-pressed')).toBe('true');
    const l = run({ dark: false });
    l.parsed();
    expect(l.btn.attrs.get('aria-pressed')).toBe('false');
  });
  test('when the page is already parsed, it reveals the button at once', () => {
    const r = run({ ready: true });
    expect(r.btn.hidden).toBe(false);
  });
  test('a click flips the theme in effect, stores it, and updates aria-pressed', () => {
    const r = run({ dark: false });
    r.parsed();
    r.click();
    expect(r.attrs.get('data-theme')).toBe('dark');
    expect(r.storage.getItem('tol:theme')).toBe('dark');
    expect(r.btn.attrs.get('aria-pressed')).toBe('true');
    r.click();
    expect(r.attrs.get('data-theme')).toBe('light');
    expect(r.storage.getItem('tol:theme')).toBe('light');
    expect(r.btn.attrs.get('aria-pressed')).toBe('false');
  });
  test('on a dark system, the first click goes to light', () => {
    const r = run({ dark: true });
    r.parsed();
    r.click();
    expect(r.attrs.get('data-theme')).toBe('light');
  });
  test('with storage blocked or full, the click still switches this page and throws nothing', () => {
    for (const storage of ['throws', 'readonly'] as const) {
      const r = run({ storage, dark: false });
      r.parsed();
      expect(() => r.click(), storage).not.toThrow();
      expect(r.attrs.get('data-theme'), storage).toBe('dark');
    }
  });
  test('a click elsewhere does nothing', () => {
    const r = run({ dark: false });
    r.parsed();
    r.btn.closest = () => null;
    r.click();
    expect(r.attrs.has('data-theme')).toBe(false);
  });
});

describe('the root page', () => {
  test('applies the stored theme too, from its head, and still redirects', () => {
    const head = html('index.html').split('</head>')[0];
    expect(themeScripts(head)).toHaveLength(1);
    expect(html('index.html')).toContain('location.replace');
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

describe.each(['production', 'preview'] as const)('links and sources in %s', (m) => {
  test(`every internal href resolves`, () => expect(brokenLinks(outs[m])).toEqual([]));
  test('sources page lists Pardes Rimonim once, and the fixed sources', () => {
    const h = read(m, 'en/sources/index.html');
    expect(h.match(/Pardes Rimonim/g)).toHaveLength(1);
    for (const s of ['zohar.digital', 'Wikisource', 'Wikidata', 'Natural Earth']) expect(h).toContain(s);
    expect(h).toMatch(/20f2897c/);
    expect(read(m, 'es/fuentes/index.html')).toContain('Pardes Rimonim');
  });
  test('every page has a header with the title linking home and the main links, in its language', () => {
    const header = (p: string) => read(m, p).match(/<header class="site-header"[\s\S]*?<\/header>/)?.[0] ?? '';
    const cases: Array<[string, string, string, string[]]> = [
      ['en/tree/chesed', '/en/', 'Tree of Life', ['Tree', 'Walk', 'Sources', 'About']],
      ['en/sources', '/en/', 'Tree of Life', ['Tree', 'Walk', 'Sources', 'About']],
      ['en/walk/walk-1', '/en/', 'Tree of Life', ['Tree', 'Walk', 'Sources', 'About']],
      ['es/arbol/jesed', '/es/', 'Árbol de la Vida', ['Árbol', 'Camino', 'Fuentes', 'Acerca']],
      ['es/fuentes', '/es/', 'Árbol de la Vida', ['Árbol', 'Camino', 'Fuentes', 'Acerca']],
      ['es/camino/walk-1', '/es/', 'Árbol de la Vida', ['Árbol', 'Camino', 'Fuentes', 'Acerca']],
    ];
    for (const [page, home, title, names] of cases) {
      const h = header(`${page}/index.html`);
      expect(h, page).toMatch(new RegExp(`<a class="site-title" href="${home}"[^>]*>${title}</a>`));
      expect([...h.matchAll(/<nav[^>]*>([\s\S]*?)<\/nav>/g)][0][1].match(/<a [^>]*>([^<]*)<\/a>/g)!.map((a) => a.replace(/<[^>]+>/g, '')), page).toEqual(names);
      expect(h, page).toMatch(new RegExp(`<a href="${home}"[^>]*>${names[0]}</a>`));
    }
  });
  test('the header’s Walk link goes to chapter 1, Sources and About to their pages', () => {
    const h = read(m, 'en/tree/chesed/index.html').match(/<header[\s\S]*?<\/header>/)![0];
    expect(h).toContain('href="/en/walk/walk-1/"');
    expect(h).toContain('href="/en/sources/"');
    expect(h).toContain('href="/en/about/"');
    expect(read(m, 'es/arbol/jesed/index.html').match(/<header[\s\S]*?<\/header>/)![0]).toContain('href="/es/camino/walk-1/"');
  });
  test('the header marks the current section and needs no script', () => {
    const cur = (p: string) => read(m, p).match(/<header[\s\S]*?<\/header>/)![0].match(/<a [^>]*aria-current="page"[^>]*>([^<]*)</)?.[1];
    expect(cur('en/tree/chesed/index.html')).toBe('Tree');
    expect(cur('en/walk/walk-1/index.html')).toBe('Walk');
    expect(cur('en/sources/index.html')).toBe('Sources');
    expect(cur('en/about/index.html')).toBe('About');
    expect(read(m, 'en/tree/chesed/index.html').match(/<header[\s\S]*?<\/header>/)![0]).not.toMatch(/data-home|<script/);
  });
  test('the footer nav has its own label, apart from the header’s', () => {
    const h = read(m, 'en/tree/chesed/index.html');
    expect(h).toMatch(/<footer>[\s\S]*<nav aria-label="About and sources">/);
    expect(h).toMatch(/<header[\s\S]*<nav aria-label="Main">/);
    expect(read(m, 'es/arbol/jesed/index.html')).toMatch(/<footer>[\s\S]*<nav aria-label="Acerca y fuentes">/);
  });
  test('the licence name links to the licence in the footer and the Zohar block, in both languages', () => {
    const en = 'href="https://creativecommons.org/licenses/by-sa/4.0/"';
    const es = 'href="https://creativecommons.org/licenses/by-sa/4.0/deed.es"';
    for (const [file, href] of [['en/sources', en], ['en/tree/chesed', en], ['es/fuentes', es], ['es/arbol/jesed', es]] as const)
      expect(read(m, `${file}/index.html`), file).toMatch(new RegExp(`<a ${href.replace(/[.]/g, '\\.')}[^>]*>CC BY-SA 4\\.0</a>`));
    const zoharNote = (h: string) => h.match(/<p class="zohar-note">[\s\S]*?<\/p>/)![0];
    expect(zoharNote(read(m, 'en/tree/chesed/index.html'))).toContain(`<a ${en}`);
    expect(zoharNote(read(m, 'es/arbol/jesed/index.html'))).toContain(`<a ${es}`);
  });
  test('the site editor and his ORCID iD appear in every footer and on the sources page, in both languages', () => {
    const orcid = '<a href="https://orcid.org/0009-0000-2026-0836">https://orcid.org/0009-0000-2026-0836</a>';
    const footer = (h: string) => h.match(/<footer>[\s\S]*?<\/footer>/)![0];
    const main = (h: string) => h.match(/<main[\s\S]*?<\/main>/)![0];
    for (const [file, label] of [['en/tree/chesed', 'Site editor'], ['en/sources', 'Site editor'], ['es/arbol/jesed', 'Editor del sitio'], ['es/fuentes', 'Editor del sitio']] as const) {
      const f = footer(read(m, `${file}/index.html`));
      expect(f, file).toContain(`${label}: Jossi Fresco`);
      expect(f, file).toContain(orcid);
    }
    for (const [file, label] of [['en/sources', 'Site editor'], ['es/fuentes', 'Editor del sitio']] as const) {
      const h = main(read(m, `${file}/index.html`));
      expect(h, file).toContain(`${label}: Jossi Fresco`);
      expect(h, file).toContain(orcid);
    }
  });
  test('the sources page also lists the works its data files cite, once each', () => {
    const h = read(m, 'en/sources/index.html');
    // Registry titles, not ids; Kircher's plate cites both layouts, so he appears once. The Crowley attributions are listed too.
    expect(h.match(/Oedipus Aegyptiacus, vol\. II/g)).toHaveLength(1);
    expect(h).toContain('777 (Liber 777)');
    expect(h).not.toContain('kircher-oedipus');
    // authors come in the page's language (Etz Chaim is cited by a fixture that only the preview build publishes)
    if (m === 'preview') {
      expect(h).toContain('Hayyim Vital');
      expect(read(m, 'es/fuentes/index.html')).toContain('Jaim Vital');
    }
    expect(read(m, 'es/fuentes/index.html')).toContain('Oedipus Aegyptiacus, vol. II');
    // body.json's works appear once a published section uses the body scene: in the preview build, not in production.
    expect(h.includes('Tikkunei ha-Zohar')).toBe(m === 'preview');
    expect(h.includes('Rudolf Steiner, GA 353')).toBe(m === 'preview');
    expect(h).not.toContain('steiner-ga-353');
  });
  // Ruling R15 (spec §8.5): the Sources page says who translated the quoted lines that are not Bible verses.
  test('the sources page states that non-Bible quotes carry a model translation, in both languages', () => {
    const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ');
    expect(text(read(m, 'en/sources/index.html'))).toContain(t('en', 'sources.translations'));
    expect(text(read(m, 'es/fuentes/index.html'))).toContain(t('es', 'sources.translations'));
    expect(t('en', 'sources.translations')).toBe("Quoted lines that are not Bible verses carry a translation made by a language model from the original. The site's editor checks it before each page is published.");
    expect(t('es', 'sources.translations')).toBe('Las citas que no son versículos de la Biblia llevan una traducción hecha por un modelo de lenguaje a partir del original. El editor del sitio la revisa antes de publicar cada página.');
  });
  test('the sources page wraps the full snapshot commit in <code>, in both languages', () => {
    for (const f of ['en/sources', 'es/fuentes']) expect(read(m, `${f}/index.html`)).toMatch(/<code[^>]*>20f2897cc62cb23ee1f7839e7372dff5a803c243<\/code>/);
  });
  test('every page carries the licence line and a Sources link; About is linked where published', () => {
    expect(read(m, 'en/sources/index.html')).toMatch(/CC BY-SA 4\.0<\/a>, except where noted/);
    expect(read(m, 'es/fuentes/index.html')).toMatch(/CC BY-SA 4\.0<\/a>, salvo indicaci/);
    expect(read(m, 'en/index.html')).toContain('href="/en/sources/"');
    expect(read(m, 'en/index.html')).toContain('href="/en/about/"');
  });
});

// Builds that must fail, and say why: bad input is caught at build time, naming the file and the id.
// They run in this file, after the two builds above, because two Astro builds at once trip over each other.
const dirs: string[] = [];
const mkTmp = () => { const d = mkdtempSync(join(tmpdir(), 'tol-err-')); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** Builds the fixtures site (preview mode) with the given changes to its content or layouts; returns the output. */
function buildWith(change: (content: string, layouts: string) => void, mode: 'production' | 'preview' = 'preview'): { status: number | null; out: string; outDir: string } {
  const [content, layouts, outDir] = [mkTmp(), mkTmp(), mkTmp()];
  cpSync('tests/fixtures/content', content, { recursive: true });
  cpSync('tests/fixtures/layouts', layouts, { recursive: true });
  change(content, layouts);
  const r = spawnSync('npx', ['astro', 'build'], {
    encoding: 'utf8',
    env: { ...process.env, TOL_CONTENT_DIR: content, TOL_LAYOUTS_DIR: layouts, TOL_MODE: mode, TOL_OUT_DIR: outDir },
  });
  return { status: r.status, out: `${r.stderr}\n${r.stdout}`, outDir };
}

describe('hand-written content builds', () => {
  test('an unquoted YAML date in drafted_on is accepted', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/walk/w1-a.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('drafted_on: "2026-12-05"', 'drafted_on: 2026-12-05'));
    });
    expect(r.out).not.toMatch(/drafted_on/);
    expect(r.status).toBe(0);
  }, 120_000);
});

// The CSS a built page uses: its inlined <style> blocks and the stylesheets it links, read from the build in `outDir`.
function cssOf(h: string, outDir: string) {
  const inline = [...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const linked = [...h.matchAll(/<link\b[^>]*>/g)].map((m) => m[0])
    .filter((tag) => /\brel="stylesheet"/.test(tag))
    .map((tag) => readFileSync(join(outDir, /\bhref="([^"]+)"/.exec(tag)![1]), 'utf8'));
  return [...inline, ...linked].join('\n');
}

/**
 * Ruling R37: the unfold scene draws its vessels on the Gra's tree (gra.json), and at the repair step (5), where it draws
 * the channels, four of them end at Da'at's point (ז ח ט י) and one runs through it (ב). So on a built page the scene
 * draws Da'at there, and only there, as the tree draws it: one unfilled circle with a dashed stroke, a little smaller
 * than a vessel. The vessels stay ten. `outDir` is the build the page comes from, for the CSS it loads.
 */
function expectDaatWhereChannelsMeet(h: string, outDir: string) {
  const layers = unfoldLayers(h);
  expect(layers.map((l) => l.n)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  for (const l of layers) expect(l.els('unfold-daat'), `step ${l.n}`).toHaveLength(l.n === 5 ? 1 : 0);
  const repair = layers[5];
  expect(repair.els('unfold-vessel')).toHaveLength(10);
  const [daat] = repair.els('unfold-daat');
  expect(daat.class, 'Da’at is drawn as a vessel').toBe('unfold-daat');
  expect(daat.fill, 'Da’at is filled').toBeUndefined();
  const [x, y, r] = [Number(daat.cx), Number(daat.cy), Number(daat.r)];
  expect(r).toBeGreaterThan(0);
  expect(r).toBeLessThan(Number(repair.els('unfold-vessel')[0].r));
  const paths = repair.els('unfold-path').map((p) => [[Number(p.x1), Number(p.y1)], [Number(p.x2), Number(p.y2)]] as const);
  expect(paths).toHaveLength(22);
  const at = ([px, py]: readonly [number, number]) => Math.hypot(px - x, py - y) < 0.05;
  const ending = paths.filter(([a, b]) => at(a) || at(b));
  const through = paths.filter(([a, b]) => !at(a) && !at(b)
    && Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) < 0.5
    && Math.min(a[1], b[1]) < y && y < Math.max(a[1], b[1]));
  expect(ending, "channels ending at Da'at (ז ח ט י)").toHaveLength(4);
  expect(through, "channels through Da'at (ב)").toHaveLength(1);
  // The tree's style (tree.css), as the built page loads it: no fill, and a dash pattern of lengths above zero (a
  // pattern of zeros, or none, draws a solid line).
  const rule = /\.unfold-daat\s*\{([^}]*)\}/.exec(cssOf(h, outDir))?.[1] ?? '';
  expect(rule, 'no .unfold-daat rule in the CSS the page loads').toMatch(/fill:\s*none/);
  const dash = (/stroke-dasharray:\s*([^;}]+)/.exec(rule)?.[1] ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  expect(dash.length, 'Da’at’s stroke has no dash pattern').toBeGreaterThan(0);
  for (const d of dash) expect(d, `stroke-dasharray: ${dash.join(' ')}`).toBeGreaterThan(0);
}

describe('the unfold scene on the Gra’s tree', () => {
  let [h, out] = ['', ''];
  beforeAll(() => {
    const r = buildWith((_, layouts) => cpSync('src/data/layouts/gra.json', join(layouts, 'gra.json')));
    expect(r.status, r.out).toBe(0);
    out = r.outDir;
    h = readFileSync(join(out, 'en/walk/walk-2/index.html'), 'utf8');
  }, 120_000);

  test("draws Da'at's dashed circle at the repair step, where the Gra's channels meet", () => expectDaatWhereChannelsMeet(h, out));
});

describe('the header with About unpublished', () => {
  test('there is no About link in the header or the footer, and the other links remain', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/pages/about.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('status: approved', 'status: draft'));
    }, 'production');
    expect(r.status).toBe(0);
    for (const [page, about] of [['en/tree/chesed', '/en/about/'], ['es/arbol/jesed', '/es/acerca/']]) {
      const h = readFileSync(join(r.outDir, page, 'index.html'), 'utf8');
      expect(h, page).not.toContain(`href="${about}"`);
      expect(h, page).toMatch(/<header[\s\S]*<a class="site-title"/);
      expect(h, page).toContain('/sources/'.replace('/sources/', page.startsWith('en') ? '/en/sources/' : '/es/fuentes/'));
    }
  }, 120_000);
});

describe('bad input fails the build', () => {
  test('a page whose slug is the Sources route collides with it', () => {
    const r = buildWith((content) => writeFileSync(join(content, 'en/pages/sources.md'), readFileSync(join(content, 'en/pages/about.md'), 'utf8')
      .replace('id: about', 'id: sources').replace('slug: about', 'slug: sources')));
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/same path: en\/sources/);
  }, 120_000);

  test('a typo in a section’s visual ids names the file and the id', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/walk/w1-a.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('highlight: [hokhmah]', 'highlight: [chochma]'));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/w1-a\.md/);
    expect(r.out).toMatch(/chochma/);
  }, 120_000);

  // Kircher's tree has no channel to Da'at (the Gra's has four), so a path to it there is a wrong wiring.
  test('a layout with a wrong wiring names its file and what is wrong', () => {
    const r = buildWith((_, layouts) => {
      const f = join(layouts, 'kircher.json');
      const l = JSON.parse(readFileSync(f, 'utf8'));
      l.paths.find((p: { letter: string }) => p.letter === 'aleph').to = 'daat';
      writeFileSync(f, JSON.stringify(l));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/kircher\.json/);
    expect(r.out).toMatch(/aleph: endpoint daat/);
  }, 120_000);
});

// The real content directory (src/content/pages), in preview mode, with no TOL_CONTENT_DIR or TOL_LAYOUTS_DIR:
// it builds, and every primary citation in it has an excerpt.
describe('the real content', () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => join(e.parentPath, e.name));
  type Front = { kind?: string; lang?: string; lens?: string; chapter?: string; id?: string; order?: number; label?: string; period?: string; soul_power?: string; sources?: Array<{ work: string; locus?: string }> };
  const entries = () => walk('src/content/pages').map((f) => parseYaml(/^---\n([\s\S]*?)\n---/.exec(readFileSync(f, 'utf8'))?.[1] ?? '') as Front);
  const outDir = mkTmp();
  let r: SpawnSyncReturns<string>;
  beforeAll(() => {
    const env: NodeJS.ProcessEnv = { ...process.env, TOL_MODE: 'preview', TOL_OUT_DIR: outDir };
    delete env.TOL_CONTENT_DIR;
    delete env.TOL_LAYOUTS_DIR;
    r = spawnSync('npx', ['astro', 'build'], { encoding: 'utf8', env });
  }, 180_000);

  test('builds in preview mode, and every primary citation in it has an excerpt', () => {
    expect(r.status, `${r.stderr}\n${r.stdout}`).toBe(0);
    expect(missingExcerpts(entries().map((e) => ({ sources: e?.sources ?? [] })), (p) => existsSync(p))).toEqual([]);
  });

  // Chapter 1 (Task 5 of Plan 2a): its page exists and lists its sections by their `order`, read from the files.
  test('es/camino/antes-del-arbol/ lists its sections in order', () => {
    const page = join(outDir, 'es/camino/antes-del-arbol/index.html');
    expect(existsSync(page)).toBe(true);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === 'before-the-tree')
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(order(readFileSync(page, 'utf8'))).toEqual(expected);
  });

  // Chapter 2 (Task 6 of Plan 2a): the same check for "Diez luces".
  test('es/camino/diez-luces/ lists its sections in order', () => {
    const page = join(outDir, 'es/camino/diez-luces/index.html');
    expect(existsSync(page)).toBe(true);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === 'ten-lights')
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(4);
    expect(order(readFileSync(page, 'utf8'))).toEqual(expected);
  });

  // Chapter 2 builds the tree up: each section's `show` keeps every sefirah the one before it showed and adds more.
  // It names sefirot only, so the paths stay hidden (they come in chapter 3); it starts from Kéter and Maljut and ends with Dáat.
  test('es/camino/diez-luces/ shows the tree growing, sefirot only, from Kéter and Maljut to Dáat', () => {
    const h = readFileSync(join(outDir, 'es/camino/diez-luces/index.html'), 'utf8');
    const ids = sefirot.map((s) => s.id);
    const shows = order(h).map((id) => visualOf(h, id).show as string[] | undefined);
    expect(shows.length).toBeGreaterThanOrEqual(4);
    shows.forEach((s, i) => {
      expect(s, `section ${i + 1} has no show list`).toBeDefined();
      for (const id of s!) expect(ids, `section ${i + 1} shows "${id}", not a sefirah`).toContain(id);
      if (i > 0) {
        expect(s!.length, `section ${i + 1} adds no sefirah`).toBeGreaterThan(shows[i - 1]!.length);
        expect(s, `section ${i + 1} drops a sefirah`).toEqual(expect.arrayContaining(shows[i - 1]!));
      }
    });
    expect([...shows[0]!].sort()).toEqual(['keter', 'malkhut']);
    expect([...shows.at(-1)!].sort()).toEqual([...ids].sort());
  });

  // Chapter 3 (Task 10a of Plan 2a): the same check for "Veintidós senderos", with three to five sections.
  test('es/camino/veintidos-senderos/ lists its sections in order', () => {
    const page = join(outDir, 'es/camino/veintidos-senderos/index.html');
    expect(existsSync(page)).toBe(true);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === 'twenty-two-paths')
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(expected.length).toBeLessThanOrEqual(5);
    expect(order(readFileSync(page, 'utf8'))).toEqual(expected);
  });

  // Chapter 3 lights the paths as it names them, on the Gra's tree. Every section's visual is a tree on the Gra's layout
  // whose ids are sefirot or letters; it shows what it highlights; each path it shows joins two circles it shows, by
  // gra.json's wiring. The paths shown only grow, and end with all 22. Each of Sefer Yetzirah's three classes (letters.json)
  // is lit on its own in some section: the three mothers, the seven doubles, the twelve simples.
  test('es/camino/veintidos-senderos/ lights the paths as it names them: mothers, doubles, simples, then all 22', () => {
    const h = readFileSync(join(outDir, 'es/camino/veintidos-senderos/index.html'), 'utf8');
    const sefirotIds = sefirot.map((s) => s.id);
    const letterIds = letters.map((l) => l.id);
    const ends = new Map(gra.paths.map((p) => [p.letter, [p.from, p.to]]));
    const visuals = order(h).map((id) => ({ id, v: visualOf(h, id) as { kind: string; show?: string[]; highlight?: string[]; layout?: string } }));
    expect(visuals.length).toBeGreaterThanOrEqual(3);
    let before: string[] = [];
    for (const { id, v } of visuals) {
      expect(v.kind, id).toBe('tree');
      expect(v.layout ?? 'gra', `${id} draws another tree`).toBe('gra');
      const show = v.show ?? [...sefirotIds, ...letterIds];
      for (const x of [...show, ...(v.highlight ?? [])]) expect([...sefirotIds, ...letterIds], `${id}: "${x}"`).toContain(x);
      for (const x of v.highlight ?? []) expect(show, `${id} highlights "${x}" but hides it`).toContain(x);
      const paths = show.filter((x) => letterIds.includes(x));
      for (const l of paths) for (const end of ends.get(l)!) expect(show, `${id} shows ${l} without ${end}`).toContain(end);
      expect(paths, `${id} drops a path`).toEqual(expect.arrayContaining(before));
      before = paths;
    }
    expect([...before].sort()).toEqual([...letterIds].sort());
    for (const cls of ['mother', 'double', 'simple']) {
      const members = letters.filter((l) => l.class === cls).map((l) => l.id).sort();
      const lit = visuals.some(({ v }) => JSON.stringify((v.highlight ?? []).filter((x) => letterIds.includes(x)).sort()) === JSON.stringify(members));
      expect(lit, `no section lights the ${cls} letters on their own`).toBe(true);
    }
  });

  // Chapter 3's citations: every primary work it cites has a locus with an excerpt on file. A section that draws paths
  // cites the Gra's figure, which the wiring follows (gra.json's `source`). The chapter cites each Sefer Yetzirah passage
  // gra.json takes the element, planet and sign of each letter from; and it cites neither Luria nor a Western work.
  test('es/camino/veintidos-senderos/ cites only loci with excerpts, the Gra’s figure wherever it draws paths, and the attributions’ passages', () => {
    const own = entries().filter((e) => e?.lang === 'es' && (e.id === 'twenty-two-paths' || (e.kind === 'section' && e.chapter === 'twenty-two-paths')));
    expect(own.length).toBeGreaterThanOrEqual(4);
    const sources = own.flatMap((e) => (e.sources ?? []).map((s) => ({ ...s, page: e.id })));
    for (const s of sources.filter((s) => workById(s.work).kind === 'primary')) {
      expect(s.locus, `${s.page}: ${s.work} has no locus`).toBeTruthy();
      expect(existsSync(excerptPath(s.work, s.locus!)), `${s.page}: no excerpt for ${s.work} ${s.locus}`).toBe(true);
    }
    const letterIds = letters.map((l) => l.id);
    const h = readFileSync(join(outDir, 'es/camino/veintidos-senderos/index.html'), 'utf8');
    for (const e of own.filter((e) => e.kind === 'section')) {
      const v = visualOf(h, e.id!) as { show?: string[] };
      if (!(v.show ?? letterIds).some((x) => letterIds.includes(x))) continue;
      expect(e.sources, `${e.id} draws paths but does not cite the Gra's figure`).toContainEqual(gra.source);
    }
    for (const s of gra.supports.filter((s) => s.work === gra.attributions_source.work))
      expect(sources.some((c) => c.work === s.work && c.locus === s.locus), `the chapter does not cite ${s.work} ${s.locus}`).toBe(true);
    expect(sources.filter((s) => s.work === 'etz-chaim' || workById(s.work).tradition === 'western')).toEqual([]);
  });

  // Chapter 4 (Task 10b of Plan 2a), «Cómo se despliega el mundo»: three to five sections, in `order`, and each one is a
  // step of the unfold scene. Seven steps and at most five sections, so the sections pass over some steps, but they go
  // forward only: from Ein Sof's light (step 0) to the four worlds (step 6). The pane holds that scene and no other.
  test('es/camino/como-se-despliega-el-mundo/ lists its sections in order, and they drive the unfold scene from step 0 to step 6', () => {
    const page = join(outDir, 'es/camino/como-se-despliega-el-mundo/index.html');
    expect(existsSync(page)).toBe(true);
    const h = readFileSync(page, 'utf8');
    expect(h).toMatch(/<h1[^>]*>Cómo se despliega el mundo<\/h1>/);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === 'how-the-world-unfolds')
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(expected.length).toBeLessThanOrEqual(5);
    expect(order(h)).toEqual(expected);
    const steps = order(h).map((id) => {
      const v = visualOf(h, id) as { kind: string; scene?: string; step?: number };
      expect({ kind: v.kind, scene: v.scene }, id).toEqual({ kind: 'scene', scene: 'unfold' });
      expect(Number.isInteger(v.step), `${id} names no step`).toBe(true);
      return v.step!;
    });
    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(6);
    steps.slice(1).forEach((s, i) => expect(s, `section ${i + 2} goes back`).toBeGreaterThan(steps[i]));
    expect(scenes(h)).toEqual(['unfold']);
  });

  // Chapter 4's citations: every primary work it cites has a locus with an excerpt on file, and every page is labelled
  // `later` with its period (Cordovero and Luria). The section on the repair step, where the scene draws the channels,
  // cites the Gra's figure, which the wiring follows (gra.json's `source`, ruling R37), and its text says so. The four
  // worlds' verse is quoted from the Hebrew excerpt and the Reina-Valera excerpt of Isaiah 43:7, as stored.
  test('es/camino/como-se-despliega-el-mundo/ cites only loci with excerpts, the Gra’s figure at the repair step, and Isaiah 43:7 as stored', () => {
    const own = entries().filter((e) => e?.lang === 'es' && (e.id === 'how-the-world-unfolds' || (e.kind === 'section' && e.chapter === 'how-the-world-unfolds')));
    expect(own.length).toBeGreaterThanOrEqual(4);
    for (const e of own) {
      expect(e.label, e.id).toBe('later');
      expect(e.period?.trim(), `${e.id} has no period`).toBeTruthy();
      for (const s of (e.sources ?? []).filter((s) => workById(s.work).kind === 'primary')) {
        expect(s.locus, `${e.id}: ${s.work} has no locus`).toBeTruthy();
        expect(existsSync(excerptPath(s.work, s.locus!)), `${e.id}: no excerpt for ${s.work} ${s.locus}`).toBe(true);
      }
    }
    const h = readFileSync(join(outDir, 'es/camino/como-se-despliega-el-mundo/index.html'), 'utf8');
    const repair = own.find((e) => e.kind === 'section' && visualOf(h, e.id!).step === 5);
    expect(repair, 'no section shows the repair step').toBeDefined();
    expect(repair!.sources, `${repair!.id} shows the channels but does not cite the Gra's figure`).toContainEqual(gra.source);
    const section = (id: string) => h.match(new RegExp(`<section[^>]*data-section="${id}"[\\s\\S]*?</section>`))?.[0] ?? '';
    expect(section(repair!.id!), `${repair!.id} does not say whose tree the channels follow`).toMatch(/canales[\s\S]*?árbol del Gra/);
    const verse = (work: string) => JSON.parse(readFileSync(excerptPath(work, 'Isaiah 43:7'), 'utf8')).text as string;
    const cites = (w: string) => own.some((e) => (e.sources ?? []).some((s) => s.work === w && s.locus === 'Isaiah 43:7'));
    expect(cites('tanakh-he') && cites('rv1909'), 'Isaiah 43:7 is not cited from both tanakh-he and rv1909').toBe(true);
    expect(h).toContain(`<blockquote lang="he" dir="rtl">${verse('tanakh-he')}</blockquote>`);
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(h).toMatch(new RegExp(`</blockquote>\\s*<blockquote>\\s*<p>${esc(verse('rv1909'))}</p>`));
  });

  // Ruling R37 on the real page: the chapter's unfold scene draws the Gra's tree, and at the repair step Da'at's dashed
  // circle sits where four channels end and one runs through.
  test('es/camino/como-se-despliega-el-mundo/ draws Da’at’s dashed circle at the repair step', () =>
    expectDaatWhereChannelsMeet(readFileSync(join(outDir, 'es/camino/como-se-despliega-el-mundo/index.html'), 'utf8'), outDir));

  // Task 7 of Plan 2a: each of the eleven sefirot in sefirot.json has its Cabalá page in Spanish, built at the URL
  // nodeUrl gives for its Spanish slug in names.json (/es/arbol/<slug>/), under its Spanish name from names.json.
  test('each of the eleven sefirot has its Cabalá page at /es/arbol/<es slug>/', () => {
    expect(sefirot).toHaveLength(11);
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    for (const { id } of sefirot) {
      const url = nodeUrl('es', es[id].es.slug, 'jewish');
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(h, `${id}: ${url} is not titled ${es[id].es.name}`).toMatch(new RegExp(`<h1[^>]*>[\\s\\S]*?${es[id].es.name}[\\s\\S]*?</h1>`));
    }
    const files = entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'jewish').map((e) => e.id).sort();
    expect(files).toEqual(sefirot.map((s) => s.id).sort());
  });

  // Task 8 of Plan 2a: each of the eleven sefirot has its Jasidismo page in Spanish, built at the URL nodeUrl gives for
  // the inner lens (/es/arbol/<slug>/jasidismo/). Every page gives a power of the soul and shows it in its facts. Its
  // provenance line shows the label `later` and the period its front matter gives, which names Hasidism (ruling R25).
  // Ruling R27: Sefaria dates the Tanya as a whole, not its Part IV (Iggeret HaKodesh), so a page whose power of the soul
  // rests on Part IV gives the author's years from the registry instead of the book's date; the others give the book's.
  test('each of the eleven sefirot has its Jasidismo page, with its power of the soul, its label and its period', () => {
    expect(sefirot).toHaveLength(11);
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    const inner = new Map(entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'inner').map((e) => [e.id!, e]));
    expect([...inner.keys()].sort()).toEqual(sefirot.map((s) => s.id).sort());
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fact = esc(t('es', 'fact.soul_power'));
    const edition = workById('tanya').edition ?? '';
    const book = /compDate (\d{4}–\d{4})/.exec(edition)?.[1];
    const life = /birthYear (\d{4}), deathYear (\d{4})/.exec(edition);
    expect(book, 'the registry gives no date for the Tanya').toBeDefined();
    expect(life, "the registry gives no author's years for the Tanya").not.toBeNull();
    const partIV = new Set(['keter', 'tiferet', 'netzah', 'hod', 'yesod', 'malkhut']);
    for (const { id } of sefirot) {
      const front = inner.get(id)!;
      const url = nodeUrl('es', es[id].es.slug, 'inner');
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(front.soul_power?.trim(), `${id}: no power of the soul in its front matter`).toBeTruthy();
      expect(h, `${id}: ${url} does not show its power of the soul`)
        .toMatch(new RegExp(`<dt[^>]*>${fact}</dt>\\s*<dd[^>]*>${esc(front.soul_power!)}</dd>`));
      expect(front.label, `${id}: the label is not later`).toBe('later');
      const provenance = h.match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${id}: ${url} has no provenance line`).toBeDefined();
      expect(provenance, `${id}: ${url} does not show its label`)
        .toMatch(new RegExp(`<span[^>]*data-label="later"[^>]*>${esc(t('es', 'label.later'))}</span>`));
      expect(provenance, `${id}: ${url} does not show its period`).toContain(`<span class="period">${front.period}</span>`);
      expect(front.period, `${id}: the period does not name Hasidism`).toContain('(jasidismo)');
      if (partIV.has(id)) {
        expect(front.sources?.some((s) => s.work === 'tanya' && s.locus?.startsWith('Part IV;')), `${id}: cites no Part IV`).toBe(true);
        expect(front.period, `${id}: rests on Part IV but carries the whole Tanya's date`).not.toContain(book!);
        expect(front.period, `${id}: rests on Part IV but does not give the author's years`).toContain(`de ${life![1]} a ${life![2]}`);
      } else {
        expect(front.period, `${id}: does not carry the Tanya's date`).toContain(book!);
      }
    }
  });

  // Tasks 9a and 9b of Plan 2a: all eleven sefirot have their Hermética page in Spanish, built at the URL nodeUrl gives
  // for the western lens (/es/arbol/<slug>/hermetica/). Each carries the label christian-cabala (Kircher) or
  // western-esoteric (Lévi, Mathers, Crowley), shown in its provenance line with its period, and cites at least one work
  // of the western tradition at a locus whose excerpt is on file. A passage quoted in its own language (French, English,
  // Latin) is a blockquote that names the language, followed at once by its translation, so the stylesheet sets the
  // translation in italics as it does under Hebrew. 9a wrote the first six; 9b, tiferet to malkhut.
  test('all eleven sefirot have their Hermética page, labelled Christian Cabala or Western esoteric, citing a Western excerpt', () => {
    const eleven = ['keter', 'hokhmah', 'binah', 'daat', 'hesed', 'gevurah', 'tiferet', 'netzah', 'hod', 'yesod', 'malkhut'];
    expect([...eleven].sort()).toEqual(sefirot.map((s) => s.id).sort());
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    const western = new Map(entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'western').map((e) => [e.id!, e]));
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const id of eleven) {
      const front = western.get(id);
      expect(front, `${id}: no Hermética file`).toBeDefined();
      const url = nodeUrl('es', es[id].es.slug, 'western');
      expect(url, id).toBe(`/es/arbol/${es[id].es.slug}/hermetica/`);
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(h, `${id}: ${url} is not titled ${es[id].es.name}`).toMatch(new RegExp(`<h1[^>]*>[\\s\\S]*?${es[id].es.name}[\\s\\S]*?</h1>`));
      expect(['christian-cabala', 'western-esoteric'], `${id}: label ${front!.label}`).toContain(front!.label);
      const provenance = h.match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${id}: ${url} has no provenance line`).toBeDefined();
      expect(provenance, `${id}: ${url} does not show its label`)
        .toMatch(new RegExp(`<span[^>]*data-label="${front!.label}"[^>]*>${esc(t('es', `label.${front!.label}`))}</span>`));
      expect(provenance, `${id}: ${url} does not show its period`).toContain(`<span class="period">${front!.period}</span>`);
      const cited = (front!.sources ?? []).filter((s) => workById(s.work).tradition === 'western' && s.locus && existsSync(excerptPath(s.work, s.locus)));
      expect(cited.length, `${id}: cites no western work at a locus with an excerpt`).toBeGreaterThan(0);
      // R34: the text of Lévi's Dogme on file is its second edition, so a page that cites it says so, in its period line
      // and in its first paragraph, rather than giving 1861 as the year the reading arose.
      if ((front!.sources ?? []).some((s) => s.work === 'levi-dogme-rituel')) {
        expect(front!.period, `${id}: the period line does not name Lévi's second edition`).toContain('Éliphas Lévi, 2.ª ed., 1861');
        const first = readFileSync(`src/content/pages/es/tree/${id}-western.md`, 'utf8').split(/^---$/m)[2].replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/)[0];
        expect(first, `${id}: the first paragraph does not name Lévi's second edition`).toContain('segunda edición (1861)');
      }
      // The page's own text: <main> up to the Zohar block, whose passage (a blockquote in the reader's language) is not a quote.
      const body = (h.match(/<main[\s\S]*?<\/main>/)?.[0] ?? h).split('<div data-zohar-slot>')[0];
      for (const m of body.matchAll(/<blockquote lang="(\w+)"[^>]*>[\s\S]*?<\/blockquote>\s*(<\w+)/g))
        expect(m[2], `${id}: the ${m[1]} quote is not followed at once by its translation`).toBe('<blockquote');
    }
  });

  // A `<!-- CONFLICT: … -->` comment marks a draft whose retrieved text contradicts the spec (Plan 2a, «Contradictions»).
  // It never ships: a page whose status is not draft carries none. The check is run on a page made to fail, then on the content.
  test('a page whose status is not draft carries no CONFLICT comment', () => {
    const conflictsOutsideDrafts = (dir: string) => walk(dir).filter((f) => {
      const text = readFileSync(f, 'utf8');
      const front = parseYaml(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as { status?: string };
      return front?.status !== 'draft' && text.includes('<!-- CONFLICT');
    });
    const probe = mkTmp();
    const page = (status: string) => `---\nstatus: ${status}\n---\n<!-- CONFLICT: the spec says one thing, the source another. -->\n\nText.\n`;
    writeFileSync(join(probe, 'draft.md'), page('draft'));
    writeFileSync(join(probe, 'approved.md'), page('approved'));
    expect(conflictsOutsideDrafts(probe)).toEqual([join(probe, 'approved.md')]);
    expect(conflictsOutsideDrafts('src/content/pages')).toEqual([]);
  });

  // Each Bible work is cited under its own locus. Where the Hebrew and the Reina-Valera number a chapter differently,
  // a page that cites both under one locus quotes two different verses: refuse it.
  test('no page cites the Hebrew and the Reina-Valera under one locus where their numbering differs', () => {
    const shared = entries().flatMap((e) => {
      const he = new Set((e?.sources ?? []).filter((s) => s.work === 'tanakh-he').map((s) => String(s.locus)));
      return (e?.sources ?? []).filter((s) => s.work === 'rv1909' && he.has(String(s.locus)) && versesDiffer(String(s.locus)))
        .map((s) => `${e.id} (${e.lang}): ${s.locus}`);
    });
    expect(shared).toEqual([]);
  });

  // Review Focus 5 (Task 7 of Plan 2a): Hermetic material stays out of the Cabalá and Jasidismo lenses. No sefirah or
  // letter page of the jewish or inner lens cites a work whose registry `tradition` is `western`, in its front matter
  // or in the provenance line of its built page.
  test('no Cabalá or Jasidismo page cites a work of the western tradition', () => {
    const seg = { es: { tree: 'arbol', inner: 'jasidismo' }, en: { tree: 'tree', inner: 'hasidism' } } as const;
    const pages = entries().filter((e) => (e?.kind === 'sefirah' || e?.kind === 'letter') && (e.lens === 'jewish' || e.lens === 'inner'));
    expect(pages.length).toBeGreaterThan(0);
    const cited = pages.flatMap((e) => (e.sources ?? []).filter((s) => workById(s.work).tradition === 'western').map((s) => `${e.id} (${e.lens}, ${e.lang}): ${s.work}`));
    expect(cited).toEqual([]);
    const western = loadWorks().filter((w) => w.tradition === 'western');
    expect(western.length).toBeGreaterThan(0);
    for (const e of pages) {
      const lang = e.lang as 'es' | 'en';
      const slug = (names as Record<string, Record<'es' | 'en', { slug: string }>>)[e.id!][lang].slug;
      const page = join(outDir, lang, seg[lang].tree, slug, e.lens === 'inner' ? seg[lang].inner : '', 'index.html');
      expect(existsSync(page), page).toBe(true);
      const provenance = readFileSync(page, 'utf8').match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${page} has no provenance line`).toBeDefined();
      for (const w of western) expect(provenance, `${page} cites ${w.id}`).not.toContain(w.title[lang]);
    }
  });
});
