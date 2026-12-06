// The metal's sign under a double letter in the Hermetic lens (Jossi, 2026-12-06). The metal is the 777's (Table III,
// col. LXXXI, a stored excerpt the letter pages cite); the sign is the planet's, which alchemy gives its metal, and
// needs no source of its own (Jossi's ruling).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import letters from '../src/data/letters.json';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { t } from '../src/lib/i18n';
import { METAL_OF, metalSign } from '../src/lib/metal-signs';

const LXXXI = JSON.parse(readFileSync(excerptPath('crowley-777', 'Table III, col. LXXXI, key scale 12–32'), 'utf8')) as Excerpt;
// The 777's key scale numbers the letters 11 (aleph) to 32 (tav), in the order of letters.json.
const rows = (text: string) => text.split('\n').slice(1).map((line) => {
  const [, key, word] = /^(\d+) (\S+)$/.exec(line)!;
  return { id: letters[Number(key) - 11].id, word };
});

describe("a double letter's metal", () => {
  test('is the metal the 777 gives its key in col. LXXXI, and only the seven double letters have one', () => {
    expect(METAL_OF).toEqual(Object.fromEntries(rows(LXXXI.text).map(({ id, word }) => [id, word.toLowerCase()])));
    expect(Object.keys(METAL_OF).sort()).toEqual(letters.filter((l) => l.class === 'double').map((l) => l.id).sort());
  });

  test("is named in each language with the 777's word for it, and its Spanish translation's", () => {
    const en = rows(LXXXI.text);
    const es = rows(LXXXI.translation!.es!);
    for (const [i, { id }] of en.entries()) {
      expect(t('en', `metal.${METAL_OF[id]}`), id).toBe(en[i].word);
      expect(t('es', `metal.${METAL_OF[id]}`), id).toBe(es[i].word);
    }
  });

  test('has the planetary sign, in text presentation, in the Hermetic lens only', () => {
    const SIGNS = { bet: '☿', gimel: '☽', dalet: '♀', kaf: '♃', pe: '♂', resh: '☉', tav: '♄' };
    for (const [id, sign] of Object.entries(SIGNS)) expect(metalSign('western', id), id).toEqual({ glyph: `${sign}︎`, metal: METAL_OF[id] });
    expect(metalSign('jewish', 'dalet')).toBeNull();
    expect(metalSign('inner', 'dalet')).toBeNull();
    expect(metalSign('western', 'aleph')).toBeNull();
    expect(metalSign('western', 'keter')).toBeNull();
  });
});
