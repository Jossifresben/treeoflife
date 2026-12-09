import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { firstPublishedFrom } from '../scripts/fetch-first-published.mjs';
import { pageSchema } from '../src/lib/schema';
import { t } from '../src/lib/i18n';
import { localLocus } from '../src/lib/locus-words';
import { citeLine, loadWorks, sourceList, workById } from '../src/lib/works';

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
// The source list under a text (critique of 2026-12-09, item 10): a verse and its translation are one entry, and a
// reference work names its author and year.
test('sourceList joins a Hebrew verse and the translation after it into one entry', () => {
  expect(sourceList('en', [{ work: 'tanakh-he', locus: 'Genesis 2:9' }, { work: 'jps1917', locus: 'Genesis 2:9' }]))
    .toEqual(['Genesis 2:9 (Hebrew: Miqra according to the Masorah; English: JPS 1917)']);
  expect(sourceList('es', [{ work: 'tanakh-he', locus: 'Genesis 2:9' }, { work: 'rv1909', locus: 'Genesis 2:9' }]))
    .toEqual(['Génesis 2:9 (hebreo: Mikrá según la Masorá; castellano: Reina-Valera 1909)']);
  expect(sourceList('en', [{ work: 'tanakh-he', locus: 'Proverbs 3:18' }, { work: 'jps1917-print', locus: 'Proverbs 3:18' }]))
    .toEqual(['Proverbs 3:18 (Hebrew: Miqra according to the Masorah; English: JPS 1917)']);
});
test('sourceList gives the translation its own verse where its numbering differs', () => {
  expect(sourceList('es', [{ work: 'tanakh-he', locus: 'Psalms 22:29' }, { work: 'rv1909', locus: 'Psalms 22:28' }]))
    .toEqual(['Salmos 22:29 (hebreo: Mikrá según la Masorá; castellano: Reina-Valera 1909, 22:28)']);
});
test('sourceList leaves a lone verse, other works and their order as they are', () => {
  const s = [{ work: 'etz-chaim', locus: '1:2:2' }, { work: 'tanakh-he', locus: 'Genesis 2:9' }, { work: 'jps1917', locus: 'Genesis 3:22' }];
  expect(sourceList('en', s)).toEqual(s.map((x) => citeLine('en', x)));
});
test('sourceList gives numeric loci of one work, cited in a row, one entry; a worded locus keeps its own', () => {
  const ec = workById('etz-chaim').title.en;
  expect(sourceList('en', [{ work: 'etz-chaim', locus: '1:2:1' }, { work: 'etz-chaim', locus: '5:6:2' }, { work: 'etz-chaim', locus: '5:7:3-4' },
    { work: 'sefer-yetzirah', locus: '1:2' }, { work: 'etz-chaim', locus: '9:1:1' }]))
    .toEqual([`${ec}, 1:2:1, 5:6:2, 5:7:3-4`, citeLine('en', { work: 'sefer-yetzirah', locus: '1:2' }), `${ec}, 9:1:1`]);
  const intro = [{ work: 'shaar-hahakdamot', locus: 'Introductions 1:11' }, { work: 'shaar-hahakdamot', locus: 'Introductions 1:12' }];
  expect(sourceList('en', intro)).toEqual(intro.map((x) => citeLine('en', x)));
});
test('sourceList names a reference work’s author, and its year when the edition is one', () => {
  expect(sourceList('en', [{ work: 'scholem-major-trends' }])).toEqual(['Gershom Scholem, Major Trends in Jewish Mysticism (1941)']);
  expect(sourceList('es', [{ work: 'scholem-major-trends' }])).toEqual(['Gershom Scholem, Las grandes tendencias de la mística judía (1941)']);
  expect(sourceList('en', [{ work: 'chajes-kabbalistic-tree' }])).toEqual(['J. H. Chajes, The Kabbalistic Tree']);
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
// Final review I-6: a url or scan locus is stored in English; a Spanish page shows the site's own locus words in Spanish,
// and leaves the book's own words (Mathers's section titles, Kircher's Latin, Lévi's French, quoted incipits) alone.
test('citeLine gives a url or scan locus the site’s locus words in the page language', () => {
  const cases: Array<[string, string, string]> = [
    ['mathers-kabbalah-unveiled', 'Introduction §44, p. 24', 'Introducción §44, p. 24'],
    ['mathers-kabbalah-unveiled', 'Greater Holy Assembly §566, note', 'Greater Holy Assembly §566, nota'],
    ['mathers-kabbalah-unveiled', 'Preface', 'Prefacio'],
    ['crowley-777', 'Table I, cols. II, III and V, key scale 1–10', 'Tabla I, cols. II, III y V, escala clave 1–10'],
    ['crowley-777', 'Title page', 'Portada'],
    ['mathers-kabbalah-unveiled', 'Title page, imprint', 'Portada, pie de imprenta'],
    ['levi-dogme-rituel', 'Dogme, ch. X («Mais Géburah et Chesed…»)', 'Dogme, cap. X («Mais Géburah et Chesed…»)'],
    ['levi-dogme-rituel', 'Dogme, ch. X, Jesod, continued', 'Dogme, cap. X, Jesod, continuación'],
    ['kircher-oedipus', 'Classis IV, cap. VIII, closing paragraph', 'Classis IV, cap. VIII, párrafo final'],
    ['kircher-oedipus', 'Classis IV, cap. VIII, § II (Netsah: attributa)', 'Classis IV, cap. VIII, § II (Netsah: attributa)'],
  ];
  for (const [work, locus, es] of cases) {
    expect(citeLine('es', { work, locus })).toBe(`${workById(work).title.es}, ${es}`);
    expect(citeLine('en', { work, locus })).toBe(`${workById(work).title.en}, ${locus}`);
  }
  expect(localLocus('ch. X («a note and a Table»), note', 'es')).toBe('cap. X («a note and a Table»), nota');
  expect(localLocus('Notebook, chapter, band', 'es')).toBe('Notebook, chapter, band');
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
// Final review I-7: a work whose text the site quotes under a non-commercial licence (CC BY-NC), not the site's CC BY-SA,
// carries a licence note, which the Sources page shows beside it in both languages.
test('every non-commercial work carries a licence note, written in both languages', () => {
  const nc = loadWorks().filter((w) => /\bCC[- ]BY[- ]NC\b/.test(w.licence));
  expect(nc.map((w) => w.id).sort()).toEqual(expect.arrayContaining(['likkutei-torah', 'tanya']));
  for (const w of nc) {
    expect(w.licence_note, w.id).toBeTruthy();
    for (const lang of ['es', 'en'] as const) expect(t(lang, `sources.licence.${w.licence_note}`), `${w.id} ${lang}`).toMatch(/CC BY-NC/);
  }
});
test('schema accepts a registry id', () => expect(pageSchema.safeParse(validSefirah).success).toBe(true));
test('schema rejects an unknown work id', () => expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'Zohar' }] }).success).toBe(false));
test('schema rejects a locus on a reference work', () => {
  expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'scholem-major-trends', locus: 'p. 3' }] }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validSefirah, sources: [{ work: 'scholem-major-trends' }] }).success).toBe(true);
});
test('the Hebrew verses come from Miqra according to the Masorah, vowels and maqaf; the Reina-Valera from Wikisource', () => {
  expect(workById('tanakh-he').retrieve).toEqual({ route: 'sefaria', index: 'Bible', verses: 'bible', version: 'hebrew|Miqra according to the Masorah', marks: 'vowels' });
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
// second edition of Lévi's Dogme et rituel, the one the Internet Archive's scans hold. An edition line cites the title
// page, not a catalogue record, and does not narrate how the scan was found (Task 9a review, Minor 14).
test('the edition lines of Kircher and Lévi state the parts and editions their text files hold', () => {
  const kircher = workById('kircher-oedipus');
  expect(kircher.retrieve).toMatchObject({ route: 'url', text_url: 'https://archive.org/download/A027083/A027083_djvu.txt' });
  expect(kircher.edition).toMatch(/pars prima/i);
  expect(kircher.edition).toMatch(/1653/);
  expect(kircher.edition).toMatch(/title page/);
  expect(kircher.edition).not.toMatch(/record|Sevilla/);
  const levi = workById('levi-dogme-rituel');
  expect(levi.edition).toMatch(/Deuxième édition/);
  expect(levi.edition).toMatch(/1861/);
  expect(levi.edition).not.toMatch(/search/);
});

// R34: when a reading arose is never typed from memory. A work's first publication comes from Wikidata through
// scripts/fetch-first-published.mjs, which saves the item's response in tests/fixtures/wikidata/<work id>.json; the
// registry's `first_published` must be what that response says, and the edition line records it beside the edition cited.
test('a work’s first publication is what its saved Wikidata response says, and its edition line records it', () => {
  const dated = loadWorks().filter((w) => w.first_published);
  expect(dated.map((w) => w.id)).toContain('levi-dogme-rituel');
  for (const w of dated) {
    const response = JSON.parse(readFileSync(`tests/fixtures/wikidata/${w.id}.json`, 'utf8'));
    expect(w.first_published, w.id).toEqual(firstPublishedFrom(response, w.first_published!.qid));
    expect(w.edition, w.id).toContain(String(w.first_published!.year));
    expect(w.edition, w.id).toContain(w.first_published!.qid);
  }
});
test('firstPublishedFrom reads the year of P577, else of P571, and refuses what it cannot read', () => {
  const time = (t: string, precision = 9, rank = 'normal') => ({ rank, mainsnak: { snaktype: 'value', datavalue: { value: { time: t, precision } } } });
  const item = (claims: object) => ({ entities: { Q1: { id: 'Q1', claims } } });
  expect(firstPublishedFrom(item({ P577: [time('+1700-00-00T00:00:00Z')] }), 'Q1')).toEqual({ qid: 'Q1', property: 'P577', year: 1700 });
  expect(firstPublishedFrom(item({ P571: [time('+1650-03-01T00:00:00Z', 11)] }), 'Q1')).toEqual({ qid: 'Q1', property: 'P571', year: 1650 });
  expect(firstPublishedFrom(item({ P577: [time('+1700-00-00T00:00:00Z'), time('+1699-00-00T00:00:00Z', 9, 'preferred')] }), 'Q1').year).toBe(1699);
  expect(firstPublishedFrom(item({ P577: [time('+1700-00-00T00:00:00Z', 9, 'deprecated'), time('+1701-00-00T00:00:00Z')] }), 'Q1').year).toBe(1701);
  expect(() => firstPublishedFrom(item({ P577: [time('+1700-00-00T00:00:00Z', 8)] }), 'Q1')).toThrow(/year/);
  expect(() => firstPublishedFrom(item({}), 'Q1')).toThrow(/P577/);
  expect(() => firstPublishedFrom({ entities: {} }, 'Q1')).toThrow(/Q1/);
});
