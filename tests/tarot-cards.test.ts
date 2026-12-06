// The tarot cards of the Hermetic path pages (design 2026-12-06 tarot-cards): one historical image per trump of the
// Kircher layout, from the 1909 first printing of the Waite–Smith deck on Wikimedia Commons. The card is the layout's
// (777, Table I, col. XIV); the trump's number is the Commons file title's; the text is written by code.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cardFor, cardImageErrors, readImages, validateImage, type HistoricalImage } from '../src/lib/images';
import { loadLayout } from '../src/lib/layouts';
import { roman } from '../src/lib/wikidata-time';
import { workById } from '../src/lib/works';
import es from '../src/i18n/es.json';
import en from '../src/i18n/en.json';

const FIX = 'tests/fixtures/images';
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const fixture = readJson(`${FIX}/fixture-kircher-plate.json`) as HistoricalImage;
const asCard = (tarot: string, edit: (i: HistoricalImage) => void = () => {}) => {
  const i = structuredClone(fixture);
  delete i.layout;
  i.lenses = [];
  i.tarot = tarot;
  edit(i);
  return i;
};
const CARDS = loadLayout('kircher')!.paths.map((p) => p.tarot!);
const name = (lang: 'es' | 'en', id: string) => ((lang === 'es' ? es : en) as Record<string, string>)[`tarot.${id}`];

describe('the card rules', () => {
  test('a card of the Kircher layout, standing on no lens, is valid', () => {
    expect(validateImage(asCard('star'), FIX)).toEqual([]);
  });
  test('a card the Kircher layout does not have is refused', () => {
    expect(validateImage(asCard('ace-of-cups'), FIX)).toContainEqual(expect.stringMatching(/tarot "ace-of-cups" is not a card of the Kircher layout/));
  });
  test('a card that stands beside a lens on the home tree is refused', () => {
    expect(validateImage(asCard('star', (i) => { i.lenses = ['western']; }), FIX))
      .toContainEqual(expect.stringMatching(/a card stands on its letter's page, beside no lens/));
  });
  test('two images of one card are refused, naming both', () => {
    const a = asCard('star', (i) => { i.id = 'a'; });
    const b = asCard('star', (i) => { i.id = 'b'; });
    expect(cardImageErrors([a, b, asCard('moon')])).toEqual(['the card "star" has two images: a, b']);
    expect(cardImageErrors([a, asCard('moon')])).toEqual([]);
  });
  test('cardFor finds the image of a card, or none', () => {
    const star = asCard('star');
    expect(cardFor([fixture, star], 'star')).toBe(star);
    expect(cardFor([fixture, star], 'moon')).toBeUndefined();
    expect(cardFor([fixture, star], undefined)).toBeUndefined();
  });
});

describe('the 22 cards', () => {
  const cards = readImages().filter((i) => i.tarot);
  const record = (img: HistoricalImage) => readJson(img.records[0]);

  test('one image per card of the Kircher layout, none twice', () => {
    expect(cards.map((i) => i.tarot).sort()).toEqual([...CARDS].sort());
    expect(cardImageErrors(readImages())).toEqual([]);
  });

  test.each(CARDS)('%s', (id) => {
    const img = cards.find((i) => i.tarot === id)!;
    expect(img.id).toBe(`waite-smith-${id}`);
    expect(img).toMatchObject({ work: 'waite-smith-tarot', label: 'western-esoteric', lenses: [], year: 1909 });
    // The Commons file is the 1909 deck's card of that name, numbered as the deck numbers it.
    const rec = record(img);
    const deckName = name('en', id).replace(/^The /, '');
    const m = new RegExp(`^File:RWS1909 - (\\d\\d) ${deckName}\\.jpeg$`).exec(rec.title);
    expect(m, `${rec.title} is not the 1909 deck's ${deckName}`).not.toBeNull();
    expect(rec.meta.DateTimeOriginal).toBe('1909');
    expect(rec.meta.ImageDescription).toMatch(/1909 "Roses & Lilies" deck scanned by Saskia Jansen/);
    expect(img.source).toMatchObject({ url: rec.file.url, sha1: rec.file.sha1 });
    // The text names the card, in each language, and gives its number as the deck prints it.
    // The Fool's 00 is written as a word: a digit 0 is in no record (R45), and roman(0) is empty.
    const n = Number(m![1]);
    for (const lang of ['es', 'en'] as const) {
      expect(img.locus[lang]).toContain(n === 0 ? { es: 'cero', en: 'zero' }[lang] : roman(n));
      expect(img.caption[lang]).toContain(name(lang, id));
      expect(img.alt[lang]).toContain(name(lang, id));
    }
  });

  test('the deck is in the registry as a work the site shows and does not quote', () => {
    expect(workById('waite-smith-tarot')).toMatchObject({ kind: 'reference', tradition: 'western' });
  });
});
