import type { Lang } from './i18n';

/**
 * Every distinct work cited by the entries of one language, and by the data files (`extra`: the works their
 * `source`/`sources` name), sorted by that language's collation.
 */
export function collectWorks(entries: Array<{ lang: Lang; sources: Array<{ work: string }> }>, lang: Lang, extra: string[] = []): string[] {
  const works = new Set([...entries.filter((e) => e.lang === lang).flatMap((e) => e.sources.map((s) => s.work)), ...extra]);
  return [...works].sort(new Intl.Collator(lang).compare);
}

type Sourced = { source?: { work?: string } };

/**
 * The works cited in data files: each layout's, and each body map's (body.json) only once a published section of
 * the language uses the body scene, so a source nobody has verified yet does not reach the page early.
 */
export function dataWorks(
  layouts: Array<Sourced | null | undefined>,
  body: Record<string, Sourced> | null,
  entries: Array<{ lang: Lang; kind: string; visual?: { kind: string; scene?: string } }>,
  lang: Lang,
): string[] {
  const usesBody = entries.some((e) => e.lang === lang && e.kind === 'section' && e.visual?.kind === 'scene' && e.visual.scene === 'body');
  const files = [...layouts, ...(usesBody && body ? Object.values(body) : [])];
  return files.flatMap((f) => (f?.source?.work?.trim() ? [f.source.work] : []));
}

/** The zohar-symbols commit and snapshot date, read from the SNAPSHOT.md the import script writes. */
export function snapshotOf(md: string): { commit: string; date: string } {
  const commit = md.match(/zohar-symbols commit: `([0-9a-f]+)`/)?.[1];
  const date = md.match(/Snapshot date: (\d{4}-\d{2}-\d{2})/)?.[1];
  if (!commit || !date) throw new Error('src/data/zohar/SNAPSHOT.md has no commit or snapshot date');
  return { commit, date };
}
