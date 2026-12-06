// Rules the real content (src/content/pages) keeps, read from its files; no build needed.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { versesDiffer } from '../scripts/excerpt-lib.mjs';
import { contentFiles, entries, frontOf } from './helpers/content';

const probe = mkdtempSync(join(tmpdir(), 'tol-rules-'));
afterAll(() => rmSync(probe, { recursive: true, force: true }));

describe('the real content', () => {
  // A `<!-- CONFLICT: … -->` comment marks a draft whose retrieved text contradicts the spec (Plan 2a, «Contradictions»).
  // It never ships: a page whose status is not draft carries none. The check is run on a page made to fail, then on the content.
  test('a page whose status is not draft carries no CONFLICT comment', () => {
    const conflictsOutsideDrafts = (dir: string) => contentFiles(dir).filter((f) => {
      const text = readFileSync(f, 'utf8');
      const front = frontOf(text);
      return front?.status !== 'draft' && text.includes('<!-- CONFLICT');
    });
    const page = (status: string) => `---\nstatus: ${status}\n---\n<!-- CONFLICT: the spec says one thing, the source another. -->\n\nText.\n`;
    writeFileSync(join(probe, 'draft.md'), page('draft'));
    writeFileSync(join(probe, 'approved.md'), page('approved'));
    expect(conflictsOutsideDrafts(probe)).toEqual([join(probe, 'approved.md')]);
    expect(conflictsOutsideDrafts('src/content/pages')).toEqual([]);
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
