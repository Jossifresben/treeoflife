import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Layout } from '../src/lib/layouts';
import { glyphPoints, interpolate, NAME, NODE_R, point, rewirePlan, type P } from '../src/lib/tree-geometry';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const kircher = readJson('tests/fixtures/layouts/kircher.json') as Layout;
const fixtureGra = readJson('tests/fixtures/layouts/gra.json') as Layout;
const same = (a: [P, P], b: [P, P]) => a.every((p, i) => p[0] === b[i][0] && p[1] === b[i][1]);

describe('point', () => {
  test('scales normalised coordinates to the 600 × 800 grid', () => {
    expect(point(kircher, 'keter')).toEqual([300, 64]);
    expect(point(kircher, 'malkhut')).toEqual([300, 736]);
  });
});

describe('rewirePlan', () => {
  test('rewirePlan covers 22 letters; unchanged letters keep endpoints', () => {
    const r = rewirePlan(kircher, fixtureGra);
    expect(r).toHaveLength(22);
    expect(r.filter((x) => same(x.a, x.b))).toHaveLength(17);
  });
  test('a moved letter goes from its old pair to its new one', () => {
    const he = rewirePlan(kircher, fixtureGra).find((x) => x.letter === 'he')!;
    expect(he.a).toEqual([point(kircher, 'hokhmah'), point(kircher, 'tiferet')]);
    expect(he.b).toEqual([point(fixtureGra, 'binah'), point(fixtureGra, 'tiferet')]);
  });
  test('the same pair drawn the other way round does not move', () => {
    const flipped = structuredClone(kircher);
    const bet = flipped.paths.find((p) => p.letter === 'bet')!;
    [bet.from, bet.to] = [bet.to, bet.from];
    const r = rewirePlan(kircher, flipped).find((x) => x.letter === 'bet')!;
    expect(same(r.a, r.b)).toBe(true);
  });
  test('a layout missing a letter is an error', () => {
    const short = structuredClone(kircher);
    short.paths = short.paths.filter((p) => p.letter !== 'tav');
    expect(() => rewirePlan(kircher, short)).toThrow(/tav/);
  });
});

describe('interpolate', () => {
  test('interpolate midpoint', () => expect(interpolate([0, 0], [10, 20], 0.5)).toEqual([5, 10]));
  test('ends', () => {
    expect(interpolate([1, 2], [10, 20], 0)).toEqual([1, 2]);
    expect(interpolate([1, 2], [10, 20], 1)).toEqual([10, 20]);
  });
});

// Each path's Hebrew letter, drawn on its line in the twenty-two paths chapter: on the real layouts, every letter sits on
// its own path, clear of every circle, of every sefirah's name (a box under its circle) and of every other letter.
describe('glyphPoints', () => {
  const real = ['gra', 'kircher'].map((id) => readJson(`src/data/layouts/${id}.json`) as Layout);
  test.each(real.map((l) => [l.id, l] as const))('%s: each letter on its own line, with room around it', (_, l) => {
    const g = glyphPoints(l);
    expect(Object.keys(g).sort()).toEqual(l.paths.map((p) => p.letter).sort());
    const nodes = Object.keys(l.nodes).map((id) => point(l, id as keyof Layout['nodes']));
    for (const p of l.paths) {
      const [a, b] = [point(l, p.from), point(l, p.to)];
      const q = g[p.letter];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const along = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / len ** 2;
      expect(Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / len, `${p.letter} is off its line`).toBeLessThan(1e-6);
      expect(along, p.letter).toBeGreaterThan(0.2);
      expect(along, p.letter).toBeLessThan(0.8);
      for (const [x, y] of nodes) {
        expect(Math.hypot(q[0] - x, q[1] - y) - NODE_R, `${p.letter} too near a circle`).toBeGreaterThanOrEqual(22);
        expect(Math.hypot(Math.max(Math.abs(q[0] - x) - NAME.halfW, 0), Math.max(Math.abs(q[1] - y - NAME.dy) - NAME.halfH, 0)), `${p.letter} too near a name`).toBeGreaterThanOrEqual(16);
      }
    }
    const pts = Object.entries(g);
    for (const [i, [l1, p1]] of pts.entries()) for (const [l2, p2] of pts.slice(i + 1))
      expect(Math.hypot(p1[0] - p2[0], p1[1] - p2[1]), `${l1} and ${l2} too close`).toBeGreaterThanOrEqual(40);
  });
  test('a letter whose middle falls on a circle or another letter moves along its line', () => {
    const gra = real[0];
    const mid = (letter: string) => { const p = gra.paths.find((x) => x.letter === letter)!; return interpolate(point(gra, p.from), point(gra, p.to), 0.5); };
    const near = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    expect(near(mid('bet'), point(gra, 'daat'))).toBeLessThan(1e-6);
    expect(near(glyphPoints(gra).bet, point(gra, 'daat'))).toBeGreaterThan(NODE_R + 22);
  });
});
