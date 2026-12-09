// The registry of works the site cites (src/data/works.json). Content and data files name a work by its id.
import { bibleLocus, parseBibleLocus, versesDiffer } from '../../scripts/excerpt-lib.mjs';
import works from '../data/works.json';
import { t, type Lang } from './i18n';
import { localLocus } from './locus-words';

export type Work = {
  id: string;
  kind: 'primary' | 'reference' | 'snapshot';
  tradition: 'jewish' | 'western' | 'modern' | 'bible';
  title: { es: string; en: string };
  // A short name: a Bible text's, for the one source entry a verse and its translation share (critique of 2026-12-09,
  // item 10); another work's, for a citation inside a sentence's parentheses (the tree page's notes), where its full
  // title's own parentheses would nest.
  short?: { es: string; en: string };
  author?: { es: string; en: string };
  edition?: string;
  // When the work first appeared, as Wikidata gives it (spec §4, ruling R34): the item, the property read (publication
  // date P577, else inception P571) and its year. Written by scripts/fetch-first-published.mjs, never by hand.
  first_published?: { qid: string; property: 'P577' | 'P571'; year: number };
  licence: string;
  // A text the site quotes under a licence other than its own CC BY-SA (final review I-7): the key of the note the
  // Sources page shows beside the work, `sources.licence.<licence_note>` in the i18n files.
  licence_note?: string;
  retrieve?:
    // `verses: 'bible'` is a Bible translation (JPS 1917): the locus is the verse itself ("Genesis 31:53"), not a node of `index`.
    // `marks: 'vowels'` (the Hebrew Bible): the accents are taken off a cantillated text and the maqaf kept (vowelsOnly).
    | { route: 'sefaria'; index: string; version?: string; verses?: 'bible'; marks?: 'vowels' }
    // A Bible book on Wikisource: `verses` names the deterministic mapper from a locus ("Genesis 2:9") to its page.
    | { route: 'wikisource'; lang: 'he' | 'es'; verses: 'he' | 'rv1909' }
    // A book Wikisource builds from its scan's pages (Waite): `parts` maps the first part of a locus ("Part II") to the
    // subpage of `book` that holds it ("Part 2"); the excerpt is the rendered paragraph that holds the checked quote.
    | { route: 'wikisource'; lang: 'en'; book: string; parts: Record<string, string> }
    // `url` is the citation page; `text_url` is the plain-text file the excerpt CLI fetches. `pdf_sha256`, when the text
    // is a scan's OCR layer (the Aesch Mezareph, alchemy design §6): the sha256 of the scan PDF whose page images each
    // excerpt was checked against, so each excerpt then carries its `ocr_check`.
    | { route: 'url'; url: string; text_url?: string; pdf_sha256?: string }
    // A scanned book with no text layer (R26, R30, R31): `url` is the landing page; `pdf_sha256` is the sha256 of the
    // local PDF the excerpts were made from; `pdf_url`, given only when it is the URL that PDF was actually obtained
    // from. The excerpt CLI never downloads: it reads the local PDF the caller names and checks its sha256.
    | { route: 'scan'; url: string; pdf_url?: string; pdf_sha256: string };
  // A Sefaria complex text's named nodes ("Introduction"), as Sefaria spells them, with the name a reader sees in each language.
  nodes?: Record<string, { es: string; en: string }>;
};

const ALL = works as Work[];
const BY_ID = new Map(ALL.map((w) => [w.id, w]));

export const loadWorks = (): Work[] => ALL;

export function workById(id: string): Work {
  const w = BY_ID.get(id);
  if (!w) throw new Error(`Unknown work "${id}" (see src/data/works.json)`);
  return w;
}

export const hasWork = (id: string): boolean => BY_ID.has(id);

/**
 * A Sefaria locus that names a node of a complex text ("Introduction 21") shown with the node's name in `lang`,
 * from the work's `nodes` table. Numeric loci pass through. A node the table lacks throws, so a new one is named once.
 */
function nodeLocus(w: Work, locus: string, lang: Lang): string {
  if (w.retrieve?.route !== 'sefaria' || !/^\p{L}/u.test(locus)) return locus;
  const name = Object.keys(w.nodes ?? {}).sort((a, b) => b.length - a.length).find((n) => locus === n || locus.startsWith(`${n} `));
  if (!name) throw new Error(`Work "${w.id}": the locus "${locus}" names a node with no display name in its "nodes" (src/data/works.json)`);
  return w.nodes![name][lang] + locus.slice(name.length);
}

/**
 * "<title in lang>, <locus>", or the title alone. A Bible work's locus ("Genesis 2:9") takes the book's name in `lang`,
 * a Sefaria node locus ("Introduction 21") the node's name, and any other locus the site's locus words in `lang`
 * ("Table I" is «Tabla I»). The stored locus never changes: only what is shown. `short` puts the work's short name, where
 * it has one, in place of its title.
 */
export function citeLine(lang: Lang, s: { work: string; locus?: string }, opts: { short?: boolean } = {}): string {
  const w = workById(s.work);
  const title = (opts.short && w.short?.[lang]) || w.title[lang];
  if (!s.locus) return title;
  const locus = w.tradition === 'bible' ? bibleLocus(s.locus, lang)
    : w.retrieve?.route === 'sefaria' ? nodeLocus(w, s.locus, lang) : localLocus(s.locus, lang);
  return `${title}, ${locus}`;
}

// A translation numbers some verses differently from the Hebrew (a psalm's heading counted or not, a chapter shifted):
// such a pair is the same book, and the same chapter or a chapter versesDiffer knows.
const sameBook = (a: string, b: string) => parseBibleLocus(a).name === parseBibleLocus(b).name;
const sameChapter = (a: string, b: string) => sameBook(a, b) && parseBibleLocus(a).chapter === parseBibleLocus(b).chapter;

/** A reference work's author and year: «Gershom Scholem, Major Trends in Jewish Mysticism (1941)». */
function referenceLine(lang: Lang, w: Work): string {
  const year = w.edition && /^\d{4}$/.test(w.edition) ? ` (${w.edition})` : '';
  return `${w.author ? `${w.author[lang]}, ` : ''}${w.title[lang]}${year}`;
}

/**
 * The entries of a text's source list (critique of 2026-12-09, item 10), in the order the page cites them. A Hebrew
 * verse and the translation cited right after it are one entry, «Genesis 2:9 (Hebrew: …; English: JPS 1917)», with the
 * translation's own verse where its numbering differs. A reference work names its author and year. Numeric loci of one
 * work cited in a row share one entry. The rest is citeLine.
 */
export function sourceList(lang: Lang, sources: Array<{ work: string; locus?: string }>): string[] {
  const out: string[] = [];
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const w = workById(s.work);
    const next = sources[i + 1];
    const twin = s.work === 'tanakh-he' && s.locus && next?.locus && next.work !== 'tanakh-he' && workById(next.work).tradition === 'bible'
      && (next.locus === s.locus || sameChapter(s.locus, next.locus) || (sameBook(s.locus, next.locus) && versesDiffer(s.locus)));
    if (twin && s.locus && next?.locus) {
      const tr = workById(next.work);
      const own = next.locus === s.locus ? '' : `, ${bibleLocus(next.locus, lang).replace(/^.* (?=\d+:\d+$)/, '')}`;
      out.push(`${bibleLocus(s.locus, lang)} (${t(lang, 'prov.hebrew')}: ${w.short![lang]}; ${t(lang, 'prov.translation')}: ${tr.short![lang]}${own})`);
      i++;
    } else if (w.kind === 'reference' && !s.locus) out.push(referenceLine(lang, w));
    else if (w.tradition !== 'bible' && numeric(s.locus)) {
      // Numeric loci of one work, cited one after another, share its title: «Etz Chaim, 1:2:1, 5:6:2».
      const loci = [s.locus!];
      while (sources[i + 1]?.work === s.work && numeric(sources[i + 1].locus)) loci.push(sources[++i].locus!);
      out.push(citeLine(lang, { work: s.work, locus: loci.join(', ') }));
    } else out.push(citeLine(lang, s));
  }
  return out;
}
const numeric = (locus?: string) => !!locus && /^\d+(?:[:.]\d+)*(?:[-–]\d+(?:[:.]\d+)*)?$/.test(locus);
