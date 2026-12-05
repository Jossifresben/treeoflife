import { expect, test } from 'vitest';
import { pageSchema } from '../src/lib/schema';
import { citeLine, loadWorks, workById } from '../src/lib/works';

const validSefirah = {
  label: 'tradition', period: 'Medieval', sources: [{ work: 'sefer-yetzirah', locus: '1:1' }],
  status: 'draft', drafted_by: 'claude', drafted_on: '2026-12-05',
  kind: 'sefirah', id: 'hesed', lang: 'es', title: 'Jésed', lens: 'jewish',
};

test('every work has a unique id, a kind, a tradition, both titles and a licence', () => {
  const w = loadWorks();
  expect(new Set(w.map((x) => x.id)).size).toBe(w.length);
  for (const x of w) {
    expect(['primary', 'reference', 'snapshot']).toContain(x.kind);
    expect(['jewish', 'western', 'modern', 'bible']).toContain(x.tradition);
    expect(x.title.es && x.title.en && x.licence, x.id).toBeTruthy();
  }
});
test('every author, where present, is given in both languages', () => {
  for (const x of loadWorks()) if (x.author) expect(x.author.es && x.author.en, x.id).toBeTruthy();
  expect(workById('pardes-rimonim').author).toEqual({ es: 'Moisés Cordovero', en: 'Moses Cordovero' });
});
test('primary works carry a retrieve route', () => {
  // steiner-ga-353 is the one exception: its German archive is found in a later plan (chapter 6).
  for (const x of loadWorks().filter((x) => x.kind === 'primary' && x.id !== 'steiner-ga-353')) expect(x.retrieve, x.id).toBeDefined();
  expect(workById('steiner-ga-353').retrieve).toBeUndefined();
});
test('unknown id throws with the file named', () => expect(() => workById('nope')).toThrow(/Unknown work "nope".*works\.json/));
test('citeLine uses the title in the page language', () => {
  expect(citeLine('es', { work: 'pardes-rimonim', locus: '8:1' })).toMatch(/, 8:1$/);
  expect(citeLine('es', { work: 'pardes-rimonim' })).toBe(workById('pardes-rimonim').title.es);
  expect(citeLine('en', { work: 'pardes-rimonim' })).toBe(workById('pardes-rimonim').title.en);
});
test('citeLine gives a Bible locus its book name in the page language', () => {
  expect(citeLine('es', { work: 'rv1909', locus: 'Genesis 2:9' })).toMatch(/Génesis 2:9$/);
  expect(citeLine('en', { work: 'rv1909', locus: 'Genesis 2:9' })).toMatch(/, Genesis 2:9$/);
  expect(citeLine('es', { work: 'tanakh-he', locus: 'Proverbs 3:18' })).toBe(`${workById('tanakh-he').title.es}, Proverbios 3:18`);
  expect(citeLine('en', { work: 'tanakh-he', locus: 'Isaiah 43:7' })).toBe(`${workById('tanakh-he').title.en}, Isaiah 43:7`);
  expect(citeLine('es', { work: 'tanakh-he', locus: 'Isaiah 43:7' })).toMatch(/, Isaías 43:7$/);
});
test('schema accepts a registry id', () => expect(pageSchema.safeParse(validSefirah).success).toBe(true));
test('schema rejects an unknown work id', () => expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'Zohar' }] }).success).toBe(false));
test('schema rejects a locus on a reference work', () => {
  expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'scholem-major-trends', locus: 'p. 3' }] }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'scholem-major-trends' }] }).success).toBe(true);
});
test('the two Wikisource works name their verse mapper', () => {
  expect(workById('tanakh-he').retrieve).toEqual({ route: 'wikisource', lang: 'he', verses: 'he' });
  expect(workById('rv1909').retrieve).toEqual({ route: 'wikisource', lang: 'es', verses: 'rv1909' });
});
test('every url-route work has a text_url that is a plain-text archive.org download', () => {
  for (const x of loadWorks()) if (x.retrieve?.route === 'url') expect(x.retrieve.text_url, x.id).toMatch(/^https:\/\/archive\.org\/download\/.+_djvu\.txt$/);
});
