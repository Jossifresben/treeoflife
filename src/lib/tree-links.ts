// The walk section that shows each tree a letter page names, and says whose it is (Jossi, 2026-12-06: the letter
// pages named the Gra without saying who he was). A name is linked only when its chapter and section are published.
import { chapterUrl } from './routes';
import type { Lang } from './i18n';
import type { PageData } from './schema';

export const TREE_SECTION: Record<string, { chapter: string; section: string }> = {
  gra: { chapter: 'twenty-two-paths', section: 'twenty-two-paths-thirty-two' },
  kircher: { chapter: 'where-it-came-from', section: 'where-it-came-from-kircher-systema-sephiroticum' },
};

/** The URL of the walk section that shows `layout`'s tree in `lang`, or null when it is not among the `live` pages. */
export function treeSectionUrl(layout: string, lang: Lang, live: PageData[]): string | null {
  const target = TREE_SECTION[layout];
  if (!target) return null;
  const chapter = live.find((d): d is Extract<PageData, { kind: 'chapter' }> => d.kind === 'chapter' && d.id === target.chapter && d.lang === lang);
  const section = live.some((d) => d.kind === 'section' && d.id === target.section && d.lang === lang);
  return chapter && section ? `${chapterUrl(lang, chapter.slug)}#${target.section}` : null;
}
