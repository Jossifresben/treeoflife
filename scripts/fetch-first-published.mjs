// When a work first appeared, from Wikidata (spec §4: a date the site shows comes from a retrieved text or from Wikidata
// through a script; ruling R34: never typed from memory). Pure firstPublishedFrom() + a CLI:
//   npm run fetch:first-published -- <work-id> <qid>
// asks Wikidata for the item (wbgetentities), reads the year of its publication date (P577), else of its inception
// (P571), and writes
//   tests/fixtures/wikidata/<work-id>.json  the response, trimmed to what firstPublishedFrom reads: per entity id,
//                                           labels and claims P577 and P571, each claim whole (id, rank, references)
//   src/data/works.json                     the work's "first_published": { "qid", "property", "year" }, in place
// It prints the item's labels and its authors (P50) by label, to check that the item is the book meant.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://www.wikidata.org/w/api.php';
const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-first-published.mjs)';
const PROPERTIES = ['P577', 'P571']; // publication date, then inception
const YEAR_PRECISION = 9; // Wikidata's precision code for a year; 10 is a month, 11 a day

/** The claim to trust: the preferred one, else the first normal one; never a deprecated one or a no-value. */
function bestClaim(claims = []) {
  const usable = claims.filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
  return usable.find((c) => c.rank === 'preferred') ?? usable[0];
}

/** { qid, property, year } from the wbgetentities `response`: the year of P577, else of P571. Throws rather than guess. */
export function firstPublishedFrom(response, qid) {
  const entity = response.entities?.[qid];
  if (!entity || 'missing' in entity) throw new Error(`${qid}: not in the Wikidata response`);
  for (const property of PROPERTIES) {
    const claim = bestClaim(entity.claims?.[property]);
    if (!claim) continue;
    const { time, precision } = claim.mainsnak.datavalue.value;
    const m = /^\+(\d{1,4})-/.exec(time);
    if (!m || precision < YEAR_PRECISION) throw new Error(`${qid}: ${property} is "${time}" at precision ${precision}, not a year`);
    return { qid, property, year: Number(m[1]) };
  }
  throw new Error(`${qid}: no publication date (P577) or inception (P571) in the Wikidata response`);
}

/** The wbgetentities `response` cut to what firstPublishedFrom reads. */
export function trimResponse(response) {
  const keep = (e) => ('missing' in e ? e : { id: e.id, labels: e.labels, claims: Object.fromEntries(PROPERTIES.filter((p) => e.claims?.[p]).map((p) => [p, e.claims[p]])) });
  return { ...response, entities: Object.fromEntries(Object.entries(response.entities ?? {}).map(([q, e]) => [q, keep(e)])) };
}

/**
 * works.json's text with `value` as the work's "first_published", set in place so the rest of the file keeps its layout:
 * an existing line is replaced, else the line goes before the work's "licence". Checked by parsing the result.
 */
export function setFirstPublished(text, workId, value) {
  const start = text.indexOf(`"id": "${workId}"`);
  if (start < 0) throw new Error(`Unknown work "${workId}" (see src/data/works.json)`);
  const end = text.indexOf('\n  }', start);
  const line = `"first_published": { "qid": ${JSON.stringify(value.qid)}, "property": ${JSON.stringify(value.property)}, "year": ${value.year} },`;
  let obj = text.slice(start, end);
  obj = /"first_published": .*,\n/.test(obj) ? obj.replace(/"first_published": .*,\n/, `${line}\n`) : obj.replace(/\n(\s*)"licence":/, `\n$1${line}\n$1"licence":`);
  const out = text.slice(0, start) + obj + text.slice(end);
  const set = JSON.parse(out).find((w) => w.id === workId)?.first_published;
  if (JSON.stringify(set) !== JSON.stringify(value)) throw new Error(`${workId}: could not set first_published in works.json`);
  return out;
}

async function get(params) {
  const res = await fetch(`${API}?${new URLSearchParams({ ...params, format: 'json' })}`, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status} ${res.statusText}`);
  return res.json();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === '--search') {
  // npm run fetch:first-published -- --search "<title>": lists the items Wikidata finds for a title (wbsearchentities),
  // with their descriptions, so the item to date can be picked by its label. Writes nothing.
  const found = await get({ action: 'wbsearchentities', search: process.argv[3] ?? '', language: 'en', type: 'item', limit: '10' });
  for (const s of found.search ?? []) console.log(s.id, '|', s.label ?? '', '|', s.description ?? '');
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [workId, qid] = process.argv.slice(2);
  if (!workId || !/^Q\d+$/.test(qid ?? '')) throw new Error('Usage: npm run fetch:first-published -- <work-id> <qid> | --search "<title>"');
  const response = await get({ action: 'wbgetentities', ids: qid, props: 'claims|labels', languages: 'fr|es|en' });
  const value = firstPublishedFrom(response, qid);
  const worksPath = join(root, 'src/data/works.json');
  writeFileSync(worksPath, setFirstPublished(readFileSync(worksPath, 'utf8'), workId, value));
  writeFileSync(join(root, `tests/fixtures/wikidata/${workId}.json`), JSON.stringify(trimResponse(response), null, 2) + '\n');
  const entity = response.entities[qid];
  const authors = (entity.claims?.P50 ?? []).map((c) => c.mainsnak.datavalue?.value.id).filter(Boolean);
  const named = authors.length ? await get({ action: 'wbgetentities', ids: authors.join('|'), props: 'labels', languages: 'fr|en' }) : { entities: {} };
  console.log(qid, Object.values(entity.labels ?? {}).map((l) => l.value).join(' | '));
  console.log('P50', authors.map((a) => `${a} ${Object.values(named.entities[a]?.labels ?? {}).map((l) => l.value).join(' | ')}`).join('; ') || '(none)');
  console.log(workId, JSON.stringify(value));
}
