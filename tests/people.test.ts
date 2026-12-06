// Who's who (spec 2026-12-06 whos-who §8): an entry's head line, its dates and its places, is written by code from the
// person's Wikidata record (ruling R45), never typed. Entries are grouped by birth century, historians last.
import { describe, expect, test } from 'vitest';
import { asShown, byBirth, groupOf, lifeSpan, PEOPLE, peopleHref, personRecord, placesLine, shownPeople, shownRecord, wikiSnapshot, type PersonRecord } from '../src/lib/people';
import { published } from '../src/lib/publish';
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
  test('a contested date shows every value Wikidata gives, earliest first, with a spaced dash', () => {
    const born = at('+1250-01-01T00:00:00Z', 9, true);
    const r = rec({ born, died: at('+1305-00-00T00:00:00Z'), contested: { born: [born, at('+1240-00-00T00:00:00Z', 9, true)] } });
    expect(lifeSpan(r, 'es')).toBe('c. 1240 / c. 1250 – 1305');
    const d = rec({ born: at('+1240-00-00T00:00:00Z'), died: at('+1292-00-00T00:00:00Z'), contested: { died: [at('+1292-00-00T00:00:00Z'), at('+1291-01-01T00:00:00Z')] } });
    expect(lifeSpan(d, 'en')).toBe('1240 – 1291 / 1292');
  });
  test('a contest between a year and the same year circa shows the year circa, once', () => {
    const died = at('+1325-01-01T00:00:00Z');
    expect(lifeSpan(rec({ born: at('+1248-00-00T00:00:00Z'), died, contested: { died: [died, at('+1325-00-00T00:00:00Z', 9, true)] } }), 'es')).toBe('1248 – c. 1325');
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
  test('a contested place shows every place Wikidata gives, in its order', () => {
    const g = { qid: 'Q11953', labels: { es: 'Guadalajara', en: 'Guadalajara' } };
    const l = { qid: 'Q15699', labels: { es: 'León', en: 'León' } };
    const r = rec({ birthplace: g, deathplace: place('Arévalo', 'Arévalo'), contested: { birthplace: [g, l] } });
    expect(placesLine(r, 'es')).toBe('Guadalajara / León → Arévalo');
  });
});

describe('asShown: the registry\'s rulings on a record', () => {
  const g = { qid: 'Q11953', labels: { es: 'Guadalajara', en: 'Guadalajara' } };
  const l = { qid: 'Q15699', labels: { es: 'León', en: 'León' } };
  const c1250 = at('+1250-01-01T00:00:00Z', 9, true);
  const c1240 = at('+1240-00-00T00:00:00Z', 9, true);
  const r = rec({ born: c1250, birthplace: g, contested: { born: [c1250, c1240], birthplace: [g, l] } });
  const who = (o: object) => ({ id: 'x', qid: 'Q1', names: { es: { name: 'x', match: ['x'] }, en: { name: 'x', match: ['x'] } }, ...o });
  test('a pick settles a contest: the place by its item, the date by its year', () => {
    const s = asShown(r, who({ pick: { birthplace: { value: 'Q15699', why: 'x' }, born: { value: '1240', why: 'x' } } }));
    expect(s.birthplace).toEqual(l);
    expect(s.born).toEqual(c1240);
    expect(s.contested).toEqual({});
  });
  test('a pick that names no value Wikidata gives, or a fact it does not contest, is an error', () => {
    expect(() => asShown(r, who({ pick: { birthplace: { value: 'Q1', why: 'x' } } }))).toThrow(/Q1/);
    expect(() => asShown(r, who({ pick: { died: { value: '1305', why: 'x' } } }))).toThrow(/died/);
  });
  test('an omitted fact is not shown, contested or not', () => {
    const s = asShown(r, who({ omit: { birthplace: 'x' } }));
    expect(s.birthplace).toBeNull();
    expect(s.contested).toEqual({ born: [c1250, c1240] });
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
  test('Moses de León, whose birth Wikidata contests, shows the contest', () => {
    expect(lifeSpan(shownRecord('moses-de-leon'), 'es')).toBe('c. 1240 / c. 1250 – 1305');
    expect(placesLine(shownRecord('moses-de-leon'), 'es')).toMatch(/^Guadalajara \/ León → /);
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

describe('shownPeople: the entries the Who\'s who page lists', () => {
  // The batch state (review, whos-who final): the page approved, one person approved, one half-approved, one draft.
  const common = { drafted_by: 'claude', drafted_on: '2026-12-06', sources: [] } as const;
  const page = (lang: 'es' | 'en', slug: string) =>
    ({ ...common, status: 'approved', kind: 'page', id: 'whos-who', slug, title: 'x', lang, label: 'authorial', period: 'x' }) as unknown as PageData;
  const person = (id: string, lang: 'es' | 'en', status: 'approved' | 'draft') =>
    ({ ...common, status, kind: 'person', id, lang, wiki: ['en'] }) as unknown as PageData;
  const all = [
    page('es', 'quien-es-quien'), page('en', 'whos-who'),
    person('vital', 'es', 'approved'), person('vital', 'en', 'approved'),
    person('luria', 'es', 'approved'), person('luria', 'en', 'draft'),
    person('cordovero', 'es', 'draft'), person('cordovero', 'en', 'draft'),
    person('pico', 'es', 'approved'), person('pico', 'en', 'approved'),
  ];
  const named = new Set(['vital', 'luria', 'cordovero']);
  const ids = (ds: PageData[]) => ds.map((d) => d.id);

  test('production lists only a person whose pair is approved, and links only that one', () => {
    expect(ids(shownPeople(all, 'production', 'es', named))).toEqual(['vital']);
    const href = peopleHref('es', published(all, 'production'));
    expect(['vital', 'luria', 'cordovero'].map(href)).toEqual(['/es/quien-es-quien/#vital', null, null]);
  });
  test('preview lists the drafts too, in the language asked', () => {
    expect(ids(shownPeople(all, 'preview', 'en', named))).toEqual(['vital', 'luria', 'cordovero']);
    expect(shownPeople(all, 'preview', 'en', named).every((d) => d.lang === 'en')).toBe(true);
  });
  test('a live person no page names is not listed', () => {
    expect(ids(shownPeople(all, 'production', 'es', named))).not.toContain('pico');
  });
});
