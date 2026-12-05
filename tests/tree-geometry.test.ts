import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Layout } from '../src/lib/layouts';
import { interpolate, point, rewirePlan, type P } from '../src/lib/tree-geometry';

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
