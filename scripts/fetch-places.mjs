// The places on the walk's map. Pure placesFrom() + a CLI that reads src/data/places.src.json
// ([{ qid, name: { es, en }, era, label? }]), asks Wikidata for those items (wbgetentities) and writes:
//   src/data/places.json                 [{ qid, name, era, label?, lat, lon }]: coordinates from P625 and nowhere else;
//                                        label (the side and level the map names it from) as the source list sets it
//   tests/fixtures/wikidata/places.json  the response, trimmed to what placesFrom reads (ruling R25): per entity only
//                                        id, labels and claims.P625, each P625 claim whole (id, rank, references)
// Usage: npm run fetch:places
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://www.wikidata.org/w/api.php';
const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-places.mjs)';
const MAX_IDS = 50; // wbgetentities' limit per request

/** The coordinates claim to trust: the preferred one, else the first normal one; never a deprecated one. */
function bestCoordinates(claims = []) {
  const usable = claims.filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
  return (usable.find((c) => c.rank === 'preferred') ?? usable[0])?.mainsnak.datavalue.value;
}

/** Each place in `src`, in its order, with lat and lon from P625 in the wbgetentities `response`. Throws rather than guess. */
export function placesFrom(response, src) {
  return src.map(({ qid, name, era, label }) => {
    const entity = response.entities?.[qid];
    if (!entity || 'missing' in entity) throw new Error(`${qid}: not in the Wikidata response`);
    const v = bestCoordinates(entity.claims?.P625);
    if (!Number.isFinite(v?.latitude) || !Number.isFinite(v?.longitude)) throw new Error(`${qid}: no usable coordinates (P625) in the Wikidata response`);
    return { qid, name, era, ...(label && { label }), lat: v.latitude, lon: v.longitude };
  });
}

/** The wbgetentities `response` cut to what placesFrom reads: per entity id, labels and its P625 claims as they came. */
export function trimResponse(response) {
  const keep = (e) => ('missing' in e ? e : { id: e.id, labels: e.labels, claims: { P625: e.claims?.P625 } });
  return { ...response, entities: Object.fromEntries(Object.entries(response.entities ?? {}).map(([q, e]) => [q, keep(e)])) };
}

function requestUrl(qids) {
  if (qids.length > MAX_IDS) throw new Error(`wbgetentities takes at most ${MAX_IDS} ids; split the request`);
  const q = new URLSearchParams({ action: 'wbgetentities', ids: qids.join('|'), props: 'claims|labels', languages: 'es|en', format: 'json' });
  return `${API}?${q}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const src = JSON.parse(readFileSync(join(root, 'src/data/places.src.json'), 'utf8'));
  const res = await fetch(requestUrl(src.map((p) => p.qid)), { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status} ${res.statusText}`);
  const response = await res.json();
  const places = placesFrom(response, src);
  writeFileSync(join(root, 'tests/fixtures/wikidata/places.json'), JSON.stringify(trimResponse(response), null, 2) + '\n');
  writeFileSync(join(root, 'src/data/places.json'), JSON.stringify(places, null, 2) + '\n');
  // Check each item is the place meant by the label Wikidata gives it.
  for (const p of places) console.log(p.qid.padEnd(10), String(response.entities[p.qid].labels?.en?.value).padEnd(12), p.lat, p.lon);
}
