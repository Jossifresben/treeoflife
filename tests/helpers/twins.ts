// The English twins of the Spanish pages (Plan 2b): pure checks, one message per problem, each naming the English file.
// An English page adapts its Spanish twin. It keeps the paragraphs, the Hebrew, the quotes and the sources, in the same
// order; it keeps no Spanish; and every quote's translation is the stored excerpt's, verbatim.
import { existsSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { findQuote } from '../../scripts/excerpt-lib.mjs';
import names from '../../src/data/names.json';
import { excerptPath, type Excerpt } from '../../src/lib/excerpts';
import { contentFiles, frontOf, type Front } from './content';

export type Page = { file: string; front: Front; body: string };

const ROOT = (lang: string) => `src/content/pages/${lang}`;
const stripFront = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n?/, '');
const noComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '');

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

const paragraphs = (body: string) => noComments(body).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const wordCount = (body: string) => noComments(body).replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length;
const hebrewOf = (body: string) => [...noComments(body).matchAll(/<(span|blockquote)\b[^>]*\blang="he"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2].trim()).sort();

// The site's Spanish names for sefirot and letters that differ from the English ones (names.json), whole words.
const SPANISH_NAMES = [...new Set(Object.values(names as Record<string, { es: { name: string }; en: { name: string } }>)
  .filter((n) => n.es.name !== n.en.name).map((n) => n.es.name))];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`, 'u');
const SPANISH_MARKERS: Array<[string, RegExp]> = [['«', /«/], ['»', /»/], ['según', /(?<![\p{L}\p{N}])según(?![\p{L}\p{N}])/iu], ...SPANISH_NAMES.map((n): [string, RegExp] => [n, WORD(n)])];
const spanishIn = (s: string) => SPANISH_MARKERS.filter(([, re]) => re.test(s)).map(([m]) => m);

type Source = { work: string; locus?: string | number };

/** The Spanish sources as the English page cites them: each rv1909 locus becomes jps1917 at the locus of the tanakh-he entry before it. */
const expectedSources = (es: Source[]): Array<{ work: string; locus?: string }> =>
  es.map((s, i) => (s.work === 'rv1909' ? { work: 'jps1917', locus: String(es[i - 1]?.locus) } : { work: s.work, locus: s.locus === undefined ? undefined : String(s.locus) }));
const showSources = (l: Array<{ work: string; locus?: string | number }>) => l.map((s) => `${s.work} ${s.locus ?? ''}`.trim()).join('; ');

const BAND: [number, number] = [0.75, 1.15];

/** Everything an English page may not do differently from its Spanish twin; one message per problem. */
export function twinProblems(es: Page, en: Page): string[] {
  const out: string[] = [];
  const e = en.front as Record<string, unknown>;
  const s = es.front as Record<string, unknown>;
  for (const k of ['kind', 'id', 'lens', 'chapter', 'order', 'label', 'visual']) {
    if (!isDeepStrictEqual(e[k], s[k])) out.push(`${en.file}: ${k} is ${JSON.stringify(e[k])}, the Spanish twin's is ${JSON.stringify(s[k])}`);
  }
  if (en.front.lang !== 'en') out.push(`${en.file}: lang is ${JSON.stringify(en.front.lang)}, not "en"`);
  if (en.front.status !== 'draft') out.push(`${en.file}: status is ${JSON.stringify(en.front.status)}; an English page stays draft until the editor approves it`);

  const esSources = es.front.sources ?? [];
  const orphan = esSources.findIndex((x, i) => x.work === 'rv1909' && esSources[i - 1]?.work !== 'tanakh-he');
  const want = expectedSources(esSources);
  const got = en.front.sources ?? [];
  if (orphan >= 0) out.push(`${en.file}: sources: the Spanish twin cites rv1909 ${esSources[orphan].locus} with no tanakh-he entry right before it, so there is no Hebrew locus for jps1917`);
  else if (showSources(want) !== showSources(got)) out.push(`${en.file}: sources are [${showSources(got)}], expected [${showSources(want)}] (each rv1909 becomes jps1917 at the Hebrew locus before it)`);

  // Ruling B15: a quote already in English (Mathers, Crowley) takes no translation on the English page, so each such
  // blockquote the Spanish follows with its `> …` translation is one paragraph fewer in English.
  const pe = paragraphs(es.body).length;
  const pn = paragraphs(en.body).length;
  const enQuotes = (noComments(es.body).match(/<blockquote\b[^>]*\blang="en"[^>]*>[\s\S]*?<\/blockquote>[ \t]*\n(?:[ \t]*\n)?[ \t]*>/g) ?? []).length;
  if (pe - enQuotes !== pn) out.push(`${en.file}: paragraphs: ${pe} vs ${pn} (Spanish vs English${enQuotes ? `; ${pe - enQuotes} expected, as ${enQuotes} English quote(s) take no translation` : ''})`);

  const he = hebrewOf(es.body);
  const hn = hebrewOf(en.body);
  if (he.join('\u0000') !== hn.join('\u0000')) {
    const missing = he.filter((h) => !hn.includes(h));
    const extra = hn.filter((h) => !he.includes(h));
    out.push(`${en.file}: hebrew differs from the Spanish twin (${he.length} vs ${hn.length}; missing: ${missing.join(' | ') || 'none'}; extra: ${extra.join(' | ') || 'none'})`);
  }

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

// ---- quotes ----

const ENTITIES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&#39;': "'", '&apos;': "'" };
const decode = (s: string) => s.replace(/&(?:quot|amp|lt|gt|apos|#39);/g, (m) => ENTITIES[m]);
/** A quote with elisions ("[…]", "…") is the parts around them; each must be in the text on its own. */
const parts = (q: string) => decode(q).split(/\s*(?:\[\s*(?:…|\.\.\.)\s*\]|…|\.\.\.)\s*/).map((p) => p.trim()).filter(Boolean);
const foundIn = (text: string, quote: string) => { const ps = parts(quote); return ps.length > 0 && ps.every((p) => findQuote(text, p) >= 0); };
const short = (s: string) => (s.length > 48 ? `${s.slice(0, 48)}…` : s);

export type Quote = { lang?: string; quote: string; translation: string; hit?: { work: string; locus: string; path: string; excerpt: Excerpt } };

/** The page's blockquotes, each with the translation block right under it and the cited excerpt whose text holds it. */
export function quotesOf(en: Page, read: (path: string) => Excerpt | null): Quote[] {
  const cited = (en.front.sources ?? []).filter((s) => s.locus !== undefined).map((s) => {
    const path = excerptPath(s.work, String(s.locus));
    return { work: s.work, locus: String(s.locus), path, excerpt: read(path) };
  });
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

/** Each quoted blockquote is in an excerpt the page cites; the translation block right after it is that excerpt's, verbatim. */
export function quoteProblems(en: Page, read: (path: string) => Excerpt | null): string[] {
  const out: string[] = [];
  for (const { lang, quote, translation, hit } of quotesOf(en, read)) {
    if (!hit) { out.push(`${en.file}: the quote "${short(quote)}" is not in the text of any excerpt the page cites`); continue; }
    const where = `${hit.work} ${hit.locus}`;
    if (!translation && lang === 'en' && en.front.lang === 'en') continue; // B15: English quoted on an English page
    if (!translation) { out.push(`${en.file}: the quote "${short(quote)}" (${where}) has no translation block right under it`); continue; }
    if (lang === 'en') {
      if (!foundIn(hit.excerpt.text, translation)) out.push(`${en.file}: the English under the quote "${short(quote)}" is not the text of ${where}`);
    } else if (hit.work === 'tanakh-he') {
      const jps = read(excerptPath('jps1917', hit.locus));
      if (!jps) out.push(`${en.file}: no jps1917 excerpt at ${hit.locus} for the verse under ${where}`);
      else if (!foundIn(jps.text, translation)) out.push(`${en.file}: the English under the verse ${where} is not the jps1917 text at ${hit.locus}`);
    } else if (!hit.excerpt.translation?.en || !foundIn(hit.excerpt.translation.en, translation)) {
      out.push(`${en.file}: the English under the quote "${short(quote)}" is not the translation.en of ${where}`);
    }
  }
  return out;
}
