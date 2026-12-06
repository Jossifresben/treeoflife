// Chapter 5's eras on the map (spec 2026-12-06 chapter 5 §2, §5): the date an era shows is computed from its Wikidata
// record, never typed (ruling R45), and the map's places follow the era the text has reached.
import { describe, expect, test } from 'vitest';
import { dateLabel, ERAS, eraDateLabel, eraIndex } from '../src/lib/eras';
import { mountMap, placeState } from '../src/components/scenes/map';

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

// A phone's era strip is one scrolling line, and a hidden map measures nothing: the walk sets the map's step while the pane
// still shows an image, so the strip can only be scrolled once the map is shown again (found reading chapter 5 at 375 px).
function fakeMap(eras: number) {
  const view = { hidden: true };
  const items: Array<Record<string, unknown>> = [];
  const strip = {
    scrollLeft: 0,
    get clientWidth() { return view.hidden ? 0 : 300; },
    get scrollWidth() { return view.hidden ? 0 : eras * 100; },
    getBoundingClientRect: () => ({ left: 0 }),
    querySelector: () => items.find((i) => (i.attrs as Record<string, string>)['aria-current']) ?? null,
  };
  for (let i = 0; i < eras; i++) {
    const attrs: Record<string, string> = {};
    items.push({
      attrs, dataset: { era: String(i) },
      setAttribute: (k: string, v: string) => { attrs[k] = v; },
      removeAttribute: (k: string) => { delete attrs[k]; },
      closest: (sel: string) => (sel === '.map-eras' ? strip : null),
      get offsetWidth() { return view.hidden ? 0 : 100; },
      getBoundingClientRect: () => ({ left: view.hidden ? 0 : i * 100 - strip.scrollLeft }),
    });
  }
  const root = { querySelectorAll: () => items, querySelector: (sel: string) => (sel === '.map-eras' ? strip : null) };
  return { root: root as unknown as HTMLElement, strip, view };
}

describe('the era strip on a phone', () => {
  test('a visible map brings the era reached to the middle of the strip', () => {
    const { root, strip, view } = fakeMap(11);
    view.hidden = false;
    mountMap(root).setStep(5);
    expect(strip.scrollLeft).toBe(5 * 100 - (300 - 100) / 2);
  });
  test('a step set while the map is hidden is centered once the map is shown', () => {
    const { root, strip, view } = fakeMap(11);
    const map = mountMap(root);
    map.setStep(8);
    expect(strip.scrollLeft).toBe(0);
    view.hidden = false;
    map.shown();
    expect(strip.scrollLeft).toBe(8 * 100 - (300 - 100) / 2);
  });
});
