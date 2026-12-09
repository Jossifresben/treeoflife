// The fixtures site built in production mode (setup.ts): only approved pairs publish, and what each page carries.
import { readFileSync } from 'node:fs';
import { ERAS, eraDateLabel, eraIndex } from '../../src/lib/eras';
import { describe, expect, test } from 'vitest';
import places from '../../src/data/places.json';
import { t } from '../../src/lib/i18n';
import { type LabelAnchor, labelAnchor, project, STRETCH, VIEW, VIEWBOX } from '../../src/lib/map';
import { PHONE, READING_LINE, READING_LINE_PHONE } from '../../src/components/walk';
import { dataAttr, decode, dots, END, exists, filesWith, html, order, outs, scenes, themeScripts, visualOf } from './helpers';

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
    expect(html('es/relato/walk-1/index.html')).toContain('Chapter walk-1 es');
    expect(html('en/story/walk-1/index.html')).toContain('Chapter walk-1 en');
  });
  test('chapter lists its sections in order', () => {
    const h = html('en/story/walk-1/index.html');
    expect(h.indexOf('Section w1-a en')).toBeGreaterThan(-1);
    expect(h.indexOf('Section w1-b en')).toBeGreaterThan(h.indexOf('Section w1-a en'));
  });
  test('chapter with a half-approved section is absent', () => {
    expect(exists('es/relato/walk-2/index.html')).toBe(false);
    expect(exists('en/story/walk-2/index.html')).toBe(false);
  });
  test('chapter lists published sections in order', () => expect(order(html('es/relato/walk-1/index.html'))).toEqual(['w1-a', 'w1-b', 'w1-c']));
  test('each section carries its visual as JSON, or null', () => {
    const h = html('en/story/walk-1/index.html');
    expect(visualOf(h, 'w1-a')).toEqual({ kind: 'tree', show: ['keter', 'hokhmah', 'binah', 'aleph'], highlight: ['hokhmah'], layout: 'kircher' });
    expect(visualOf(h, 'w1-b')).toEqual({ kind: 'scene', scene: 'map' });
    expect(h).toMatch(/<div data-visual="null">/);
  });
  test('the chapter and each section carry the provenance line: label, period, sources', () => {
    for (const [file, lang, where] of [['en/story/walk-1', 'en', 'Where this comes from:'], ['es/relato/walk-1', 'es', 'De dónde viene esto:']] as const) {
      const h = html(`${file}/index.html`);
      expect(h.match(/<aside class="provenance">/g), file).toHaveLength(4); // the chapter and its three sections
      expect(h.match(new RegExp(`${where} Zohar`, 'g')), file).toHaveLength(4);
      expect(h, file).toContain(`>${t(lang, 'label.tradition')}</span> <span class="period md">Medieval`);
      const chapter = h.slice(0, h.indexOf('data-section="w1-a"'));
      expect(chapter, file).toMatch(/Body of chapter walk-1[\s\S]*<aside class="provenance">/);
    }
  });
  test('an authorial section is a set-apart card with the signature and its label; others are not', () => {
    for (const [file, lang] of [['en/story/walk-1', 'en'], ['es/relato/walk-1', 'es']] as const) {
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
  test('scenes render without JS', () => expect(html('es/relato/walk-1/index.html')).toMatch(/data-scene="map"[\s\S]*<svg/));
  test('the pane holds the tree, then only the scenes the chapter uses, none hidden', () => {
    const h = html('en/story/walk-1/index.html');
    expect(scenes(h)).toEqual(['map']);
    expect(h).toMatch(/<div[^>]*class="walk-pane"[^>]*>\s*<div[^>]*data-tree-mount="manual"[\s\S]*<div[^>]*data-scene="map"/);
    expect(h).not.toMatch(/<[^>]*data-scene="[a-z]+"[^>]*\bhidden\b/);
  });
  test('the map: the land narrowed to 40°N, each place at its projected point, names and eras in the page language, the credit', () => {
    const en = html('en/story/walk-1/index.html');
    const es = html('es/relato/walk-1/index.html');
    expect(en).toContain(`<svg class="map-svg" viewBox="${VIEWBOX}"`);
    expect(en).toMatch(new RegExp(`<g class="map-land" transform="scale\\(${STRETCH} 1\\)">\\s*<path d="M`));
    for (const p of places as Array<(typeof places)[number] & { label?: Partial<LabelAnchor> & { named?: false } }>) {
      const point = project(p.lon, p.lat);
      const [x, y] = point.map((v, i) => +(v / [VIEW.width, VIEW.height][i] * 100).toFixed(2));
      const { side, level } = labelAnchor(point, p.label);
      const li = en.match(new RegExp(`<li[^>]*data-qid="${p.qid}"[^>]*>[\\s\\S]*?</li>`))?.[0] ?? '';
      expect(li, p.qid).toContain(`left:${x}%`);
      expect(li, p.qid).toContain(`top:${y}%`);
      expect(li, p.qid).toContain(`data-side="${side}" data-level="${level}"`);
      expect(li, p.qid).toContain(p.name.en);
      expect(li, p.qid).toContain(`data-era="${eraIndex(p.era)}"`);
      expect(es, p.qid).toContain(p.name.es);
      // A dot set to go unnamed (places.src.json) keeps its name for screen readers only.
      if (p.label?.named === false) expect(li, p.qid).toMatch(/data-named="false"[\s\S]*<span class="map-name visually-hidden">/);
      else expect(li, p.qid).not.toContain('visually-hidden');
    }
    expect(places.some((p) => (p as { label?: { named?: boolean } }).label?.named === false)).toBe(true);
    expect(en).toContain('Map: Natural Earth');
    expect(es).toContain('Mapa: Natural Earth');
  });
  // Chapter 5 (2026-12-06): under the map, the eras in walk order, each with its name and the date its record gives.
  test('the map: the eras strip, in order, with names and dates in the page language; no place has a state without JS', () => {
    for (const [lang, file] of [['en', 'en/story/walk-1/index.html'], ['es', 'es/relato/walk-1/index.html']] as const) {
      const h = html(file);
      const strip = h.match(/<ol class="map-eras"[^>]*>([\s\S]*?)<\/ol>/)?.[1] ?? '';
      const items = [...strip.matchAll(/<li data-era="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)];
      expect(items.map((m) => Number(m[1])), lang).toEqual(ERAS.map((_, i) => i));
      ERAS.forEach((e, i) => {
        expect(decode(items[i][2]), `${lang} ${e.id}`).toContain(e.name[lang]);
        const d = eraDateLabel(e.id, lang);
        if (d) expect(decode(items[i][2]), `${lang} ${e.id}`).toContain(d);
      });
      expect(h, lang).not.toMatch(/data-state=/);
      expect(h, lang).not.toMatch(/aria-current="step"/);
    }
  });
  test('the eras strip stays inside the pane on a phone: it wraps or scrolls', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const rule = css.match(/\.map-eras\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/flex-wrap:\s*wrap|overflow-x:\s*auto/);
  });
  test('live, the text leaves room after the last section, more than the reading line’s distance from the bottom', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const room = css.match(/\.walk-page\[data-live\] \.walk-text\{[^}]*padding-bottom:(\d+)vh/);
    expect(room, 'a padding-bottom in vh on the live walk text').not.toBeNull();
    const fromBottom = Number(READING_LINE.match(/^-?\d+% \S+ -(\d+)% /)![1]);
    expect(Number(room![1])).toBeGreaterThan(fromBottom);
  });
  // On phones the pane holds the top of the screen under the bar and the text scrolls under it. The tree was too small
  // there at 40% of the screen (Jossi, 2026-12-07: «on mobile we could make the tree bigger»), so the pane takes more
  // than half; the reading line moves down with it, into the upper part of the text, or a section would set the pane
  // while still hidden behind it.
  test('on phones the pane takes more than half the screen, and the reading line sits just under it', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const pane = Number(css.match(/\.walk-page\{--walk-bar:3rem;--pane:(\d+)svh\}/)?.[1]);
    expect(pane, 'the phone pane, in svh').toBeGreaterThanOrEqual(50);
    // The bar is 3rem: 7.5% of a short phone 640px tall.
    const paneEnd = pane + 7.5;
    const fromTop = Number(READING_LINE_PHONE.match(/^-(\d+)% /)![1]);
    expect(fromTop).toBeGreaterThan(paneEnd);
    expect(fromTop).toBeLessThanOrEqual(paneEnd + 10);
    const fromBottom = Number(READING_LINE_PHONE.match(/^-?\d+% \S+ -(\d+)% /)![1]);
    const room = Number(css.match(/\.walk-page\[data-live\] \.walk-text\{[^}]*padding-bottom:(\d+)vh/)![1]);
    expect(room).toBeGreaterThan(fromBottom);
    // walk.ts picks the phone line with the same query walk.css uses to hold the pane in place.
    expect(css).toContain(`@media ${PHONE.replace(/ /g, '')}{.walk-page[data-live] .walk-pane{`);
  });
  test('on phones the running text is a tad larger than on a computer', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const base = Number(css.match(/:root\{[^}]*--text-base:([\d.]+)rem/)![1]);
    const phone = Number(css.match(/@media \(width<40rem\)\{:root\{--text-base:([\d.]+)rem\}\}/)?.[1]);
    expect(phone, 'a phone --text-base in rem').toBeGreaterThan(base);
    expect(phone).toBeLessThanOrEqual(base + 0.125);
  });
  // A letter page links the walk section that shows its tree (tree-links.ts). Live on a wide screen, that section must
  // land just above the reading line, so the line falls in it and the pane shows its visual: at the top of the screen, a
  // short section (Kircher's plate) left the line to the next one, and the pane showed the Hasidism map (Jossi, 2026-12-06).
  test('live on a wide screen, a section reached by its anchor lands just above the reading line', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    const margin = css.match(/\.walk-page\[data-live\] \.walk-text>section\{scroll-margin-top:(\d+)vh\}/);
    expect(margin, 'a scroll-margin-top in vh on the live walk sections, for wide screens').not.toBeNull();
    const fromTop = Number(READING_LINE.match(/^-(\d+)% /)![1]);
    expect(Number(margin![1])).toBeLessThan(fromTop);
    expect(Number(margin![1])).toBeGreaterThanOrEqual(fromTop - 10);
  });
  test('running text breaks only at need; only code may break anywhere', () => {
    const css = filesWith(outs.production, '.css').map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(css).toMatch(/main\{[^}]*overflow-wrap:break-word/);
    expect(css).not.toMatch(/main\{[^}]*overflow-wrap:anywhere/);
    expect(css).toMatch(/code\{[^}]*overflow-wrap:anywhere/);
  });
  test('the chapter pane is the bare tree, mounted by the walk', () => {
    const h = html('en/story/walk-1/index.html');
    expect(h).toMatch(/<div[^>]*data-tree-mount="manual"[^>]*>\s*<svg[^>]*class="tree-svg"/);
    expect(h).not.toMatch(/<div[^>]*\bdata-tree-lenses\b/);
    expect(h).not.toMatch(/<ul[^>]*\bdata-tree-list\b/);
    expect(h).toMatch(/<script[^>]*type="module"/);
  });
  test('a lone chapter is chapter 1 of 1 and ends on the tree', () => {
    const h = html('en/story/walk-1/index.html');
    expect(dots(h)).toEqual([{ href: '/en/story/walk-1/', label: 'Chapter 1 of 1', current: true }]);
    expect(dots(html('es/relato/walk-1/index.html'))[0].label).toBe('Capítulo 1 de 1');
    expect(h).not.toContain('rel="prev"');
    expect(h).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/"/);
    expect(h).toMatch(END);
  });
  test('home offers the story, and the continue line for each chapter', () => {
    expect(html('en/index.html')).toMatch(/data-continue-slot[^>]*>\s*<a href="\/en\/story\/walk-1\/">Read the story<\/a>/);
    expect(html('es/index.html')).toMatch(/data-continue-slot[^>]*>\s*<a href="\/es\/relato\/walk-1\/">Leer el relato<\/a>/);
    expect(dataAttr(html('es/index.html'), 'continue')).toEqual([{ href: '/es/relato/walk-1/', text: 'Seguir el relato (1/1)' }]);
  });
  test('about routes at its front-matter slug', () => {
    expect(html('es/acerca/index.html')).toContain('About es');
    expect(html('en/about/index.html')).toContain('About en');
  });
  // Jossi, 2026-12-06: «given that we list the paths and their letters, why not show the letters in the paths on the
  // diagram?». The home tree's root carries data-letters from the server, so the letters show without JS; the walk's
  // tree does not, and leaves them to its sections.
  test('the home tree shows each path’s letter; the walk’s tree leaves them to its sections', () => {
    const root = (h: string) => h.match(/<div class="tree[^"]*"[^>]*data-tree[^>]*>/)![0];
    for (const page of ['en/index.html', 'es/index.html']) {
      expect(root(html(page)), page).toMatch(/\sdata-letters(?:="")?[\s>]/);
      expect(html(page).match(/<text class="glyph"/g), page).toHaveLength(22);
    }
    expect(root(html('en/story/walk-1/index.html'))).toContain('data-tree-mount="manual"');
    expect(root(html('en/story/walk-1/index.html'))).not.toMatch(/\sdata-letters/);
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
    // The Hasidism lens gives the paths nothing (critique of 2026-12-09, item 1): its lines link nowhere.
    expect(lenses.inner.links.aleph).toBeNull();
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
    for (const lens of ['jewish', 'western'])
      for (const layout of ['gra', 'kircher'])
        for (const [id, { title }] of Object.entries<{ title: string }>(texts[lens][layout]))
          expect(title.match(/árbol de(l Gra| Kircher)/g), `${lens} ${layout} ${id}`).toHaveLength(1);
    // The Hasidism lens names no tree, letter or attribution on a path: only the two sefirot it joins.
    for (const layout of ['gra', 'kircher'])
      for (const [id, { title, line }] of Object.entries<{ title: string; line: string }>(texts.inner[layout])) {
        expect(title, `inner ${layout} ${id}`).toMatch(/^\S+ – \S+$/u);
        expect(line).toBe(title);
      }
  });
  test('the Hermetic lens names each path’s tarot card in its title and its list entry; the others do not', () => {
    for (const [lang, fool] of [['en', 'The Fool'], ['es', 'El Loco']] as const) {
      const texts = dataAttr(html(`${lang}/index.html`), 'texts');
      expect(texts.western.kircher.aleph.title).toContain(fool);
      expect(texts.western.kircher.aleph.tarot).toBe(fool);
      expect(texts.western.kircher.aleph.line).not.toContain(fool);
      expect(texts.western.kircher.tav.title).toContain(t(lang, 'tarot.world'));
      for (const lens of ['jewish', 'inner'])
        for (const layout of ['gra', 'kircher']) {
          expect(texts[lens][layout].aleph.title).not.toContain(fool);
          expect(texts[lens][layout].aleph.line).not.toContain(fool);
          expect(texts[lens][layout].aleph.tarot).toBeUndefined();
        }
    }
  });
  test('the server draws the Kabbalah texts, without a tarot name', () => {
    const h = html('en/index.html');
    expect(h).not.toMatch(/<(?:title|span class="line")>[^<]*The Fool/);
    // The list keeps an empty, hidden place for the card's name, which the island fills in italics in the Hermetic lens.
    expect(h).toMatch(/<span class="line">[^<]*<\/span><span class="tarot" hidden> · <i><\/i><\/span>/);
    expect(h).toMatch(/<title>Aleph\. In the Gra’s tree it joins Keter and Chokhmah and is attributed to Air\.<\/title>/);
  });
  test('language switch links to the same page in the other language', () => {
    expect(html('en/tree/chesed/index.html')).toContain('href="/es/arbol/jesed/"');
    expect(html('es/arbol/jesed/jasidismo/index.html')).toContain('href="/en/tree/chesed/hasidism/"');
    expect(html('es/relato/walk-1/index.html')).toContain('href="/en/story/walk-1/"');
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
    // The lens names (Jossi, 2026-12-06; the third renamed on 2026-12-09): Cabalá · Jasidismo · Cábala hermética /
    // Kabbalah · Hasidism · Hermetic Qabalah.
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
