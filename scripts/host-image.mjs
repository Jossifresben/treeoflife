// Hosts a historical image's copy (spec §11) and writes what the build checks into its data file:
//   npm run host:image -- <id> --file <path>                    a copy already on disk (Crowley's crop)
//   npm run host:image -- <id> --url <url> [--max-width <px>]   downloads it: run only after Jossi's explicit yes for
//                                                                that file (filename, URL and size put to him first)
//   npm run host:image -- <id> --original <path> [--file <crop>] [--max-width <px>]
//                                                                a Commons file already downloaded (on Jossi's yes),
//                                                                hosted as is or through a crop made from it
// src/data/images/<id>.json must exist, with its text and records. With --url, the URL must be the file of the Commons
// record the data file names, and the bytes must have that record's sha1; with --original, the file on disk must have
// that sha1. --max-width resamples a large scan with macOS's sips, and the data file's source.how says so, as it says
// how any crop was made. The copy goes to src/data/images/<id>.<png|jpg>, and the data file's `file` (name, type,
// sha256, width, height) and, for a Commons file, source.url and source.sha1 are written from the bytes.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extensionOf, imageSize, sha1Hex, sha256Hex, USER_AGENT } from './image-lib.mjs';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const [id, ...rest] = process.argv.slice(2);
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const [from, url, original, maxWidth] = [opt('--file'), opt('--url'), opt('--original'), opt('--max-width')];
  if (!/^[a-z0-9-]+$/.test(id ?? '') || [url, original].filter(Boolean).length + (from && !original ? 1 : 0) !== 1)
    throw new Error('Usage: npm run host:image -- <id> --file <path> | --url <url> | --original <path> [--file <crop>] [--max-width <px>]');
  const dataPath = join(root, 'src/data/images', `${id}.json`);
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));
  const commonsRecord = () => {
    const r = (data.records ?? []).map((p) => JSON.parse(readFileSync(join(root, p), 'utf8'))).find((x) => x.kind === 'commons');
    if (!r) throw new Error(`${id}: no Commons record among its records, so the file cannot be checked`);
    return r;
  };

  let bytes;
  if (url) {
    const commons = commonsRecord();
    if (commons.file.url !== url) throw new Error(`${id}: ${url} is not the file of its Commons record (${commons.file.url})`);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
    bytes = Buffer.from(await res.arrayBuffer());
    if (sha1Hex(bytes) !== commons.file.sha1) throw new Error(`${url}: sha1 ${sha1Hex(bytes)}, but Commons records ${commons.file.sha1}`);
    data.source = { ...data.source, url, sha1: commons.file.sha1 };
  } else if (original) {
    const commons = commonsRecord();
    const got = sha1Hex(readFileSync(original));
    if (got !== commons.file.sha1) throw new Error(`${original}: sha1 ${got}, but its Commons record has ${commons.file.sha1}`);
    data.source = { ...data.source, url: commons.file.url, sha1: commons.file.sha1 };
    bytes = readFileSync(from ?? original);
  } else bytes = readFileSync(from);
  if (maxWidth) {
    const tmp = mkdtempSync(join(tmpdir(), 'tol-host-'));
    const [src, out] = [join(tmp, 'in'), join(tmp, 'out')];
    writeFileSync(src, bytes);
    const r = spawnSync('sips', ['--resampleWidth', String(Number(maxWidth)), src, '--out', out], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`sips failed: ${r.stderr}`);
    bytes = readFileSync(out);
    rmSync(tmp, { recursive: true, force: true });
  }
  const size = imageSize(bytes);
  const name = `${id}.${extensionOf(size.type)}`;
  if (from && !maxWidth) copyFileSync(from, join(root, 'src/data/images', name));
  else writeFileSync(join(root, 'src/data/images', name), bytes);
  data.file = { name, type: size.type, sha256: sha256Hex(bytes), width: size.width, height: size.height };
  writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n');
  console.log(`src/data/images/${name}`, JSON.stringify(data.file));
}
