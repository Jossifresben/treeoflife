// Excerpts: the passages the site cites, fetched once from their sources and stored in src/data/excerpts/.
// The helpers are pure and live in scripts/excerpt-lib.mjs (the CLI shares them); this is the coverage check.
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
};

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
