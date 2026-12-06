// Who's who (spec 2026-12-06 whos-who §5, §6): the intro of each person's Wikipedia article, in Spanish and English,
// pinned to the revision read. The entries' sentences are drafted from these and cite them by revision; they are written
// fresh, never copied (Wikipedia's text is CC BY-SA). Reads each record's `wiki` titles (src/data/records/people/, from
// npm run fetch:people) and writes, per person and language with an article,
//   src/data/records/people-wiki/<id>.<lang>.json   { lang, title, url, oldid, revised, retrieved, extract }
// Usage: npm run fetch:people-wiki. Sends the generic User-Agent and nothing else. Writes nothing if any article fails.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getJson } from './wikidata-lib.mjs';
import { peopleRecordPath } from './fetch-people.mjs';

const USER_AGENT = 'treeoflife-site-build/0.1 (fetch-people-wiki.mjs)';
const BATCH = 20; // the most intros one extracts request returns

export const wikiSnapshotPath = (id, lang) => `src/data/records/people-wiki/${id}.${lang}.json`;

/** The query URL for the intros and latest revisions of `titles` on `lang` Wikipedia (formatversion 2). */
export function wikiQueryUrl(lang, titles) {
  const q = new URLSearchParams({ action: 'query', prop: 'extracts|revisions', exintro: '1', explaintext: '1', rvprop: 'ids|timestamp',
    redirects: '1', titles: titles.join('|'), format: 'json', formatversion: '2' });
  return `https://${lang}.wikipedia.org/w/api.php?${q}`;
}

/** The snapshot of `title` from a query `response`, following normalization and redirects. Throws rather than guess. */
export function snapshotFrom(response, lang, title, retrieved) {
  const q = response.query ?? {};
  let t = title;
  for (const step of [q.normalized ?? [], q.redirects ?? []]) t = step.find((s) => s.from === t)?.to ?? t;
  const page = (q.pages ?? []).find((p) => p.title === t);
  if (!page || page.missing) throw new Error(`${lang}: «${title}»: no such page`);
  const extract = (page.extract ?? '').trim();
  if (!extract) throw new Error(`${lang}: «${title}»: the page has no intro`);
  const rev = page.revisions?.[0];
  if (!rev) throw new Error(`${lang}: «${title}»: no revision in the response`);
  const url = `https://${lang}.wikipedia.org/w/index.php?title=${encodeURIComponent(page.title.replace(/ /g, '_'))}&oldid=${rev.revid}`;
  return { lang, title: page.title, url, oldid: rev.revid, revised: rev.timestamp.slice(0, 10), retrieved, extract };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const people = JSON.parse(readFileSync(join(root, 'src/data/people.json'), 'utf8'));
  const retrieved = new Date().toISOString().slice(0, 10);
  const out = [];
  for (const lang of ['es', 'en']) {
    const want = people.map((p) => ({ id: p.id, title: JSON.parse(readFileSync(join(root, peopleRecordPath(p.id)), 'utf8')).wiki[lang] }))
      .filter((w) => w.title);
    for (let i = 0; i < want.length; i += BATCH) {
      const batch = want.slice(i, i + BATCH);
      const response = await getJson(wikiQueryUrl(lang, batch.map((w) => w.title)), USER_AGENT);
      for (const w of batch) out.push({ id: w.id, s: snapshotFrom(response, lang, w.title, retrieved) });
    }
  }
  mkdirSync(join(root, 'src/data/records/people-wiki'), { recursive: true });
  for (const { id, s } of out) {
    writeFileSync(join(root, wikiSnapshotPath(id, s.lang)), JSON.stringify(s, null, 2) + '\n');
    console.log(`${id.padEnd(20)} ${s.lang} ${String(s.oldid).padEnd(11)} ${s.revised} ${String(s.extract.length).padStart(5)} chars  ${s.title}`);
  }
}
