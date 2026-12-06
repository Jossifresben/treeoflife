// The words the site itself uses to point into a book whose loci are not Bible verses or Sefaria nodes (url and scan
// routes: "Introduction §44, p. 24", "Table I, cols. II, III and V, key scale 1–10"). Loci are stored in English; a page
// shows these words in its own language (final review I-6). The cited book's own words stay as they are: Mathers's
// section titles, Kircher's Latin, Lévi's French and the incipits quoted between «…».
import type { Lang } from './i18n';

export const LOCUS_WORDS: Record<Lang, ReadonlyArray<readonly [stored: string, shown: string]>> = {
  en: [],
  es: [
    ['Introduction', 'Introducción'],
    ['Preface', 'Prefacio'],
    ['Part', 'Parte'],
    ['Title page', 'Portada'],
    ['imprint', 'pie de imprenta'],
    ['closing paragraph', 'párrafo final'],
    ['continued', 'continuación'],
    ['key scale', 'escala clave'],
    ['Table', 'Tabla'],
    ['note', 'nota'],
    ['ch.', 'cap.'],
    ['and', 'y'],
  ],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A pattern for a locus word standing on its own, not inside another word. */
export const locusWordPattern = (word: string) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(word)}(?![\\p{L}])`, 'gu');

/** `locus` with the site's locus words in `lang`, outside the incipits quoted between «…». */
export function localLocus(locus: string, lang: Lang): string {
  return locus.split(/(«[^»]*»)/).map((part) => (part.startsWith('«') ? part
    : LOCUS_WORDS[lang].reduce((s, [stored, shown]) => s.replace(locusWordPattern(stored), shown), part))).join('');
}
