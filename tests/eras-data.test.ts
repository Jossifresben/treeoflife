// Chapter 5's eras (spec 2026-12-06 chapter 5 §4–§5): src/data/eras.json lists them in walk order; an era's date is a
// Wikidata claim, stored by scripts/fetch-era-dates.mjs as src/data/records/eras/<era>.json beside the response it read
// (tests/fixtures/wikidata/eras/<era>.json). The model never types the date (ruling R45): it names the item and the
// property, and the record says what Wikidata answered.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { eraDateFrom, eraRecordPath, ERA_PROPERTIES } from '../scripts/fetch-era-dates.mjs';
import eras from '../src/data/eras.json';
import places from '../src/data/places.src.json';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const time = (t: string, precision = 9, rank = 'normal') =>
  ({ rank, mainsnak: { snaktype: 'value', datavalue: { value: { time: t, precision } } } });
const item = (claims: Record<string, unknown[]>) => ({ entities: { Q1: { id: 'Q1', claims } } });

describe('eraDateFrom', () => {
  test('reads the preferred claim, else the first normal one, never a deprecated one', () => {
    expect(eraDateFrom(item({ P585: [time('+1492-03-31T00:00:00Z', 11)] }), 'Q1', 'P585'))
      .toEqual({ time: '+1492-03-31T00:00:00Z', precision: 11 });
    expect(eraDateFrom(item({ P571: [time('+1200-00-00T00:00:00Z', 7), time('+1250-00-00T00:00:00Z', 7, 'preferred')] }), 'Q1', 'P571'))
      .toEqual({ time: '+1250-00-00T00:00:00Z', precision: 7 });
    expect(eraDateFrom(item({ P571: [time('+1100-00-00T00:00:00Z', 9, 'deprecated'), time('+1180-00-00T00:00:00Z')] }), 'Q1', 'P571'))
      .toEqual({ time: '+1180-00-00T00:00:00Z', precision: 9 });
  });
  test('throws on a missing item, a missing property, only deprecated claims, or a value that is not a time', () => {
    expect(() => eraDateFrom({ entities: {} }, 'Q1', 'P571')).toThrow(/Q1/);
    expect(() => eraDateFrom(item({}), 'Q1', 'P571')).toThrow(/P571/);
    expect(() => eraDateFrom(item({ P571: [time('+1100-00-00T00:00:00Z', 9, 'deprecated')] }), 'Q1', 'P571')).toThrow(/P571/);
    expect(() => eraDateFrom(item({ P571: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'x' } } }] }), 'Q1', 'P571')).toThrow(/time/);
  });
  test('takes only the date properties it knows', () => {
    expect(ERA_PROPERTIES).toEqual(['P577', 'P571', 'P585', 'P569', 'P570']);
    expect(() => eraDateFrom(item({ P31: [time('+1492-00-00T00:00:00Z')] }), 'Q1', 'P31')).toThrow(/P31/);
  });
});

describe('the eras on file', () => {
  test('each has a unique slug id, a name in both languages, and at most two dates with a way to show them', () => {
    expect(eras.length).toBeGreaterThan(0);
    expect(new Set(eras.map((e) => e.id)).size).toBe(eras.length);
    for (const e of eras) {
      expect(e.id).toMatch(/^[a-z0-9-]+$/);
      expect(e.name.es.trim(), e.id).not.toBe('');
      expect(e.name.en.trim(), e.id).not.toBe('');
      expect(e.dates.length, e.id).toBeLessThanOrEqual(2);
      expect(['century', 'year'], e.id).toContain(e.show);
    }
  });
  test('a dated era has its stored record, and each date in it is what the saved Wikidata response says', () => {
    for (const e of eras.filter((x) => x.dates.length)) {
      expect(existsSync(eraRecordPath(e.id)), e.id).toBe(true);
      const r = readJson(eraRecordPath(e.id));
      expect(r, e.id).toMatchObject({ kind: 'wikidata', era: e.id });
      expect(r.retrieved, e.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const fixture = readJson(`tests/fixtures/wikidata/eras/${e.id}.json`);
      expect(r.dates.map((d: { qid: string; property: string }) => ({ qid: d.qid, property: d.property })), e.id).toEqual(e.dates);
      for (const d of r.dates) {
        expect(ERA_PROPERTIES, e.id).toContain(d.property);
        expect(r.url, e.id).toContain(d.qid);
        expect({ time: d.time, precision: d.precision }, `${e.id} ${d.qid}`).toEqual(eraDateFrom(fixture, d.qid, d.property));
      }
    }
  });
  test('an undated era has no record', () => {
    for (const e of eras.filter((x) => !x.dates.length)) expect(existsSync(eraRecordPath(e.id)), e.id).toBe(false);
  });
  test('every place on the map belongs to an era', () => {
    const ids = new Set(eras.map((e) => e.id));
    for (const p of places) expect(ids.has(p.era), `${p.qid} ${p.era}`).toBe(true);
  });
});
