// The English twins on the real preview build (Plan 2b, Task 7; review focus 5, "a twin that can't be reached"). Each
// English page is built, its header's language link goes to its Spanish twin, and the Spanish twin's comes back. A
// section has no page of its own: it is built into its chapter's page, so its chapter pair is what links. The URLs are
// computed from the front matter with the site's own route helpers (src/lib/routes.ts), not read off the build.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import { chapterUrl, nodeUrl, type Lens } from '../../src/lib/routes';
import { readPages, twinOf, type Page } from '../helpers/twins';
import { builds } from './helpers';

type Lang = 'es' | 'en';
const slug = (p: Page) => (p.front as { slug?: string }).slug;
const nameSlug = (id: string, l: Lang) => (names as Record<string, Record<Lang, { slug: string }>>)[id][l].slug;

/** The URL the page is built at: its own, or, for a section, its chapter's. */
function urlOf(p: Page, all: Page[], l: Lang): string {
  const f = p.front;
  if (f.kind === 'sefirah' || f.kind === 'letter') return nodeUrl(l, nameSlug(f.id!, l), f.lens as Lens);
  if (f.kind === 'chapter') return chapterUrl(l, slug(p)!);
  if (f.kind === 'page') return `/${l}/${slug(p)!}/`;
  const chapter = all.find((c) => c.front.kind === 'chapter' && c.front.id === f.chapter);
  if (!chapter) throw new Error(`${p.file}: no chapter "${f.chapter}"`);
  return chapterUrl(l, slug(chapter)!);
}

// The header's language link (Header.astro: the anchor to `alt`, with hreflang the other language).
const languageLink = (h: string, other: Lang) => {
  const header = h.match(/<header class="site-header"[\s\S]*?<\/header>/)?.[0] ?? '';
  const a = header.match(new RegExp(`<a\\b[^>]*\\bhreflang="${other}"[^>]*>`))?.[0];
  return a?.match(/\bhref="([^"]*)"/)?.[1];
};

describe('the English twins on the real preview build', () => {
  const b = builds['real-preview'];
  const es = readPages('es');
  const en = readPages('en');
  const file = (url: string) => join(b.dir, url, 'index.html');
  const page = (url: string) => readFileSync(file(url), 'utf8');

  test('the real preview build succeeds', () => expect(b.status, b.output).toBe(0));

  test('every English page is built, its language link goes to its Spanish twin, and the twin’s comes back', () => {
    // 56, the 22 Hermetic and the 22 Kabbalah letter entries, the About page and chapter 5’s 16 (2026-12-06); then the
    // Who's who page and its 27 person entries (whos-who plan, Task 4); then Ezra and Azriel of Girona (2026-12-07); then
    // chapter 2's «Names in a verse» (2026-12-09).
    expect(en).toHaveLength(148);
    const problems = en.flatMap((p) => {
      // A person entry has no page of its own; people-links.test.ts checks it on the Who's who page.
      if (p.front.kind === 'person') return [];
      const twin = twinOf(p, es);
      if (!twin) return [`${p.file}: no Spanish twin`];
      const [enUrl, esUrl] = [urlOf(p, en, 'en'), urlOf(twin, es, 'es')];
      const out: string[] = [];
      if (!existsSync(file(enUrl))) out.push(`${p.file}: ${enUrl} is not built`);
      if (!existsSync(file(esUrl))) out.push(`${twin.file}: ${esUrl} is not built`);
      if (out.length) return out;
      const [enH, esH] = [page(enUrl), page(esUrl)];
      if (languageLink(enH, 'es') !== esUrl) out.push(`${enUrl}: the language link goes to ${languageLink(enH, 'es')}, not ${esUrl}`);
      if (languageLink(esH, 'en') !== enUrl) out.push(`${esUrl}: the language link goes to ${languageLink(esH, 'en')}, not ${enUrl}`);
      if (p.front.kind === 'section') {
        const at = `data-section="${p.front.id}"`;
        if (!enH.includes(at)) out.push(`${enUrl}: the section ${p.front.id} is not on its chapter's page`);
        if (!esH.includes(at)) out.push(`${esUrl}: the section ${p.front.id} is not on its chapter's page`);
      }
      return out;
    });
    expect(problems).toEqual([]);
  });

  // A check on the check: the slugs differ between the languages (Jesed and Chesed, Diez luces and Ten lights), so a
  // link that stayed in its own language could not pass.
  test('the language links cross languages: Chesed (Hasidism) and the chapter Ten lights', () => {
    expect(languageLink(page('/en/tree/chesed/hasidism/'), 'es')).toBe('/es/arbol/jesed/jasidismo/');
    expect(languageLink(page('/es/arbol/jesed/jasidismo/'), 'en')).toBe('/en/tree/chesed/hasidism/');
    expect(languageLink(page('/en/story/ten-lights/'), 'es')).toBe('/es/relato/diez-luces/');
    expect(languageLink(page('/es/relato/diez-luces/'), 'en')).toBe('/en/story/ten-lights/');
  });
});
