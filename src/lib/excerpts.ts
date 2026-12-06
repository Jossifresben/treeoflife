// Excerpts: the passages the site cites, fetched once from their sources and stored in src/data/excerpts/.
// The helpers are pure and live in scripts/excerpt-lib.mjs (the CLI shares them); this is the coverage check.
import { existsSync, readFileSync } from 'node:fs';
import { excerptPath, findQuote } from '../../scripts/excerpt-lib.mjs';
import { hasWork, workById } from './works';

export { excerptPath, findQuote };

export type Excerpt = {
  work: string;
  locus: string;
  url: string;
  text_url?: string;
  // A scan route's excerpt (rulings R26, R30, R31): the URL the local PDF was obtained from (only when the registry
  // gives one), the sha256 checked on that local PDF, and the PDF page.
  pdf_url?: string;
  pdf_sha256?: string;
  page?: number;
  // On a scan excerpt, `retrieved` is the date of the transcription.
  retrieved: string;
  licence: string;
  version?: string;
  text: string;
  sha256: string;
  translation?: { by: 'model'; checked_by: string | null; es?: string; en?: string };
  // The text of a scan-route excerpt is the model's reading of a page image; `note` says how it departs from the print.
  transcription?: { by: 'model'; note?: string };
  // The text of a url-route excerpt read from a scan's OCR layer (its registry entry gives `pdf_sha256`): the PDF page
  // it was checked against, and what the text layer gets wrong there. The text stays as fetched; pages quote around it.
  ocr_check?: { page: number; note: string };
};

type Citing = { lang: string; id: string; sources: Array<{ work: string; locus?: string }> };

const readExcerpt = (path: string): Excerpt | null => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Excerpt) : null);

/**
 * Ruling R47: the citations in `pages` whose excerpt carries a model translation nobody has checked (no `checked_by`),
 * as «lang/id: work locus». `read` returns the excerpt stored at a path, or null when there is none.
 *
 * Ruling B24: one `checked_by` covers both `translation.es` and `translation.en`, whatever the citing page's language,
 * and it is not tied to the text: a mark set after reading one language, or left in place when a translation is added
 * or edited later, still passes here. Until the mark names the language and the text it covers (the editor's open
 * question), tests/content-english.test.ts holds every `translation.en` at `checked_by: null`.
 */
export function uncheckedTranslations(pages: Citing[], read: (path: string) => Excerpt | null = readExcerpt): string[] {
  return pages.flatMap((e) => e.sources.flatMap((s) => {
    const t = s.locus ? read(excerptPath(s.work, s.locus))?.translation : undefined;
    return t && !(typeof t.checked_by === 'string' && t.checked_by.trim()) ? [`${e.lang}/${e.id}: ${s.work} ${s.locus}`] : [];
  }));
}

/**
 * Ruling R52 (Jossi, 2026-12-06: «assume for now that everything has been reviewed and approved everywhere. I will later
 * review»): production publishes approved pages whatever their excerpts' `checked_by`, and shows no note. It replaces R51,
 * which refused them. On 2026-12-06 every translation was marked checked (`checked_by: "editor"`); uncheckedTranslations
 * above lists any added or cleared since.
 */
/**
 * The primary citations in `entries` that have no excerpt: no locus, or no file at excerptPath(work, locus).
 * Reference and snapshot works are not checked. `has` says whether a path exists.
 */
export function missingExcerpts(
  entries: Array<{ sources: Array<{ work: string; locus?: string }> }>,
  has: (path: string) => boolean,
): Array<{ work: string; locus: string }> {
  const out: Array<{ work: string; locus: string }> = [];
  const seen = new Set<string>();
  for (const e of entries) {
    for (const s of e.sources) {
      if (!hasWork(s.work) || workById(s.work).kind !== 'primary') continue;
      const locus = s.locus ?? '';
      const key = `${s.work}\u0000${locus}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!locus || !has(excerptPath(s.work, locus))) out.push({ work: s.work, locus });
    }
  }
  return out;
}
