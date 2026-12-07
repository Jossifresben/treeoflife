// Who's who (spec 2026-12-06 whos-who §4, §6): src/data/people.json lists the people the pages name, each with the
// Wikidata item it rests on. A person's dates and places are Wikidata claims, stored by scripts/fetch-people.mjs as
// src/data/records/people/<id>.json beside the response it read (tests/fixtures/wikidata/people/<id>.json). The model
// never types a date or a place (ruling R45): the record says what Wikidata answered.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { peopleFixturePath, peopleRecordPath, personRecordFrom, placeIdsOf } from '../scripts/fetch-people.mjs';
import people from '../src/data/people.json';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const time = (t: string, precision = 9, extra: Record<string, unknown> = {}) =>
  ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { time: t, precision } } }, ...extra });
const place = (qid: string) => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { id: qid } } } });
const circa = { qualifiers: { P1480: [{ snaktype: 'value', datavalue: { value: { id: 'Q5727902' } } }] } };
const person = (claims: Record<string, unknown[]>, sitelinks: Record<string, { title: string }> = {}) =>
  ({ entities: { Q1: { id: 'Q1', labels: { en: { value: 'Someone' }, es: { value: 'Alguien' } }, claims, sitelinks } } });
const places = { entities: {
  Q10: { id: 'Q10', labels: { es: { value: 'Safed' }, en: { value: 'Safed' } } },
  Q11: { id: 'Q11', labels: { es: { value: 'Damasco' }, en: { value: 'Damascus' } } },
  Q12: { id: 'Q12', labels: { en: { value: 'Rudna' } } },
  Q13: { id: 'Q13', labels: { en: { value: 'Sialiec' }, mul: { value: 'Sialiec' } } },
  Q14: { id: 'Q14', labels: {} },
} };
const from = (r: unknown) => personRecordFrom(r, places, 'Q1', 'someone', 'https://x', '2026-12-06');

const QIDS: Record<string, string> = {
  'shimon-bar-yochai': 'Q557405', 'isaac-the-blind': 'Q927296', nahmanides: 'Q355455', 'moses-de-leon': 'Q456758',
  abulafia: 'Q323448', gikatilla: 'Q1704663', cordovero: 'Q733598', luria: 'Q339509', vital: 'Q2302424', pico: 'Q182128',
  reuchlin: 'Q61067', ricius: 'Q84770', kircher: 'Q76738', 'knorr-von-rosenroth': 'Q63484', 'baal-shem-tov': 'Q319062',
  gra: 'Q279359', 'shneur-zalman': 'Q547033', levi: 'Q274681', blavatsky: 'Q189454', westcott: 'Q540538',
  mathers: 'Q705702', waite: 'Q553124', steiner: 'Q78484', crowley: 'Q172684', scholem: 'Q138850', idel: 'Q953339',
  chajes: 'Q112562212', 'ezra-of-girona': 'Q95124523', 'azriel-of-girona': 'Q557882',
};

describe('personRecordFrom', () => {
  test('reads birth and death dates by the era rule (preferred, else first normal), with circa from qualifier P1480', () => {
    const r = from(person({ P569: [time('+1542-00-00T00:00:00Z')], P570: [time('+1620-05-06T00:00:00Z', 11, circa)] }));
    expect(r.born).toEqual({ time: '+1542-00-00T00:00:00Z', precision: 9, circa: false });
    expect(r.died).toEqual({ time: '+1620-05-06T00:00:00Z', precision: 11, circa: true });
  });
  test('a missing death date is null (the living)', () => {
    expect(from(person({ P569: [time('+1947-01-19T00:00:00Z', 11)] })).died).toBeNull();
  });
  test('places come as item ids, named from the places response in both languages', () => {
    const r = from(person({ P569: [time('+1542-00-00T00:00:00Z')], P19: [place('Q10')], P20: [place('Q11')] }));
    expect(r.birthplace).toEqual({ qid: 'Q10', labels: { es: 'Safed', en: 'Safed' } });
    expect(r.deathplace).toEqual({ qid: 'Q11', labels: { es: 'Damasco', en: 'Damascus' } });
  });
  // Ruling (whos-who T1): 3 of the 43 places have no es label on Wikidata (Rudna, Albershof Castle, Sialiec, 2026-12-06).
  // A place's name falls back as Wikidata's own labels do, es → mul → en, and the record says which label it took.
  test('a place with no label in a language takes the multilingual label, else the other language, and says so', () => {
    const at = (q: string) => from(person({ P569: [time('+1542-00-00T00:00:00Z')], P19: [place(q)] })).birthplace;
    expect(at('Q12')).toEqual({ qid: 'Q12', labels: { es: 'Rudna', en: 'Rudna' }, from: { es: 'en' } });
    expect(at('Q13')).toEqual({ qid: 'Q13', labels: { es: 'Sialiec', en: 'Sialiec' }, from: { es: 'mul' } });
  });
  test('a place with no label at all is an error, never a guess', () => {
    expect(() => from(person({ P569: [time('+1542-00-00T00:00:00Z')], P19: [place('Q14')] }))).toThrow(/Q14/);
  });
  test('the Wikipedia titles come from the sitelinks, null when there is no article', () => {
    expect(from(person({ P569: [time('+1542-00-00T00:00:00Z')] }, { enwiki: { title: 'Hayyim Vital' } })).wiki)
      .toEqual({ es: null, en: 'Hayyim Vital' });
  });
  test('the record names the person, the item and its labels', () => {
    const r = from(person({ P569: [time('+1542-00-00T00:00:00Z')] }));
    expect(r).toMatchObject({ kind: 'wikidata', person: 'someone', qid: 'Q1', url: 'https://x', retrieved: '2026-12-06',
      labels: { es: 'Alguien', en: 'Someone' }, birthplace: null, deathplace: null });
  });
  test('throws on an item missing from the response', () => {
    expect(() => personRecordFrom({ entities: {} }, places, 'Q1', 'someone', 'https://x', '2026-12-06')).toThrow(/Q1/);
  });
  // Review (whos-who final, Important 2): with no preferred claim the first one is only the order Wikidata stores
  // them in. A fact Wikidata contests is kept as contested, every claim, so the page shows the contest, not a pick.
  test('claims that disagree, none preferred, are kept as contested, one per value, in Wikidata\'s order', () => {
    const r = from(person({
      P569: [time('+1250-01-01T00:00:00Z', 9, circa), time('+1240-00-00T00:00:00Z', 9, circa)],
      P19: [place('Q10'), place('Q11')],
    }));
    expect(r.contested).toEqual({
      born: [{ time: '+1250-01-01T00:00:00Z', precision: 9, circa: true }, { time: '+1240-00-00T00:00:00Z', precision: 9, circa: true }],
      birthplace: [{ qid: 'Q10', labels: { es: 'Safed', en: 'Safed' } }, { qid: 'Q11', labels: { es: 'Damasco', en: 'Damascus' } }],
    });
    expect(r.born).toEqual({ time: '+1250-01-01T00:00:00Z', precision: 9, circa: true });
  });
  test('a preferred claim settles a contest, and claims that say the same are none', () => {
    const preferred = { ...time('+1602-05-02T00:00:00Z', 11), rank: 'preferred' };
    expect(from(person({ P569: [time('+1601-05-02T00:00:00Z', 11), preferred] })).contested).toBeUndefined();
    expect(from(person({ P569: [time('+1542-00-00T00:00:00Z'), time('+1542-00-00T00:00:00Z')] })).contested).toBeUndefined();
  });
  test('the places response is asked for every contested place', () => {
    const r = person({ P569: [time('+1542-00-00T00:00:00Z')], P19: [place('Q10'), place('Q11')], P20: [place('Q12')] });
    expect(placeIdsOf(r, 'Q1')).toEqual(['Q10', 'Q11', 'Q12']);
  });
});

describe('the registry', () => {
  // The spec's 27, then Ezra and Azriel of Girona (Jossi, 2026-12-07: «add Ezra and Azriel of Girona to the who is who»).
  test('the 29 people, by id and Wikidata item', () => {
    expect(Object.fromEntries(people.map((p) => [p.id, p.qid]))).toEqual(QIDS);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    for (const p of people) expect(p.id).toMatch(/^[a-z0-9-]+$/);
  });
  // Ruling (whos-who T1): a Wikidata value known to be wrong stays in the record, as Wikidata gave it, and the registry
  // says not to show it and why. Today one: Q557405's place of death is Q30277, the year 161 (2026-12-06).
  test('an omitted fact names a fact the record has, with the reason it is not shown', () => {
    const omits = people.flatMap((p) => Object.entries(('omit' in p && p.omit) || {}).map(([k, why]) => [p.id, k, why] as const));
    expect(omits.map(([id, k]) => `${id}.${k}`)).toEqual(['shimon-bar-yochai.deathplace']);
    for (const [id, k, why] of omits) {
      expect(['born', 'died', 'birthplace', 'deathplace'], `${id}.${k}`).toContain(k);
      expect(String(why).length, `${id}.${k}: the reason`).toBeGreaterThan(10);
      expect(readJson(peopleRecordPath(id))[k], `${id}.${k}: the record has it`).not.toBeNull();
    }
  });
  test('the historians are Scholem, Idel and Chajes', () => {
    expect(people.filter((p) => 'historian' in p && p.historian).map((p) => p.id)).toEqual(['scholem', 'idel', 'chajes']);
  });
  test('each has a name and the strings that name them in each language, none of them ambiguous', () => {
    for (const p of people) for (const lang of ['es', 'en'] as const) {
      const n = p.names[lang];
      expect(n.name.length, `${p.id} ${lang}`).toBeGreaterThan(0);
      expect(n.match.length, `${p.id} ${lang}`).toBeGreaterThan(0);
      for (const m of n.match) {
        expect(m.trim(), `${p.id} ${lang}`).toBe(m);
        expect(['Isaac', 'Moisés', 'Moses', 'Abraham', 'Elijah', 'Elías'], `${p.id} ${lang}: «${m}»`).not.toContain(m);
      }
    }
  });
});

describe('the records on file', () => {
  test.each(people.map((p) => [p.id, p.qid]))('%s: stored, for its item, and what the stored response says', (id, qid) => {
    expect(existsSync(peopleRecordPath(id)), `${peopleRecordPath(id)}: run npm run fetch:people`).toBe(true);
    const record = readJson(peopleRecordPath(id));
    expect(record.qid).toBe(qid);
    const fixture = readJson(peopleFixturePath(id));
    expect(personRecordFrom(fixture.person, fixture.places, qid, id, record.url, record.retrieved)).toEqual(record);
  });
});
