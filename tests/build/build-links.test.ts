// Both fixtures builds: no third-party requests, every internal link resolves, and what the header, footer and Sources
// page carry.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { t } from '../../src/lib/i18n';
import { brokenLinks } from '../../src/lib/links';
import { filesWith, outs, read } from './helpers';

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
    // EB Garamond (Latin and Latin Extended, roman and italic) and Frank Ruhl Libre (Hebrew): nothing else.
    expect(new Set(urls)).toEqual(new Set([
      ...['latin', 'latin-ext'].flatMap((s) => ['normal', 'italic'].map((st) => `/fonts/eb-garamond-${s}-wght-${st}.woff2`)),
      '/fonts/frank-ruhl-libre-hebrew-wght-normal.woff2',
    ]));
    for (const u of urls) expect(existsSync(join(outs[m], u)), u).toBe(true);
  });
});

describe.each(['production', 'preview'] as const)('links and sources in %s', (m) => {
  test(`every internal href resolves`, () => expect(brokenLinks(outs[m])).toEqual([]));
  test('the About page ends with the source lists: Pardes Rimonim once, and the fixed sources', () => {
    const h = read(m, 'en/about/index.html');
    expect(h.indexOf('About body (en).')).toBeLessThan(h.indexOf('<h2>Works cited</h2>'));
    expect(h.match(/Pardes Rimonim/g)).toHaveLength(1);
    for (const s of ['zohar.digital', 'Wikisource', 'Wikidata', 'Natural Earth']) expect(h).toContain(s);
    expect(read(m, 'es/acerca/index.html')).toContain('Pardes Rimonim');
  });
  test('every page has a header with the title linking home and the main links, in its language', () => {
    const header = (p: string) => read(m, p).match(/<header class="site-header"[\s\S]*?<\/header>/)?.[0] ?? '';
    const cases: Array<[string, string, string, string[]]> = [
      ['en/tree/chesed', '/en/', 'Tree of Life', ['Story', 'Tree', 'About']],
      ['en/about', '/en/', 'Tree of Life', ['Story', 'Tree', 'About']],
      ['en/story/walk-1', '/en/', 'Tree of Life', ['Story', 'Tree', 'About']],
      ['es/arbol/jesed', '/es/', 'Árbol de la Vida', ['Relato', 'Árbol', 'Sobre el sitio']],
      ['es/acerca', '/es/', 'Árbol de la Vida', ['Relato', 'Árbol', 'Sobre el sitio']],
      ['es/relato/walk-1', '/es/', 'Árbol de la Vida', ['Relato', 'Árbol', 'Sobre el sitio']],
    ];
    for (const [page, home, title, names] of cases) {
      const h = header(`${page}/index.html`);
      expect(h, page).toMatch(new RegExp(`<a class="site-title" href="${home}"[^>]*><svg class="site-mark"[^>]*aria-hidden="true"[\\s\\S]*?</svg><span>${title}</span></a>`));
      expect([...h.matchAll(/<nav[^>]*>([\s\S]*?)<\/nav>/g)][0][1].match(/<a [^>]*>([^<]*)<\/a>/g)!.map((a) => a.replace(/<[^>]+>/g, '')), page).toEqual(names);
      expect(h, page).toMatch(new RegExp(`<a href="${home}"[^>]*>${names[1]}</a>`));
    }
  });
  // Jossi's brand mark (2026-12-06): the favicon set and the manifest are linked from every page and shipped at the root.
  test('every page links the favicon set and manifest, and the files ship', () => {
    for (const page of ['en/index.html', 'es/arbol/jesed/index.html', 'en/about/index.html']) {
      const head = read(m, page).match(/<head>[\s\S]*?<\/head>/)![0];
      for (const tag of ['<link rel="icon" href="/favicon.ico" sizes="48x48">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="/apple-touch-icon.png">', '<link rel="manifest" href="/site.webmanifest">']) expect(head, page).toContain(tag);
    }
    for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest']) expect(existsSync(join(outs[m], f)), f).toBe(true);
    const manifest = JSON.parse(readFileSync(join(outs[m], 'site.webmanifest'), 'utf8')) as { icons: Array<{ src: string }> };
    for (const { src } of manifest.icons) expect(existsSync(join(outs[m], src)), src).toBe(true);
  });
  test('the header’s Story link goes to chapter 1, About to its page, and no link to a Sources page is left', () => {
    const h = read(m, 'en/tree/chesed/index.html').match(/<header[\s\S]*?<\/header>/)![0];
    expect(h).toContain('href="/en/story/walk-1/"');
    expect(h).not.toContain('href="/en/sources/"');
    expect(h).toContain('href="/en/about/"');
    expect(read(m, 'es/arbol/jesed/index.html').match(/<header[\s\S]*?<\/header>/)![0]).toContain('href="/es/relato/walk-1/"');
  });
  test('the header marks the current section and needs no script', () => {
    const cur = (p: string) => read(m, p).match(/<header[\s\S]*?<\/header>/)![0].match(/<a [^>]*aria-current="page"[^>]*>([^<]*)</)?.[1];
    expect(cur('en/tree/chesed/index.html')).toBe('Tree');
    expect(cur('en/story/walk-1/index.html')).toBe('Story');
    expect(cur('en/about/index.html')).toBe('About');
    expect(read(m, 'en/tree/chesed/index.html').match(/<header[\s\S]*?<\/header>/)![0]).not.toMatch(/data-home|<script/);
  });
  test('the footer nav has its own label, apart from the header’s', () => {
    const h = read(m, 'en/tree/chesed/index.html');
    expect(h).toMatch(/<footer>[\s\S]*<nav aria-label="About and sources">/);
    expect(h).toMatch(/<header[\s\S]*<nav aria-label="Main">/);
    expect(read(m, 'es/arbol/jesed/index.html')).toMatch(/<footer>[\s\S]*<nav aria-label="Sobre el sitio y fuentes">/);
  });
  test('the licence name links to the licence in the footer and the Zohar block, in both languages', () => {
    const en = 'href="https://creativecommons.org/licenses/by-sa/4.0/"';
    const es = 'href="https://creativecommons.org/licenses/by-sa/4.0/deed.es"';
    for (const [file, href] of [['en/about', en], ['en/tree/chesed', en], ['es/acerca', es], ['es/arbol/jesed', es]] as const)
      expect(read(m, `${file}/index.html`), file).toMatch(new RegExp(`<a ${href.replace(/[.]/g, '\\.')}[^>]*>CC BY-SA 4\\.0</a>`));
    const zoharNote = (h: string) => h.match(/<p class="zohar-note">[\s\S]*?<\/p>/)![0];
    expect(zoharNote(read(m, 'en/tree/chesed/index.html'))).toContain(`<a ${en}`);
    expect(zoharNote(read(m, 'es/arbol/jesed/index.html'))).toContain(`<a ${es}`);
  });
  // The footer names the editor with no label, and shows his iD bare, «ORCID 0009-…», the whole of it a link to the
  // ORCID record (Jossi, 2026-12-06).
  test('the site editor and his ORCID iD appear in every footer, in both languages', () => {
    const line = 'Jossi Fresco · <a href="https://orcid.org/0009-0000-2026-0836">ORCID 0009-0000-2026-0836</a>';
    const footer = (h: string) => h.match(/<footer>[\s\S]*?<\/footer>/)![0];
    for (const file of ['en/tree/chesed', 'en/about', 'es/arbol/jesed', 'es/acerca']) {
      const f = footer(read(m, `${file}/index.html`));
      expect(f, file).toContain(line);
      expect(f, file).not.toMatch(/Site editor|Editor del sitio/);
    }
  });
  // The DOI badge (DoiBadge.astro) links to the DOI CITATION.cff gives, in every footer, with its title in the page's language.
  test('every footer carries the DOI badge, linking to the DOI in CITATION.cff', () => {
    const doi = /^doi:\s*"?([^"\n]+)"?/m.exec(readFileSync('CITATION.cff', 'utf8'))![1];
    const footer = (h: string) => h.match(/<footer>[\s\S]*?<\/footer>/)![0];
    for (const [file, title] of [['en/tree/chesed', 'To cite this site'], ['en/about', 'To cite this site'], ['es/arbol/jesed', 'Para citar este sitio'], ['es/acerca', 'Para citar este sitio']] as const) {
      const f = footer(read(m, `${file}/index.html`));
      expect(f, file).toMatch(new RegExp(`<a class="doi-badge" href="https://doi\\.org/${doi.replace(/[.]/g, '\\.')}" title="${title}[^"]*">`));
      expect(f, file).toContain(`<span class="doi-badge-value">${doi}</span>`);
    }
  });
  test('the About page also lists the works its data files cite, once each', () => {
    const h = read(m, 'en/about/index.html');
    // Registry titles, not ids; Kircher's plate cites both layouts, so he appears once. The Crowley attributions are listed too.
    expect(h.match(/Oedipus Aegyptiacus, vol\. II/g)).toHaveLength(1);
    expect(h).toContain('777 (Liber 777)');
    expect(h).not.toContain('kircher-oedipus');
    // authors come in the page's language (Etz Chaim is cited by a fixture that only the preview build publishes)
    if (m === 'preview') {
      expect(h).toContain('Chaim Vital');
      expect(read(m, 'es/acerca/index.html')).toContain('Jaim Vital');
    }
    expect(read(m, 'es/acerca/index.html')).toContain('Oedipus Aegyptiacus, vol. II');
    // body.json's works appear once a published section uses the body scene: in the preview build, not in production.
    expect(h.includes('Tikkunei ha-Zohar')).toBe(m === 'preview');
    expect(h.includes('Rudolf Steiner, GA 353')).toBe(m === 'preview');
    expect(h).not.toContain('steiner-ga-353');
  });
  // Ruling R15 (spec §8.5): the About page says who translated the quoted lines that are not Bible verses. Jossi,
  // 2026-12-06: «soften the editor-checks line»: under R52 pages are approved, and the translations are not all checked yet.
  test('the About page states that non-Bible quotes carry a model translation, in both languages', () => {
    const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ');
    expect(text(read(m, 'en/about/index.html'))).toContain(t('en', 'sources.translations'));
    expect(text(read(m, 'es/acerca/index.html'))).toContain(t('es', 'sources.translations'));
    expect(t('en', 'sources.translations')).toBe("Quoted lines that are not Bible verses carry a translation made by a language model from the original. The site's editor approves each page before it is published, but not every translation has yet been checked line by line.");
    expect(t('es', 'sources.translations')).toBe('Las citas que no son versículos de la Biblia llevan una traducción hecha por un modelo de lenguaje a partir del original. El editor del sitio aprueba cada página antes de publicarla, pero todavía no todas las traducciones se han revisado línea por línea.');
  });
  // Jossi, 2026-12-06: the Zohar line drops «Ningún especialista las ha revisado» and the zohar-symbols commit
  // (SNAPSHOT.md keeps it in the repository); it still says the passages are model translations.
  test('the About page says the Zohar passages are model translations from zohar.digital, without the snapshot commit', () => {
    expect(t('en', 'sources.zohar.text')).toBe('The Zohar passages and their interpretations shown on this site are model translations from zohar.digital.');
    expect(t('es', 'sources.zohar.text')).toBe('Los pasajes del Zohar y sus interpretaciones que se muestran en este sitio son traducciones de modelo tomadas de zohar.digital.');
    for (const f of ['en/about', 'es/acerca']) {
      expect(read(m, `${f}/index.html`)).not.toContain('20f2897cc62cb23ee1f7839e7372dff5a803c243');
      expect(read(m, `${f}/index.html`)).not.toMatch(/especialista|Specialists/);
    }
  });
  test('every page carries the licence line; About, which holds the sources, is linked where published', () => {
    expect(read(m, 'en/about/index.html')).toMatch(/CC BY-SA 4\.0<\/a>, except where noted/);
    expect(read(m, 'es/acerca/index.html')).toMatch(/CC BY-SA 4\.0<\/a>, salvo indicaci/);
    expect(read(m, 'en/index.html')).not.toContain('href="/en/sources/"');
    expect(read(m, 'en/index.html')).toContain('href="/en/about/"');
  });
  // The Sources page's old addresses, cited in releases 1.0.0 and 1.0.1, lead to About; the chapters' old addresses
  // (/es/camino/, /en/walk/, cited in 1.1.0) lead to the same chapter under /es/relato/ and /en/story/ (Netlify reads _redirects).
  test('the old Sources and walk addresses redirect to their new places', () => {
    const rules = readFileSync(join(outs[m], '_redirects'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
    expect(rules).toEqual([['/es/fuentes', '/es/acerca/', '301'], ['/en/sources', '/en/about/', '301'],
      ['/es/camino/*', '/es/relato/:splat', '301'], ['/en/walk/*', '/en/story/:splat', '301']]);
  });
});
