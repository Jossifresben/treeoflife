import { describe, expect, test } from 'vitest';
import { collectWorks, dataWorks, snapshotOf } from '../src/lib/sources';

const e = (lang: 'es' | 'en', ...works: string[]) => ({ lang, sources: works.map((work) => ({ work })) });

describe('collectWorks', () => {
  test('lists each distinct work of the language once, sorted by that language\'s collation', () => {
    const all = [e('en', 'zohar', 'pardes-rimonim'), e('en', 'pardes-rimonim', 'etz-chaim'), e('es', 'tanya')];
    expect(collectWorks(all, 'en')).toEqual(['etz-chaim', 'pardes-rimonim', 'zohar']);
    expect(collectWorks(all, 'es')).toEqual(['tanya']);
  });
  test('is empty with no entries', () => expect(collectWorks([], 'en')).toEqual([]));
});

describe('works cited in data files', () => {
  const layout = { source: { work: 'kircher-oedipus' }, attributions_source: { work: 'crowley-777' } };
  const body = { adam_kadmon: { source: { work: 'tikkunei-zohar' } }, steiner: { source: { work: 'steiner-ga-353' } } };
  const section = (lang: 'es' | 'en', scene: string) => ({ lang, kind: 'section', visual: { kind: 'scene', scene } });
  test('layouts are listed; a missing layout is skipped', () =>
    expect(dataWorks([layout, null, { source: { work: ' ' } }], body, [], 'en')).toEqual(['kircher-oedipus', 'crowley-777']));
  test('body.json is listed only when a published section of that language uses the body scene', () => {
    expect(dataWorks([], body, [section('en', 'map')], 'en')).toEqual([]);
    expect(dataWorks([], body, [section('es', 'body')], 'en')).toEqual([]);
    expect(dataWorks([], body, [section('en', 'body')], 'en')).toEqual(['tikkunei-zohar', 'steiner-ga-353']);
  });
  test('a layout’s supporting passages are listed too', () =>
    expect(dataWorks([{ source: { work: 'w-src' }, attributions_source: { work: 'w-attr' }, supports: [{ work: 'w-attr' }, { work: 'w-sup' }] }], null, [], 'en'))
      .toEqual(['w-src', 'w-attr', 'w-attr', 'w-sup']));
  test('collectWorks merges them with the front matter’s, once each', () =>
    expect(collectWorks([e('en', 'zohar', 'kircher-oedipus')], 'en', ['kircher-oedipus', 'steiner-ga-353'])).toEqual(['kircher-oedipus', 'steiner-ga-353', 'zohar']));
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
