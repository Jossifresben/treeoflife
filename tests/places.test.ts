import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { placesFrom, trimResponse } from '../scripts/fetch-places.mjs';
import places from '../src/data/places.json';
import src from '../src/data/places.src.json';
import { eraIndex } from '../src/lib/eras';
import { BOX, LAND, labelAnchor, project, STRETCH, VIEW, VIEWBOX, type LabelAnchor } from '../src/lib/map';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
type Place = { qid: string; era: string; lat: number; lon: number; label?: Partial<LabelAnchor> & { named?: false } };
// A saved wbgetentities response, trimmed to what placesFrom reads (scripts/fetch-places.mjs writes it beside places.json).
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
  test('a label set in the source list is carried over as it is; a place without one gets none', () => {
    const out = placesFrom(wikidataFixture, [{ ...named[0], label: { side: 'left' } }, named[1]]);
    expect(out[0].label).toEqual({ side: 'left' });
    expect(out[1]).not.toHaveProperty('label');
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

describe('the saved response', () => {
  test('keeps, per entity, only id, labels and P625', () => {
    for (const e of Object.values(wikidataFixture.entities) as Array<Record<string, Record<string, unknown>>>) {
      expect(Object.keys(e).sort()).toEqual(['claims', 'id', 'labels']);
      expect(Object.keys(e.claims)).toEqual(['P625']);
    }
  });
  // Wikidata leaves out a claim's `references` when it has none (Augsburg's P625, 2026-12-06): whole means as it came.
  test('keeps each P625 claim whole: its id, rank, value, and its references when it has any', () => {
    for (const q of qids) for (const c of wikidataFixture.entities[q].claims.P625) {
      expect(c.id, q).toMatch(new RegExp(`^${q}\\$`, 'i'));
      expect(c.rank, q).toMatch(/^(preferred|normal|deprecated)$/);
      expect(c.mainsnak?.datavalue?.value, q).toHaveProperty('latitude');
      if ('references' in c) expect(Array.isArray(c.references), q).toBe(true);
    }
    expect(qids.some((q) => wikidataFixture.entities[q].claims.P625.some((c: object) => 'references' in c))).toBe(true);
  });
  test('trimResponse drops everything else and leaves the P625 claims as they came', () => {
    const full = structuredClone(wikidataFixture);
    Object.assign(full.entities[qids[0]], { type: 'item', descriptions: { en: { language: 'en', value: 'a city' } } });
    full.entities[qids[0]].claims.P17 = [{ mainsnak: { snaktype: 'value', property: 'P17' }, rank: 'normal' }];
    expect(trimResponse(full)).toEqual(wikidataFixture);
  });
});

describe('the map', () => {
  // Chapter 5 (2026-12-06): east to 46°E for Babylon, north to 56°N for Berlin and Liadi; 20 units a degree.
  test('the box is the one chapter 5 fixes', () => expect(BOX).toEqual({ west: -10, east: 46, south: 28, north: 56 }));
  test('land.svg is drawn at 20 units a degree', () => expect(LAND).toEqual({ width: 1120, height: 560 }));
  test('a degree of longitude is cos 40° of a degree of latitude: the standard parallel is 40°N', () => {
    const [[x0, y0], [x1], [, y1]] = [project(0, 40), project(1, 40), project(0, 41)];
    expect((x1 - x0) / (y0 - y1)).toBeCloseTo(Math.cos((40 * Math.PI) / 180), 12);
    expect(STRETCH).toBeCloseTo(Math.cos((40 * Math.PI) / 180), 15);
  });
  test('the box corners map to the viewBox corners', () => {
    expect(project(BOX.west, BOX.north)).toEqual([0, 0]);
    expect(project(BOX.east, BOX.north)).toEqual([VIEW.width, 0]);
    expect(project(BOX.west, BOX.south)).toEqual([0, VIEW.height]);
    expect(project(BOX.east, BOX.south)).toEqual([VIEW.width, VIEW.height]);
  });
  test('the viewBox is the map frame', () => expect(VIEWBOX).toBe(`0 0 ${+VIEW.width.toFixed(2)} ${VIEW.height}`));
  // The Natural Earth download is pinned (an open follow-up of Plan 1, closed in chapter 5): build-basemap.sh records the
  // zip's address, its sha256 and the day it was downloaded, and refuses a zip with another hash.
  test('land.source.json pins the Natural Earth zip land.svg is drawn from', () => {
    const src = JSON.parse(readFileSync('src/data/map/land.source.json', 'utf8'));
    expect(src.url).toBe('https://naciscdn.org/naturalearth/50m/physical/ne_50m_land.zip');
    expect(src.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(src.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(readFileSync('scripts/build-basemap.sh', 'utf8')).toContain('pins $PINNED');
  });
  test('land.svg is plain lon/lat in its own frame, and fills it', () => {
    const svg = readFileSync('src/data/map/land.svg', 'utf8');
    expect(svg).toMatch(new RegExp(`viewBox="0 0 ${LAND.width} ${LAND.height}"`));
    const ds = [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
    expect(ds.length).toBeGreaterThan(0);
    const n = ds.flatMap((d) => d.match(/-?\d+(?:\.\d+)?/g)!.map(Number));
    const [xs, ys] = [n.filter((_, i) => i % 2 === 0), n.filter((_, i) => i % 2 === 1)];
    // Land reaches all four edges of the box (Ireland, Morocco, the Levant, the North German plain).
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([0, LAND.width, 0, LAND.height]);
  });
  test('narrowed by STRETCH, land.svg falls where project() puts the places', () => {
    // Where a point is in land.svg: plain lon/lat across the box.
    const plain = (lon: number, lat: number) => [
      ((lon - BOX.west) / (BOX.east - BOX.west)) * LAND.width, ((BOX.north - lat) / (BOX.north - BOX.south)) * LAND.height,
    ];
    const points = [[BOX.west, BOX.north], [BOX.east, BOX.south], ...places.map((p) => [p.lon, p.lat])];
    for (const [lon, lat] of points) {
      const [[px, py], [x, y]] = [plain(lon, lat), project(lon, lat)];
      expect(px * STRETCH).toBeCloseTo(x, 9);
      expect(py).toBeCloseTo(y, 9);
    }
  });
  test('every place is inside the box, and belongs to one of chapter 5’s eras', () => {
    expect(places.length).toBeGreaterThan(0);
    for (const p of places) {
      const [x, y] = project(p.lon, p.lat);
      expect(x, p.qid).toBeGreaterThan(0);
      expect(x, p.qid).toBeLessThan(VIEW.width);
      expect(y, p.qid).toBeGreaterThan(0);
      expect(y, p.qid).toBeLessThan(VIEW.height);
      expect(() => eraIndex(p.era), p.qid).not.toThrow();
    }
  });
});

describe('place labels', () => {
  test('a dot in the right half is named to its left; in the left half, to its right', () => {
    expect(labelAnchor([VIEW.width * 0.9, VIEW.height / 2]).side).toBe('left');
    expect(labelAnchor([VIEW.width * 0.1, VIEW.height / 2]).side).toBe('right');
  });
  test('near the top the name hangs below its dot, near the bottom it stands above, elsewhere level', () => {
    expect(labelAnchor([10, 5]).level).toBe('below');
    expect(labelAnchor([10, VIEW.height - 5]).level).toBe('above');
    expect(labelAnchor([10, VIEW.height / 2]).level).toBe('middle');
  });
  test('a place may set its label’s side or level; what it leaves unset comes from where it stands', () => {
    expect(labelAnchor([VIEW.width * 0.1, VIEW.height / 2], { side: 'left' })).toEqual({ side: 'left', level: 'middle' });
    expect(labelAnchor([VIEW.width * 0.9, 5], { level: 'above' })).toEqual({ side: 'left', level: 'above' });
    expect(labelAnchor([VIEW.width * 0.9, 5], {})).toEqual(labelAnchor([VIEW.width * 0.9, 5]));
  });
  test('a label set by hand names only a side (left, right), a level (below, middle, above), or that the dot goes unnamed', () => {
    for (const p of src as Array<{ qid: string; label?: Record<string, unknown> }>) {
      if (!p.label) continue;
      for (const [k, v] of Object.entries(p.label))
        expect([...(k === 'side' ? ['left', 'right'] : k === 'level' ? ['below', 'middle', 'above'] : k === 'named' ? [false] : [])], `${p.qid} ${k}`).toContain(v);
    }
  });
  // Only the era the text has reached is named on the map (map.ts), so names collide only within an era. Two of its
  // places within 24 px of each other on the smallest map (288 px wide) must be named on different sides or levels, or
  // one of them go unnamed (its name kept for screen readers).
  test('two places of one era that stand close on the smallest map are never named from the same anchor', () => {
    const near = 24 * (VIEW.width / 288);
    const marks = (places as Place[]).filter((p) => p.label?.named !== false)
      .map((p) => ({ p, at: project(p.lon, p.lat), a: labelAnchor(project(p.lon, p.lat), p.label) }));
    const clashes = marks.flatMap((x, i) => marks.slice(i + 1)
      .filter((y) => y.p.era === x.p.era && Math.hypot(x.at[0] - y.at[0], x.at[1] - y.at[1]) < near && x.a.side === y.a.side && x.a.level === y.a.level)
      .map((y) => `${x.p.qid} and ${y.p.qid}: both ${x.a.side}, ${x.a.level}`));
    expect(clashes).toEqual([]);
  });
  test('every place’s name stays inside the map, even on the smallest map', () => {
    // The smallest map is 288 px wide (a 320 px phone). As scenes.css draws it: the dot 8 px across, centred on the
    // place, then a 4 px gap and the name, at most 112 × 32 px (two lines of UI type); a name below its dot starts at the
    // dot's bottom, one above it ends at the dot's top. In map units:
    const px = VIEW.width / 288;
    const [w, h, r, gap] = [112 * px, 32 * px, 4 * px, 4 * px];
    for (const p of (places as Place[]).filter((x) => x.label?.named !== false)) {
      const [x, y] = project(p.lon, p.lat);
      const a = labelAnchor([x, y], p.label);
      const left = a.side === 'right' ? x + r + gap : x - r - gap - w;
      const top = a.level === 'middle' ? y - h / 2 : a.level === 'below' ? y + r : y - r - h;
      expect(left, p.qid).toBeGreaterThanOrEqual(0);
      expect(left + w, p.qid).toBeLessThanOrEqual(VIEW.width);
      expect(top, p.qid).toBeGreaterThanOrEqual(0);
      expect(top + h, p.qid).toBeLessThanOrEqual(VIEW.height);
    }
  });
});
