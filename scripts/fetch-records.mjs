// The Sefaria index record of each Sefaria work the site cites, stored so that a date a page shows rests on a retrieved
// record, never on a number the model typed (ruling R45). Pure helpers + a CLI:
//   npm run fetch:records [-- <work-id> …]
// For each work (by default, every registry work with a Sefaria route that a page, a layout or body.json cites) it asks
// Sefaria's index API (api/v2/raw/index/<index>) and writes
//   src/data/records/sefaria/<work-id>.json   { work, url, retrieved, record }: the record trimmed to its dates, places,
//                                             authors and description (FIELDS)
// Sends the generic User-Agent and nothing else. Exits 1, writing nothing for that work, when Sefaria has no such index.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-records.mjs)';
/** What a record keeps of the index: what dates a work and says who wrote it. */
export const FIELDS = ['title', 'authors', 'enDesc', 'compDate', 'compPlace', 'pubDate', 'pubPlace', 'hasErrorMargin', 'era'];

/** The index API's URL for a Sefaria index title ("Sha'arei Orah" -> …/api/v2/raw/index/Sha'arei_Orah). */
export const recordUrl = (index) => `https://www.sefaria.org/api/v2/raw/index/${encodeURIComponent(index.replace(/ /g, '_'))}`;

/** Where a work's record is stored, from the repository root. */
export const recordPath = (workId) => `src/data/records/sefaria/${workId}.json`;

/** The stored record: the work, where and when it was retrieved, and the index trimmed to FIELDS. Throws on a non-record. */
export function recordFrom(workId, url, index, retrieved) {
  if (!index || typeof index !== 'object' || typeof index.title !== 'string' || index.error)
    throw new Error(`${url}: not an index record${index?.error ? ` (${index.error})` : ''}`);
  return { work: workId, url, retrieved, record: Object.fromEntries(FIELDS.filter((k) => index[k] !== undefined).map((k) => [k, index[k]])) };
}

/**
 * Whether a work has a Sefaria index record of its own: a Sefaria route that is not a Bible version. A Bible version
 * (jps1917) is indexed book by book, so it has none: api/v2/raw/index/Bible answers «No book named 'Bible'».
 */
export const hasIndexRecord = (work) => work?.retrieve?.route === 'sefaria' && !('verses' in work.retrieve);

/** The ids of the works that the pages (front matter), the layouts and body.json cite. */
export function citedWorkIds(root) {
  const md = (d) => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => join(e.parentPath, e.name));
  const front = (f) => parseYaml(/^---\n([\s\S]*?)\n---/.exec(readFileSync(f, 'utf8'))?.[1] ?? '') ?? {};
  const pages = md(join(root, 'src/content/pages')).flatMap((f) => (front(f).sources ?? []).map((s) => s.work));
  const layoutsDir = join(root, 'src/data/layouts');
  const layouts = readdirSync(layoutsDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(layoutsDir, f), 'utf8')))
    .flatMap((l) => [l.source?.work, l.attributions_source?.work, ...(l.supports ?? []).map((s) => s.work)]);
  const body = Object.values(JSON.parse(readFileSync(join(root, 'src/data/body.json'), 'utf8'))).map((b) => b.source?.work);
  return [...new Set([...pages, ...layouts, ...body].filter(Boolean))].sort();
}

/** The works `npm run fetch:records` fetches when given none: every cited work that has an index record. */
export const defaultRecordIds = (root, works) => citedWorkIds(root).filter((id) => hasIndexRecord(works.find((w) => w.id === id)));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const works = JSON.parse(readFileSync(join(root, 'src/data/works.json'), 'utf8'));
  const asked = process.argv.slice(2);
  const ids = asked.length ? asked : defaultRecordIds(root, works);
  const now = new Date().toISOString().slice(0, 10);
  let failed = false;
  for (const id of ids) {
    const work = works.find((w) => w.id === id);
    try {
      if (work?.retrieve?.route !== 'sefaria') throw new Error(`${id}: not a Sefaria work in src/data/works.json`);
      if (!hasIndexRecord(work)) throw new Error(`${id}: a Bible version, which Sefaria indexes book by book; it has no index record`);
      const url = recordUrl(work.retrieve.index);
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
      const rec = recordFrom(id, url, await res.json(), now);
      const out = join(root, recordPath(id));
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, JSON.stringify(rec, null, 2) + '\n');
      console.log(recordPath(id), JSON.stringify({ compDate: rec.record.compDate, pubDate: rec.record.pubDate, compPlace: rec.record.compPlace }));
    } catch (e) {
      console.error(e.message);
      failed = true;
    }
  }
  if (failed) process.exit(1);
}
