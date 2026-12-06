// Pure geometry for the tree: no DOM, no file access, so the island can ship it.
import type { Layout, LetterId, SefirahId } from './layouts';

export type P = [x: number, y: number];
export const GRID = { w: 600, h: 800 } as const;
/** The radius of a sefirah's circle on that grid, and Da'at's, a little smaller. The unfold scene keeps their ratio. */
export const NODE_R = 42;
export const DAAT_R = 38;

/** A sefirah's position on the 600 × 800 grid. */
export function point(l: Layout, id: SefirahId): P {
  const [x, y] = l.nodes[id];
  return [x * GRID.w, y * GRID.h];
}

const travel = (a: [P, P], b: [P, P]) =>
  a.reduce((sum, p, i) => sum + (p[0] - b[i][0]) ** 2 + (p[1] - b[i][1]) ** 2, 0);

/**
 * How each letter's path moves from one layout to the other: endpoints `a` in `from`, `b` in `to`.
 * `b` is oriented to match `a`, so a pair drawn the other way round does not cross over itself.
 */
export function rewirePlan(from: Layout, to: Layout): Array<{ letter: LetterId; a: [P, P]; b: [P, P] }> {
  return from.paths.map((p) => {
    const q = to.paths.find((x) => x.letter === p.letter);
    if (!q) throw new Error(`layout ${to.id} has no path for the letter ${p.letter}`);
    const a: [P, P] = [point(from, p.from), point(from, p.to)];
    const b: [P, P] = [point(to, q.from), point(to, q.to)];
    const flipped: [P, P] = [b[1], b[0]];
    return { letter: p.letter, a, b: travel(a, flipped) < travel(a, b) ? flipped : b };
  });
}

export function interpolate(p: P, q: P, t: number): P {
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

const dist = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** Where along a path its letter may sit, in the order tried: the middle first, then outwards in steps of 2% of the
 * line, to a quarter from each end. Fine steps let a letter settle in a narrow gap, such as the one between Keter's
 * name and Da'at's circle on the Gra's Keter–Tiferet line. */
const SPOTS: readonly number[] = [0.5, ...Array.from({ length: 12 }, (_, i) => (i + 1) / 50).flatMap((d) => [0.5 - d, 0.5 + d])];
// The room a letter needs: from a circle's edge, from a sefirah's name (a box under its circle), from another letter.
const CLEAR = { node: 22, name: 16, glyph: 40 } as const;
/** A sefirah's name under its circle: its baseline (y, Tree.astro), and the box a letter keeps clear of (centre dy below
 * the node's centre, half-width, half-height), sized for the 22px italic of tree.css (Jossi, 2026-12-06: «the
 * transliterated names are too small»). */
export const NAME = { y: 70, dy: 65, halfW: 46, halfH: 11 } as const;

/**
 * Where each path's letter is drawn: on its line, at the first spot that clears every circle, every sefirah's name and
 * the letters already placed, or failing that the spot with the most room. Shorter lines are placed first, as they have
 * the fewest spots (ties in the layout's path order). A line that runs through another circle (in Gra, Keter to Tiferet
 * passes Da'at) or crosses another at its middle has its letter moved along it.
 */
export function glyphPoints(l: Layout): Record<LetterId, P> {
  const nodes = (Object.keys(l.nodes) as SefirahId[]).map((id) => point(l, id));
  const placed: P[] = [];
  const out = {} as Record<LetterId, P>;
  const room = (q: P) => Math.min(
    ...nodes.map((n) => dist(n, q) - NODE_R - CLEAR.node),
    ...nodes.map(([x, y]) => Math.hypot(Math.max(Math.abs(q[0] - x) - NAME.halfW, 0), Math.max(Math.abs(q[1] - y - NAME.dy) - NAME.halfH, 0)) - CLEAR.name),
    ...placed.map((g) => dist(g, q) - CLEAR.glyph),
  );
  const length = (p: Layout['paths'][number]) => dist(point(l, p.from), point(l, p.to));
  for (const p of [...l.paths].sort((x, y) => length(x) - length(y))) {
    const [a, b] = [point(l, p.from), point(l, p.to)];
    let best = interpolate(a, b, SPOTS[0]);
    let most = room(best);
    for (const t of SPOTS.slice(1)) {
      if (most >= 0) break;
      const q = interpolate(a, b, t);
      const r = room(q);
      if (r > most) [best, most] = [q, r];
    }
    placed.push(best);
    out[p.letter] = best;
  }
  return out;
}
