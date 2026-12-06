// The Hermetic lens's letter entries (2026-12-06): Waite's book read from rendered Wikisource pages, the 22 entries in
// Spanish and English, and the window that shows one on the home tree (path-dialog.ts). The English entries' quotes are
// checked with every other English page (tests/content-english.test.ts); the Spanish ones are checked here.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildExcerpt, joinPageBreaks, wikisourceBookPage } from '../scripts/excerpt-lib.mjs';
import { entryFor } from '../src/components/path-dialog';
import kircher from '../src/data/layouts/kircher.json';
import letters from '../src/data/letters.json';
import { excerptPath, findQuote, type Excerpt } from '../src/lib/excerpts';
import { workById } from '../src/lib/works';
import { frontOf } from './helpers/content';

const NOW = '2026-12-06';
function fakeFetch(body: unknown) {
  const urls: string[] = [];
  const f = async (url: string) => {
    urls.push(url);
    return { ok: true, status: 200, statusText: 'OK', text: async () => JSON.stringify(body), json: async () => body };
  };
  return { f, urls };
}

describe("Waite's book, from rendered Wikisource pages", () => {
  const work = workById('waite-pictorial-key');
  const page = (html: string) => fakeFetch({ parse: { text: html } });

  test('a locus names a part of the book that works.json maps to a subpage', () => {
    expect(wikisourceBookPage('Part II, § 2 (The Magician)', 'The Pictorial Key to the Tarot', { 'Part II': 'Part 2' }))
      .toBe('The Pictorial Key to the Tarot/Part 2');
    expect(() => wikisourceBookPage('Part IV, § 1', 'The Pictorial Key to the Tarot', { 'Part II': 'Part 2' })).toThrow(/Part IV/);
  });

  test('a paragraph a page break split is joined again; one that ends a sentence is not', () => {
    expect(joinPageBreaks(['She has the lunar crown and', 'the scroll in her hands.', 'Next one.', 'A new paragraph.']))
      .toEqual(['She has the lunar crown and the scroll in her hands.', 'Next one.', 'A new paragraph.']);
    expect(joinPageBreaks(['It ends with a quote.”', 'lower case after it'])).toEqual(['It ends with a quote.”', 'lower case after it']);
  });

  test('the excerpt is the whole paragraph that holds the quote, rejoined across a page break, with the page as its url', async () => {
    const { f, urls } = page('<p>An earlier paragraph.</p><p>The card signifies the divine motive in man, and</p><p>reflects​ God.</p>');
    const e = await buildExcerpt({ work, locus: 'Part II, § 2 (The Magician)', quote: 'the divine motive in man', fetch: f, now: NOW });
    expect(e.text).toBe('The card signifies the divine motive in man, and reflects God.');
    expect(e.url).toBe('https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot/Part_2');
    expect(e.version).toBe('English Wikisource');
    expect(urls).toHaveLength(1);
    expect(new URL(urls[0]).searchParams.get('page')).toBe('The Pictorial Key to the Tarot/Part 2');
  });

  test('without --quote, or with a quote the page lacks, nothing is stored', async () => {
    await expect(buildExcerpt({ work, locus: 'Part III, § 3 (The Fool)', fetch: page('<p>x</p>').f, now: NOW })).rejects.toThrow(/--quote/);
    await expect(buildExcerpt({ work, locus: 'Part III, § 3 (The Fool)', quote: 'not on the page', fetch: page('<p>Folly, mania.</p>').f, now: NOW }))
      .rejects.toThrow(/not found/i);
  });
});

describe('the window on a path', () => {
  const keys = new Set(['western:aleph', 'western:bet', 'jewish:aleph']);
  test('opens only on a plain click, on a path with an entry in the lens: Hermetic entries in the Hermetic lens, Kabbalah entries in the Kabbalah and Hasidism lenses', () => {
    expect(entryFor({ lens: 'western', id: 'aleph', plain: true }, keys)).toBe('western:aleph');
    expect(entryFor({ lens: 'jewish', id: 'aleph', plain: true }, keys)).toBe('jewish:aleph');
    expect(entryFor({ lens: 'inner', id: 'aleph', plain: true }, keys)).toBe('jewish:aleph');
    expect(entryFor({ lens: 'jewish', id: 'bet', plain: true }, keys)).toBeNull();
    expect(entryFor({ lens: undefined, id: 'aleph', plain: true }, keys)).toBeNull();
    expect(entryFor({ lens: 'western', id: 'aleph', plain: false }, keys)).toBeNull();
    expect(entryFor({ lens: 'western', id: 'gimel', plain: true }, keys)).toBeNull();
    expect(entryFor({ lens: 'western', id: null, plain: true }, keys)).toBeNull();
  });
});

describe('the 22 Hermetic letter entries', () => {
  const file = (lang: string, id: string) => `src/content/pages/${lang}/tree/${id}-western.md`;
  const read = (p: string) => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Excerpt) : null);

  test.each(['es', 'en'])('every letter has a %s entry, drafted by the model and approved, citing Waite and the 777', (lang) => {
    const problems = letters.flatMap(({ id }) => {
      if (!existsSync(file(lang, id))) return [`${id}: no file`];
      const f = frontOf(readFileSync(file(lang, id), 'utf8'));
      const works = new Set(f.sources?.map((s) => s.work));
      return [
        ...(f.kind === 'letter' && f.id === id && f.lens === 'western' && f.lang === lang ? [] : [`${id}: front matter`]),
        ...(f.status === 'approved' && f.drafted_by === 'claude-opus-5-5' ? [] : [`${id}: not an approved model draft`]),
        ...(works.has('waite-pictorial-key') && works.has('crowley-777') ? [] : [`${id}: does not cite Waite and the 777`]),
        ...(f.sources ?? []).filter((s) => !s.locus || !existsSync(excerptPath(s.work, String(s.locus)))).map((s) => `${id}: no excerpt for ${s.work} ${s.locus}`),
      ];
    });
    expect(problems).toEqual([]);
  });

  // An entry opens on its card, numbered as the card's window numbers it (src/data/images/waite-smith-*.json): in roman,
  // as the cards print it; the Fool, with no roman zero, keeps 0 (Jossi, 2026-12-06: «the arcana number is usually in
  // roman, we have the roman numerals on the popup but not in the page text»).
  test.each(['es', 'en'] as const)('every %s entry opens on its card with the number its window gives, in roman', (lang) => {
    const bad = kircher.paths.flatMap(({ letter, tarot }) => {
      const locus = (JSON.parse(readFileSync(`src/data/images/waite-smith-${tarot}.json`, 'utf8')) as { locus: Record<string, string> }).locus[lang];
      const n = locus.split(' ').pop();
      const want = n === 'cero' || n === 'zero' ? '0' : n;
      const body = readFileSync(file(lang, letter), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');
      const got = /^\*\*[^*(]+ \(([^)]+)\)\.\*\*/.exec(body)?.[1];
      return got === want ? [] : [`${letter}: (${got}), the window says «${locus}»`];
    });
    expect(bad).toEqual([]);
  });

  // The entries read the cards as Waite describes them (his Part II), not as he tells fortunes with them (Part III). Jossi,
  // 2026-12-06, of «En la lectura de cartas, la misma carta quiere decir…»: "we do not need these".
  test.each(['es', 'en'])("no %s entry gives a card's fortune-telling meaning, nor cites Waite's Part III", (lang) => {
    const bad = letters.filter(({ id }) => {
      const text = readFileSync(file(lang, id), 'utf8');
      return /lectura de cartas|fortune-telling/i.test(text)
        || (frontOf(text).sources ?? []).some((s) => s.work === 'waite-pictorial-key' && String(s.locus).startsWith('Part III'));
    }).map(({ id }) => id);
    expect(bad).toEqual([]);
  });

  // A Spanish entry quotes Waite in translation: each «…» of four or more words is in the Spanish stored with an excerpt
  // the page cites (translation.es), so the quote and its source can be checked together.
  test('every Spanish quote of four or more words is in the translation.es of an excerpt the page cites', () => {
    let checked = 0;
    const problems = letters.flatMap(({ id }) => {
      const text = readFileSync(file('es', id), 'utf8');
      const cited = (frontOf(text).sources ?? []).map((s) => read(excerptPath(s.work, String(s.locus)))?.translation?.es ?? '');
      const body = text.replace(/^---\n[\s\S]*?\n---\n/, '');
      const quotes = [...body.matchAll(/«([^»]+)»/g)].map((m) => m[1].trim().replace(/[.,;:]$/, ''))
        .filter((q) => q.split(/\s+/).length >= 4);
      checked += quotes.length;
      return quotes.filter((q) => !cited.some((es) => findQuote(es.toLowerCase(), q.toLowerCase()) >= 0)).map((q) => `${id}: «${q}»`);
    });
    expect(problems).toEqual([]);
    // 44 since the fortune-telling meanings went (2026-12-06).
    expect(checked).toBeGreaterThanOrEqual(44);
  });

  test('every Waite excerpt the entries cite has a Spanish translation, left for the editor to check', () => {
    const loci = new Set(letters.flatMap(({ id }) => (frontOf(readFileSync(file('es', id), 'utf8')).sources ?? [])
      .filter((s) => s.work === 'waite-pictorial-key').map((s) => String(s.locus))));
    // 25 since the 22 Part III loci went with the fortune-telling meanings (2026-12-06).
    expect(loci.size).toBeGreaterThanOrEqual(25);
    const bad = [...loci].filter((l) => {
      const t = read(excerptPath('waite-pictorial-key', l))?.translation;
      return !t?.es?.trim() || t.by !== 'model';
    });
    expect(bad).toEqual([]);
  });
});
