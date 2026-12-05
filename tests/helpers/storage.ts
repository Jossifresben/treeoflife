// Stand-ins for window.localStorage in the tests of the code that keeps state in the browser.

export function memStorage(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}

/** Storage the browser blocks: every access throws. */
export const throwingStorage = new Proxy({} as Storage, { get() { throw new Error('SecurityError'); } });

/** Storage that reads but refuses writes, as when its quota is full. */
export function readOnlyStorage(init: Record<string, string> = {}): Storage {
  const s = memStorage(init);
  return {
    get length() { return s.length; },
    clear: () => s.clear(),
    getItem: (k) => s.getItem(k),
    key: (i) => s.key(i),
    removeItem: (k) => s.removeItem(k),
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
}
