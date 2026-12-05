// The walk island. On a chapter: record where the reader is, let the section in view set the pane's tree, mark the
// walk done at the end of the last chapter, and note a skip. On home: offer to continue a walk left midway.
// The server writes every URL, label and visual into data-* attributes; this file only applies them.
import type { Lang } from '../lib/i18n';
import type { PageData } from '../lib/schema';
import { continueTarget, readProgress, visit, writeProgress, type Progress } from '../lib/walk-progress';
import { browserStorage, mountTree, type TreeState } from './tree';

type Visual = NonNullable<Extract<PageData, { kind: 'section' }>['visual']>;

// The reading line: a section sets the tree when it crosses a thin band a little below the middle of the screen,
// which on phones is the upper part of the text showing under the pane.
const READING_LINE = '-55% 0px -40% 0px';

/** The tree a section's visual asks for. Scenes arrive with Task 9; until then a scene, like no visual, is the full tree. */
export function stateFor(v: Visual | null): TreeState {
  return v?.kind === 'tree' ? { show: v.show, highlight: v.highlight, layout: v.layout } : {};
}

export function mountWalk(page: HTMLElement, lang: Lang): void {
  const store = browserStorage();
  let progress = visit(readProgress(store), Number(page.dataset.chapter), Number(page.dataset.total));
  const save = (p: Progress) => { progress = p; writeProgress(store, p); };
  save(progress);

  // Written before the link navigates; the link itself is left alone.
  page.querySelector('[data-skip]')?.addEventListener('click', () => save({ ...progress, skipped: true }));

  const pane = page.querySelector<HTMLElement>('[data-tree-mount="manual"]');
  if (pane) {
    const tree = mountTree(pane, { lang, lens: 'jewish' });
    let current: Element | null = null;
    const steps = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting || e.target === current) continue;
        current = e.target;
        tree.setState(stateFor(JSON.parse((e.target as HTMLElement).dataset.visual!) as Visual | null));
      }
    }, { rootMargin: READING_LINE });
    for (const el of page.querySelectorAll('[data-visual]')) steps.observe(el);
  }

  const end = page.querySelector('[data-walk-end]');
  if (end) {
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      save({ ...progress, done: true });
      seen.disconnect();
    });
    seen.observe(end);
  }

  page.toggleAttribute('data-live', true); // the island runs: on phones the pane may now hold its place (walk.css)
}

/** Home: turn "Take the walk" into "Continue the walk (n/total)" when the reader left midway. */
export function mountContinue(slot: HTMLElement): void {
  const link = slot.querySelector('a');
  const n = continueTarget(readProgress(browserStorage()));
  const stop = n && (JSON.parse(slot.dataset.continue!) as Array<{ href: string; text: string }>)[n - 1];
  if (!link || !stop) return;
  link.href = stop.href;
  link.textContent = stop.text;
}
