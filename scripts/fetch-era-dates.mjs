// The dates of chapter 5's eras, from Wikidata (ruling R45: a date the site shows rests on a retrieved record, never on
// a number the model typed). Each dated era in src/data/eras.json names one or two items, each with a date property
// (two when the era spans centuries); this script asks Wikidata for those items (one wbgetentities request) and writes,
// per era,
//   src/data/records/eras/<era>.json         { kind, era, url, retrieved, dates: [{ qid, property, labels, time, precision }] }
//   tests/fixtures/wikidata/eras/<era>.json  the response, trimmed to those items' labels and those properties' claims
// and prints era, item, Wikidata's English label and the date, to check that each item is the thing meant.
// Usage: npm run fetch:era-dates. Sends the generic User-Agent and nothing else. Writes nothing if any era fails.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://www.wikidata.org/w/api.php';
const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-era-dates.mjs)';

/** The date properties an era may take: publication date, inception, point in time, date of birth, date of death. */
export const ERA_PROPERTIES = ['P577', 'P571', 'P585', 'P569', 'P570'];

export const eraRecordPath = (eraId) => `src/data/records/eras/${eraId}.json`;
export const eraFixturePath = (eraId) => `tests/fixtures/wikidata/eras/${eraId}.json`;

/** The claim to trust: the preferred one, else the first normal one; never a deprecated one or a no-value. */
function bestClaim(claims = []) {
  const usable = claims.filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
  return usable.find((c) => c.rank === 'preferred') ?? usable[0];
}

/** { time, precision } of `property` on `qid` in the wbgetentities `response`, as Wikidata gives it. Throws rather than guess. */
export function eraDateFrom(response, qid, property) {
  if (!ERA_PROPERTIES.includes(property)) throw new Error(`${qid}: ${property} is not a date property an era takes (${ERA_PROPERTIES.join(', ')})`);
  const entity = response.entities?.[qid];
  if (!entity || 'missing' in entity) throw new Error(`${qid}: not in the Wikidata response`);
  const claim = bestClaim(entity.claims?.[property]);
  if (!claim) throw new Error(`${qid}: no usable ${property} claim in the Wikidata response`);
  const v = claim.mainsnak.datavalue?.value;
  if (typeof v?.time !== 'string' || !Number.isInteger(v.precision)) throw new Error(`${qid}: ${property} is not a time value`);
  return { time: v.time, precision: v.precision };
}

/** The wbgetentities `response` cut to the named items' labels and the named properties' claims, as they came. */
export function trimFor(response, dates) {
  const entities = {};
  for (const { qid, property } of dates) {
    const e = response.entities?.[qid];
    entities[qid] ??= { id: e.id, labels: e.labels, claims: {} };
    entities[qid].claims[property] = e.claims?.[property];
  }
  return { entities };
}

function requestUrl(qids) {
  const q = new URLSearchParams({ action: 'wbgetentities', ids: qids.join('|'), props: 'claims|labels', languages: 'es|en', format: 'json' });
  return `${API}?${q}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const eras = JSON.parse(readFileSync(join(root, 'src/data/eras.json'), 'utf8')).filter((e) => e.dates.length);
  const qids = [...new Set(eras.flatMap((e) => e.dates.map((d) => d.qid)))];
  const url = requestUrl(qids);
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status} ${res.statusText}`);
  const response = await res.json();
  const retrieved = new Date().toISOString().slice(0, 10);
  // Every era is read before anything is written, so one bad id leaves the files as they were.
  const out = eras.map((e) => {
    const dates = e.dates.map(({ qid, property }) => {
      const labels = Object.fromEntries(Object.entries(response.entities[qid]?.labels ?? {}).map(([k, v]) => [k, v.value]));
      return { qid, property, labels, ...eraDateFrom(response, qid, property) };
    });
    return { e, record: { kind: 'wikidata', era: e.id, url, retrieved, dates }, fixture: trimFor(response, e.dates) };
  });
  mkdirSync(join(root, 'src/data/records/eras'), { recursive: true });
  mkdirSync(join(root, 'tests/fixtures/wikidata/eras'), { recursive: true });
  for (const { e, record, fixture } of out) {
    writeFileSync(join(root, eraRecordPath(e.id)), JSON.stringify(record, null, 2) + '\n');
    writeFileSync(join(root, eraFixturePath(e.id)), JSON.stringify(fixture, null, 2) + '\n');
    for (const d of record.dates)
      console.log(e.id.padEnd(18), d.qid.padEnd(11), String(d.labels.en ?? d.labels.es).padEnd(40), d.property, d.time, `precision ${d.precision}`);
  }
}
