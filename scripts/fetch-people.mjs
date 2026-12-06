// Who's who (spec 2026-12-06 whos-who §6): each person's dates and places, from Wikidata (ruling R45: a date or place
// the site shows rests on a retrieved record, never on one the model typed). src/data/people.json names each person's
// item; this script asks Wikidata for those items (one wbgetentities request), then for the labels of their birth and
// death places, and writes, per person,
//   src/data/records/people/<id>.json         { kind, person, qid, url, retrieved, labels, born, died, birthplace,
//                                               deathplace, wiki }
//   tests/fixtures/wikidata/people/<id>.json  { person, places }: the two responses, trimmed to what the record reads
// and prints id, Wikidata's English label, the dates and the places, to check that each item is the person meant.
// Usage: npm run fetch:people. Sends the generic User-Agent and nothing else. Writes nothing if any person fails.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bestClaim, contestedClaims, getJson, wbgetentitiesUrl } from './wikidata-lib.mjs';

const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-people.mjs)';
const CIRCA = 'Q5727902'; // P1480 sourcing circumstances: circa
const CLAIMS = ['P569', 'P570', 'P19', 'P20']; // date of birth, date of death, place of birth, place of death

export const peopleRecordPath = (id) => `src/data/records/people/${id}.json`;
export const peopleFixturePath = (id) => `tests/fixtures/wikidata/people/${id}.json`;

const label = (labels, lang) => labels?.[lang]?.value;

function timeOf(claim) {
  if (!claim) return null;
  const v = claim.mainsnak.datavalue?.value;
  if (typeof v?.time !== 'string' || !Number.isInteger(v.precision)) throw new Error(`${claim.mainsnak.property ?? 'a date'} is not a time value`);
  const circa = (claim.qualifiers?.P1480 ?? []).some((q) => q.datavalue?.value?.id === CIRCA);
  return { time: v.time, precision: v.precision, circa };
}

function placeOf(claim, places) {
  if (!claim) return null;
  const qid = claim.mainsnak.datavalue?.value?.id;
  const e = places.entities?.[qid];
  if (!e || 'missing' in e) throw new Error(`${qid}: the place is not in the places response`);
  // A missing label falls back as Wikidata's own do: the multilingual label, else the other language (ruling, whos-who T1).
  const labels = {};
  const from = {};
  for (const [lang, other] of [['es', 'en'], ['en', 'es']]) {
    const got = [[lang, label(e.labels, lang)], ['mul', label(e.labels, 'mul')], [other, label(e.labels, other)]].find(([, v]) => v);
    if (!got) throw new Error(`${qid}: the place has no es, en or mul label on Wikidata`);
    labels[lang] = got[1];
    if (got[0] !== lang) from[lang] = got[0];
  }
  return Object.keys(from).length ? { qid, labels, from } : { qid, labels };
}

const placeId = (claim) => claim?.mainsnak.datavalue?.value?.id;
const timeKey = (claim) => JSON.stringify(timeOf(claim));
const FACTS = [['born', 'P569', timeKey], ['died', 'P570', timeKey], ['birthplace', 'P19', placeId], ['deathplace', 'P20', placeId]];

/** The ids of the places the person's best birth and death claims name, and of every place a contested claim names. */
export function placeIdsOf(response, qid) {
  const c = response.entities?.[qid]?.claims ?? {};
  const ids = ['P19', 'P20'].flatMap((p) => [bestClaim(c[p]), ...(contestedClaims(c[p], placeId) ?? [])].map(placeId));
  return [...new Set(ids.filter(Boolean))];
}

/** The stored record of person `id` (item `qid`) from the wbgetentities `response` and the `places` response. Throws rather than guess. */
export function personRecordFrom(response, places, qid, id, url, retrieved) {
  const e = response.entities?.[qid];
  if (!e || 'missing' in e) throw new Error(`${qid}: not in the Wikidata response`);
  const c = e.claims ?? {};
  const labels = Object.fromEntries(['es', 'en'].filter((l) => label(e.labels, l)).map((l) => [l, label(e.labels, l)]));
  // Every claim of a fact Wikidata contests (no preferred claim, values that disagree), so the page can show the contest.
  const contested = {};
  for (const [fact, p, keyOf] of FACTS) {
    const cs = contestedClaims(c[p], keyOf);
    if (cs) contested[fact] = cs.map((x) => (keyOf === placeId ? placeOf(x, places) : timeOf(x)));
  }
  return {
    kind: 'wikidata', person: id, qid, url, retrieved, labels,
    born: timeOf(bestClaim(c.P569)), died: timeOf(bestClaim(c.P570)),
    birthplace: placeOf(bestClaim(c.P19), places), deathplace: placeOf(bestClaim(c.P20), places),
    wiki: { es: e.sitelinks?.eswiki?.title ?? null, en: e.sitelinks?.enwiki?.title ?? null },
    ...(Object.keys(contested).length ? { contested } : {}),
  };
}

/** The two responses cut to what the record of `qid` reads, as they came. */
export function trimFor(response, places, qid) {
  const e = response.entities[qid];
  const claims = Object.fromEntries(CLAIMS.filter((p) => e.claims?.[p]).map((p) => [p, e.claims[p]]));
  const ids = placeIdsOf(response, qid);
  return {
    person: { entities: { [qid]: { id: e.id, labels: e.labels, claims, sitelinks: e.sitelinks ?? {} } } },
    places: { entities: Object.fromEntries(ids.map((p) => [p, { id: p, labels: places.entities[p].labels }])) },
  };
}

const show = (t) => (t ? `${t.circa ? 'c. ' : ''}${t.time.slice(0, 11)}/${t.precision}` : '—');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const people = JSON.parse(readFileSync(join(root, 'src/data/people.json'), 'utf8'));
  const url = wbgetentitiesUrl(people.map((p) => p.qid), 'claims|labels|sitelinks', { sitefilter: 'eswiki|enwiki' });
  const response = await getJson(url, USER_AGENT);
  const placeIds = [...new Set(people.flatMap((p) => placeIdsOf(response, p.qid)))];
  const places = { entities: {} };
  for (let i = 0; i < placeIds.length; i += 50)
    Object.assign(places.entities, (await getJson(wbgetentitiesUrl(placeIds.slice(i, i + 50), 'labels', { languages: 'es|en|mul' }), USER_AGENT)).entities);
  const retrieved = new Date().toISOString().slice(0, 10);
  // Every person is read before anything is written, so one bad item leaves the files as they were.
  const out = people.map((p) => ({ p, record: personRecordFrom(response, places, p.qid, p.id, url, retrieved), fixture: trimFor(response, places, p.qid) }));
  mkdirSync(join(root, 'src/data/records/people'), { recursive: true });
  mkdirSync(join(root, 'tests/fixtures/wikidata/people'), { recursive: true });
  for (const { p, record, fixture } of out) {
    writeFileSync(join(root, peopleRecordPath(p.id)), JSON.stringify(record, null, 2) + '\n');
    writeFileSync(join(root, peopleFixturePath(p.id)), JSON.stringify(fixture, null, 2) + '\n');
    console.log([p.id.padEnd(20), String(record.labels.en ?? record.labels.es).padEnd(34), show(record.born).padEnd(22), show(record.died).padEnd(22),
      `${record.birthplace?.labels.en ?? '—'} → ${record.deathplace?.labels.en ?? '—'}`,
      record.contested ? `CONTESTED: ${Object.keys(record.contested).join(', ')}` : ''].join(' '));
  }
}
