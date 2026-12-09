// The English twins of the Spanish pages (Plan 2b): pure checks, one message per problem, each naming the English file.
// An English page adapts its Spanish twin. Paragraph by paragraph and in order, it keeps each paragraph's kind (prose, a
// quote in its original language, the translation under a quote), the Hebrew in it, and roughly its length; it keeps the
// sources in the same order, and the same numbers in the text (numberProblems). It keeps no Spanish, and every quote's
// translation is the stored excerpt's, verbatim (quoteProblems).
import { existsSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import names from '../../src/data/names.json';
import { excerptPath, type Excerpt } from '../../src/lib/excerpts';
import { contentFiles, frontOf, type Front } from './content';

export type Page = { file: string; front: Front; body: string };

const ROOT = (lang: string) => `src/content/pages/${lang}`;
const stripFront = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n?/, '');
const noComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '');
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

export function readPages(lang: 'es' | 'en'): Page[] {
  if (!existsSync(ROOT(lang))) return [];
  return contentFiles(ROOT(lang)).sort().map((file) => {
    const text = readFileSync(file, 'utf8');
    return { file, front: frontOf(text), body: stripFront(text) };
  });
}

/** The Spanish page an English page adapts: same kind, id, lens and chapter. */
export const twinOf = (en: Page, es: Page[]): Page | undefined =>
  es.find((p) => p.front.kind === en.front.kind && p.front.id === en.front.id && p.front.lens === en.front.lens && p.front.chapter === en.front.chapter);

// ---- paragraphs ----

type Para = { kind: string; text: string };
/** A paragraph's kind: `quote:<lang>` (an HTML blockquote in its original language), `translation` (a Markdown `> …` block) or `prose`. */
const kindOf = (p: string) => {
  const bq = /^<blockquote\b([^>]*)>/.exec(p);
  if (bq) return `quote:${/\blang="([^"]*)"/.exec(bq[1])?.[1] ?? 'none'}`;
  return p.startsWith('>') ? 'translation' : 'prose';
};
const paragraphs = (body: string): Para[] => noComments(body).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((text) => ({ kind: kindOf(text), text }));
const wordCount = (body: string) => noComments(body).replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
const HE_ELEMENT = /<(span|blockquote)\b[^>]*\blang="he"[^>]*>([\s\S]*?)<\/\1>/g;
const hebrewOf = (s: string) => [...noComments(s).matchAll(HE_ELEMENT)].map((m) => m[2].trim());
/** The first Hebrew left in a body once its lang="he" elements are taken out, if any. */
const otherHebrew = (body: string) => noComments(body).replace(HE_ELEMENT, ' ').match(/[\u0590-\u05FF]+/)?.[0];
/** The Hebrew words in a string that is not marked up (a front-matter field): runs of Hebrew letters, with the geresh or gershayim inside an abbreviation. */
const hebrewWords = (s: string) => s.match(/[\u0590-\u05FF]+(?:["'׳״][\u0590-\u05FF]+)*/g) ?? [];

// The site's Spanish names for sefirot and letters that differ from the English ones (names.json), whole words, and the
// Spanish spellings of the tradition, its works and the Bible's books that an English page must not keep.
const SPANISH_NAMES = [...new Set(Object.values(names as Record<string, { es: { name: string }; en: { name: string } }>)
  .filter((n) => n.es.name !== n.en.name).map((n) => n.es.name))];
const SPANISH_WORDS = ['Cabalá', 'Cábala', 'cabalista', 'cabalistas', 'Jaim', 'Ets', 'Séfer', 'Zóhar', 'Yetsirá', 'Atsilut', 'Tsimtsum',
  'Reina-Valera', 'Génesis', 'Éxodo', 'Isaías', 'Salmo', 'Salmos', 'Proverbios', 'Crónicas'];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD = (w: string, flags = 'u') => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`, flags);
const SPANISH_MARKERS: Array<[string, RegExp]> = [['«', /«/], ['»', /»/], ['según', WORD('según', 'iu')],
  ...SPANISH_NAMES.map((n): [string, RegExp] => [n, WORD(n)]), ...SPANISH_WORDS.map((w): [string, RegExp] => [w, WORD(w, 'iu')])];
/** Text marked as another language than English (a French blockquote of Lévi's, a Hebrew span) is not scanned: Lévi's French has its own «». */
const otherLanguagesOut = (s: string) => s.replace(/<(\w+)\b[^>]*\blang="(?!en")[^"]*"[^>]*>[\s\S]*?<\/\1>/g, ' ');
const spanishIn = (s: string) => { const t = otherLanguagesOut(s); return SPANISH_MARKERS.filter(([, re]) => re.test(t)).map(([m]) => m); };

type Source = { work: string; locus?: string | number };

/**
 * The English verse at a Hebrew locus: the JPS 1917 as Sefaria serves it, or, where Sefaria's text differs from the
 * printed book, the printing's (jps1917-print; critique of 2026-12-09, item 8: Proverbs 3:18, «holdeth»).
 */
export const jpsWork = (locus: string) => (existsSync(excerptPath('jps1917-print', locus)) ? 'jps1917-print' : 'jps1917');

/** The Spanish sources as the English page cites them: each rv1909 locus becomes the JPS verse (jpsWork) at the locus of the tanakh-he entry before it. */
const expectedSources = (es: Source[]): Array<{ work: string; locus?: string }> =>
  es.map((s, i) => (s.work === 'rv1909' ? { work: jpsWork(String(es[i - 1]?.locus)), locus: String(es[i - 1]?.locus) } : { work: s.work, locus: s.locus === undefined ? undefined : String(s.locus) }));
const showSources = (l: Array<{ work: string; locus?: string | number }>) => l.map((s) => `${s.work} ${s.locus ?? ''}`.trim()).join('; ');

/** Ruling B3: the whole page keeps between 0.75 and 1.15 times the Spanish word count. */
const BAND: [number, number] = [0.75, 1.15];
/** Each prose paragraph of at least PARAGRAPH_MIN_WORDS Spanish words keeps between 0.6 and 1.5 times them (the 56 pairs ran 0.71 to 1.27 when this was set). */
const PARAGRAPH_BAND: [number, number] = [0.6, 1.5];
const PARAGRAPH_MIN_WORDS = 8;

/** Everything an English page may not do differently from its Spanish twin; one message per problem. */
export function twinProblems(es: Page, en: Page): string[] {
  const out: string[] = [];
  const e = en.front as Record<string, unknown>;
  const s = es.front as Record<string, unknown>;
  for (const k of ['kind', 'id', 'lens', 'chapter', 'order', 'label', 'visual']) {
    if (!isDeepStrictEqual(e[k], s[k])) out.push(`${en.file}: ${k} is ${JSON.stringify(e[k])}, the Spanish twin's is ${JSON.stringify(s[k])}`);
  }
  if (en.front.lang !== 'en') out.push(`${en.file}: lang is ${JSON.stringify(en.front.lang)}, not "en"`);
  // Ruling B6. When the editor approves English, this becomes the lasting rule: an English page may be approved only
  // when its Spanish twin is.
  if (en.front.kind === 'chapter' && en.front.slug !== en.front.id) out.push(`${en.file}: slug is ${JSON.stringify(en.front.slug)}; an English chapter's slug is its id, ${JSON.stringify(en.front.id)}`);
  const dn = [hebrewWords(es.front.divine_name ?? ''), hebrewWords(en.front.divine_name ?? '')].map((w) => w.join(' '));
  if (dn[0] !== dn[1]) out.push(`${en.file}: the Hebrew of divine_name is ${JSON.stringify(dn[1])}, the Spanish twin's is ${JSON.stringify(dn[0])}`);

  const esSources = es.front.sources ?? [];
  const orphan = esSources.findIndex((x, i) => x.work === 'rv1909' && esSources[i - 1]?.work !== 'tanakh-he');
  const want = expectedSources(esSources);
  const got = en.front.sources ?? [];
  if (orphan >= 0) out.push(`${en.file}: sources: the Spanish twin cites rv1909 ${esSources[orphan].locus} with no tanakh-he entry right before it, so there is no Hebrew locus for jps1917`);
  else if (showSources(want) !== showSources(got)) out.push(`${en.file}: sources are [${showSources(got)}], expected [${showSources(want)}] (each rv1909 becomes jps1917 at the Hebrew locus before it)`);

  // Ruling B15: a quote already in English (Mathers, Crowley) takes no translation on the English page, so the Spanish
  // translation paragraph right after each such quote has no English counterpart and is set aside.
  const pe = paragraphs(es.body).filter((p, i, all) => !(p.kind === 'translation' && all[i - 1]?.kind === 'quote:en'));
  const pn = paragraphs(en.body);
  if (pe.length !== pn.length) {
    const set = paragraphs(es.body).length - pe.length;
    out.push(`${en.file}: paragraphs: ${pe.length} vs ${pn.length} (Spanish vs English${set ? `, after setting aside the Spanish translation under ${set} English quote(s)` : ''})`);
  } else {
    pe.forEach((p, i) => {
      const n = pn[i];
      const at = `${en.file}: paragraph ${i + 1}`;
      if (p.kind !== n.kind) { out.push(`${at} is ${n.kind}, the Spanish twin's is ${p.kind}`); return; }
      const [he, hn] = [hebrewOf(p.text), hebrewOf(n.text)];
      if (he.join('\u0000') !== hn.join('\u0000')) out.push(`${at}: hebrew differs from the Spanish twin's (${JSON.stringify(he)} vs ${JSON.stringify(hn)})`);
      const [we, wn] = [wordCount(p.text), wordCount(n.text)];
      if (p.kind === 'prose' && we >= PARAGRAPH_MIN_WORDS && (wn / we < PARAGRAPH_BAND[0] || wn / we > PARAGRAPH_BAND[1])) {
        out.push(`${at}: words: ${wn} vs ${we} in Spanish (${(wn / we).toFixed(2)}, allowed ${PARAGRAPH_BAND[0]} to ${PARAGRAPH_BAND[1]})`);
      }
    });
  }
  const outside = otherHebrew(en.body);
  if (outside) out.push(`${en.file}: Hebrew outside a lang="he" element: ${outside}`);

  const we = wordCount(es.body);
  const wn = wordCount(en.body);
  const ratio = wn / we;
  if (ratio < BAND[0] || ratio > BAND[1]) out.push(`${en.file}: words: ${wn} vs ${we} in Spanish (${ratio.toFixed(2)}, allowed ${BAND[0]} to ${BAND[1]})`);

  const fields: Array<[string, string]> = [['title', en.front.title ?? ''], ['period', en.front.period ?? ''],
    ['meaning', en.front.meaning ?? ''], ['divine_name', en.front.divine_name ?? ''], ['body field', en.front.body ?? ''], ['soul_power', en.front.soul_power ?? ''], ['body', noComments(en.body)]];
  for (const [field, text] of fields) {
    const found = spanishIn(text);
    if (found.length) out.push(`${en.file}: Spanish left in the ${field}: ${found.join(', ')}`);
  }
  return out;
}

// ---- numbers ----

const digitRuns = (body: string) => noComments(body).match(/[0-9]+/g) ?? [];
/** `want` minus one of each of `drop`; the runs of `drop` that were not there to take away. */
const without = (want: string[], drop: string[]) => {
  const left = [...want];
  const missing = drop.filter((d) => { const i = left.indexOf(d); if (i < 0) return true; left.splice(i, 1); return false; });
  return { left, missing };
};

/**
 * Ruling B25: every digit sequence in the English body is in its Spanish twin's, and the other way round, as often.
 * `except` lists, for this page, the runs only the Spanish has (`es`) and only the English has (`en`); each must still be
 * there, so an exception that no longer applies is reported too.
 */
export function numberProblems(es: Page, en: Page, except: { es?: string[]; en?: string[] } = {}): string[] {
  const s = without(digitRuns(es.body), except.es ?? []);
  const n = without(digitRuns(en.body), except.en ?? []);
  const out: string[] = [];
  if (s.missing.length || n.missing.length) out.push(`${en.file}: the number exception lists ${[...s.missing.map((d) => `${d} (Spanish)`), ...n.missing.map((d) => `${d} (English)`)].join(', ')}, not in the text`);
  const onlyEs = without(s.left, n.left).left;
  const onlyEn = without(n.left, s.left).left;
  if (onlyEs.length || onlyEn.length) out.push(`${en.file}: numbers differ from the Spanish twin's (only in Spanish: ${onlyEs.join(', ') || 'none'}; only in English: ${onlyEn.join(', ') || 'none'})`);
  return out;
}

// ---- quotes ----

const ENTITIES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&apos;': "'" };
const decode = (s: string) => s.replace(/&(?:quot|amp|lt|gt|apos|#39);/g, (m) => ENTITIES[m]);
/** A quote with elisions ("[…]", "…") is the parts around them. */
const parts = (q: string) => decode(q).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|…|\.\.\.)\s*/).map((p) => p.trim()).filter(Boolean);
/** With an elision, each part is at least this many words, so a lone word cannot stand for a passage. */
const ELIDED_PART_MIN_WORDS = 2;
/** The quote is in the text: its parts, in order, each whitespace-normalised (as findQuote) and optionally ignoring case. */
const foundIn = (text: string, quote: string, ignoreCase = false) => {
  const ps = parts(quote);
  if (!ps.length || (ps.length > 1 && ps.some((p) => p.split(/\s+/).length < ELIDED_PART_MIN_WORDS))) return false;
  const fold = (s: string) => (ignoreCase ? squash(s).toLowerCase() : squash(s));
  const t = fold(text);
  let at = 0;
  for (const p of ps) {
    const i = t.indexOf(fold(p), at);
    if (i < 0) return false;
    at = i + fold(p).length;
  }
  return true;
};
const short = (s: string) => (s.length > 48 ? `${s.slice(0, 48)}…` : s);

export type Quote = { lang?: string; quote: string; translation: string; hit?: { work: string; locus: string; path: string; excerpt: Excerpt } };
type Cited = { work: string; locus: string; path: string; excerpt: Excerpt | null };
const citedBy = (en: Page, read: (path: string) => Excerpt | null): Cited[] => (en.front.sources ?? []).filter((s) => s.locus !== undefined).map((s) => {
  const path = excerptPath(s.work, String(s.locus));
  return { work: s.work, locus: String(s.locus), path, excerpt: read(path) };
});

/** The page's blockquotes, each with the translation block right under it and the cited excerpt whose text holds it. */
export function quotesOf(en: Page, read: (path: string) => Excerpt | null): Quote[] {
  const cited = citedBy(en, read);
  return [...noComments(en.body).matchAll(/<blockquote\b([^>]*)>([\s\S]*?)<\/blockquote>([ \t]*\n(?:[ \t]*\n)?)?((?:[ \t]*>[^\n]*(?:\n|$))*)/g)].map((m) => {
    const quote = m[2].trim();
    const hit = cited.find((c) => c.excerpt && foundIn(c.excerpt.text, quote));
    return {
      lang: /\blang="([^"]*)"/.exec(m[1])?.[1],
      quote,
      translation: (m[4] ?? '').split('\n').map((l) => l.replace(/^[ \t]*>[ \t]?/, '').trim()).filter(Boolean).join(' '),
      hit: hit?.excerpt ? { work: hit.work, locus: hit.locus, path: hit.path, excerpt: hit.excerpt } : undefined,
    };
  });
}

/** The excerpts a page quotes in translation: a quote in another language than English, from a work that is not the Hebrew Bible (whose English is the jps1917 verse). */
export const translatedExcerpts = (en: Page, read: (path: string) => Excerpt | null) =>
  quotesOf(en, read).flatMap((q) => (q.hit && q.lang !== 'en' && q.hit.work !== 'tanakh-he' ? [q.hit] : []));

/**
 * Each quoted blockquote is in an excerpt the page cites; the translation block right after it is that excerpt's,
 * verbatim. A line that follows a `>` line without its own `>` is a problem: Markdown keeps it in the blockquote (a "lazy
 * continuation"), so it would show as part of the translation without being checked.
 */
export function quoteProblems(en: Page, read: (path: string) => Excerpt | null): string[] {
  const out: string[] = [];
  const lines = noComments(en.body).split('\n');
  lines.forEach((l, i) => {
    if (i > 0 && /^[ \t]*>/.test(lines[i - 1]) && l.trim() && !/^[ \t]*>/.test(l)) {
      out.push(`${en.file}: the line "${short(l.trim())}" follows a "> …" line without its own ">", so Markdown shows it inside that blockquote`);
    }
  });
  for (const { lang, quote, translation, hit } of quotesOf(en, read)) {
    if (!hit) { out.push(`${en.file}: the quote "${short(quote)}" is not in the text of any excerpt the page cites`); continue; }
    const where = `${hit.work} ${hit.locus}`;
    if (lang === 'en' && en.front.lang === 'en') {
      // B15: English quoted on an English page takes no block under it.
      if (translation) out.push(`${en.file}: the English quote "${short(quote)}" (${where}) has a block under it; on an English page it takes none (ruling B15)`);
      continue;
    }
    if (!translation) { out.push(`${en.file}: the quote "${short(quote)}" (${where}) has no translation block right under it`); continue; }
    if (lang === 'en') {
      if (!foundIn(hit.excerpt.text, translation)) out.push(`${en.file}: the English under the quote "${short(quote)}" is not the text of ${where}`);
    } else if (hit.work === 'tanakh-he') {
      const jw = jpsWork(hit.locus);
      const jps = read(excerptPath(jw, hit.locus));
      if (!jps) out.push(`${en.file}: no ${jw} excerpt at ${hit.locus} for the verse under ${where}`);
      else if (!foundIn(jps.text, translation)) out.push(`${en.file}: the English under the verse ${where} is not the ${jw} text at ${hit.locus}`);
    } else if (!hit.excerpt.translation?.en || !foundIn(hit.excerpt.translation.en, translation)) {
      out.push(`${en.file}: the English under the quote "${short(quote)}" is not the translation.en of ${where}`);
    }
  }
  return out;
}

/** Quotes in running text of at least this many words are pinned to a cited excerpt. Shorter ones are glosses (“fear,”). */
export const INLINE_MIN_WORDS = 4;

/**
 * Each “…” quote of INLINE_MIN_WORDS or more words in the page's prose is in the text or the translation.en of an excerpt
 * the page cites (a jps1917 verse included), ignoring case, as a quote may start a sentence. Trailing punctuation inside the
 * closing mark is the page's own.
 */
export function inlineQuoteProblems(en: Page, read: (path: string) => Excerpt | null): string[] {
  const hay = citedBy(en, read).flatMap((c) => (c.excerpt ? [c.excerpt.text, c.excerpt.translation?.en ?? ''] : [])).filter(Boolean);
  return paragraphs(en.body).filter((p) => p.kind === 'prose').flatMap((p) => [...p.text.replace(/<[^>]*>/g, '').matchAll(/“([^”]*)”/g)]
    .map((m) => m[1].replace(/[.,;:!?]+$/, '').trim())
    .filter((q) => q.split(/\s+/).filter(Boolean).length >= INLINE_MIN_WORDS && !hay.some((t) => foundIn(t, q, true)))
    .map((q) => `${en.file}: the quote “${short(q)}” is not in the text or translation.en of any excerpt the page cites`));
}
