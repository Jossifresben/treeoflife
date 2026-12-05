import { describe, expect, test } from 'vitest';
import { mountHeader, rememberSkip } from '../src/components/header';
import { readProgress, writeProgress } from '../src/lib/walk-progress';
import { memStorage, readOnlyStorage, throwingStorage } from './helpers/storage';

describe('rememberSkip', () => {
  test('with no progress, records a skipped walk so the home page stays on the tree', () => {
    const s = memStorage();
    rememberSkip(s, 6);
    expect(readProgress(s)).toEqual({ chapter: 1, total: 6, skipped: true });
  });
  test('leaves existing progress alone', () => {
    const s = memStorage();
    writeProgress(s, { chapter: 3, total: 6 });
    rememberSkip(s, 6);
    expect(readProgress(s)).toEqual({ chapter: 3, total: 6 });
  });
  test('treats unreadable stored progress as none', () => {
    const s = memStorage({ 'tol:walk': '{"chapter":' });
    rememberSkip(s, 2);
    expect(readProgress(s)).toEqual({ chapter: 1, total: 2, skipped: true });
  });
  test('writes nothing when there is no walk to skip', () => {
    for (const total of [0, NaN, -1, 1.5]) {
      const s = memStorage();
      rememberSkip(s, total);
      expect(readProgress(s), String(total)).toBeNull();
    }
  });
  test('never throws, whatever the storage does', () => {
    for (const s of [null, throwingStorage, readOnlyStorage()]) expect(() => rememberSkip(s, 6)).not.toThrow();
  });
});

describe('mountHeader', () => {
  // A header with two home links, as far as mountHeader looks at it.
  function fake(total: string) {
    const handlers: Array<[string, () => void]> = [];
    const link = { addEventListener: (ev: string, fn: () => void) => handlers.push([ev, fn]) };
    const header = { dataset: { walkTotal: total }, querySelectorAll: (sel: string) => (sel === 'a[data-home]' ? [link, link] : []) };
    return { header: header as unknown as HTMLElement, fire: (ev: string) => handlers.filter(([e]) => e === ev).forEach(([, fn]) => fn()) };
  }
  test('a click or middle-click on a home link records the skip, once', () => {
    for (const ev of ['click', 'auxclick']) {
      const s = memStorage();
      const { header, fire } = fake('6');
      mountHeader(header, s);
      expect(readProgress(s)).toBeNull();
      fire(ev);
      expect(readProgress(s)).toEqual({ chapter: 1, total: 6, skipped: true });
    }
  });
  test('with no chapters published, a click records nothing', () => {
    const s = memStorage();
    const { header, fire } = fake('0');
    mountHeader(header, s);
    fire('click');
    expect(readProgress(s)).toBeNull();
  });
});
