// The walk island. On a chapter: record where the reader is, let the section in view set the pane (the tree in some
// state, or one of the scenes), mark the walk done at the end of the last chapter, and note a skip. On home: offer to
// continue a walk left midway. The server writes every URL, label and visual into data-* attributes; this file only
// applies them.
import type { Lang } from '../lib/i18n';
import type { PageData } from '../lib/schema';
import { continueTarget, readProgress, visit, writeProgress, type Progress } from '../lib/walk-progress';
import { mountMap } from './scenes/map';
import { mountUnfold } from './scenes/unfold';
import { browserStorage, mountTree, type TreeState } from './tree';

type Visual = NonNullable<Extract<PageData, { kind: 'section' }>['visual']>;
type SceneId = Extract<Visual, { kind: 'scene' }>['scene'];

// The reading line: a section sets the pane when it crosses a thin band a little below the middle of the screen.
// On phones (PHONE, the query walk.css holds the pane in place with) the pane takes the top 55% under the bar, so the
// line sits lower, in the upper part of the text showing under it. Live, walk.css leaves room after the last section
// so it, too, can reach the line.
export const READING_LINE = '-55% 0px -40% 0px';
export const READING_LINE_PHONE = '-70% 0px -25% 0px';
export const PHONE = '(width < 64rem)';

export function readingLine(phone: boolean): string {
  return phone ? READING_LINE_PHONE : READING_LINE;
}

/** The tree a section's visual asks for. A scene, like no visual, leaves the full tree (behind the scene). */
export function stateFor(v: Visual | null): TreeState {
  return v?.kind === 'tree' ? { show: v.show, highlight: v.highlight, layout: v.layout, letters: v.letters } : {};
}

/** The historical image a section's visual shows in the pane (chapter 5), by id; null for any other visual. */
export function imageFor(v: Visual | null): string | null {
  return v?.kind === 'image' ? v.id : null;
}

/** The scene a section's visual shows in place of the tree, at its step (none: the scene's last); null keeps the tree. */
export function sceneFor(v: Visual | null): { scene: SceneId; step?: number } | null {
  return v?.kind === 'scene' ? { scene: v.scene, step: v.step } : null;
}

export function mountWalk(page: HTMLElement, lang: Lang): void {
  const store = browserStorage();
  let progress = visit(readProgress(store), Number(page.dataset.chapter), Number(page.dataset.total));
  const save = (p: Progress) => { progress = p; writeProgress(store, p); };
  save(progress);

  // Written before the link navigates; the link itself is left alone.
  page.querySelector('[data-skip]')?.addEventListener('click', () => save({ ...progress, skipped: true }));

  const treeRoot = page.querySelector<HTMLElement>('[data-tree-mount="manual"]');
  if (treeRoot) {
    const tree = mountTree(treeRoot, { lang, lens: 'jewish' });
    const scenes = [...page.querySelectorAll<HTMLElement>('[data-scene]')];
    const unfoldRoot = scenes.find((el) => el.dataset.scene === 'unfold');
    const unfold = unfoldRoot && mountUnfold(unfoldRoot);
    const figures = [...page.querySelectorAll<HTMLElement>('[data-pane-image]')];
    const mapRoot = scenes.find((el) => el.dataset.scene === 'map');
    const map = mapRoot && mountMap(mapRoot);
    // One visual in the pane at a time. A scene's step (unfold, map) is set before it shows, so it appears without a fade.
    const show = (v: Visual | null) => {
      const s = sceneFor(v);
      if (s?.scene === 'unfold') unfold?.setStep(s.step);
      if (s?.scene === 'map') map?.setStep(s.step);
      tree.setState(stateFor(v));
      const image = imageFor(v);
      for (const el of scenes) el.hidden = el.dataset.scene !== s?.scene;
      for (const el of figures) el.hidden = el.dataset.paneImage !== image;
      treeRoot.hidden = [...scenes, ...figures].some((el) => !el.hidden);
      if (s?.scene === 'map') map?.shown();
    };
    show(null);
    let current: Element | null = null;
    const onLine = (entries: IntersectionObserverEntry[]) => {
      for (const e of entries) {
        if (!e.isIntersecting || e.target === current) continue;
        current = e.target;
        show(JSON.parse((e.target as HTMLElement).dataset.visual!) as Visual | null);
      }
    };
    // The line follows the layout: a tablet turned past 64rem moves the pane beside the text, and the line with it.
    const phone = matchMedia(PHONE);
    let steps: IntersectionObserver | null = null;
    const watch = () => {
      steps?.disconnect();
      steps = new IntersectionObserver(onLine, { rootMargin: readingLine(phone.matches) });
      for (const el of page.querySelectorAll('[data-visual]')) steps.observe(el);
    };
    watch();
    phone.addEventListener('change', watch);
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

/** Home: turn "Take the walk" into "Continue the walk (n/total)" when the reader left midway, or the walk grew after they finished it. */
export function mountContinue(slot: HTMLElement): void {
  const link = slot.querySelector<HTMLAnchorElement>(':scope > a');
  const stops = JSON.parse(slot.dataset.continue!) as Array<{ href: string; text: string }>;
  const n = continueTarget(readProgress(browserStorage()), stops.length);
  const stop = n && stops[n - 1];
  if (!link || !stop) return;
  link.href = stop.href;
  link.textContent = stop.text;
}
