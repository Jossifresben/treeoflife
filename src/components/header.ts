// The header's one job in the browser. A reader who lands on a node page from a shared link has no walk progress;
// the home page would send them to chapter 1 (first-visit redirect). When they ask for the tree through the header,
// record that they skipped the walk, so they get the tree they asked for.
import { readProgress, writeProgress } from '../lib/walk-progress';

/** Marks the walk as skipped when nothing is stored yet. Never throws; storage that cannot be written stays unwritten. */
export function rememberSkip(s: Storage | null, total: number): void {
  try {
    if (Number.isInteger(total) && total >= 1 && readProgress(s) === null) writeProgress(s, { chapter: 1, total, skipped: true });
  } catch { /* the header's links work without it */ }
}

export function mountHeader(header: HTMLElement, storage: Storage | null): void {
  const total = Number(header.dataset.walkTotal);
  for (const a of header.querySelectorAll<HTMLAnchorElement>('a[data-home]'))
    for (const ev of ['click', 'auxclick'] as const) a.addEventListener(ev, () => rememberSkip(storage, total));
}
