import { describe, expect, test } from 'vitest';
import { collectWorks, snapshotOf } from '../src/lib/sources';

const e = (lang: 'es' | 'en', ...works: string[]) => ({ lang, sources: works.map((work) => ({ work })) });

describe('collectWorks', () => {
  test('lists each distinct work of the language once, sorted by that language\'s collation', () => {
    const all = [e('en', 'Zohar', 'Pardes Rimonim'), e('en', 'Pardes Rimonim', 'Émile'), e('es', 'Solo es')];
    expect(collectWorks(all, 'en')).toEqual(['Émile', 'Pardes Rimonim', 'Zohar']);
    expect(collectWorks(all, 'es')).toEqual(['Solo es']);
  });
  test('is empty with no entries', () => expect(collectWorks([], 'en')).toEqual([]));
});

describe('snapshotOf', () => {
  test('reads the commit and date out of SNAPSHOT.md', () => {
    const md = '- zohar-symbols commit: `abc123`\n- Snapshot date: 2026-12-05\n';
    expect(snapshotOf(md)).toEqual({ commit: 'abc123', date: '2026-12-05' });
  });
  test('throws when either is missing, rather than print a blank provenance', () => {
    expect(() => snapshotOf('nothing')).toThrow();
  });
});
