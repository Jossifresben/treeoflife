// Who's who (spec 2026-12-06 whos-who §9): `npm run people:mentions` lists every link a build makes to a person, with
// the words around it, so the editor can spot a false match (a sentence-initial «Vital» or «Pico»). mentionsFrom reads
// one built page.
import { describe, expect, test } from 'vitest';
import { mentionsFrom } from '../scripts/people-mentions.mjs';

const a = (id: string, words: string) => `<a class="person" href="/es/quien-es-quien/#${id}">${words}</a>`;

describe('mentionsFrom', () => {
  test('one row per person link, in page order, with the page, the id, the words and the text around them', () => {
    const html = `<html><body><main><p>Lo cuenta ${a('vital', 'Jaim Vital')} en su libro.</p><p>Según ${a('luria', 'Luria')}, todo empieza antes.</p></main></body></html>`;
    // The page's text, paragraphs apart: «Lo cuenta Jaim Vital en su libro. Según Luria, todo empieza antes.»
    const text = 'Lo cuenta Jaim Vital en su libro. Según Luria, todo empieza antes.';
    const at = text.indexOf('Luria');
    expect(mentionsFrom(html, '/es/camino/x/')).toEqual([
      { url: '/es/camino/x/', id: 'vital', words: 'Jaim Vital', before: 'Lo cuenta ', after: text.slice(20, 60) },
      { url: '/es/camino/x/', id: 'luria', words: 'Luria', before: text.slice(at - 40, at), after: text.slice(at + 5, at + 45) },
    ]);
  });

  test('the context is forty characters either side at most, on one line', () => {
    const long = 'palabra '.repeat(20);
    const [row] = mentionsFrom(`<p>${long}\n${a('pico', 'Pico')}\n${long}</p>`, '/u/');
    expect(row.before.length).toBeLessThanOrEqual(40);
    expect(row.after.length).toBeLessThanOrEqual(40);
    expect(row.before + row.after).not.toMatch(/[\n\t]/);
    expect(row.before.endsWith('palabra ')).toBe(true);
  });

  test('a page with no person link gives no row; other links are not rows', () => {
    expect(mentionsFrom('<p>Vital y <a href="/x">Pico</a>.</p>', '/u/')).toEqual([]);
  });
});
