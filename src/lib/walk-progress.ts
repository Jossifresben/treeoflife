// How far the reader has walked, kept in the browser. Pure and storage-safe: a missing, blocked or full storage
// reads as nothing and swallows writes. Ships to the browser (walk.ts); the home page's <head> repeats
// homeShouldRedirect by hand (src/pages/[lang]/index.astro), and tests/build.test.ts checks the two agree.

/** `chapter` of `total` is the reader's place in the published walk, counted from 1. */
export type Progress = { chapter: number; total: number; skipped?: boolean; done?: boolean };

const KEY = 'tol:walk';
const PROBE = 'tol:probe';

const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;

// A stored value as Progress, or null when it is not one. Flags are kept only when true.
function parse(v: unknown): Progress | null {
  if (typeof v !== 'object' || v === null) return null;
  const { chapter, total, skipped, done } = v as Record<string, unknown>;
  if (!count(chapter) || !count(total) || chapter > total) return null;
  const p: Progress = { chapter, total };
  if (skipped === true) p.skipped = true;
  if (done === true) p.done = true;
  return p;
}

export function readProgress(s: Storage | null): Progress | null {
  try {
    const raw = s?.getItem(KEY);
    return raw == null ? null : parse(JSON.parse(raw));
  } catch { return null; }
}

export function writeProgress(s: Storage | null, p: Progress): void {
  try { s?.setItem(KEY, JSON.stringify(p)); } catch { /* blocked or full: the progress is simply not kept */ }
}

export const shouldRedirectToWalk = (p: Progress | null): boolean => p === null;

/**
 * The chapter "Continue the walk" leads back to: the one the reader left midway, or, when the walk has grown since they
 * finished it (`total`, the published walk's length now, is more than the one stored), its first new chapter.
 */
export function continueTarget(p: Progress | null, total = p?.total ?? 0): number | null {
  if (!p) return null;
  if (p.done) return p.total < total ? p.total + 1 : null;
  return p.chapter < total ? p.chapter : null;
}

/** What to record on arriving at a chapter: a finished walk stays finished while it keeps its length; a skip is forgotten. */
export function visit(prev: Progress | null, chapter: number, total: number): Progress {
  return prev?.done && prev.total === total ? { chapter, total, done: true } : { chapter, total };
}

// Storage that can both keep progress and give it back. Sending a reader to the walk without it would send them
// again on every visit, and they could never stay on the tree.
function usable(s: Storage): boolean {
  try {
    s.setItem(PROBE, '1');
    s.removeItem(PROBE);
    s.getItem(KEY);
    return true;
  } catch { return false; }
}

export function homeShouldRedirect(s: Storage | null): boolean {
  return s !== null && usable(s) && shouldRedirectToWalk(readProgress(s));
}

/**
 * True when the reader arrives from a page of this site (same origin, under /es/ or /en/), so the home page is theirs
 * to read and not a first visit. The root page's language redirect does not count. Never throws. The home page's
 * <head> repeats this by hand (src/pages/[lang]/index.astro); tests/build.test.ts checks the two agree.
 */
export function cameFromSite(referrer: string, origin: string): boolean {
  try {
    if (!referrer) return false;
    const u = new URL(referrer);
    return u.origin === origin && /^\/(es|en)\//.test(u.pathname);
  } catch { return false; }
}
