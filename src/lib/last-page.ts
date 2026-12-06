// The last page the reader read (Jossi, 2026-12-06: «save in local storage last page visited»; he chose a link on the
// home, «Continue where you left off», with no redirect). The inline head script (ThemeScript.astro) stores it on every
// page that names itself in <meta name="tol:last"> (Base.astro): the walk's chapters, the tree's pages and About, never
// the home or the 404 page. The home reads it here.
import type { Lang } from './i18n';

export const LAST_KEY = 'tol:last';
export type LastPage = { path: string; label: string };

const LABEL_MAX = 120;

/**
 * The last page stored, when it is a page of this site in `lang` with a label, or null: nothing stored, storage that
 * throws, a value that does not parse, a path outside /<lang>/, or a missing or overlong label. Never throws.
 */
export function readLast(s: Storage | null, lang: Lang): LastPage | null {
  try {
    const v: unknown = JSON.parse(s?.getItem(LAST_KEY) ?? 'null');
    if (!v || typeof v !== 'object') return null;
    const { path, label } = v as Record<string, unknown>;
    if (typeof path !== 'string' || typeof label !== 'string') return null;
    if (!new RegExp(`^/${lang}/(?:[a-z0-9-]+/)+$`).test(path)) return null;
    if (!label.trim() || label.length > LABEL_MAX) return null;
    return { path, label };
  } catch {
    return null;
  }
}

/** What the home links to: the last page, unless it is a chapter of the walk, which "Continue the walk" already offers. */
export function homeLast(s: Storage | null, lang: Lang, walkPrefix: string): LastPage | null {
  const last = readLast(s, lang);
  return last && !last.path.startsWith(walkPrefix) ? last : null;
}
