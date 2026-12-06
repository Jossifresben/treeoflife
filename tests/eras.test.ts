// Chapter 5's eras on the map (spec 2026-12-06 chapter 5 §2, §5): the date an era shows is computed from its Wikidata
// record, never typed (ruling R45), and the map's places follow the era the text has reached.
import { describe, expect, test } from 'vitest';
import { dateLabel, ERAS, eraDateLabel, eraIndex } from '../src/lib/eras';
import { placeState } from '../src/components/scenes/map';

const at = (time: string, precision: number) => ({ time, precision });

describe('dateLabel', () => {
  test('a century, as Wikibase shows it: the 13th runs from 1201 to 1300', () => {
    expect(dateLabel([at('+1300-00-00T00:00:00Z', 7)], 'century', 'es')).toBe('siglo XIII');
    expect(dateLabel([at('+1250-00-00T00:00:00Z', 7)], 'century', 'en')).toBe('13th century');
    expect(dateLabel([at('+1301-00-00T00:00:00Z', 9)], 'century', 'en')).toBe('14th century');
    expect(dateLabel([at('+1270-01-01T00:00:00Z', 11)], 'century', 'es')).toBe('siglo XIII');
  });
  test('English ordinals: 1st, 2nd, 3rd, 11th to 13th, 21st', () => {
    const c = (y: number) => dateLabel([at(`+${y}-00-00T00:00:00Z`, 9)], 'century', 'en');
    expect([c(50), c(150), c(250), c(1050), c(1150), c(1250), c(2050)])
      .toEqual(['1st century', '2nd century', '3rd century', '11th century', '12th century', '13th century', '21st century']);
  });
  test('two dates in different centuries make a span; in the same century, one', () => {
    expect(dateLabel([at('+1494-11-17T00:00:00Z', 11), at('+1689-05-08T00:00:00Z', 11)], 'century', 'es')).toBe('siglos XV–XVII');
    expect(dateLabel([at('+1494-11-17T00:00:00Z', 11), at('+1689-05-08T00:00:00Z', 11)], 'century', 'en')).toBe('15th–17th centuries');
    expect(dateLabel([at('+1810-00-00T00:00:00Z', 9), at('+1888-00-00T00:00:00Z', 9)], 'century', 'es')).toBe('siglo XIX');
  });
  test('a year, or a span of years, only at year precision or finer', () => {
    expect(dateLabel([at('+1492-03-31T00:00:00Z', 11)], 'year', 'es')).toBe('1492');
    expect(dateLabel([at('+1652-00-00T00:00:00Z', 9), at('+1654-00-00T00:00:00Z', 9)], 'year', 'en')).toBe('1652–1654');
    expect(() => dateLabel([at('+1300-00-00T00:00:00Z', 7)], 'year', 'es')).toThrow(/precision/);
  });
  test('no dates, no label', () => expect(dateLabel([], 'century', 'es')).toBeNull());
});

describe('the eras on file', () => {
  test('eraIndex gives walk order and refuses an unknown era', () => {
    ERAS.forEach((e, i) => expect(eraIndex(e.id)).toBe(i));
    expect(() => eraIndex('nowhere')).toThrow(/nowhere/);
  });
  test('each era with dates has a label in both languages; one without has none', () => {
    for (const e of ERAS) {
      if (e.dates.length) for (const l of ['es', 'en'] as const) expect(eraDateLabel(e.id, l), `${e.id} ${l}`).toMatch(/\d|[IVXL]/);
      else expect(eraDateLabel(e.id, 'es'), e.id).toBeNull();
    }
  });
});

describe('placeState', () => {
  test('earlier eras are past, the era reached is now, later ones are still to come', () => {
    expect(placeState(2, 3)).toBe('past');
    expect(placeState(3, 3)).toBe('now');
    expect(placeState(4, 3)).toBe('later');
  });
  test('with no step (the scene’s final state, as without JS) every place is now', () => {
    expect(placeState(4, undefined)).toBe('now');
    expect(placeState(0, undefined)).toBe('now');
  });
});
