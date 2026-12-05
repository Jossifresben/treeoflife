// The registry of works the site cites (src/data/works.json). Content and data files name a work by its id.
import { bibleLocus } from '../../scripts/excerpt-lib.mjs';
import works from '../data/works.json';
import type { Lang } from './i18n';

export type Work = {
  id: string;
  kind: 'primary' | 'reference' | 'snapshot';
  tradition: 'jewish' | 'western' | 'modern' | 'bible';
  title: { es: string; en: string };
  author?: { es: string; en: string };
  edition?: string;
  licence: string;
  retrieve?:
    | { route: 'sefaria'; index: string; version?: string }
    // A Bible book on Wikisource: `verses` names the deterministic mapper from a locus ("Genesis 2:9") to its page.
    | { route: 'wikisource'; lang: 'he' | 'es'; verses: 'he' | 'rv1909' }
    // `url` is the citation page; `text_url` is the plain-text file the excerpt CLI fetches.
    | { route: 'url'; url: string; text_url?: string };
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

/** "<title in lang>, <locus>", or the title alone. A Bible work's locus ("Genesis 2:9") takes the book's name in `lang`. */
export function citeLine(lang: Lang, s: { work: string; locus?: string }): string {
  const w = workById(s.work);
  if (!s.locus) return w.title[lang];
  const locus = w.retrieve && 'verses' in w.retrieve ? bibleLocus(s.locus, lang) : s.locus;
  return `${w.title[lang]}, ${locus}`;
}
