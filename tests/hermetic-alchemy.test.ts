// Alchemy in the Hermetic lens (design 2026-12-06): the Aesch Mezareph's metals on the sefirot, 777's metals on the seven
// planetary paths (col. LXXXI) and its grades of the Order on the sefirot (col. CXXI). Each source is tested with the
// pages that cite it, since the excerpt store allows no excerpt that no page cites.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import sefirot from '../src/data/sefirot.json';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { contentFiles, frontOf, type Front } from './helpers/content';

/** 777's key scale for the sefirot: 1–10 in order (Da'at has none). */
const KEY_OF_SEFIRAH = (id: string) => sefirot.filter((s) => s.id !== 'daat').findIndex((s) => s.id === id) + 1;
const TEN = sefirot.map((s) => s.id).filter((id) => id !== 'daat');

const CXXI = 'Table IV, col. CXXI, key scale 0–10';

const excerpt = (work: string, locus: string): Excerpt => {
  const p = excerptPath(work, locus);
  expect(existsSync(p), `no excerpt at ${p}`).toBe(true);
  return JSON.parse(readFileSync(p, 'utf8')) as Excerpt;
};
/** The line of a 777 column excerpt for one key, as transcribed: the key, a space, then the cell. */
const keyLine = (text: string, key: number) => text.split('\n').find((l) => l.startsWith(`${key} `));
const page = (lang: 'es' | 'en', file: string): Front => frontOf(readFileSync(`src/content/pages/${lang}/tree/${file}.md`, 'utf8'));
const cites = (front: Front, work: string, locus: string) => (front.sources ?? []).some((s) => s.work === work && s.locus === locus);

/** Every excerpt this work adds, as each task brings it in. */
const NEW_EXCERPTS: Array<[string, string]> = [['crowley-777', CXXI]];

describe('the sources', () => {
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
