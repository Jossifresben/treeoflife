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
