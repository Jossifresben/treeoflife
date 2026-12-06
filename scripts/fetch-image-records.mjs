// The stored records behind the historical images (spec §11; ruling R45: a number an image's text shows comes from a
// retrieved record, never from the model). Metadata only: neither API returns an image's bytes.
//   npm run fetch:image-record -- commons "File:<Commons file title>" <record-name>
//   npm run fetch:image-record -- wikidata <Qid> <record-name>
// writes src/data/records/images/<record-name>.json: { kind, …, url, retrieved, … } (commonsRecordFrom, wikidataRecordFrom
// in image-lib.mjs). Sends the generic User-Agent and nothing else. Exits 1, writing nothing, when there is no such file or item.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commonsApiUrl, commonsRecordFrom, imageRecordPath, USER_AGENT, wikidataApiUrl, wikidataRecordFrom } from './image-lib.mjs';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [kind, key, name] = process.argv.slice(2);
  if (!['commons', 'wikidata'].includes(kind) || !key || !/^[a-z0-9-]+$/.test(name ?? ''))
    throw new Error('Usage: npm run fetch:image-record -- commons "File:<title>" <record-name> | wikidata <Qid> <record-name>');
  const url = kind === 'commons' ? commonsApiUrl(key) : wikidataApiUrl(key);
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
  const now = new Date().toISOString().slice(0, 10);
  const rec = kind === 'commons' ? commonsRecordFrom(key, url, await res.json(), now) : wikidataRecordFrom(key, url, await res.json(), now);
  const out = join(root, imageRecordPath(name));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(rec, null, 2) + '\n');
  console.log(imageRecordPath(name), kind === 'commons' ? JSON.stringify(rec.file) : JSON.stringify(rec.claims.P577 ?? null));
}
