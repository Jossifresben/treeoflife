// Who's who (spec 2026-12-06 whos-who §5, §7, §8): each person of src/data/people.json has an entry in each language,
// src/content/pages/<lang>/people/<id>.md: two or three sentences, drafted from the person's Wikipedia snapshots (its
// `wiki` list) and the site's own pages. The model types no number (dates and places are the record's, rendered by code),
// and Wikipedia's text (CC BY-SA) is never copied: no eight words in a row are shared with a snapshot the entry cites.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { PEOPLE, wikiSnapshot } from '../src/lib/people';

const LANGS = ['es', 'en'] as const;
const dir = (lang: string) => join('src/content/pages', lang, 'people');
const read = (path: string) => {
  const [, front, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(path, 'utf8')) ?? [];
  return { data: parseYaml(front ?? '') ?? {}, body: (body ?? '').trim() };
};
const entries = LANGS.flatMap((lang) => PEOPLE.map((p) => ({ lang, id: p.id, path: join(dir(lang), `${p.id}.md`) })));
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const runs = (s: string, n: number) => { const w = words(s); return new Set(w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(' '))); };
// Sentences: an initial («J. H. Chajes», «S. L. MacGregor Mathers») does not end one.
const sentences = (s: string) => s.replace(/(?<![\p{L}])(\p{Lu})\.\s/gu, '$1 ').split(/(?<=[.!?])\s+(?=[«“"¿¡\p{Lu}])/u).filter((x) => x.trim());

describe('the person entries', () => {
  test.each(LANGS)('%s: one entry per person of the registry, and none for anyone else', (lang) => {
    const files = readdirSync(dir(lang)).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')).sort();
    expect(files).toEqual(PEOPLE.map((p) => p.id).sort());
  });
  test.each(entries.map((e) => [`${e.lang}/${e.id}`, e] as const))('%s', (_, { lang, id, path }) => {
    expect(existsSync(path), path).toBe(true);
    const { data, body } = read(path);
    expect(data).toMatchObject({ kind: 'person', id, lang });
    expect(body, 'no digit: dates come from the record').not.toMatch(/\d/);
    const n = sentences(body).length;
    expect(n >= 2 && n <= 3, `two or three sentences, not ${n}: ${JSON.stringify(sentences(body))}`).toBe(true);
    for (const w of data.wiki as Array<'es' | 'en'>) {
      const s = wikiSnapshot(id, w);
      expect(s, `${path} cites the ${w} snapshot, which does not exist`).not.toBeNull();
      const shared = [...runs(body, 8)].filter((r) => runs(s!.extract, 8).has(r));
      expect(shared, `eight words in a row copied from the ${w} snapshot`).toEqual([]);
    }
  });
});

// Ezra of Girona has no Wikipedia article (Wikidata, 2026-12-07). His entry rests on the work the Girona section cites
// for what it says of him, and says nothing of him that section does not (Jossi, 2026-12-07).
describe('Ezra of Girona', () => {
  test('rests on the work the Girona section cites, with no Wikipedia snapshot', () => {
    for (const lang of LANGS) {
      const { data } = read(join(dir(lang), 'ezra-of-girona.md'));
      expect(data.wiki, lang).toEqual([]);
      expect(data.sources, lang).toEqual([{ work: 'scholem-major-trends' }]);
      expect(read(join('src/content/pages', lang, 'walk', 'where-it-came-from-gerona.md')).data.sources, lang).toEqual([{ work: 'scholem-major-trends' }]);
    }
  });
});

describe('the Who\'s who page', () => {
  test('a page pair, «Quién es quién» and "Who\'s who"', () => {
    expect(read('src/content/pages/es/pages/whos-who.md').data).toMatchObject({ kind: 'page', id: 'whos-who', slug: 'quien-es-quien', title: 'Quién es quién', lang: 'es' });
    expect(read('src/content/pages/en/pages/whos-who.md').data).toMatchObject({ kind: 'page', id: 'whos-who', slug: 'whos-who', title: "Who's who", lang: 'en' });
  });
});
