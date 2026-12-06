// Who's who (spec 2026-12-06 whos-who §8): an entry's head line, its dates and its places, is written by code from the
// person's Wikidata record (ruling R45), never typed. Entries are grouped by birth century, historians last.
import { describe, expect, test } from 'vitest';
import { byBirth, groupOf, lifeSpan, PEOPLE, peopleHref, personRecord, placesLine, shownRecord, wikiSnapshot, type PersonRecord } from '../src/lib/people';
import type { PageData } from '../src/lib/schema';

const at = (time: string, precision = 9, circa = false) => ({ time, precision, circa });
const place = (es: string, en: string) => ({ qid: 'Q1', labels: { es, en } });
const rec = (o: Partial<PersonRecord>): PersonRecord => ({
  kind: 'wikidata', person: 'x', qid: 'Q1', url: 'https://x', retrieved: '2026-12-06', labels: {},
  born: null, died: null, birthplace: null, deathplace: null, wiki: { es: null, en: null }, ...o,
});
const span = (born: PersonRecord['born'], died: PersonRecord['died'], lang: 'es' | 'en' = 'es') => lifeSpan(rec({ born, died }), lang);

describe('lifeSpan', () => {
  test('years, from a year or a day', () => {
    expect(span(at('+1542-00-00T00:00:00Z'), at('+1620-04-23T00:00:00Z', 11))).toBe('1542–1620');
    expect(span(at('+1542-10-11T00:00:00Z', 11), at('+1620-04-23T00:00:00Z', 11), 'en')).toBe('1542–1620');
  });
  test('circa on either side, with a spaced dash', () => {
    expect(span(at('+1160-00-00T00:00:00Z', 9, true), at('+1235-00-00T00:00:00Z', 9, true))).toBe('c. 1160 – c. 1235');
    expect(span(at('+1160-00-00T00:00:00Z', 9, true), at('+1235-00-00T00:00:00Z', 9, true), 'en')).toBe('c. 1160 – c. 1235');
    expect(span(at('+1160-00-00T00:00:00Z', 9, true), at('+1235-00-00T00:00:00Z'))).toBe('c. 1160 – 1235');
  });
  test('a decade', () => {
    expect(span(at('+1230-00-00T00:00:00Z', 8), at('+1290-00-00T00:00:00Z'))).toBe('década de 1230 – 1290');
    expect(span(at('+1230-00-00T00:00:00Z', 8), at('+1290-00-00T00:00:00Z'), 'en')).toBe('1230s – 1290');
  });
  test('a century, by the Wikibase rule (1201–1300 is the 13th)', () => {
    expect(span(at('+1300-00-00T00:00:00Z', 7), at('+1350-00-00T00:00:00Z'))).toBe('s. XIII – 1350');
    expect(span(at('+1300-00-00T00:00:00Z', 7), at('+1350-00-00T00:00:00Z'), 'en')).toBe('13th c. – 1350');
  });
  test('both sides the same text shows once', () => {
    expect(span(at('+0200-00-00T00:00:00Z', 7), at('+0150-00-00T00:00:00Z', 7))).toBe('s. II');
  });
  test('the living: born only', () => {
    expect(span(at('+1947-01-19T00:00:00Z', 11), null)).toBe('n. 1947');
    expect(span(at('+1947-01-19T00:00:00Z', 11), null, 'en')).toBe('b. 1947');
  });
  test('throws on a precision coarser than a century', () => {
    expect(() => span(at('+1000-00-00T00:00:00Z', 6), null)).toThrow(/precision/);
  });
});

describe('placesLine', () => {
  const p = (b: PersonRecord['birthplace'], d: PersonRecord['deathplace'], lang: 'es' | 'en') => placesLine(rec({ birthplace: b, deathplace: d }), lang);
  test('birthplace → deathplace, in the page language', () => {
    expect(p(place('Safed', 'Safed'), place('Damasco', 'Damascus'), 'es')).toBe('Safed → Damasco');
    expect(p(place('Safed', 'Safed'), place('Damasco', 'Damascus'), 'en')).toBe('Safed → Damascus');
  });
  test('a missing place is left out; none gives null', () => {
    expect(p(place('Safed', 'Safed'), null, 'es')).toBe('Safed');
    expect(p(null, place('Damasco', 'Damascus'), 'es')).toBe('→ Damasco');
    expect(p(null, null, 'en')).toBeNull();
  });
});

describe('groupOf and byBirth', () => {
  const person = (id: string, historian = false) => ({ id, qid: 'Q1', ...(historian ? { historian: true } : {}), names: { es: { name: id, match: [id] }, en: { name: id, match: [id] } } });
  test('the birth century, as a heading', () => {
    expect(groupOf(person('vital'), rec({ born: at('+1542-10-11T00:00:00Z', 11) }), 'es')).toEqual({ key: 'c16', heading: 'Siglo XVI', order: 16 });
    expect(groupOf(person('vital'), rec({ born: at('+1542-10-11T00:00:00Z', 11) }), 'en')).toEqual({ key: 'c16', heading: '16th century', order: 16 });
  });
  test('historians form their own group, last', () => {
    expect(groupOf(person('idel', true), rec({ born: at('+1947-01-19T00:00:00Z', 11) }), 'es')).toEqual({ key: 'historians', heading: 'Historiadores', order: Infinity });
    expect(groupOf(person('idel', true), rec({ born: at('+1947-01-19T00:00:00Z', 11) }), 'en')).toEqual({ key: 'historians', heading: 'Historians', order: Infinity });
  });
  test('byBirth orders by birth date', () => {
    const a = rec({ born: at('+1542-10-11T00:00:00Z', 11) });
    const b = rec({ born: at('+1534-01-01T00:00:00Z', 9) });
    expect([a, b].sort(byBirth)).toEqual([b, a]);
  });
});

describe('the records as the page shows them', () => {
  test('every person has a record and a head line', () => {
    for (const p of PEOPLE) {
      expect(personRecord(p.id).qid).toBe(p.qid);
      expect(lifeSpan(shownRecord(p.id), 'es').length, p.id).toBeGreaterThan(0);
    }
  });
  test('a fact the registry omits is not shown, though the record keeps it', () => {
    expect(personRecord('shimon-bar-yochai').deathplace).not.toBeNull();
    expect(shownRecord('shimon-bar-yochai').deathplace).toBeNull();
    expect(placesLine(shownRecord('shimon-bar-yochai'), 'es')).toBe('Galilea');
  });
  test('the real lines of three people', () => {
    expect([lifeSpan(shownRecord('vital'), 'es'), placesLine(shownRecord('vital'), 'es')]).toEqual(['1542–1620', 'Safed → Damasco']);
    expect(lifeSpan(shownRecord('nahmanides'), 'en')).toBe('c. 1194 – c. 1270');
    expect(lifeSpan(shownRecord('idel'), 'es')).toBe('n. 1947');
  });
  test('a snapshot where there is an article, null where there is none', () => {
    expect(wikiSnapshot('vital', 'es')?.lang).toBe('es');
    expect(wikiSnapshot('idel', 'es')).toBeNull();
  });
});

describe('peopleHref', () => {
  const common = { status: 'approved', drafted_by: 'claude', drafted_on: '2026-12-06', sources: [] } as const;
  const page = (lang: 'es' | 'en', slug: string) =>
    ({ ...common, kind: 'page', id: 'whos-who', slug, title: 'x', lang, label: 'authorial', period: 'x' }) as unknown as PageData;
  const person = (id: string, lang: 'es' | 'en') => ({ ...common, kind: 'person', id, lang, wiki: ['en'] }) as unknown as PageData;
  test('the entry on the Who\'s who page, when the page and the entry are live in that language', () => {
    const live = [page('es', 'quien-es-quien'), person('vital', 'es'), person('luria', 'en')];
    expect(peopleHref('es', live)('vital')).toBe('/es/quien-es-quien/#vital');
    expect(peopleHref('es', live)('luria')).toBeNull();
  });
  test('null for everyone when the page is not live in that language', () => {
    expect(peopleHref('en', [page('es', 'quien-es-quien'), person('vital', 'en')])('vital')).toBeNull();
  });
});
