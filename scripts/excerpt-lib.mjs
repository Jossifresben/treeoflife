// Pure helpers for the excerpt CLI (scripts/fetch-excerpt.mjs) and the coverage check (src/lib/excerpts.ts).
// An excerpt is the passage a page cites, fetched once from its source and stored under src/data/excerpts/.
// Everything here is deterministic: a locus maps to a page by table and rule, never by a model's guess.
import { createHash } from 'node:crypto';

export const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-excerpt)';

/** Lower-case; every run of characters outside [a-z0-9] becomes one "-"; trimmed of "-". */
export const normaliseLocus = (locus) => locus.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const excerptPath = (work, locus) => `src/data/excerpts/${work}/${normaliseLocus(locus)}.json`;

/** The directory the CLI writes excerptPath under: TOL_EXCERPT_ROOT when set (tests point it at a scratch directory), else the repository. */
export const excerptRoot = (repo, env = process.env) => env.TOL_EXCERPT_ROOT || repo;

const squash = (s) => s.replace(/\s+/g, ' ').trim();

/** Index of the whitespace-normalised quote in the whitespace-normalised page, or -1. */
export const findQuote = (page, quote) => squash(page).indexOf(squash(quote));

// ---- text clean-up ----

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', thinsp: ' ' };
const decodeEntities = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

/** Inline HTML to plain text: <br> is a space, other tags vanish, entities decode. */
const inlineText = (html) => squash(decodeEntities(html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')));

const flatten = (t) => (Array.isArray(t) ? t.flatMap(flatten) : typeof t === 'string' ? [t] : []);

/**
 * A cantillated Hebrew verse (Miqra according to the Masorah, as Sefaria serves it) to its vowelled text, as Hebrew
 * Wikisource's vocalized edition gives it, but with the maqaf (U+05BE) kept: the parashah mark ({פ}, {ס}) goes, the
 * accents (U+0591–05AF) and meteg (U+05BD) go, the paseq (U+05C0) goes with the space before it, and sof pasuq (U+05C3)
 * becomes a full stop. NFC, so the stored text compares equal to the same verse typed elsewhere.
 */
export const vowelsOnly = (html) => squash(decodeEntities(html
  .replace(/<span class="mam-spi-[^"]*">[^<]*<\/span>/g, '')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]*>/g, ''))
  .replace(/[֑-ֽ֯]/g, '')
  .replace(/\s*׀/g, '')
  .replace(/׃/g, '.'))
  .normalize('NFC');

/** OCR line-end hyphens joined: a letter, "-", the line end, a letter become the two letters ("con-\ntraries" is "contraries"). */
export const joinHyphens = (t) => t.replace(/(\p{L})-[ \t]*\r?\n[ \t]*(\p{L})/gu, '$1$2');

/** Plain text to paragraphs: blank lines split, whitespace squashed. */
export const textParagraphs = (t) => t.split(/\n\s*\n/).map(squash).filter(Boolean);

/** A web page to paragraphs: block boundaries split, scripts and styles dropped, tags stripped, whitespace squashed. */
export function paragraphs(html) {
  const body = html
    .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|section|article|header|footer|nav|tr|table|blockquote|pre|br|dd|dt|dl|form)\b[^>]*>/gi, '\n\n')
    .replace(/<[^>]*>/g, '');
  return decodeEntities(body).split(/\n\s*\n/).map(squash).filter(Boolean);
}

// ---- Bible loci on Wikisource ----

// The one table of Bible books: the Hebrew Wikisource title, and the name a reader sees in each page language.
// Each work is fetched and cited under its own locus: the Hebrew of Psalms 22:29 is the Reina-Valera's Psalms 22:28,
// so a page cites `tanakh-he` "Psalms 22:29" and `rv1909` "Psalms 22:28". The two numberings differ in Psalms with a
// title (the title is verse 1 in Hebrew) and in some chapters of books already in this table (SHIFTED below).
// Whoever cites a verse checks that the two stored texts are the same verse.
const BOOKS = {
  Genesis: { he: 'בראשית', es: 'Génesis', en: 'Genesis' },
  Exodus: { he: 'שמות', es: 'Éxodo', en: 'Exodus' },
  '1 Samuel': { he: 'שמואל א', es: '1 Samuel', en: '1 Samuel' },
  Isaiah: { he: 'ישעיהו', es: 'Isaías', en: 'Isaiah' },
  Psalms: { he: 'תהלים', es: 'Salmos', en: 'Psalms' },
  Proverbs: { he: 'משלי', es: 'Proverbios', en: 'Proverbs' },
  '1 Chronicles': { he: 'דברי הימים א', es: '1 Crónicas', en: '1 Chronicles' },
};

/** "Genesis 2:9", "1 Chronicles 29:11" -> { name, book, chapter, verse }. Throws on a book outside the table or a locus of another shape. */
export function parseBibleLocus(locus) {
  const m = /^\s*((?:[1-3]\s+)?[A-Za-z]+)\s+(\d+)\s*[:.,]\s*(\d+)\s*$/.exec(locus);
  if (!m) throw new Error(`Cannot read "${locus}" as a Bible locus like "Genesis 2:9"`);
  const name = m[1].replace(/\s+/, ' ').replace(/[A-Za-z]+/, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const book = BOOKS[name];
  if (!book) throw new Error(`Bible book "${m[1]}" is not in the table in scripts/excerpt-lib.mjs (have: ${Object.keys(BOOKS).join(', ')})`);
  return { name, book, chapter: Number(m[2]), verse: Number(m[3]) };
}

// Chapters, in books of the table, whose verse numbers differ all through between the Hebrew and the Reina-Valera
// 1909 (the RV follows the English numbering: its Genesis 31 has 55 verses, the Hebrew 54, and so on; checked on
// Spanish Wikisource, 2026-12-05). Titled Psalms differ too, but they are too many to list: a Psalm is checked by hand.
const SHIFTED = { Genesis: [32], Exodus: [8, 22], '1 Samuel': [21, 24], Isaiah: [9, 64], '1 Chronicles': [6] };

/** True when `locus` falls in a SHIFTED chapter, where one locus cannot name the same verse in the Hebrew and the RV. */
export function versesDiffer(locus) {
  const { name, chapter } = parseBibleLocus(locus);
  return (SHIFTED[name] ?? []).includes(chapter);
}

/** "Genesis 2:9" as a reader of `lang` ('es' | 'en') sees it: "Génesis 2:9", "Genesis 2:9". Throws like parseBibleLocus. */
export function bibleLocus(locus, lang) {
  const { book, chapter, verse } = parseBibleLocus(locus);
  return `${book[lang]} ${chapter}:${verse}`;
}

/** Hebrew numerals as Wikisource writes them (15 is טו, 16 is טז), for 1 to 999. */
export function hebrewNumeral(n) {
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error(`No Hebrew numeral for ${n}`);
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const h = Math.floor(n / 100);
  let rest = n % 100;
  let tail;
  if (rest === 15) tail = 'טו';
  else if (rest === 16) tail = 'טז';
  else tail = tens[Math.floor(rest / 10)] + ones[rest % 10];
  return hundreds[h] + tail;
}

/** "Genesis 2:9" -> the Hebrew Wikisource page title "בראשית ב ט". */
export function wikisourceHeTitle(locus) {
  const { book, chapter, verse } = parseBibleLocus(locus);
  return `${book.he} ${hebrewNumeral(chapter)} ${hebrewNumeral(verse)}`;
}

/** "Genesis 2:9" -> the Spanish Wikisource page of the chapter, and the verse to take from it. */
export function wikisourceEsPage(locus) {
  const { book, chapter, verse } = parseBibleLocus(locus);
  return { page: `Biblia Reina-Valera 1909/${book.es}/${chapter}`, chapter, verse };
}

/**
 * "Part II, § 2 (The Magician)" -> "The Pictorial Key to the Tarot/Part 2": the Wikisource subpage of `book` that the
 * locus's first part names, by the registry's `parts` table. Throws on a part the table does not map.
 */
export function wikisourceBookPage(locus, book, parts) {
  const head = locus.split(',')[0].trim();
  const sub = parts?.[head];
  if (!sub) throw new Error(`The locus "${locus}" names no part of ${book} that src/data/works.json maps (${Object.keys(parts ?? {}).join(', ')})`);
  return `${book}/${sub}`;
}

/**
 * Rendered Wikisource pages split a paragraph that runs over a page break in two: the first part ends mid-sentence, with
 * no closing punctuation, and the second starts in lower case. Joins each such pair; every other paragraph is kept.
 */
export function joinPageBreaks(paras) {
  const out = [];
  for (const p of paras) {
    const prev = out[out.length - 1];
    if (prev !== undefined && !/[.!?:;"”’)\]—]$/u.test(prev) && /^\p{Ll}/u.test(p)) out[out.length - 1] = `${prev} ${p}`;
    else out.push(p);
  }
  return out;
}

/** The vocalized edition in a Hebrew Wikisource category extract: after "המהדורה המנוקדת:", up to the next edition heading. */
export function vocalizedEdition(extract) {
  const lines = extract.split('\n').map((l) => l.trim());
  const start = lines.indexOf('המהדורה המנוקדת:');
  if (start < 0) return '';
  const out = [];
  for (const l of lines.slice(start + 1)) {
    if (/^המהדורה .*:$/.test(l)) break;
    if (l) out.push(l);
  }
  return out.join(' ');
}

/** One verse out of a Reina-Valera chapter's wikitext, markup stripped; '' when it is not there. */
export function rvVerse(wikitext, chapter, verse) {
  const poem = /<poem>([\s\S]*?)(?:<\/poem>|$)/.exec(wikitext)?.[1] ?? wikitext;
  const start = poem.indexOf(`{{vers|${chapter}|${verse}}}`);
  if (start < 0) return '';
  const after = poem.slice(start + `{{vers|${chapter}|${verse}}}`.length);
  const end = after.indexOf('{{vers|');
  const raw = end < 0 ? after : after.slice(0, end);
  return squash(decodeEntities(raw
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')));
}

// ---- the four routes ----

async function getJson(fetchFn, url) {
  const res = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
  return res.json();
}
async function getText(fetchFn, url) {
  const res = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
  return res.text();
}

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const sha256Bytes = (b) => createHash('sha256').update(b).digest('hex');

/**
 * Builds the excerpt for `locus` of `work` (a registry entry). `fetch` is injected; `now` is the retrieval date
 * (on a scan route, the date of the transcription).
 * A scan route takes `scan`: the bytes of the caller's local PDF, the PDF page, the transcription and an optional note on it.
 * Throws, rather than return an empty or doubtful excerpt: no text, no quote on a url route, quote not found,
 * a local PDF whose sha256 is not the registry's.
 */
export async function buildExcerpt({ work, locus, quote, through, fetch: fetchFn, now, scan }) {
  const r = work.retrieve;
  if (!r) throw new Error(`Work "${work.id}" has no retrieve route in src/data/works.json`);
  if (through !== undefined && r.route !== 'url') throw new Error(`--through is for url routes only; "${work.id}" is a ${r.route} route`);
  let text, url, textUrl, licence = work.licence, version, scanned;

  if (r.route === 'sefaria' && r.verses === 'bible') {
    // A Bible translation on Sefaria (JPS 1917): the locus is the verse ("Genesis 31:53", at the Hebrew numbering), and the
    // version is "language|versionTitle". The request and the page URL are built from the parsed locus, so "Genesis 31.53"
    // asks for Genesis 31:53. Sefaria must serve the version asked for. The text is plain: footnote markers and the notes
    // they point to are dropped, and a note the clean-up could not take out is refused rather than stored in the verse.
    const { name, chapter, verse } = parseBibleLocus(locus);
    const want = r.version ?? 'english';
    const api = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(`${name} ${chapter}:${verse}`)}?version=${encodeURIComponent(want)}`;
    const v = (await getJson(fetchFn, api)).versions?.[0];
    const title = want.includes('|') ? want.slice(want.indexOf('|') + 1) : undefined;
    if (v && title && v.versionTitle !== title) throw new Error(`${api} served the version "${v.versionTitle}", not "${title}"`);
    const noNotes = (h) => h
      .replace(/<sup\b[^>]*footnote-marker[^>]*>[\s\S]*?<\/sup>/gi, '')
      .replace(/<i\b[^>]*footnote[^>]*>(?:[^<]|<i\b[^>]*>[^<]*<\/i>)*<\/i>/gi, '');
    const html = flatten(v?.text).map(noNotes);
    const left = html.find((h) => /<[^>]*\bfootnote/i.test(h));
    if (left) throw new Error(`${api}: a footnote is left in the verse after the notes were taken out: ${left}`);
    text = html.map(r.marks === 'vowels' ? vowelsOnly : inlineText).filter(Boolean).join('\n');
    if (v?.license) licence = v.license;
    version = v?.versionTitle || undefined;
    url = `https://www.sefaria.org/${encodeURIComponent(`${name.replace(/ /g, '_')}.${chapter}.${verse}`)}`;
  } else if (r.route === 'sefaria') {
    // A locus that starts with a letter names a node of a complex text ("Introduction 21"): Sefaria joins it with ", ".
    const node = /^\p{L}/u.test(locus);
    const ref = node ? `${r.index}, ${locus}` : `${r.index}.${locus}`;
    const api = `https://www.sefaria.org/api/v3/texts/${encodeURIComponent(ref)}?version=${encodeURIComponent(r.version ?? 'hebrew')}`;
    const v = (await getJson(fetchFn, api)).versions?.[0];
    text = flatten(v?.text).map(inlineText).filter(Boolean).join('\n');
    if (v?.license) licence = v.license;
    version = v?.versionTitle || undefined;
    url = `https://www.sefaria.org/${encodeURIComponent(node
      ? ref.replace(/ (?=[\d:]+$)/, '.').replace(/ /g, '_').replace(/:/g, '.')
      : ref.replace(/ /g, '_').replace(/[:,]/g, '.'))}`;
  } else if (r.route === 'wikisource' && r.verses === 'he') {
    const title = wikisourceHeTitle(locus);
    const q = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', redirects: '1', format: 'json', titles: title });
    const data = await getJson(fetchFn, `https://he.wikisource.org/w/api.php?${q}`);
    const page = Object.values(data.query?.pages ?? {})[0];
    text = vocalizedEdition(page?.extract ?? '');
    url = `https://he.wikisource.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    version = 'Hebrew Wikisource, vocalized edition';
  } else if (r.route === 'wikisource' && r.verses === 'rv1909') {
    const { page, chapter, verse } = wikisourceEsPage(locus);
    const q = new URLSearchParams({ action: 'parse', prop: 'wikitext', format: 'json', page });
    const data = await getJson(fetchFn, `https://es.wikisource.org/w/api.php?${q}`);
    text = rvVerse(data.parse?.wikitext?.['*'] ?? '', chapter, verse);
    url = `https://es.wikisource.org/wiki/${page.split('/').map((p) => encodeURIComponent(p.replace(/ /g, '_'))).join('/')}`;
    version = 'Reina-Valera 1909';
  } else if (r.route === 'wikisource' && r.book) {
    // A book Wikisource builds from its scan's pages, so it has no plain-text file: the rendered subpage the locus names,
    // and in it the paragraph that holds the checked quote. A page break inside a paragraph leaves a zero-width space
    // (Wikisource's page-number anchor), which is dropped, and may split the paragraph in two (joinPageBreaks).
    if (!quote) throw new Error(`Work "${work.id}" is read from rendered Wikisource pages: pass --quote "<exact span>" so the excerpt is the paragraph you checked`);
    const page = wikisourceBookPage(locus, r.book, r.parts);
    const q = new URLSearchParams({ action: 'parse', prop: 'text', formatversion: '2', format: 'json', page });
    const data = await getJson(fetchFn, `https://${r.lang}.wikisource.org/w/api.php?${q}`);
    const paras = joinPageBreaks(paragraphs(data.parse?.text ?? '').map((p) => squash(p.replace(/\u200b/g, ''))).filter(Boolean));
    const hit = paras.find((p) => findQuote(p, quote) >= 0);
    if (!hit) throw new Error(`Quote not found in ${page}: "${quote}"`);
    text = hit;
    url = `https://${r.lang}.wikisource.org/wiki/${page.split('/').map((p) => encodeURIComponent(p.replace(/ /g, '_'))).join('/')}`;
    version = `${r.lang === 'en' ? 'English' : r.lang} Wikisource`;
  } else if (r.route === 'url') {
    if (!quote) throw new Error(`Work "${work.id}" is a url route: pass --quote "<exact span>" so the excerpt is the passage you checked`);
    if (!r.text_url) throw new Error(`Work "${work.id}" has no text_url in src/data/works.json: the url route needs the plain-text file of the item`);
    const paras = textParagraphs(joinHyphens(await getText(fetchFn, r.text_url)));
    const start = paras.findIndex((p) => findQuote(p, quote) >= 0);
    if (start < 0) throw new Error(`Quote not found in ${r.text_url}: "${quote}"`);
    // --through: a passage the text file breaks into short paragraphs (a title page) is one excerpt, the run of
    // paragraphs from the quote's to the first at or after it that holds the through span, one per line.
    const end = through === undefined ? start : paras.findIndex((p, i) => i >= start && findQuote(p, through) >= 0);
    if (end < 0) throw new Error(`--through not found at or after the quote's paragraph in ${r.text_url}: "${through}"`);
    text = paras.slice(start, end + 1).join('\n');
    url = r.url;
    textUrl = r.text_url;
  } else if (r.route === 'scan') {
    // A scanned book with no text layer (rulings R26, R30, R31). Nothing is downloaded: the caller names a local PDF,
    // whose sha256 must be the registry's, and supplies the model's transcription of the cited page. The excerpt says
    // so: `transcription: { by: "model" }`. `pdf_url` is recorded only when the registry gives one, that is, when it
    // is the URL the local PDF was actually obtained from.
    if (!scan?.pdf) throw new Error(`Work "${work.id}" is a scan route: pass --pdf <path to the local PDF whose sha256 is ${r.pdf_sha256}>`);
    if (!Number.isInteger(scan.page) || scan.page < 1) throw new Error(`Work "${work.id}" is a scan route: pass --page <the PDF page cited, from 1>`);
    const got = sha256Bytes(scan.pdf);
    if (got !== r.pdf_sha256) throw new Error(`The local PDF's sha256 is ${got}, but src/data/works.json gives ${r.pdf_sha256} for ${work.id}: it is not the same file`);
    text = scan.text?.trim();
    if (!text) throw new Error(`Work "${work.id}" is a scan route: pass --text "<transcription>" or --text-file <path> with the transcription of PDF page ${scan.page}`);
    url = r.url;
    scanned = {
      pdf: { ...(r.pdf_url ? { pdf_url: r.pdf_url } : {}), pdf_sha256: r.pdf_sha256, page: scan.page },
      transcription: { by: 'model', ...(scan.note ? { note: scan.note } : {}) },
    };
  } else {
    throw new Error(`Work "${work.id}": unknown retrieve route ${JSON.stringify(r)}`);
  }

  if (!text) throw new Error(`The ${r.route} route returned no text for ${work.id} ${locus}`);
  if (quote && findQuote(text, quote) < 0) throw new Error(`Quote not found in the text fetched for ${work.id} ${locus}: "${quote}"`);
  return {
    work: work.id, locus, url, ...(textUrl ? { text_url: textUrl } : {}), ...(scanned?.pdf ?? {}), retrieved: now, licence,
    ...(version ? { version } : {}), text, sha256: sha256(text), ...(scanned ? { transcription: scanned.transcription } : {}),
  };
}
