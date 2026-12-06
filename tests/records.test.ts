// The stored Sefaria index records (src/data/records/sefaria/, written by scripts/fetch-records.mjs; ruling R45): each is
// the record of a registry work's own Sefaria index, fetched from that index's URL, and every cited Sefaria work has one.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { citedWorkIds, defaultRecordIds, FIELDS, hasIndexRecord, recordFrom, recordPath, recordUrl } from '../scripts/fetch-records.mjs';
import { workById } from '../src/lib/works';

const DIR = 'src/data/records/sefaria';
const stored = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => ({ f, r: JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) }));

describe('the Sefaria index records', () => {
  test('each is its work’s own index record, from the index’s URL, with the date it was retrieved', () => {
    expect(stored.length).toBeGreaterThan(0);
    for (const { f, r } of stored) {
      const w = workById(r.work);
      expect(f, f).toBe(`${r.work}.json`);
      expect(w.retrieve?.route, f).toBe('sefaria');
      const index = (w.retrieve as { index: string }).index;
      expect(r.url, f).toBe(recordUrl(index));
      expect(r.retrieved, f).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.record.title, f).toBe(index);
      expect(Object.keys(r.record).every((k) => FIELDS.includes(k)), f).toBe(true);
    }
  });
  test('every Sefaria work a page or a data file cites has its record', () => {
    // A Bible version on Sefaria (jps1917) has no index record of its own (hasIndexRecord); no period line takes a year from it.
    const sefaria = citedWorkIds('.').filter((id) => hasIndexRecord(workById(id)));
    expect(sefaria.length).toBeGreaterThan(0);
    for (const id of sefaria) expect(existsSync(recordPath(id)), id).toBe(true);
  });
  test('fetch:records skips Bible versions: jps1917 is cited, has no index record, and is not in the default list', () => {
    const works = JSON.parse(readFileSync('src/data/works.json', 'utf8')) as Array<{ id: string }>;
    expect(citedWorkIds('.')).toContain('jps1917');
    expect(hasIndexRecord(workById('jps1917'))).toBe(false);
    expect(hasIndexRecord(workById('shaarei-orah'))).toBe(true);
    expect(hasIndexRecord(workById('tanakh-he'))).toBe(false);
    const ids = defaultRecordIds('.', works);
    expect(ids).not.toContain('jps1917');
    expect(ids).toEqual(citedWorkIds('.').filter((id) => hasIndexRecord(workById(id))));
    expect(ids).toContain('shaarei-orah');
  });
  test('recordFrom keeps the dating fields and refuses what is not a record', () => {
    const url = recordUrl("Sha'arei Orah");
    expect(url).toBe("https://www.sefaria.org/api/v2/raw/index/Sha'arei_Orah");
    expect(recordFrom('x', url, { title: 'X', compDate: [1260, 1300], schema: { nodes: [] }, categories: ['Kabbalah'] }, '2026-12-06'))
      .toEqual({ work: 'x', url, retrieved: '2026-12-06', record: { title: 'X', compDate: [1260, 1300] } });
    expect(() => recordFrom('x', url, { error: 'Index "X" not found' }, '2026-12-06')).toThrow(/not an index record/);
    expect(() => recordFrom('x', url, null, '2026-12-06')).toThrow(/not an index record/);
  });
});
