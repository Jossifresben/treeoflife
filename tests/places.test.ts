import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { placesFrom } from '../scripts/fetch-places.mjs';
import places from '../src/data/places.json';
import src from '../src/data/places.src.json';
import { t } from '../src/lib/i18n';
import { BOX, project, VIEW } from '../src/lib/map';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
// A saved wbgetentities response (scripts/fetch-places.mjs writes it beside places.json).
const wikidataFixture = readJson('tests/fixtures/wikidata/places.json');
const qids = Object.keys(wikidataFixture.entities);
// The places that response answers for, named and dated here: only lat and lon may come from Wikidata.
const named = qids.map((qid, i) => ({ qid, name: { es: `lugar ${i}`, en: `place ${i}` }, era: 'gerona' }));
const noCoordFixture = (() => {
  const r = structuredClone(wikidataFixture);
  delete r.entities[qids[0]].claims.P625;
  return r;
})();
const coords = (q: string, i = 0) => wikidataFixture.entities[q].claims.P625[i].mainsnak.datavalue.value;

describe('placesFrom', () => {
  test('fetch-places writes coordinates only from the Wikidata response', () => {
    const [q] = Object.keys(wikidataFixture.entities);
    const c = wikidataFixture.entities[q].claims.P625[0].mainsnak.datavalue.value;
    expect(placesFrom(wikidataFixture, named)[0]).toMatchObject({ qid: q, lat: c.latitude, lon: c.longitude });
  });
  test('name and era come from the source list, in its order', () => {
    const out = placesFrom(wikidataFixture, [...named].reverse());
    expect(out.map((p: { qid: string }) => p.qid)).toEqual([...qids].reverse());
    expect(out[0]).toEqual({ ...named.at(-1), lat: coords(qids.at(-1)!).latitude, lon: coords(qids.at(-1)!).longitude });
  });
  test('a place with no P625 is an error, not a guess', () => expect(() => placesFrom(noCoordFixture, named)).toThrow(/Q\d+.*P625/));
  test('a place the response does not hold is an error', () =>
    expect(() => placesFrom(wikidataFixture, [{ qid: 'Q1', name: { es: 'x', en: 'x' }, era: 'gerona' }])).toThrow(/Q1\b/));
  test('a preferred P625 wins over the first; a deprecated one never counts', () => {
    const r = structuredClone(wikidataFixture);
    const claims = r.entities[qids[0]].claims.P625;
    const other = { ...structuredClone(wikidataFixture.entities[qids[1]].claims.P625[0]), rank: 'preferred' };
    claims.push(other);
    expect(placesFrom(r, named)[0]).toMatchObject({ lat: coords(qids[1]).latitude, lon: coords(qids[1]).longitude });
    r.entities[qids[0]].claims.P625 = [{ ...claims[0], rank: 'deprecated' }];
    expect(() => placesFrom(r, named)).toThrow(/Q\d+.*P625/);
  });
  test('places.json is what placesFrom makes of the saved response', () => expect(places).toEqual(placesFrom(wikidataFixture, src)));
  test('the saved response holds every place in the source list, under the label it was checked by', () => {
    expect(Object.keys(wikidataFixture.entities).sort()).toEqual(src.map((p) => p.qid).sort());
    expect(wikidataFixture.entities.Q7038.labels.en.value).toBe('Girona');
    expect(wikidataFixture.entities.Q188336.labels.en.value).toBe('Safed');
  });
});

describe('the map', () => {
  test('the box is the one the brief fixes', () => expect(BOX).toEqual({ west: -10, east: 36, south: 28, north: 52 }));
  test('the box corners map to the viewBox corners', () => {
    expect(project(BOX.west, BOX.north)).toEqual([0, 0]);
    expect(project(BOX.east, BOX.north)).toEqual([VIEW.width, 0]);
    expect(project(BOX.west, BOX.south)).toEqual([0, VIEW.height]);
    expect(project(BOX.east, BOX.south)).toEqual([VIEW.width, VIEW.height]);
  });
  test('land.svg is drawn in the frame project() assumes, and fills it', () => {
    const svg = readFileSync('src/data/map/land.svg', 'utf8');
    expect(svg).toMatch(new RegExp(`viewBox="0 0 ${VIEW.width} ${VIEW.height}"`));
    const ds = [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
    expect(ds.length).toBeGreaterThan(0);
    const n = ds.flatMap((d) => d.match(/-?\d+(?:\.\d+)?/g)!.map(Number));
    const [xs, ys] = [n.filter((_, i) => i % 2 === 0), n.filter((_, i) => i % 2 === 1)];
    // Land reaches all four edges of the box (Ireland, Morocco, the Levant, the North German plain).
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([0, VIEW.width, 0, VIEW.height]);
  });
  test('every place is inside the box, its era named in both languages', () => {
    expect(places.length).toBeGreaterThan(0);
    for (const p of places) {
      const [x, y] = project(p.lon, p.lat);
      expect(x, p.qid).toBeGreaterThan(0);
      expect(x, p.qid).toBeLessThan(VIEW.width);
      expect(y, p.qid).toBeGreaterThan(0);
      expect(y, p.qid).toBeLessThan(VIEW.height);
      expect(t('es', `era.${p.era}`)).toBeTruthy();
      expect(t('en', `era.${p.era}`)).toBeTruthy();
    }
  });
});
