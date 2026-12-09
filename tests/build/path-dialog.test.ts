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

describe('the window on a path', () => {
  test.each(cases)('%s: the %s home has the window and one Kabbalah and one Hermetic entry per letter, each linking to its page', (build, lang) => {
    const h = home(build, lang);
    expect(h.match(/<dialog[^>]*\bdata-path-dialog\b/g)).toHaveLength(1);
    const entries = [...h.matchAll(/<template data-path-entry="([^"]+)">([\s\S]*?)<\/template>/g)].map((m) => ({ key: m[1], body: m[2] }));
    expect(entries.map((e) => e.key)).toEqual((['jewish', 'western'] as const).flatMap((lens) => letters.map((l) => `${lens}:${l.id}`)));
    const problems = entries.flatMap(({ key, body }) => {
      const [lens, id] = key.split(':') as [Lens, string];
      const href = /<p class="path-dialog-page"><a href="([^"]+)"/.exec(body)?.[1];
      const want = nodeUrl(lang, N[id][lang].slug, lens);
      if (href !== want) return [`${key}: links to ${href}, not ${want}`];
      if (!resolves(builds[build].dir, href)) return [`${key}: ${href} was not built`];
      // Each entry carries its provenance, and an approved entry no draft banner.
      if (!/provenance/.test(body)) return [`${key}: no provenance`];
      return /class="draft-banner|data-draft/.test(body) ? [`${key}: marked a draft`] : [];
    });
    expect(problems).toEqual([]);
  });

  // The tree draws the Kabbalah lens; the island applies another lens's link table (tree.ts). In the Kabbalah and
  // Hermetic lenses every path is a link to its letter's page in that lens. A click the window does not take (a modifier,
  // another button) follows that link, so each one must lead to a built page. The Hasidism lens gives the paths nothing
  // (critique of 2026-12-09, item 1): there no path links anywhere.
  const PAGE_LENS = { western: 'western', jewish: 'jewish' } as const;
  test.each(cases)('%s: in each %s lens, every path links to its built letter page, and none in Hasidism', (build, lang) => {
    const lenses = dataAttr(home(build, lang), 'lenses') as Record<string, { links: Record<string, string | null> }>;
    for (const [lens, pageLens] of Object.entries(PAGE_LENS)) {
      expect(letters.map((l) => lenses[lens].links[l.id]), lens).toEqual(letters.map((l) => nodeUrl(lang, N[l.id][lang].slug, pageLens)));
      expect(letters.filter((l) => !resolves(builds[build].dir, lenses[lens].links[l.id]!)).map((l) => l.id), lens).toEqual([]);
    }
    expect(letters.map((l) => lenses.inner.links[l.id]), 'inner').toEqual(letters.map(() => null));
  });
});
