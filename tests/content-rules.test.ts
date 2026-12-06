// Rules the real content (src/content/pages) keeps, read from its files; no build needed.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { versesDiffer } from '../scripts/excerpt-lib.mjs';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { published } from '../src/lib/publish';
import type { PageData } from '../src/lib/schema';
import { contentFiles, entries, frontOf } from './helpers/content';

const probe = mkdtempSync(join(tmpdir(), 'tol-rules-'));
afterAll(() => rmSync(probe, { recursive: true, force: true }));

describe('the real content', () => {
  // Final review I-3: the publishing gate over the real content. A page publishes only when its pair is approved in both
  // languages; today every page is a Spanish draft and there is no English file, so production publishes none of them.
  // The `approve:` commit that approves a pair updates the second expectation.
  test('production publishes only pairs approved in both languages: today, none of the real pages', () => {
    const all = entries() as unknown as PageData[];
    expect(all.length).toBeGreaterThan(0);
    const live = published(all, 'production');
    const key = (e: PageData) => `${e.kind}|${e.id}|${'lens' in e ? e.lens : ''}|${e.kind === 'section' ? e.chapter : ''}`;
    for (const e of live) {
      expect(e.status, `${e.lang} ${key(e)}`).toBe('approved');
      expect(all.some((x) => x.lang !== e.lang && key(x) === key(e) && x.status === 'approved'), `${e.lang} ${key(e)} has no approved pair`).toBe(true);
    }
    expect(live).toEqual([]);
  });

  // Ruling R47 (final review I-4): the Sources page says the editor checks each model translation before a page is
  // published, so a page publishes only once every model translation in the excerpts it cites carries `checked_by`. The
  // check runs on a pair made to fail, then on what production would publish from the real content (today, nothing).
  test('every excerpt a published page cites has its model translation checked', () => {
    const unchecked = (pages: PageData[]) => pages.flatMap((e) => e.sources.filter((s) => s.locus && existsSync(excerptPath(s.work, s.locus)))
      .filter((s) => {
        const t = (JSON.parse(readFileSync(excerptPath(s.work, s.locus!), 'utf8')) as Excerpt).translation;
        return t && !(typeof t.checked_by === 'string' && t.checked_by.trim());
      })
      .map((s) => `${e.lang}/${e.id}: ${s.work} ${s.locus}`));
    const page = (lang: 'es' | 'en') => ({
      kind: 'sefirah', id: 'keter', lens: 'jewish', lang, title: 'Keter', status: 'approved', label: 'tradition', period: 'p',
      sources: [{ work: 'etz-chaim', locus: '1:2:1' }], drafted_by: 'claude', drafted_on: '2026-12-06',
    }) as PageData;
    const probe = published([page('es'), page('en')], 'production');
    expect(probe).toHaveLength(2);
    expect(unchecked(probe)).toEqual(['es/keter: etz-chaim 1:2:1', 'en/keter: etz-chaim 1:2:1']);
    expect(unchecked(published(entries() as unknown as PageData[], 'production'))).toEqual([]);
  });

  // A `<!-- CONFLICT: … -->` comment marks a draft whose retrieved text contradicts the spec (Plan 2a, «Contradictions»);
  // a `<!-- PENDING … -->` comment marks a draft that rests on a reading awaiting Jossi's confirmation (R29; ruling R44).
  // Neither ships: a page whose status is not draft carries none. The check is run on a page made to fail, then on the content.
  test.each(['CONFLICT', 'PENDING'])('a page whose status is not draft carries no %s comment', (marker) => {
    const markedOutsideDrafts = (dir: string) => contentFiles(dir).filter((f) => {
      const text = readFileSync(f, 'utf8');
      const front = frontOf(text);
      return front?.status !== 'draft' && text.includes(`<!-- ${marker}`);
    });
    const dir = join(probe, marker);
    mkdirSync(dir);
    const page = (status: string) => `---\nstatus: ${status}\n---\n<!-- ${marker}: the page rests on something not yet settled. -->\n\nText.\n`;
    writeFileSync(join(dir, 'draft.md'), page('draft'));
    writeFileSync(join(dir, 'approved.md'), page('approved'));
    expect(markedOutsideDrafts(dir)).toEqual([join(dir, 'approved.md')]);
    expect(markedOutsideDrafts('src/content/pages')).toEqual([]);
  });

  // Each Bible work is cited under its own locus. Where the Hebrew and the Reina-Valera number a chapter differently,
  // a page that cites both under one locus quotes two different verses: refuse it.
  test('no page cites the Hebrew and the Reina-Valera under one locus where their numbering differs', () => {
    const shared = entries().flatMap((e) => {
      const he = new Set((e?.sources ?? []).filter((s) => s.work === 'tanakh-he').map((s) => String(s.locus)));
      return (e?.sources ?? []).filter((s) => s.work === 'rv1909' && he.has(String(s.locus)) && versesDiffer(String(s.locus)))
        .map((s) => `${e.id} (${e.lang}): ${s.locus}`);
    });
    expect(shared).toEqual([]);
  });
});
