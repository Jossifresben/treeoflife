import { describe, expect, test } from 'vitest';
import { LENSES } from '../src/lib/lenses';
import { browserStorage, readLens, writeLens } from '../src/components/tree';
import { memStorage, throwingStorage } from './helpers/storage';

describe('lens storage', () => {
  test('round-trips every lens under tol:lens', () => {
    const s = memStorage();
    for (const l of LENSES) {
      writeLens(s, l);
      expect(s.getItem('tol:lens')).toBe(l);
      expect(readLens(s)).toBe(l);
    }
  });
  test('empty or unknown value reads as null', () => {
    const s = memStorage();
    expect(readLens(s)).toBeNull();
    s.setItem('tol:lens', 'golden-dawn');
    expect(readLens(s)).toBeNull();
  });
  test('missing or throwing storage reads as null and writes silently', () => {
    expect(readLens(null)).toBeNull();
    expect(readLens(throwingStorage)).toBeNull();
    expect(() => writeLens(null, 'western')).not.toThrow();
    expect(() => writeLens(throwingStorage, 'western')).not.toThrow();
  });
  test('without a window there is no storage', () => expect(browserStorage()).toBeNull());
});
