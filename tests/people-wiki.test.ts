// Who's who (spec 2026-12-06 whos-who §5, §6): the entries' sentences are drafted from each person's Wikipedia articles,
// cited by revision. scripts/fetch-people-wiki.mjs stores the intro of each article Wikidata links (a record's `wiki`
// titles) as src/data/records/people-wiki/<id>.<lang>.json, pinned to the revision it read.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { snapshotFrom, wikiSnapshotPath } from '../scripts/fetch-people-wiki.mjs';
import { peopleRecordPath } from '../scripts/fetch-people.mjs';
import people from '../src/data/people.json';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const response = (pages: unknown[], extra: Record<string, unknown> = {}) => ({ query: { pages, ...extra } });
const page = { pageid: 1, title: 'Hayyim ben Joseph Vital', extract: 'Hayyim Vital was a rabbi in Safed.', revisions: [{ revid: 123456, timestamp: '2026-11-30T08:00:00Z' }] };

describe('snapshotFrom', () => {
  test('the intro, the revision it was read at, and a link to that revision', () => {
    expect(snapshotFrom(response([page]), 'en', 'Hayyim ben Joseph Vital', '2026-12-06')).toEqual({
      lang: 'en', title: 'Hayyim ben Joseph Vital', oldid: 123456, revised: '2026-11-30', retrieved: '2026-12-06',
      url: 'https://en.wikipedia.org/w/index.php?title=Hayyim_ben_Joseph_Vital&oldid=123456',
      extract: 'Hayyim Vital was a rabbi in Safed.',
    });
  });
  test('follows the title through normalization and a redirect', () => {
    const r = response([page], { normalized: [{ from: 'hayyim Vital', to: 'Hayyim Vital' }], redirects: [{ from: 'Hayyim Vital', to: 'Hayyim ben Joseph Vital' }] });
    expect(snapshotFrom(r, 'en', 'hayyim Vital', '2026-12-06').title).toBe('Hayyim ben Joseph Vital');
  });
  test('throws on a missing page, an empty intro, or no revision', () => {
    expect(() => snapshotFrom(response([{ title: 'Nobody', missing: true }]), 'es', 'Nobody', '2026-12-06')).toThrow(/Nobody/);
    expect(() => snapshotFrom(response([{ ...page, extract: '  ' }]), 'en', page.title, '2026-12-06')).toThrow(/intro/);
    expect(() => snapshotFrom(response([{ ...page, revisions: [] }]), 'en', page.title, '2026-12-06')).toThrow(/revision/);
  });
});

describe('the snapshots on file', () => {
  test.each(people.map((p) => [p.id]))('%s: one per article Wikidata links, none where there is none', (id) => {
    const record = readJson(peopleRecordPath(id));
    for (const lang of ['es', 'en'] as const) {
      const path = wikiSnapshotPath(id, lang);
      if (record.wiki[lang] === null) { expect(existsSync(path), `${path} should not exist`).toBe(false); continue; }
      expect(existsSync(path), `${path}: run npm run fetch:people-wiki`).toBe(true);
      const s = readJson(path);
      expect(s.lang).toBe(lang);
      expect(s.url).toMatch(new RegExp(`^https://${lang}\\.wikipedia\\.org/w/index\\.php\\?title=.+&oldid=${s.oldid}$`));
      expect(s.extract.trim().length).toBeGreaterThan(0);
    }
  });
  // Ezra of Girona has no article in either language (Wikidata Q95124523, 2026-12-07): his entry rests on a work.
  test('Ricius, Idel and Chajes have no Spanish article; Ezra of Girona has none at all; everyone else has an English one', () => {
    const noEs = people.filter((p) => readJson(peopleRecordPath(p.id)).wiki.es === null).map((p) => p.id);
    expect(noEs).toEqual(['ezra-of-girona', 'ricius', 'idel', 'chajes']);
    expect(people.filter((p) => readJson(peopleRecordPath(p.id)).wiki.en === null).map((p) => p.id)).toEqual(['ezra-of-girona']);
  });
});
