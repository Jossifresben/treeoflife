// Hosts a historical image's copy (spec §11) and writes what the build checks into its data file:
//   npm run host:image -- <id> --file <path>                    a copy already on disk (Crowley's crop)
//   npm run host:image -- <id> --url <url> [--max-width <px>]   downloads it: run only after Jossi's explicit yes for
//                                                                that file (filename, URL and size put to him first)
// src/data/images/<id>.json must exist, with its text and records. With --url, the URL must be the file of the Commons
// record the data file names, and the bytes must have that record's sha1; --max-width resamples a large scan with
// macOS's sips, and the data file's source.how says so. The copy goes to src/data/images/<id>.<png|jpg>, and the data
// file's `file` (name, type, sha256, width, height) and, for a Commons file, source.sha1 are written from the bytes.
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
  const [from, url, maxWidth] = [opt('--file'), opt('--url'), opt('--max-width')];
  if (!/^[a-z0-9-]+$/.test(id ?? '') || !!from === !!url) throw new Error('Usage: npm run host:image -- <id> --file <path> | --url <url> [--max-width <px>]');
  const dataPath = join(root, 'src/data/images', `${id}.json`);
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));

  let bytes;
  if (from) bytes = readFileSync(from);
  else {
    const commons = (data.records ?? []).map((p) => JSON.parse(readFileSync(join(root, p), 'utf8'))).find((r) => r.kind === 'commons');
    if (!commons) throw new Error(`${id}: no Commons record among its records, so the download cannot be checked`);
    if (commons.file.url !== url) throw new Error(`${id}: ${url} is not the file of its Commons record (${commons.file.url})`);
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`${url} answered ${res.status} ${res.statusText}`);
    bytes = Buffer.from(await res.arrayBuffer());
    if (sha1Hex(bytes) !== commons.file.sha1) throw new Error(`${url}: sha1 ${sha1Hex(bytes)}, but Commons records ${commons.file.sha1}`);
    data.source = { ...data.source, url, sha1: commons.file.sha1 };
  }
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
