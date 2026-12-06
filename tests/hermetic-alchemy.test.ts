// Alchemy in the Hermetic lens (design 2026-12-06): the Aesch Mezareph's metals on the sefirot, 777's metals on the seven
// planetary paths (col. LXXXI) and its grades of the Order on the sefirot (col. CXXI). Each source is tested with the
// pages that cite it, since the excerpt store allows no excerpt that no page cites.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import letters from '../src/data/letters.json';
import sefirot from '../src/data/sefirot.json';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { hasWork, workById } from '../src/lib/works';
import { contentFiles, frontOf, type Front } from './helpers/content';

/** 777's key scale for the sefirot: 1–10 in order (Da'at has none). */
const KEY_OF_SEFIRAH = (id: string) => sefirot.filter((s) => s.id !== 'daat').findIndex((s) => s.id === id) + 1;
const TEN = sefirot.map((s) => s.id).filter((id) => id !== 'daat');

const CXXI = 'Table IV, col. CXXI, key scale 0–10';
const LXXXI = 'Table III, col. LXXXI, key scale 12–32';
/** 777's key scale for the letters: 11–32 in order. */
const KEY_OF_LETTER = (id: string) => 11 + letters.findIndex((l) => l.id === id);
const DOUBLES = letters.filter((l) => l.class === 'double').map((l) => l.id);
const body = (lang: 'es' | 'en', file: string) => readFileSync(`src/content/pages/${lang}/tree/${file}.md`, 'utf8').replace(/^---\n[\s\S]*?\n---\n?/, '');

const excerpt = (work: string, locus: string): Excerpt => {
  const p = excerptPath(work, locus);
  expect(existsSync(p), `no excerpt at ${p}`).toBe(true);
  return JSON.parse(readFileSync(p, 'utf8')) as Excerpt;
};
/** The line of a 777 column excerpt for one key, as transcribed: the key, a space, then the cell. */
const keyLine = (text: string, key: number) => text.split('\n').find((l) => l.startsWith(`${key} `));
const page = (lang: 'es' | 'en', file: string): Front => frontOf(readFileSync(`src/content/pages/${lang}/tree/${file}.md`, 'utf8'));
const cites = (front: Front, work: string, locus: string) => (front.sources ?? []).some((s) => s.work === work && s.locus === locus);

/** The Aesch Mezareph's stored paragraphs, each with words its text holds (checked against the page image, Task 2). */
const AESCH: Array<[string, string[]]> = [
  ['Ch. I, Kether', ['Metallic Root']],
  ['Ch. I, Chokmah', ['Lead hath the place of Chokmah']],
  ['Ch. I, Binah', ['Tin possesseth the place of Binah']],
  ['Ch. I, Chesed', ['Silver is placed under the Classis of Chesed']],
  ['Ch. I, Geburah', ['Gold is placed under Geburah']],
  ['Ch. I, Tiphereth', ['Iron is referred to Tiphereth']],
  ['Ch. I, Netzach and Hod', ['Hermaphroditic Brass']],
  ['Ch. I, Jesod', ['Jesod is Argent vive']],
  ['Ch. I, Malkuth', ['Medicine of Metals']],
  ['Ch. I, the second order', ['Salt is Chokmah', 'Sulphur is Binah', 'Tin and Copper', 'Jesod, Lead', 'Luna of the Wise Men']],
  ['Ch. I, another order', ['all systems tend to the one truth']],
  ['Title page', ['1714']],
  ['Preface, Kabala Denudata', ['Knorr von Rosenroth', 'Sulzbach']],
];

/** Every excerpt this work adds, as each task brings it in. */
const NEW_EXCERPTS: Array<[string, string]> = [
  ['crowley-777', CXXI], ['crowley-777', LXXXI], ...AESCH.map(([locus]) => ['aesch-mezareph', locus] as [string, string]),
];

describe('the sources', () => {
  test("aesch-mezareph is in the registry, on archive.org's text layer", () => {
    expect(hasWork('aesch-mezareph')).toBe(true);
    const w = workById('aesch-mezareph');
    expect(w.kind).toBe('primary');
    expect(w.tradition).toBe('western');
    expect(w.retrieve).toEqual({
      route: 'url',
      url: 'https://archive.org/details/WestcottWWCollectaneaHermeticaVolume04',
      text_url: 'https://archive.org/download/WestcottWWCollectaneaHermeticaVolume04/Westcott%20W%20W%20-%20Collectanea%20Hermetica%20-%20Volume%2004_djvu.txt',
    });
    // No record gives the reprint's year; the scan has no imprint (design §2).
    expect(w.edition).not.toContain('1894');
    expect(w.licence).not.toContain('1894');
  });

  test.each(AESCH)('the Aesch Mezareph at «%s» holds its words', (locus, words) => {
    const e = excerpt('aesch-mezareph', locus);
    for (const w of words) expect(e.text, locus).toContain(w);
  });

  test('777 col. CXXI gives a grade on each key, 0 to 10', () => {
    const e = excerpt('crowley-777', CXXI);
    for (let key = 0; key <= 10; key++) expect(keyLine(e.text, key), `key ${key}`).toBeDefined();
    const GRADES: Array<[number, string[]]> = [
      [1, ['10°=1□ Ipsissimus']], [2, ['9°=2□ Magus']], [3, ['8°=3□ Magister Templi']], [4, ['7°=4□ Adeptus Exemptus']],
      [5, ['6°=5□ Adeptus Major']], [6, ['5°=6□ Adeptus Minor']], [7, ['4°=7□ Philosophus']], [8, ['3°=8□ Practicus']],
      [9, ['2°=9□ Theoricus']], [10, ['1°=10□ Zelator', '0°=0□ Neophyte']],
    ];
    for (const [key, cells] of GRADES) for (const c of cells) expect(keyLine(e.text, key), `key ${key}`).toContain(c);
  });

  test('777 col. LXXXI gives the seven metals on their keys, in English and in Spanish', () => {
    const e = excerpt('crowley-777', LXXXI);
    const METALS: Array<[number, string, string]> = [
      [12, 'Mercury', 'Mercurio'], [13, 'Silver', 'Plata'], [14, 'Copper', 'Cobre'], [21, 'Tin', 'Estaño'],
      [27, 'Iron', 'Hierro'], [30, 'Gold', 'Oro'], [32, 'Lead', 'Plomo'],
    ];
    expect(METALS.map(([k]) => k)).toEqual(DOUBLES.map(KEY_OF_LETTER));
    for (const [key, en, es] of METALS) {
      expect(e.text.split('\n'), `key ${key}`).toContain(`${key} ${en}`);
      expect(e.translation?.es?.split('\n'), `key ${key} (es)`).toContain(`${key} ${es}`);
    }
  });

  test('every new excerpt carries a model translation into Spanish and none into English', () => {
    for (const [work, locus] of NEW_EXCERPTS) {
      const t = excerpt(work, locus).translation;
      expect(t?.by, `${work} ${locus}`).toBe('model');
      expect(t?.es?.trim(), `${work} ${locus}`).toBeTruthy();
      expect(t?.en, `${work} ${locus}`).toBeUndefined();
    }
  });

  // Review Focus 2: production would publish an approved page that rests on an unchecked translation (R52).
  test('no approved page cites a new excerpt whose translation is unchecked', () => {
    const unchecked = new Set(NEW_EXCERPTS.filter(([w, l]) => excerpt(w, l).translation?.checked_by == null).map(([w, l]) => `${w}|${l}`));
    const bad = contentFiles('src/content/pages').flatMap((f) => {
      const front = frontOf(readFileSync(f, 'utf8'));
      return front.status === 'approved' ? (front.sources ?? []).filter((s) => unchecked.has(`${s.work}|${s.locus}`)).map((s) => `${f}: ${s.work} ${s.locus}`) : [];
    });
    expect(bad).toEqual([]);
  });
});

describe('the grades', () => {
  test.each(TEN)("the Hermetic page of %s carries its grade from col. CXXI, alike in both languages", (id) => {
    const lines = excerpt('crowley-777', CXXI).text;
    const [es, en] = (['es', 'en'] as const).map((lang) => page(lang, `${id}-western`));
    for (const front of [es, en]) {
      expect(front.grade, `${front.lang}: no grade`).toBeTruthy();
      expect(cites(front, 'crowley-777', CXXI), `${front.lang}: does not cite ${CXXI}`).toBe(true);
      for (const part of front.grade!.split('; ')) {
        const m = /^(.+) \((.+)\)$/.exec(part);
        expect(m, `${front.lang}: «${part}» is not «name (notation)»`).not.toBeNull();
        expect(keyLine(lines, KEY_OF_SEFIRAH(id)), `${front.lang}: «${part}»`).toContain(`${m![2]} ${m![1]}`);
      }
    }
    expect(en.grade).toBe(es.grade);
  });

  test("Da'at's Hermetic page carries no grade", () => {
    for (const lang of ['es', 'en'] as const) expect(page(lang, 'daat-western').grade).toBeUndefined();
  });
});

describe('the metals on the paths', () => {
  // Review Focus 4: each double letter's Hermetic entry names the metal on its own key's row, not another's.
  test.each(DOUBLES)("the Hermetic entry of %s names its metal from col. LXXXI, in its planet paragraph", (id) => {
    const e = excerpt('crowley-777', LXXXI);
    for (const lang of ['es', 'en'] as const) {
      expect(cites(page(lang, `${id}-western`), 'crowley-777', LXXXI), `${lang}: does not cite ${LXXXI}`).toBe(true);
      const row = keyLine(lang === 'es' ? e.translation!.es! : e.text, KEY_OF_LETTER(id));
      expect(row, `${lang}: no row for key ${KEY_OF_LETTER(id)}`).toBeDefined();
      const metal = row!.split(' ').slice(1).join(' ').toLowerCase();
      const planet = body(lang, `${id}-western`).split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.startsWith('**'))[1];
      expect(planet?.toLowerCase(), `${lang}: the planet paragraph does not name «${metal}»`).toContain(metal);
    }
  });
});

describe('the Aesch Mezareph on the sefirot', () => {
  const AESCH_LOCI = new Set(AESCH.map(([locus]) => locus));
  test.each(TEN)("the Hermetic page of %s reads the Aesch Mezareph, and its period names the English of 1714", (id) => {
    for (const lang of ['es', 'en'] as const) {
      const front = page(lang, `${id}-western`);
      const loci = (front.sources ?? []).filter((s) => s.work === 'aesch-mezareph').map((s) => String(s.locus));
      expect(loci, `${lang}: does not cite the title page`).toContain('Title page');
      expect(loci.filter((l) => l.startsWith('Ch. I, ')), `${lang}: cites no locus of chapter I`).not.toEqual([]);
      expect(loci.filter((l) => !AESCH_LOCI.has(l)), `${lang}: a locus with no stored excerpt`).toEqual([]);
      expect(front.period, `${lang}: period`).toContain('1714');
    }
  });

  test('no other page cites the Aesch Mezareph', () => {
    const ours = new Set(TEN.flatMap((id) => (['es', 'en'] as const).map((lang) => `src/content/pages/${lang}/tree/${id}-western.md`)));
    const others = contentFiles('src/content/pages').filter((f) => !ours.has(f))
      .filter((f) => (frontOf(readFileSync(f, 'utf8')).sources ?? []).some((s) => s.work === 'aesch-mezareph'));
    expect(others).toEqual([]);
  });

  // Review Focus 1: the text layer is OCR. An English page quotes the stored text verbatim, so a quote that crossed a
  // damaged span would carry the damage onto the page: the strays Task 2 found, and a footnote numeral run into a line.
  const STRAYS = [/[}^\\|]/, /ZEsch/, /Kahalah/, /\bi Kings/, /(?:^|[\s,])\d{1,2}\s+(?:[a-z]|\))/];
  test.each(TEN)('no English quote on the Hermetic page of %s carries an OCR stray', (id) => {
    const text = body('en', `${id}-western`);
    const quotes = [
      ...[...text.matchAll(/“([^”]+)”/g)].map((m) => m[1]),
      ...[...text.matchAll(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/g)].map((m) => m[1]),
      ...text.split('\n').filter((l) => l.startsWith('> ')).map((l) => l.slice(2)),
    ];
    expect(quotes.filter((q) => STRAYS.some((r) => r.test(q)))).toEqual([]);
  });
});
