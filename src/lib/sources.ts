import type { Lang } from './i18n';
import { workById } from './works';

/**
 * Every distinct work id cited by the entries of one language, and by the data files (`extra`: the ids dataWorks
 * finds), sorted by that language's collation of the work's title.
 */
export function collectWorks(entries: Array<{ lang: Lang; sources: Array<{ work: string }> }>, lang: Lang, extra: string[] = []): string[] {
  const works = new Set([...entries.filter((e) => e.lang === lang).flatMap((e) => e.sources.map((s) => s.work)), ...extra]);
  const { compare } = new Intl.Collator(lang);
  return [...works].sort((a, b) => compare(workById(a).title[lang], workById(b).title[lang]));
}

type Sourced = { source?: { work?: string }; attributions_source?: { work?: string }; supports?: Array<{ work?: string }> };

/**
 * The work ids cited in data files: each layout's (source, attributions source and supporting passages), and each body
 * map's (body.json) only once a published section of the language uses the body scene, so a source nobody has verified
 * yet does not reach the page early.
 */
export function dataWorks(
  layouts: Array<Sourced | null | undefined>,
  body: Record<string, Sourced> | null,
  entries: Array<{ lang: Lang; kind: string; visual?: { kind: string; scene?: string } }>,
  lang: Lang,
): string[] {
  const usesBody = entries.some((e) => e.lang === lang && e.kind === 'section' && e.visual?.kind === 'scene' && e.visual.scene === 'body');
  const files = [...layouts, ...(usesBody && body ? Object.values(body) : [])];
  return files.flatMap((f) => [f?.source?.work, f?.attributions_source?.work, ...(f?.supports ?? []).map((s) => s.work)]
    .filter((w): w is string => !!w?.trim()));
}

/** The zohar-symbols commit and snapshot date, read from the SNAPSHOT.md the import script writes. */
export function snapshotOf(md: string): { commit: string; date: string } {
  const commit = md.match(/zohar-symbols commit: `([0-9a-f]+)`/)?.[1];
  const date = md.match(/Snapshot date: (\d{4}-\d{2}-\d{2})/)?.[1];
  if (!commit || !date) throw new Error('src/data/zohar/SNAPSHOT.md has no commit or snapshot date');
  return { commit, date };
}
