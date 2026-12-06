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
  expect(citeLine('es', { work: 'rv1909', locus: '1 Chronicles 29:11' })).toMatch(/, 1 Crónicas 29:11$/);
});
// A Sefaria node locus ("Introduction 21") is stored as Sefaria spells it; only its display takes the page language.
test('citeLine gives a Sefaria node locus its name in the page language', () => {
  expect(citeLine('es', { work: 'shaarei-orah', locus: 'Introduction 21' })).toBe(`${workById('shaarei-orah').title.es}, Introducción 21`);
  expect(citeLine('en', { work: 'shaarei-orah', locus: 'Introduction 21' })).toBe(`${workById('shaarei-orah').title.en}, Introduction 21`);
  expect(citeLine('es', { work: 'shaarei-orah', locus: 'First Gate, Tenth Sefirah 3' })).toMatch(/, Primera puerta, décima sefirá 3$/);
  expect(citeLine('en', { work: 'shaarei-orah', locus: 'First Gate, Tenth Sefirah 3' })).toMatch(/, First Gate, Tenth Sefirah 3$/);
  expect(citeLine('es', { work: 'shaarei-orah', locus: 'Tenth Gate, First Sefirah 1' })).toMatch(/, Décima puerta, primera sefirá 1$/);
  // Numeric loci are untouched.
  expect(citeLine('es', { work: 'pardes-rimonim', locus: '6:1:13' })).toMatch(/, 6:1:13$/);
});
test('a Sefaria node locus with no display name in the registry throws, naming the work', () => {
  expect(() => citeLine('es', { work: 'shaarei-orah', locus: 'Epilogue 2' })).toThrow(/shaarei-orah.*Epilogue 2.*nodes/);
});
test('every Sefaria node name in the registry is given in both languages', () => {
  for (const x of loadWorks())
    for (const [node, shown] of Object.entries(x.nodes ?? {})) expect(shown.es && shown.en, `${x.id}: ${node}`).toBeTruthy();
  // Sha'arei Orah's introduction and its gates, as Sefaria names them (https://www.sefaria.org/api/v2/raw/index/Sha'arei_Orah).
  expect(Object.keys(workById('shaarei-orah').nodes ?? {})).toEqual([
    'Introduction', 'First Gate, Tenth Sefirah', 'Second Gate, Ninth Sefirah', 'Third and Fourth Gates, Seventh and Eight Sefirah',
    'Fifth Gate, Sixth Sefirah', 'Sixth Gate, Fifth Sefirah', 'Seventh Gate, Fourth Sefirah', 'Eight Gate, Third Sefirah',
    'Ninth Gate, Second Sefirah', 'Tenth Gate, First Sefirah',
  ]);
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
// R31: pdf_url is optional; when given, it is the URL the local PDF was obtained from.
test('every scan-route work names its landing page and the local PDF’s sha256, and any pdf_url is https', () => {
  for (const x of loadWorks()) if (x.retrieve?.route === 'scan') {
    expect(x.retrieve.url, x.id).toMatch(/^https:\/\//);
    if (x.retrieve.pdf_url !== undefined) expect(x.retrieve.pdf_url, x.id).toMatch(/^https:\/\//);
    expect(x.retrieve.pdf_sha256, x.id).toMatch(/^[0-9a-f]{64}$/);
  }
});
// Task 9a of Plan 2a. 777 is cited from its first edition (1909), a scan with no text layer, through the scan route
// (rulings R26, R30, R31, R33): the URL Jossi gave, never fetched, is both url and pdf_url, and the sha256 pins his copy.
// Its edition line states only what the title page (PDF p. 7) shows.
test('777 is the 1909 first edition, cited from The 100th Monkey Press scan through the scan route', () => {
  const w = workById('crowley-777');
  const PDF = 'https://www.100thmonkeypress.com/biblio/acrowley/books/777_1909/777_text.pdf';
  expect(w.retrieve).toEqual({ route: 'scan', url: PDF, pdf_url: PDF, pdf_sha256: 'aa57637fb1bb85e6dec6ff870ac9262b6bed5552c1805c3b3b29820a7914ede2' });
  expect(w.edition).toMatch(/^777 vel Prolegomena Symbolica… London and Felling-on-Tyne, The Walter Scott Publishing Co\., Ltd\. 1909/);
  expect(w.edition).not.toMatch(/1955|Revised/);
  expect(w.licence).toMatch(/100th Monkey Press/);
  expect(w.licence).not.toMatch(/1955/);
});
// The Hermetic sefirah pages date each reading from its work's edition line, so each line states what the retrieved
// scan's title page shows: Kircher's Tomus II, pars prima (Classis IV, the Cabala, is in this part), and the
// second edition of Lévi's Dogme et rituel, the one the Internet Archive's scans hold.
test('the edition lines of Kircher and Lévi state the parts and editions their text files hold', () => {
  const kircher = workById('kircher-oedipus');
  expect(kircher.retrieve).toMatchObject({ route: 'url', text_url: 'https://archive.org/download/A027083/A027083_djvu.txt' });
  expect(kircher.edition).toMatch(/pars prima/i);
  expect(kircher.edition).toMatch(/1653/);
  const levi = workById('levi-dogme-rituel');
  expect(levi.edition).toMatch(/Deuxième édition/);
  expect(levi.edition).toMatch(/1861/);
  expect(levi.edition).not.toMatch(/1854|1856/);
});
