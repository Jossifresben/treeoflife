// Shared by the scripts that read Wikidata (fetch-era-dates.mjs, fetch-people.mjs, fetch-people-wiki.mjs): which claim
// to trust, and a polite GET that waits between requests and retries when the API says it is getting too many.
export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';

const usableClaims = (claims) => claims.filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');

/** The claim to trust: the preferred one, else the first normal one; never a deprecated one or a no-value. */
export function bestClaim(claims = []) {
  const usable = usableClaims(claims);
  return usable.find((c) => c.rank === 'preferred') ?? usable[0];
}

/**
 * The claims Wikidata leaves contested: when none is preferred and the usable ones disagree by `keyOf`, the first claim
 * of each value, in Wikidata's order; otherwise null. With no preferred claim the first is only the order they are stored
 * in, not a ranking (review, whos-who final).
 */
export function contestedClaims(claims = [], keyOf) {
  const usable = usableClaims(claims);
  if (usable.some((c) => c.rank === 'preferred')) return null;
  const byKey = new Map();
  for (const c of usable) if (!byKey.has(keyOf(c))) byKey.set(keyOf(c), c);
  return byKey.size > 1 ? [...byKey.values()] : null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;

/**
 * GET `url` as JSON, sending only `userAgent`. Waits a second after the previous request; on HTTP 429 (or a body that
 * is not JSON, which is how the API answers a burst) it retries after 5, 15 and 30 seconds, then throws.
 */
export async function getJson(url, userAgent) {
  for (const retry of [0, 5000, 15000, 30000]) {
    const wait = Math.max(retry, last + 1000 - Date.now());
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': userAgent } });
    const body = await res.text();
    if (res.status === 429) continue;
    if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
    try { return JSON.parse(body); } catch { continue; }
  }
  throw new Error(`${url}: still refused after three retries`);
}

/** wbgetentities for `ids` (at most 50), asking for `props` in Spanish and English. */
export function wbgetentitiesUrl(ids, props, extra = {}) {
  if (ids.length > 50) throw new Error(`wbgetentities takes at most 50 ids, not ${ids.length}`);
  const q = new URLSearchParams({ action: 'wbgetentities', ids: ids.join('|'), props, languages: 'es|en', format: 'json', ...extra });
  return `${WIKIDATA_API}?${q}`;
}
