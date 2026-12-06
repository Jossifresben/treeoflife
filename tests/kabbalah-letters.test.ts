// The Kabbalah lens's letter entries (2026-12-06): for each of the 22 paths, what Sefer Yetzirah, in the Gra's version,
// forms with its letter, and where the Gra's tree puts it. They open in the window on a path in the Kabbalah and Hasidism
// lenses (path-dialog.ts). The English entries' quotes are checked with every other English page
// (tests/content-english.test.ts); the Spanish ones are checked here.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import gra from '../src/data/layouts/gra.json';
import letters from '../src/data/letters.json';
import names from '../src/data/names.json';
import { excerptPath, findQuote, type Excerpt } from '../src/lib/excerpts';
import { t, type Lang } from '../src/lib/i18n';
import { frontOf } from './helpers/content';

const file = (lang: Lang, id: string) => `src/content/pages/${lang}/tree/${id}-jewish.md`;
const read = (p: string) => (existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Excerpt) : null);
const bodyOf = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n/, '');
const N = names as Record<string, Record<Lang, { name: string }>>;
// The passage of Sefer Yetzirah that gives each class of letter its king, its element, planet or sign, its time and its
// part of the body, letter by letter.
const PASSAGE = { mother: '3:6-9', double: '4:8-14', simple: '5:7-10' } as const;
const LANGS = ['es', 'en'] as const;

describe('the 22 Kabbalah letter entries', () => {
  test.each(LANGS)('every letter has a %s entry, an approved model draft citing its passage of Sefer Yetzirah and the Gra’s figure', (lang) => {
    const problems = letters.flatMap(({ id, class: kind }) => {
      if (!existsSync(file(lang, id))) return [`${id}: no file`];
      const f = frontOf(readFileSync(file(lang, id), 'utf8'));
      const cites = (work: string, locus: string) => (f.sources ?? []).some((s) => s.work === work && String(s.locus) === locus);
      return [
        ...(f.kind === 'letter' && f.id === id && f.lens === 'jewish' && f.lang === lang && f.title === N[id][lang].name ? [] : [`${id}: front matter`]),
        ...(f.label === 'later' && f.status === 'approved' && f.drafted_by === 'claude-opus-5-5' ? [] : [`${id}: not an approved model draft labelled later`]),
        ...(cites('sefer-yetzirah-gra', PASSAGE[kind as keyof typeof PASSAGE]) ? [] : [`${id}: does not cite Sefer Yetzirah ${PASSAGE[kind as keyof typeof PASSAGE]}`]),
        ...(cites('gra-on-sefer-yetzirah', '5:2:4') && cites('sefer-yetzirah-gra-levin-epstein', 'p. 52') ? [] : [`${id}: does not cite the Gra’s commentary and figure`]),
        ...(f.sources ?? []).filter((s) => !s.locus || !existsSync(excerptPath(s.work, String(s.locus)))).map((s) => `${id}: no excerpt for ${s.work} ${s.locus}`),
      ];
    });
    expect(problems).toEqual([]);
  });

  // The two paragraphs open with bold labels: what the letter forms in the world (its element, planet or sign, as the tree
  // names it), then the two sefirot its path joins on the Gra's tree, so an entry cannot drift from the drawing.
  test.each(LANGS)('the %s entry opens with its element, planet or sign, then the two sefirot its path joins on the Gra’s tree', (lang) => {
    const and = lang === 'es' ? 'y' : 'and';
    const problems = gra.paths.flatMap((p) => {
      const paras = bodyOf(readFileSync(file(lang, p.letter), 'utf8')).trim().split(/\n\s*\n/);
      const want = [`**${t(lang, `attr.${p.attribution}`)}.**`, `**${N[p.from][lang].name} ${and} ${N[p.to][lang].name}.**`];
      return paras.length === 2 && paras.every((x, i) => x.startsWith(want[i])) ? [] : [`${p.letter}: does not open with ${want.join(' / ')}`];
    });
    expect(problems).toEqual([]);
  });

  // A Spanish entry quotes Sefer Yetzirah and the Gra in translation: each «…» of four or more words is in the Spanish
  // stored with an excerpt the page cites (translation.es), so the quote and its source can be checked together.
  test('every Spanish quote of four or more words is in the translation.es of an excerpt the page cites', () => {
    let checked = 0;
    const problems = letters.flatMap(({ id }) => {
      const text = readFileSync(file('es', id), 'utf8');
      const cited = (frontOf(text).sources ?? []).map((s) => read(excerptPath(s.work, String(s.locus)))?.translation?.es ?? '');
      const quotes = [...bodyOf(text).matchAll(/«([^»]+)»/g)].map((m) => m[1].trim().replace(/[.,;:]$/, ''))
        .filter((q) => q.split(/\s+/).length >= 4);
      checked += quotes.length;
      return quotes.filter((q) => !cited.some((es) => findQuote(es.toLowerCase(), q.toLowerCase()) >= 0)).map((q) => `${id}: «${q}»`);
    });
    expect(problems).toEqual([]);
    expect(checked).toBeGreaterThanOrEqual(30);
  });

  test('the three passages that give the letters their assignments carry a model translation in both languages', () => {
    const bad = Object.values(PASSAGE).filter((l) => {
      const tr = read(excerptPath('sefer-yetzirah-gra', l))?.translation;
      return tr?.by !== 'model' || !tr.es?.trim() || !tr.en?.trim();
    });
    expect(bad).toEqual([]);
  });
});
