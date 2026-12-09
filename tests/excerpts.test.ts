import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { excerptPath, findQuote, missingExcerpts } from '../src/lib/excerpts';
import { buildExcerpt, excerptRoot, joinHyphens, hebrewNumeral, versesDiffer, wikisourceHeTitle, wikisourceEsPage, USER_AGENT } from '../scripts/excerpt-lib.mjs';

const rec = (f: string) => readFileSync(`tests/fixtures/excerpts/${f}`, 'utf8');
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const NOW = '2026-12-05';
/** An injected fetch that answers every request with the recording, and remembers what was asked. */
function fakeFetch(body: string) {
  const calls: Array<{ url: string; ua: string | undefined }> = [];
  const f = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, ua: init?.headers?.['User-Agent'] });
    return { ok: true, status: 200, statusText: 'OK', text: async () => body, json: async () => JSON.parse(body) };
  };
  return { f, calls };
}

test('locus spellings that differ only in punctuation share a file', () => expect(excerptPath('pardes-rimonim', '8:1')).toBe(excerptPath('pardes-rimonim', '8, 1')));
test('excerptPath is ascii and stable', () => expect(excerptPath('tanakh-he', 'Genesis 2:9')).toBe('src/data/excerpts/tanakh-he/genesis-2-9.json'));
test('findQuote ignores whitespace differences', () => expect(findQuote('a  b\nc d', 'b c')).toBeGreaterThan(-1));
test('findQuote returns -1 when absent', () => expect(findQuote('a b c', 'x y')).toBe(-1));
test('a primary citation without an excerpt is reported; reference and snapshot are not', () => expect(missingExcerpts([{ sources: [{ work: 'tanya', locus: '3' }, { work: 'zohar', locus: 'I.1a' }, { work: 'scholem-major-trends' }] }], () => false)).toEqual([{ work: 'tanya', locus: '3' }]));
test('a primary citation with no locus is reported', () => expect(missingExcerpts([{ sources: [{ work: 'tanya' }] }], () => true)).toEqual([{ work: 'tanya', locus: '' }]));
test('a primary citation with an excerpt is not reported', () => expect(missingExcerpts([{ sources: [{ work: 'tanya', locus: '3' }] }], (p) => p === 'src/data/excerpts/tanya/3.json')).toEqual([]));

test('hebrew numerals: 15 is טו, 16 is טז', () => {
  expect([hebrewNumeral(2), hebrewNumeral(9), hebrewNumeral(15), hebrewNumeral(16), hebrewNumeral(18), hebrewNumeral(29), hebrewNumeral(50)]).toEqual(['ב', 'ט', 'טו', 'טז', 'יח', 'כט', 'נ']);
});
test('verse mappers', () => {
  expect(wikisourceHeTitle('Genesis 2:9')).toBe('בראשית ב ט');
  expect(wikisourceHeTitle('Proverbs 3:18')).toBe('משלי ג יח');
  expect(wikisourceEsPage('Genesis 2:9')).toEqual({ page: 'Biblia Reina-Valera 1909/Génesis/2', chapter: 2, verse: 9 });
  // A numbered book: the number is part of the name in all three languages.
  expect(wikisourceHeTitle('1 Chronicles 29:11')).toBe('דברי הימים א כט יא');
  expect(wikisourceEsPage('1 Chronicles 29:11')).toEqual({ page: 'Biblia Reina-Valera 1909/1 Crónicas/29', chapter: 29, verse: 11 });
  expect(wikisourceHeTitle('1 Samuel 15:29')).toBe('שמואל א טו כט');
  expect(() => wikisourceHeTitle('2 Samuel 1:1')).toThrow(/2 Samuel/);
  expect(() => wikisourceHeTitle('Jonah 1:1')).toThrow(/Jonah/);
  // Psalms: each work under its own locus. The Hebrew of Psalms 22:29 is the Reina-Valera's 22:28.
  expect(wikisourceHeTitle('Psalms 22:29')).toBe('תהלים כב כט');
  expect(wikisourceEsPage('Psalms 22:28')).toEqual({ page: 'Biblia Reina-Valera 1909/Salmos/22', chapter: 22, verse: 28 });
  expect(wikisourceHeTitle('Psalms 107:8')).toBe('תהלים קז ח');
  expect(() => wikisourceEsPage('Genesis 2')).toThrow(/Genesis 2/);
});

// One locus cannot name the same verse in the Hebrew and the Reina-Valera in a chapter whose numbering differs.
test('versesDiffer flags the chapters whose Hebrew and RV numbering differ, and only those', () => {
  for (const l of ['Genesis 32:2', 'Exodus 8:1', 'Exodus 22:1', '1 Samuel 21:1', '1 Samuel 24:1', 'Isaiah 9:6', 'Isaiah 64:1', '1 Chronicles 6:1'])
    expect(versesDiffer(l), l).toBe(true);
  for (const l of ['Genesis 31:53', 'Genesis 2:9', 'Exodus 28:2', '1 Samuel 15:29', 'Isaiah 6:3', '1 Chronicles 29:11', 'Psalms 107:8'])
    expect(versesDiffer(l), l).toBe(false);
  expect(() => versesDiffer('Jonah 1:1')).toThrow(/Jonah/);
});

test('sefaria route builds the excerpt from a recorded response, with sha256 of the text', async () => {
  const { f, calls } = fakeFetch(rec('sefaria-sefer-yetzirah-1-2.json'));
  const work = { id: 'sefer-yetzirah', retrieve: { route: 'sefaria', index: 'Sefer Yetzirah' } };
  const e = await buildExcerpt({ work, locus: '1:2', fetch: f, now: NOW });
  expect(calls[0].url).toBe('https://www.sefaria.org/api/v3/texts/Sefer%20Yetzirah.1%3A2?version=hebrew');
  expect(calls[0].ua).toBe(USER_AGENT);
  expect(USER_AGENT).toBe('treeoflife-site-build/0.1 (fetch-excerpt)');
  expect(e.text.startsWith('עשר ספירות בלי מה')).toBe(true);
  expect(e).toMatchObject({ work: 'sefer-yetzirah', locus: '1:2', retrieved: NOW, licence: 'Public Domain', version: 'Sefer Yetzirah, Warsaw 1884' });
  expect(e.sha256).toBe(sha(e.text));
});
test('sefaria: a numeric locus is joined to the index with "."', async () => {
  const e = await buildExcerpt({ work: { id: 'sefer-yetzirah', retrieve: { route: 'sefaria', index: 'Sefer Yetzirah' } }, locus: '1:2', fetch: fakeFetch(rec('sefaria-sefer-yetzirah-1-2.json')).f, now: NOW });
  expect(e.url).toBe('https://www.sefaria.org/Sefer_Yetzirah.1.2');
});
// A complex text (Sha'arei Orah) has named nodes: Sefaria refuses "Sha'arei Orah.Introduction 21" and wants "Sha'arei Orah, Introduction 21".
test('sefaria: a locus that names a node of a complex text is joined with ", "', async () => {
  const body = JSON.stringify({ versions: [{ versionTitle: 'V', license: 'Public Domain', text: 'טקסט' }] });
  const { f, calls } = fakeFetch(body);
  const e = await buildExcerpt({ work: { id: 'shaarei-orah', retrieve: { route: 'sefaria', index: "Sha'arei Orah" } }, locus: 'Introduction 21', fetch: f, now: NOW });
  expect(calls[0].url).toBe("https://www.sefaria.org/api/v3/texts/Sha'arei%20Orah%2C%20Introduction%2021?version=hebrew");
  expect(e.url).toBe("https://www.sefaria.org/Sha'arei_Orah%2C_Introduction.21");
  expect(excerptPath('shaarei-orah', 'Introduction 21')).toBe('src/data/excerpts/shaarei-orah/introduction-21.json');
});
test('sefaria: nested arrays are joined and HTML stripped', async () => {
  const body = JSON.stringify({ versions: [{ versionTitle: 'V', license: 'CC0', text: [['<b>one</b> &amp; two', 'three<br>four'], ['five']] }] });
  const e = await buildExcerpt({ work: { id: 'w', retrieve: { route: 'sefaria', index: 'X', version: 'english' } }, locus: '1', fetch: fakeFetch(body).f, now: NOW });
  expect(e.text).toBe('one & two\nthree four\nfive');
});
test('sefaria: no text refuses', async () => {
  const body = JSON.stringify({ versions: [] });
  await expect(buildExcerpt({ work: { id: 'w', retrieve: { route: 'sefaria', index: 'X' } }, locus: '1', fetch: fakeFetch(body).f, now: NOW })).rejects.toThrow(/no text/i);
});

// The Hebrew verses (critique of 2026-12-09, item 9): Hebrew Wikisource's vocalized edition drops the maqaf by policy
// (ויקיטקסט:מקרא), so the verses come from the cantillated edition it is made from, Miqra according to the Masorah, on
// Sefaria, with the accents taken off and the maqaf kept.
const MAM = { id: 'tanakh-he', retrieve: { route: 'sefaria', index: 'Bible', verses: 'bible', version: 'hebrew|Miqra according to the Masorah', marks: 'vowels' } };
test('sefaria bible, vowels only: the maqaf stays; accents, meteg and the parashah mark go; sof pasuq is a full stop', async () => {
  const { f, calls } = fakeFetch(rec('sefaria-mam-proverbs-3-18.json'));
  const e = await buildExcerpt({ work: MAM, locus: 'Proverbs 3:18', fetch: f, now: NOW });
  expect(calls[0].url).toBe('https://www.sefaria.org/api/v3/texts/Proverbs%203%3A18?version=hebrew%7CMiqra%20according%20to%20the%20Masorah');
  expect(e.text).toBe('עֵץ־חַיִּים הִיא לַמַּחֲזִיקִים בָּהּ וְתֹמְכֶיהָ מְאֻשָּׁר.'.normalize('NFC'));
  expect(e).toMatchObject({ version: 'Miqra according to the Masorah', licence: 'CC-BY-SA', url: 'https://www.sefaria.org/Proverbs.3.18' });
  expect(e.sha256).toBe(sha(e.text));
});
test('sefaria bible, vowels only: the paseq goes with the space before it', async () => {
  const e = await buildExcerpt({ work: MAM, locus: 'Genesis 3:22', fetch: fakeFetch(rec('sefaria-mam-genesis-3-22.json')).f, now: NOW });
  expect(e.text).toBe('וַיֹּאמֶר יְהֹוָה אֱלֹהִים הֵן הָאָדָם הָיָה כְּאַחַד מִמֶּנּוּ לָדַעַת טוֹב וָרָע וְעַתָּה פֶּן־יִשְׁלַח יָדוֹ וְלָקַח גַּם מֵעֵץ הַחַיִּים וְאָכַל וָחַי לְעֹלָם.'.normalize('NFC'));
  expect(e.text).not.toMatch(/[֑-ֽ֯׀׃]/);
});

test('wikisource he: stores the vocalized edition only', async () => {
  const { f, calls } = fakeFetch(rec('wikisource-he-proverbs-3-18.json'));
  const work = { id: 'tanakh-he', retrieve: { route: 'wikisource', lang: 'he', verses: 'he' } };
  const e = await buildExcerpt({ work, locus: 'Proverbs 3:18', fetch: f, now: NOW });
  expect(e.text).toBe('עֵץ חַיִּים הִיא לַמַּחֲזִיקִים בָּהּ וְתֹמְכֶיהָ מְאֻשָּׁר.');
  const u = new URL(calls[0].url);
  expect(u.origin).toBe('https://he.wikisource.org');
  expect(u.searchParams.get('titles')).toBe('משלי ג יח');
  expect(u.searchParams.get('redirects')).toBe('1');
  expect(calls[0].ua).toBe(USER_AGENT);
  expect(e.sha256).toBe(sha(e.text));
});
test('wikisource es: takes one verse of the chapter, wiki markup stripped', async () => {
  const { f, calls } = fakeFetch(rec('wikisource-es-genesis-2.json'));
  const work = { id: 'rv1909', retrieve: { route: 'wikisource', lang: 'es', verses: 'rv1909' } };
  const e = await buildExcerpt({ work, locus: 'Genesis 2:9', fetch: f, now: NOW });
  expect(e.text).toMatch(/^Y había Jehová Dios hecho nacer de la tierra todo árbol delicioso/);
  expect(e.text).not.toMatch(/vers|\{\{|\n/);
  expect(e.text).toMatch(/del bien y del mal\.$/);
  const u = new URL(calls[0].url);
  expect(u.origin).toBe('https://es.wikisource.org');
  expect(u.searchParams.get('action')).toBe('parse');
  expect(u.searchParams.get('page')).toBe('Biblia Reina-Valera 1909/Génesis/2');
});
test('wikisource es: the last verse stops at the end of the poem', async () => {
  const work = { id: 'rv1909', retrieve: { route: 'wikisource', lang: 'es', verses: 'rv1909' } };
  const e = await buildExcerpt({ work, locus: 'Genesis 2:25', fetch: fakeFetch(rec('wikisource-es-genesis-2.json')).f, now: NOW });
  expect(e.text).toBe('Y estaban ambos desnudos, Adam y su mujer, y no se avergonzaban.');
});
test('wikisource es: a verse that is not there refuses', async () => {
  const work = { id: 'rv1909', retrieve: { route: 'wikisource', lang: 'es', verses: 'rv1909' } };
  await expect(buildExcerpt({ work, locus: 'Genesis 2:99', fetch: fakeFetch(rec('wikisource-es-genesis-2.json')).f, now: NOW })).rejects.toThrow(/no text/i);
});

const TEXT_URL = 'https://archive.org/download/mathers/mathers_djvu.txt';
const urlWork = { id: 'mathers-kabbalah-unveiled', retrieve: { route: 'url', url: 'https://archive.org/details/mathers', text_url: TEXT_URL } };
test('url route refuses when the quote is absent', async () => {
  await expect(buildExcerpt({ work: urlWork, locus: '1', quote: 'This sentence is not in the book', fetch: fakeFetch(rec('url-mathers-djvu.txt')).f, now: NOW })).rejects.toThrow(/quote not found/i);
});
test('url route refuses without a quote', async () => {
  await expect(buildExcerpt({ work: urlWork, locus: '1', fetch: fakeFetch(rec('url-mathers-djvu.txt')).f, now: NOW })).rejects.toThrow(/--quote/);
});
test('url route refuses a work with no text_url, naming it', async () => {
  const w = { id: 'x', retrieve: { route: 'url', url: 'https://example.org/' } };
  await expect(buildExcerpt({ work: w, locus: '1', quote: 'q', fetch: fakeFetch('').f, now: NOW })).rejects.toThrow(/text_url/);
});
test('url route fetches the text file and stores the enclosing paragraph, with both urls', async () => {
  const { f, calls } = fakeFetch(rec('url-mathers-djvu.txt'));
  const e = await buildExcerpt({ work: urlWork, locus: '1', quote: 'the analogy of contraries, it is the dead centre', fetch: f, now: NOW });
  expect(calls[0].url).toBe(TEXT_URL);
  expect(calls[0].ua).toBe(USER_AGENT);
  expect(e.text.startsWith('words: ')).toBe(true);
  expect(e.text).not.toContain('\n');
  expect(e.text).toContain('analogy of contraries, it is the dead centre');
  expect(e.text).not.toMatch(/con- ?traries/);
  expect(e.url).toBe('https://archive.org/details/mathers');
  expect(e.text_url).toBe(TEXT_URL);
  expect(e.sha256).toBe(sha(e.text));
});
// A title page the djvu text breaks into one-line paragraphs is cited as one excerpt (Jossi, 2026-12-06): --through names
// a span in the last paragraph, and the excerpt is the run of paragraphs from the quote's to that one, one per line.
const TITLE = 'Collectanea Hermetica\n\nEDITED BY\n\nW. WYNN WESTCOTT\n\nVOLUME IV.\n\nSapere Aude\n\nPREFACE.';
test('url route with through stores the run of paragraphs from the quote to the through, one per line', async () => {
  const e = await buildExcerpt({ work: urlWork, locus: 'Title page', quote: 'EDITED BY', through: 'VOLUME IV', fetch: fakeFetch(TITLE).f, now: NOW });
  expect(e.text).toBe('EDITED BY\nW. WYNN WESTCOTT\nVOLUME IV.');
  expect(e.sha256).toBe(sha(e.text));
});
test('url route with through in the quote’s own paragraph stores that paragraph', async () => {
  const e = await buildExcerpt({ work: urlWork, locus: 'Title page', quote: 'W. WYNN', through: 'WESTCOTT', fetch: fakeFetch(TITLE).f, now: NOW });
  expect(e.text).toBe('W. WYNN WESTCOTT');
});
test('url route refuses a through found only before the quote, or not at all', async () => {
  await expect(buildExcerpt({ work: urlWork, locus: 'Title page', quote: 'VOLUME IV', through: 'EDITED BY', fetch: fakeFetch(TITLE).f, now: NOW }))
    .rejects.toThrow(/--through not found/);
  await expect(buildExcerpt({ work: urlWork, locus: 'Title page', quote: 'EDITED BY', through: 'Not on the page', fetch: fakeFetch(TITLE).f, now: NOW }))
    .rejects.toThrow(/--through not found/);
});
test('through is refused on a route other than url', async () => {
  const work = { id: 'rv1909', retrieve: { route: 'wikisource', lang: 'es', verses: 'rv1909' } };
  await expect(buildExcerpt({ work, locus: 'Genesis 2:25', through: 'x', fetch: fakeFetch(rec('wikisource-es-genesis-2.json')).f, now: NOW }))
    .rejects.toThrow(/--through/);
});
test('a quote that spans a line-end hyphen is found; the hyphen is joined', async () => {
  const e = await buildExcerpt({ work: urlWork, locus: '2', quote: 'nameless One, whom we', fetch: fakeFetch(rec('url-mathers-djvu.txt')).f, now: NOW });
  expect(e.text).toContain('unknowable and nameless One');
});
test('joinHyphens joins letter-hyphen-newline-letter only', () => {
  expect(joinHyphens('con- \ntraries; 1-\n2; well-known')).toBe('contraries; 1-\n2; well-known');
});
test('a work with no retrieve route is refused', async () => {
  await expect(buildExcerpt({ work: { id: 'steiner-ga-353' }, locus: '1', fetch: fakeFetch('').f, now: NOW })).rejects.toThrow(/no retrieve route/);
});

// The scan route (rulings R26, R30, R31): a scanned book with no text layer. It never downloads: the caller names the
// local PDF, the route checks its sha256 against the registry, and the text is the model's transcription. `pdf_url` is
// recorded only when the registry gives one, that is, when it is the URL the local file was actually obtained from.
const PDF = new TextEncoder().encode('%PDF-1.5\n% a stand-in for a scanned book\n');
const scanWork = {
  id: 'some-scan', licence: 'Individual use only',
  retrieve: { route: 'scan', url: 'https://example.org/book', pdf_url: 'https://example.org/book.pdf', pdf_sha256: createHash('sha256').update(PDF).digest('hex') },
};
const { pdf_url: _unverified, ...noPdfUrl } = scanWork.retrieve;
const scanWorkNoPdfUrl = { ...scanWork, retrieve: noPdfUrl };
/** A fetch that fails the test if anything calls it. */
function noNetwork() {
  const calls: string[] = [];
  return { calls, f: async (url: string) => { calls.push(url); throw new Error(`network touched: ${url}`); } };
}
const TRANSCRIPTION = 'ציור הכ"ב אותיות\nאיך הם בקוי הספירות';
test('scan route: records the landing page, the PDF url the registry gives, the sha256 and the page, marks the text a model transcription, and touches no network', async () => {
  const net = noNetwork();
  const e = await buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: net.f, now: NOW, scan: { pdf: PDF, page: 52, text: TRANSCRIPTION } });
  expect(net.calls).toEqual([]);
  expect(e).toMatchObject({
    work: 'some-scan', locus: 'p. 52', url: 'https://example.org/book', pdf_url: 'https://example.org/book.pdf',
    pdf_sha256: scanWork.retrieve.pdf_sha256, page: 52, retrieved: NOW, licence: 'Individual use only', text: TRANSCRIPTION,
  });
  expect(e.transcription).toEqual({ by: 'model' });
  expect(e.sha256).toBe(sha(e.text));
});
test('scan route: with no pdf_url in the registry, the excerpt records none', async () => {
  const e = await buildExcerpt({ work: scanWorkNoPdfUrl, locus: 'p. 52', fetch: noNetwork().f, now: NOW, scan: { pdf: PDF, page: 52, text: TRANSCRIPTION } });
  expect(e).not.toHaveProperty('pdf_url');
  expect(e).toMatchObject({ url: 'https://example.org/book', pdf_sha256: scanWork.retrieve.pdf_sha256, page: 52 });
});
test('scan route: a note on the transcription is recorded with it', async () => {
  const e = await buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: noNetwork().f, now: NOW, scan: { pdf: PDF, page: 52, text: TRANSCRIPTION, note: 'punctuation spacing normalised' } });
  expect(e.transcription).toEqual({ by: 'model', note: 'punctuation spacing normalised' });
});
test('scan route: a local PDF whose sha256 differs from the registry fails, naming both hashes', async () => {
  const other = new TextEncoder().encode('%PDF-1.5\n% another file\n');
  const got = createHash('sha256').update(other).digest('hex');
  const net = noNetwork();
  await expect(buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: net.f, now: NOW, scan: { pdf: other, page: 52, text: TRANSCRIPTION } }))
    .rejects.toThrow(new RegExp(`${got}[\\s\\S]*${scanWork.retrieve.pdf_sha256}`));
  expect(net.calls).toEqual([]);
});
test('scan route: refuses without a local PDF, a page or a transcription', async () => {
  const net = noNetwork();
  const go = (scan?: { pdf?: Uint8Array; page?: number; text?: string }) =>
    buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: net.f, now: NOW, scan: scan as never });
  await expect(go()).rejects.toThrow(/--pdf/);
  await expect(go({ pdf: PDF, text: TRANSCRIPTION })).rejects.toThrow(/--page/);
  await expect(go({ pdf: PDF, page: 0, text: TRANSCRIPTION })).rejects.toThrow(/--page/);
  await expect(go({ pdf: PDF, page: 52, text: '  ' })).rejects.toThrow(/--text/);
  expect(net.calls).toEqual([]);
});
// R31: no message calls a URL "the PDF", or the local file "a copy of" a URL nobody fetched.
test('scan route: its messages name the sha256 the local PDF must have, not a URL', async () => {
  const messages = await Promise.all([
    buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: noNetwork().f, now: NOW }),
    buildExcerpt({ work: scanWork, locus: 'p. 52', fetch: noNetwork().f, now: NOW, scan: { pdf: new Uint8Array([1]), page: 52, text: 'x' } }),
  ].map((p) => p.then(() => '', (e: Error) => e.message)));
  for (const m of messages) {
    expect(m).toContain(scanWork.retrieve.pdf_sha256);
    expect(m).not.toContain('example.org');
    expect(m).not.toMatch(/copy of/);
  }
});
test('scan route: a --quote must be in the transcription', async () => {
  await expect(buildExcerpt({ work: scanWork, locus: 'p. 52', quote: 'not there', fetch: noNetwork().f, now: NOW, scan: { pdf: PDF, page: 52, text: TRANSCRIPTION } }))
    .rejects.toThrow(/quote not found/i);
});
// TOL_EXCERPT_ROOT points the CLI's writes at a scratch directory, so this test can never touch the committed excerpt.
test('the CLI exits 1 and writes nothing when the local PDF is not the registry’s (the Gra’s figure)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tol-scan-'));
  const out = join(dir, 'out');
  try {
    const pdf = join(dir, 'not-the-book.pdf');
    writeFileSync(pdf, PDF);
    const r = spawnSync('node', ['scripts/fetch-excerpt.mjs', 'sefer-yetzirah-gra-levin-epstein', 'p. 52', '--pdf', pdf, '--page', '52', '--text', 'x'],
      { encoding: 'utf8', env: { ...process.env, TOL_EXCERPT_ROOT: out } });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/sha256/);
    expect(existsSync(out)).toBe(false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('excerptRoot: the CLI writes under TOL_EXCERPT_ROOT when it is set, else under the repository', () => {
  expect(excerptRoot('/repo', { TOL_EXCERPT_ROOT: '/scratch' })).toBe('/scratch');
  expect(excerptRoot('/repo', {})).toBe('/repo');
});
