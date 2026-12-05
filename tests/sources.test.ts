import { describe, expect, test } from 'vitest';
import { collectWorks, dataWorks, snapshotOf } from '../src/lib/sources';

const e = (lang: 'es' | 'en', ...works: string[]) => ({ lang, sources: works.map((work) => ({ work })) });

describe('collectWorks', () => {
  test('lists each distinct work of the language once, sorted by that language\'s collation', () => {
    const all = [e('en', 'Zohar', 'Pardes Rimonim'), e('en', 'Pardes Rimonim', 'Émile'), e('es', 'Solo es')];
    expect(collectWorks(all, 'en')).toEqual(['Émile', 'Pardes Rimonim', 'Zohar']);
    expect(collectWorks(all, 'es')).toEqual(['Solo es']);
  });
  test('is empty with no entries', () => expect(collectWorks([], 'en')).toEqual([]));
});

describe('works cited in data files', () => {
  const layout = { source: { work: 'Kircher, Oedipus' } };
  const body = { adam_kadmon: { source: { work: 'Tikkunei ha-Zohar' } }, steiner: { source: { work: 'GA 353' } } };
  const section = (lang: 'es' | 'en', scene: string) => ({ lang, kind: 'section', visual: { kind: 'scene', scene } });
  test('layouts are listed; a missing layout is skipped', () =>
    expect(dataWorks([layout, null, { source: { work: ' ' } }], body, [], 'en')).toEqual(['Kircher, Oedipus']));
  test('body.json is listed only when a published section of that language uses the body scene', () => {
    expect(dataWorks([], body, [section('en', 'map')], 'en')).toEqual([]);
    expect(dataWorks([], body, [section('es', 'body')], 'en')).toEqual([]);
    expect(dataWorks([], body, [section('en', 'body')], 'en')).toEqual(['Tikkunei ha-Zohar', 'GA 353']);
  });
  test('collectWorks merges them with the front matter’s, once each', () =>
    expect(collectWorks([e('en', 'Zohar', 'Kircher, Oedipus')], 'en', ['Kircher, Oedipus', 'GA 353'])).toEqual(['GA 353', 'Kircher, Oedipus', 'Zohar']));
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
