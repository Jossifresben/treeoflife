// The fixtures site built in preview mode (setup.ts), and what both builds share: the walk, the first-visit redirect,
// the scripts each page ships and the header controls.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import { cameFromSite, homeShouldRedirect } from '../../src/lib/walk-progress';
import { memStorage, readOnlyStorage, throwingStorage } from '../helpers/storage';
import { dots, END, existsPreview, html, htmlFiles, htmlPreview, nodeAndAboutPages, outs, read, scenes, themeScripts } from './helpers';

describe('preview', () => {
  test('draft page present with banner', () => expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('data-draft'));
  test('half-approved pair present', () => {
    expect(existsPreview('es/arbol/guevura/index.html')).toBe(true);
    expect(existsPreview('en/tree/gevurah/index.html')).toBe(true);
  });
  test('chapter with a draft section is present and lists it', () => {
    expect(htmlPreview('en/story/walk-2/index.html')).toContain('Section w2-a en');
  });
  test('the walk counts every chapter in the build; the last one ends on the tree', () => {
    const one = htmlPreview('en/story/walk-1/index.html');
    const two = htmlPreview('en/story/walk-2/index.html');
    expect(dots(one).map((d) => d.current)).toEqual([true, false]);
    expect(dots(two)).toEqual([
      { href: '/en/story/walk-1/', label: 'Chapter 1 of 2', current: false },
      { href: '/en/story/walk-2/', label: 'Chapter 2 of 2', current: true },
    ]);
    expect(one).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/story\/walk-2\/"/);
    expect(one).not.toMatch(END);
    expect(two).toMatch(/<a[^>]*rel="prev"[^>]*href="\/en\/story\/walk-1\/"/);
    expect(two).toMatch(/<a[^>]*rel="next"[^>]*href="\/en\/"/);
    expect(two).toMatch(END);
  });
  test('the walk bar at the top carries the way on: previous, the dots, next and skip, before the text', () => {
    const one = htmlPreview('en/story/walk-1/index.html');
    const two = htmlPreview('en/story/walk-2/index.html');
    const bar = (h: string) => {
      const m = h.match(/<div class="walk-bar"[^>]*>([\s\S]*?)<div class="walk">/);
      if (!m) throw new Error('no walk bar before the text');
      return m[1];
    };
    const b2 = bar(two);
    expect(b2).toMatch(/<nav[^>]*aria-label="Chapters"/);
    expect(b2).toMatch(/<a[^>]*href="\/en\/story\/walk-1\/"[^>]*aria-label="Previous chapter: Chapter walk-1 en"/);
    expect(b2).toMatch(/<a[^>]*href="\/en\/"[^>]*aria-label="Next: the tree"/);
    expect(b2).toMatch(/<ol[^>]*class="walk-dots"/);
    expect(b2).toContain('Chapter 2 of 2');
    expect(b2).toMatch(/data-skip[^>]*href="\/en\/"/);
    const b1 = bar(one);
    expect(b1).toMatch(/<a[^>]*href="\/en\/story\/walk-2\/"[^>]*aria-label="Next chapter: Chapter walk-2 en"/);
    expect(b1).not.toMatch(/<a[^>]*aria-label="Previous chapter/);
    expect(bar(htmlPreview('es/relato/walk-2/index.html'))).toMatch(/aria-label="Capítulo anterior: Chapter walk-1 es"/);
    // One set of dots per page; the end of the chapter keeps previous and next with their titles.
    expect(two.match(/class="walk-dots"/g)).toHaveLength(1);
    expect(two).toMatch(/<nav class="walk-nav"[\s\S]*rel="prev"[^>]*href="\/en\/story\/walk-1\/"/);
  });
  test('a chapter with unfold and body sections carries those scenes, in that order', () =>
    expect(scenes(htmlPreview('en/story/walk-2/index.html'))).toEqual(['unfold', 'body']));
  test('unfold: seven steps, the last one shown without JS, each labelled with its Hebrew term', () => {
    const h = htmlPreview('en/story/walk-2/index.html');
    const steps = [...h.matchAll(/<div class="unfold-step( is-current)?" data-step="(\d)"/g)].map((m) => [Number(m[2]), !!m[1]]);
    expect(steps).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => [n, n === 6]));
    expect(h).toMatch(/Tzimtzum, the withdrawal[\s\S]*?<span lang="he" dir="rtl">צמצום<\/span>/);
    expect(h).toMatch(/The breaking of the vessels, Shevirat ha-kelim[\s\S]*?<span lang="he" dir="rtl">שבירת הכלים<\/span>/);
    for (const he of ['אצילות', 'בריאה', 'יצירה', 'עשיה']) expect(h).toContain(`<span lang="he" dir="rtl">${he}</span>`);
    expect(htmlPreview('es/relato/walk-2/index.html')).toContain('Los cuatro mundos');
  });
  test('body maps: two figures with their regions, sefirah names from names.json', () => {
    const en = htmlPreview('en/story/walk-2/index.html');
    const es = htmlPreview('es/relato/walk-2/index.html');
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
    for (const h of [htmlPreview('en/story/walk-2/index.html'), htmlPreview('es/relato/walk-2/index.html')]) {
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
    const pages = (['es/relato', 'en/story'] as const).flatMap((d) => htmlFiles(join(outs[m], d)));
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

  test('empty working storage goes to chapter 1', () => expect(run(() => memStorage())).toBe('/es/relato/walk-1/'));
  test('stored progress stays on the tree', () => expect(run(() => progress({ chapter: 1, total: 1 }))).toBeNull());
  test('a localStorage getter that throws stays on the tree', () =>
    expect(run(() => { throw new Error('SecurityError'); })).toBeNull());
  test('it decides exactly as cameFromSite, for a first visit with empty storage', () => {
    const referrers: Array<[string, string]> = [
      ['no referrer', ''], ['an external site', 'https://other.example/es/arbol/jesed/'], ['the root redirect', `${ORIGIN}/`],
      ['a node page', `${ORIGIN}/es/arbol/jesed/`], ['about', `${ORIGIN}/en/about/`], ['the other language’s home', `${ORIGIN}/en/`],
      ['a look-alike host', 'https://tree.example.evil.test/es/'], ['malformed', 'ht!tp:// not a url'], ['a path that only starts like one', `${ORIGIN}/espanol/`],
    ];
    for (const [name, r] of referrers) {
      expect(run(() => memStorage(), r) === null, name).toBe(cameFromSite(r, ORIGIN));
      expect(() => cameFromSite(r, ORIGIN), name).not.toThrow();
    }
    expect(run(() => memStorage(), `${ORIGIN}/es/arbol/jesed/`)).toBeNull();
    expect(run(() => memStorage(), `${ORIGIN}/`)).toBe('/es/relato/walk-1/');
    expect(run(() => memStorage(), '')).toBe('/es/relato/walk-1/');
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

describe.each(['production', 'preview'] as const)('scripts in %s', (m) => {
  test('every sefirah, letter and about page ships exactly one script: the inline theme script', () => {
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

// The last page read (src/lib/last-page.ts): every walk chapter, tree page and About names itself in <meta name="tol:last">
// before the theme script, which stores it; the home and the 404 page do not. The home carries the hidden link.
describe.each(['production', 'preview'] as const)('the last page read in %s', (m) => {
  const meta = (p: string) => read(m, p).match(/<meta name="tol:last" content="([^"]*)">/)?.[1];
  test('each page names itself, a tree page with its lens; the home and the 404 page do not', () => {
    expect(meta('en/tree/chesed/hasidism/index.html')).toBe('hesed inner en · Hasidism');
    expect(meta('es/arbol/jesed/index.html')).toBe('hesed jewish es · Cabalá');
    expect(meta('en/story/walk-1/index.html')).toBeTruthy();
    expect(meta('en/about/index.html')).toBe('About en');
    expect(meta('en/index.html')).toBeUndefined();
    expect(meta('404.html')).toBeUndefined();
    const head = read(m, 'en/tree/chesed/index.html').split('</head>')[0];
    expect(head.indexOf('<meta name="tol:last"')).toBeLessThan(head.indexOf('tol:theme'));
  });
  test('the home carries the link hidden, with its text and the walk to leave out', () => {
    const p = read(m, 'en/index.html').match(/<p class="last-page"[^>]*>/)![0];
    expect(p).toMatch(/\shidden[\s>]/);
    expect(p).toContain('data-text="Continue where you left off: {page}"');
    expect(p).toContain('data-walk="/en/story/"');
  });
});

describe.each(['production', 'preview'] as const)('the header controls in %s', (m) => {
  const header = (p: string) => read(m, p).match(/<header[\s\S]*?<\/header>/)![0];
  const link = (h: string) => h.match(/<a [^>]*\bhreflang="[^"]*"[^>]*>[\s\S]*?<\/a>/)![0];
  test.each([
    ['en/tree/chesed/index.html', '/es/arbol/jesed/', 'es', 'Español', 'ES'],
    ['es/arbol/jesed/index.html', '/en/tree/chesed/', 'en', 'English', 'EN'],
    ['en/about/index.html', '/es/acerca/', 'es', 'Español', 'ES'],
    ['es/acerca/index.html', '/en/about/', 'en', 'English', 'EN'],
    ['en/story/walk-1/index.html', '/es/relato/walk-1/', 'es', 'Español', 'ES'],
    ['es/relato/walk-1/index.html', '/en/story/walk-1/', 'en', 'English', 'EN'],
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
    for (const p of ['en/tree/chesed/index.html', 'en/about/index.html', 'en/story/walk-1/index.html', 'en/index.html']) {
      const h = read(m, p);
      expect(h.match(/hreflang=/g), p).toHaveLength(1);
    }
  });
});
