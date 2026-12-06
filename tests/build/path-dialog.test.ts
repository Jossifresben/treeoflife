// The window on a path (PathDialog.astro, path-dialog.ts), as built from the real content. The 22 Hermetic letter entries
// and the 22 Kabbalah ones, drafted on 2026-12-06, were approved by Jossi the same day: preview and production both build
// the window with one entry per letter in each of the two lenses, each linking to the letter's own page in its lens, and
// none is marked a draft.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import letters from '../../src/data/letters.json';
import names from '../../src/data/names.json';
import { nodeUrl, type Lens } from '../../src/lib/routes';
import { builds, dataAttr } from './helpers';

type Build = 'real-preview' | 'real-production';
const home = (build: Build, lang: string) => readFileSync(join(builds[build].dir, lang, 'index.html'), 'utf8');
const resolves = (dir: string, href: string) => existsSync(join(dir, decodeURI(href.split('#')[0]), 'index.html'));
const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
const cases = (['real-preview', 'real-production'] as const).flatMap((build) => (['es', 'en'] as const).map((lang) => [build, lang] as const));
// The seven double letters' Hermetic entries went back to draft with their metal from 777 col. LXXXI (alchemy plan,
// Task 4). Until the editor approves them, preview marks them drafts and production leaves them out, its Hermetic lens
// linking those paths to the Kabbalah page. Every other entry stays approved and published. Task 6 removes this.
const UNDER_REVIEW = new Set(letters.filter((l) => l.class === 'double').map((l) => l.id));
const underReview = (lens: string, id: string) => lens === 'western' && UNDER_REVIEW.has(id);

describe('the window on a path', () => {
  test.each(cases)('%s: the %s home has the window and one Kabbalah and one Hermetic entry per letter, each linking to its page', (build, lang) => {
    const h = home(build, lang);
    expect(h.match(/<dialog[^>]*\bdata-path-dialog\b/g)).toHaveLength(1);
    const entries = [...h.matchAll(/<template data-path-entry="([^"]+)">([\s\S]*?)<\/template>/g)].map((m) => ({ key: m[1], body: m[2] }));
    expect(entries.map((e) => e.key)).toEqual((['jewish', 'western'] as const).flatMap((lens) =>
      letters.filter((l) => build === 'real-preview' || !underReview(lens, l.id)).map((l) => `${lens}:${l.id}`)));
    const problems = entries.flatMap(({ key, body }) => {
      const [lens, id] = key.split(':') as [Lens, string];
      const href = /<p class="path-dialog-page"><a href="([^"]+)"/.exec(body)?.[1];
      const want = nodeUrl(lang, N[id][lang].slug, lens);
      if (href !== want) return [`${key}: links to ${href}, not ${want}`];
      if (!resolves(builds[build].dir, href)) return [`${key}: ${href} was not built`];
      // Each entry carries its provenance, and an approved entry no draft banner.
      if (!/provenance/.test(body)) return [`${key}: no provenance`];
      const draft = /class="draft-banner|data-draft/.test(body);
      if (draft !== underReview(lens, id)) return [`${key}: ${draft ? 'marked a draft' : 'under review, not marked a draft'}`];
      return [];
    });
    expect(problems).toEqual([]);
  });

  // The tree draws the Kabbalah lens; the island applies another lens's link table (tree.ts). In each lens every path is a
  // link to its letter's page: the Hermetic page in the Hermetic lens, the Kabbalah page in the Kabbalah and Hasidism
  // lenses (letters have no Hasidism pages). A click the window does not take (a modifier, another button) follows that
  // link, so each one must lead to a built page.
  const PAGE_LENS = { western: 'western', jewish: 'jewish', inner: 'jewish' } as const;
  test.each(cases)('%s: in each %s lens, every path links to its built letter page', (build, lang) => {
    const lenses = dataAttr(home(build, lang), 'lenses') as Record<string, { links: Record<string, string | null> }>;
    for (const [lens, pageLens] of Object.entries(PAGE_LENS)) {
      const want = (id: string) => (build === 'real-production' && underReview(lens, id) ? 'jewish' : pageLens);
      expect(letters.map((l) => lenses[lens].links[l.id]), lens).toEqual(letters.map((l) => nodeUrl(lang, N[l.id][lang].slug, want(l.id))));
      expect(letters.filter((l) => !resolves(builds[build].dir, lenses[lens].links[l.id]!)).map((l) => l.id), lens).toEqual([]);
    }
  });
});
