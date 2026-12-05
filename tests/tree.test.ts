import { describe, expect, test } from 'vitest';
import { LENSES } from '../src/lib/lenses';
import { browserStorage, readLens, writeLens } from '../src/components/tree';

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}
const throwing = new Proxy({} as Storage, { get() { throw new Error('SecurityError'); } });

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
    expect(readLens(throwing)).toBeNull();
    expect(() => writeLens(null, 'western')).not.toThrow();
    expect(() => writeLens(throwing, 'western')).not.toThrow();
  });
  test('without a window there is no storage', () => expect(browserStorage()).toBeNull());
});
