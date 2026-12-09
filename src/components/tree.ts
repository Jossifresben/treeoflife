// The tree island: lens buttons, lens switching and the state the walk drives.
// The server decides what is published and writes every href and text into the root's data-* attributes;
// this file only applies them. Type-only imports from lib/: layouts.ts and lenses.ts read files and cannot ship.
import type { Lang } from '../lib/i18n';
import type { Layout, LayoutId, SefirahId } from '../lib/layouts';
import type { Lens } from '../lib/lenses';
import { glyphPoints, interpolate, point, rewirePlan, type P } from '../lib/tree-geometry';

// letters: draw each path's Hebrew letter on its line (the twenty-two paths chapter).
export type TreeState = { show?: string[]; highlight?: string[]; layout?: LayoutId; letters?: boolean };
export type TreeController = { setLens(l: Lens): void; setState(s: TreeState): void };

type LensTable = { layout: LayoutId; links: Record<string, string | null> };
type Texts = Record<string, { title: string; line: string; tarot?: string }>;

const KEY = 'tol:lens';
// Mirrors LENSES in lib/lenses.ts (tests/tree.test.ts checks every one round-trips).
const LENS_IDS: readonly Lens[] = ['jewish', 'western', 'inner'];
const SVG_NS = 'http://www.w3.org/2000/svg';
const DURATION = 600;

/** localStorage, or null when there is none or the browser blocks it. */
export function browserStorage(): Storage | null {
  try { return window.localStorage ?? null; } catch { return null; }
}

export function readLens(s: Storage | null): Lens | null {
  try {
    const v = s?.getItem(KEY);
    return LENS_IDS.find((l) => l === v) ?? null;
  } catch { return null; }
}

export function writeLens(s: Storage | null, l: Lens): void {
  try { s?.setItem(KEY, l); } catch { /* blocked or full: the lens is simply not remembered */ }
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Make `el` a link to `href`, or plain (<g> in the SVG, <span> in the list) when href is null.
function retarget(el: Element, href: string | null): void {
  const tag = href ? 'a' : el.namespaceURI === SVG_NS ? 'g' : 'span';
  let node = el;
  if (el.localName !== tag) {
    node = document.createElementNS(el.namespaceURI, tag);
    for (const { name, value } of el.attributes) if (name !== 'href') node.setAttribute(name, value);
    node.append(...el.childNodes);
    el.replaceWith(node);
  }
  if (href) node.setAttribute('href', href);
}

// letters: the letters' default when the state does not say (the home tree shows them; the walk's sections decide).
export function mountTree(root: HTMLElement, opts: { lang: Lang; lens: Lens; letters?: boolean }): TreeController {
  const layouts = JSON.parse(root.dataset.layouts!) as Partial<Record<LayoutId, Layout>>;
  const lenses = JSON.parse(root.dataset.lenses!) as Record<Lens, LensTable>;
  const texts = JSON.parse(root.dataset.texts!) as Record<Lens, Partial<Record<LayoutId, Texts>>>;
  const svg = root.querySelector<SVGSVGElement>('svg.tree-svg')!;
  const group = root.querySelector<HTMLElement>('[data-tree-lenses]');
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-tree-lenses] button[data-lens]')];

  let lens: Lens = lenses[opts.lens] ? opts.lens : 'jewish';
  let state: TreeState = {};
  let drawn: LayoutId = lenses[root.dataset.lens as Lens].layout; // what the server drew
  let frame = 0;

  function move(from: Layout, to: Layout, animate: boolean) {
    cancelAnimationFrame(frame);
    const [ga, gb] = [glyphPoints(from), glyphPoints(to)];
    const paths = rewirePlan(from, to).map((r) => ({
      ...r, lines: svg.querySelectorAll(`.path[data-id="${r.letter}"] line`),
      glyph: svg.querySelector(`.path[data-id="${r.letter}"] .glyph`), ga: ga[r.letter], gb: gb[r.letter],
    }));
    const nodes = (Object.keys(to.nodes) as SefirahId[]).map((id) => ({ id, a: point(from, id), b: point(to, id) }));
    const step = (t: number) => {
      for (const p of paths) {
        const [s, e]: P[] = [interpolate(p.a[0], p.b[0], t), interpolate(p.a[1], p.b[1], t)];
        for (const line of p.lines) {
          line.setAttribute('x1', fmt(s[0])); line.setAttribute('y1', fmt(s[1]));
          line.setAttribute('x2', fmt(e[0])); line.setAttribute('y2', fmt(e[1]));
        }
        const [gx, gy] = interpolate(p.ga, p.gb, t);
        p.glyph?.setAttribute('x', fmt(gx)); p.glyph?.setAttribute('y', fmt(gy));
      }
      for (const n of nodes) {
        const [x, y] = interpolate(n.a, n.b, t);
        svg.querySelector(`.node[data-id="${n.id}"]`)?.setAttribute('transform', `translate(${fmt(x)} ${fmt(y)})`);
      }
    };
    if (!animate || reducedMotion()) return step(1);
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / DURATION);
      step(ease(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function render(animate: boolean) {
    const target = state.layout && layouts[state.layout] ? state.layout : lenses[lens].layout;
    root.dataset.lens = lens;
    root.toggleAttribute('data-letters', !!(state.letters ?? opts.letters));
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.lens === lens));
    for (const el of root.querySelectorAll('svg [data-id], [data-tree-list] [data-id]'))
      retarget(el, lenses[lens].links[el.getAttribute('data-id')!] ?? null);
    for (const el of root.querySelectorAll('.path > title, [data-tree-list] .line')) {
      const id = el.closest('[data-id]')!.getAttribute('data-id')!;
      const text = texts[lens]?.[target]?.[id]?.[el.localName === 'title' ? 'title' : 'line'];
      if (text) el.textContent = text;
    }
    for (const el of root.querySelectorAll<HTMLElement>('[data-tree-list] .tarot')) {
      const tarot = texts[lens]?.[target]?.[el.closest('[data-id]')!.getAttribute('data-id')!]?.tarot;
      el.hidden = !tarot;
      el.querySelector('i')!.textContent = tarot ?? '';
    }
    const show = state.show && new Set(state.show);
    const highlight = new Set(state.highlight);
    for (const el of svg.querySelectorAll('[data-id]')) {
      const id = el.getAttribute('data-id')!;
      el.classList.toggle('is-hidden', !!show && !show.has(id));
      el.classList.toggle('is-highlighted', highlight.has(id));
    }
    if (target !== drawn) {
      move(layouts[drawn]!, layouts[target]!, animate);
      drawn = target;
    }
    root.dataset.layout = target; // tree.css: Kircher's tree has no Da'at
  }

  const controller: TreeController = {
    setLens(l) {
      if (!lenses[l]) return;
      lens = l;
      writeLens(browserStorage(), l);
      render(true);
    },
    setState(s) {
      state = s;
      render(true);
    },
  };

  // The lens buttons stay at the top as the page scrolls (tree.css), so a switch made far down brings the reader back
  // to the top, to see the tree change.
  for (const b of buttons) b.addEventListener('click', () => {
    controller.setLens(b.dataset.lens as Lens);
    if (scrollY > 0) scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });
  group?.removeAttribute('hidden');
  render(false);
  return controller;
}
