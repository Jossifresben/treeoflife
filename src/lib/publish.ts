import type { PageData } from './schema';
import type { Mode } from './mode';

// Entries pair across languages by (kind, id, lens); a section also by its chapter, since section ids are only
// unique within a chapter.
const pairKey = (e: PageData): string => `${e.kind}|${e.id}|${'lens' in e ? e.lens : ''}|${e.kind === 'section' ? e.chapter : ''}`;

// True when both an es and an en entry exist for this entry's pair and both are approved.
function pairApproved(e: PageData, all: PageData[]): boolean {
  const key = pairKey(e);
  const pair = all.filter((x) => pairKey(x) === key);
  const ok = (lang: 'es' | 'en') => pair.some((x) => x.lang === lang) && pair.filter((x) => x.lang === lang).every((x) => x.status === 'approved');
  return ok('es') && ok('en');
}

function sectionsOf(chapterId: string, all: PageData[]): PageData[] {
  return all.filter((x) => x.kind === 'section' && x.chapter === chapterId);
}

// Chapter ships only if its own pair is approved and every one of its sections' pairs is approved.
function chapterOk(chapterId: string, all: PageData[]): boolean {
  const chapter = all.find((x) => x.kind === 'chapter' && x.id === chapterId);
  return !!chapter && pairApproved(chapter, all) && sectionsOf(chapterId, all).every((s) => pairApproved(s, all));
}

export function isPublishable(e: PageData, all: PageData[], m: Mode): boolean {
  if (m === 'preview') return true;
  if (e.kind === 'chapter') return chapterOk(e.id, all);
  if (e.kind === 'section') return pairApproved(e, all) && chapterOk(e.chapter, all);
  return pairApproved(e, all);
}

export function published(all: PageData[], m: Mode): PageData[] {
  return all.filter((e) => isPublishable(e, all, m));
}
