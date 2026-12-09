// The excerpt store (src/data/excerpts/), read as a corpus (final review I-2). An excerpt is the text a page quotes or
// rests on, fetched once by `npm run fetch:excerpt` and never edited by hand: so each file's text still has the sha256
// it was stored with, sits at the path its work and locus give, and belongs to a registry work by the route that work
// has. Every file is cited, and every citation that needs a file has one.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import body from '../src/data/body.json';
import { excerptPath, missingExcerpts, type Excerpt } from '../src/lib/excerpts';
import type { Layout } from '../src/lib/layouts';
import { hasWork, loadWorks, workById } from '../src/lib/works';
import { entries } from './helpers/content';

const ROOT = 'src/data/excerpts';
const files = readdirSync(ROOT, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.json'))
  .map((e) => relative('.', join(e.parentPath, e.name)).split('\\').join('/'))
  .sort();
const read = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Excerpt;
const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Cite = { work: string; locus?: string; by: string };
const layouts = readdirSync('src/data/layouts').filter((f) => f.endsWith('.json'))
  .map((f) => ({ file: `src/data/layouts/${f}`, l: JSON.parse(readFileSync(`src/data/layouts/${f}`, 'utf8')) as Layout }));
// Who cites what: the pages' front matter, each layout's source, attributions source and supporting passages, and the
// body maps' sources (body.json).
const pageCites: Cite[] = entries().flatMap((e) => (e?.sources ?? []).map((s) => ({ ...s, locus: s.locus === undefined ? undefined : String(s.locus), by: `${e.lang}/${e.id}` })));
const supportCites: Cite[] = layouts.flatMap(({ file, l }) => (l.supports ?? []).map((s) => ({ ...s, by: `${file} supports` })));
const layoutCites: Cite[] = layouts.flatMap(({ file, l }) => [l.source, l.attributions_source].flatMap((s) => (s ? [{ ...s, by: file }] : [])));
const bodyCites: Cite[] = Object.entries(body).map(([name, { source }]) => ({ ...source, by: `src/data/body.json ${name}` }));
// Every English page cites its JPS 1917 verses itself (Plan 2b), so a jps1917 excerpt counts as cited only when a page
// cites it: the allowance that let a Hebrew verse stand in for its JPS twin is gone (ruling B5, Task 7).
// An image whose caption quotes a verse names the verse's excerpt among its records (the Ricius title page, Psalm 118:20).
const imageCites: Cite[] = readdirSync('src/data/images').filter((f) => f.endsWith('.json')).flatMap((f) => {
  const img = JSON.parse(readFileSync(`src/data/images/${f}`, 'utf8')) as { records?: string[] };
  return (img.records ?? []).filter((p) => p.startsWith(`${ROOT}/`)).map((p) => {
    const e = read(p);
    return { work: e.work, locus: e.locus, by: `src/data/images/${f}` };
  });
});
const allCites = [...pageCites, ...supportCites, ...layoutCites, ...bodyCites, ...imageCites];

describe('the excerpt store', () => {
  test('holds the excerpts', () => expect(files.length).toBeGreaterThanOrEqual(227));

  test.each(files)('%s', (f) => {
    const e = read(f);
    expect(hasWork(e.work), `${e.work} is not a registry id`).toBe(true);
    expect(f.split('/')[3], 'the directory is not the work').toBe(e.work);
    expect(f, 'the path is not excerptPath(work, locus)').toBe(excerptPath(e.work, e.locus));
    expect(e.sha256, 'the text is not the text that was stored').toBe(sha256(e.text));
    expect(e.text.trim(), 'no text').not.toBe('');
    expect(e.retrieved, 'retrieved is not a date').toMatch(DATE);
    expect(e.url, 'no url').toMatch(/^https:\/\//);
    expect(e.licence?.trim(), 'no licence').toBeTruthy();
    if (e.translation) {
      expect(e.translation.by).toBe('model');
      expect(e.translation.checked_by === null || (typeof e.translation.checked_by === 'string' && !!e.translation.checked_by.trim()),
        `checked_by is ${JSON.stringify(e.translation.checked_by)}`).toBe(true);
      expect(e.translation.es ?? e.translation.en, 'a translation with no text').toBeTruthy();
    }
    const r = workById(e.work).retrieve;
    expect(r, `${e.work} has no retrieve route, so nothing fetched it`).toBeDefined();
    if (r?.route === 'scan') {
      // A scanned page (R26, R30, R31): the model's transcription of a page of the PDF whose sha256 the registry gives.
      expect(e.transcription?.by).toBe('model');
      expect(e.pdf_sha256).toBe(r.pdf_sha256);
      expect(Number.isInteger(e.page) && e.page! > 0, 'no PDF page').toBe(true);
      expect(e.pdf_url).toBe(r.pdf_url);
      expect(e.url).toBe(r.url);
    } else {
      expect(e.transcription, 'a transcription on a route that fetches text').toBeUndefined();
      expect(e.pdf_sha256).toBeUndefined();
    }
    if (r?.route === 'url') {
      expect(e.url).toBe(r.url);
      expect(e.text_url).toBe(r.text_url);
      // An OCR text layer read against its scan (alchemy spec §6): the registry gives the scan PDF's sha256, and each
      // excerpt the PDF page it was checked against and what the text layer gets wrong there.
      if (r.pdf_sha256) {
        expect(Number.isInteger(e.ocr_check?.page) && e.ocr_check!.page > 0, 'no PDF page the OCR was checked against').toBe(true);
        expect(e.ocr_check?.note?.trim(), 'no note of the OCR check').toBeTruthy();
      } else expect(e.ocr_check, 'an OCR check with no scan in the registry').toBeUndefined();
    } else expect(e.ocr_check, 'an OCR check on a route with no OCR').toBeUndefined();
  });

  // No orphans: each file is cited, by a page or a data file, under the locus it was stored with (so no two spellings of
  // a locus that normalise to one path, such as "8:1-2" and "8:1:2", reach it).
  test('every excerpt is cited, under the locus it was stored with', () => {
    const uncited = files.map(read).filter((e) => !allCites.some((c) => c.work === e.work && c.locus === e.locus)).map((e) => `${e.work} ${e.locus}`);
    expect(uncited).toEqual([]);
    const respelled = allCites.filter((c) => c.locus !== undefined && existsSync(excerptPath(c.work, c.locus)) && read(excerptPath(c.work, c.locus)).locus !== c.locus)
      .map((c) => `${c.by}: ${c.work} "${c.locus}"`);
    expect(respelled).toEqual([]);
  });

  // And the other way: every primary citation on a page, every passage a layout rests on, and the body maps' sources
  // where the work can be fetched, have their file. (A layout's own source and attributions source name the plate and the
  // table as a whole; the passages under `supports` carry their excerpts.)
  test('every citation that needs an excerpt has one', () => {
    const needed = [...pageCites, ...supportCites, ...bodyCites.filter((c) => workById(c.work).retrieve)];
    expect(missingExcerpts([{ sources: needed }], (p) => existsSync(p))).toEqual([]);
  });

  // The registry side of the routes (Task 1 minor, ledger L38): a Sefaria route names its index.
  test('every Sefaria route in the registry names its index', () => {
    for (const w of loadWorks()) if (w.retrieve?.route === 'sefaria') expect(w.retrieve.index?.trim(), w.id).toBeTruthy();
  });
});
