import type { Lang } from './i18n';

/** Every distinct work cited by the entries of one language, sorted by that language's collation. */
export function collectWorks(entries: Array<{ lang: Lang; sources: Array<{ work: string }> }>, lang: Lang): string[] {
  const works = new Set(entries.filter((e) => e.lang === lang).flatMap((e) => e.sources.map((s) => s.work)));
  return [...works].sort(new Intl.Collator(lang).compare);
}

/** The zohar-symbols commit and snapshot date, read from the SNAPSHOT.md the import script writes. */
export function snapshotOf(md: string): { commit: string; date: string } {
  const commit = md.match(/zohar-symbols commit: `([0-9a-f]+)`/)?.[1];
  const date = md.match(/Snapshot date: (\d{4}-\d{2}-\d{2})/)?.[1];
  if (!commit || !date) throw new Error('src/data/zohar/SNAPSHOT.md has no commit or snapshot date');
  return { commit, date };
}
