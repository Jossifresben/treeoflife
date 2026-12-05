// Fetches the passage a page cites and stores it as src/data/excerpts/<work>/<locus>.json.
// Usage: npm run fetch:excerpt -- <work-id> <locus> [--quote "<exact span>"]
// Prints the file's path and sha256. Exits 1, writing nothing, when the route returns no text,
// when a url route has no --quote, or when the quote is not found.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExcerpt, excerptPath } from './excerpt-lib.mjs';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  let quote;
  const qi = args.indexOf('--quote');
  if (qi >= 0) { quote = args[qi + 1]; args.splice(qi, 2); }
  const [workId, locus] = args;
  try {
    if (!workId || !locus) throw new Error('Usage: npm run fetch:excerpt -- <work-id> <locus> [--quote "<exact span>"]');
    const works = JSON.parse(readFileSync(join(root, 'src/data/works.json'), 'utf8'));
    const work = works.find((w) => w.id === workId);
    if (!work) throw new Error(`Unknown work "${workId}" (see src/data/works.json)`);
    const excerpt = await buildExcerpt({ work, locus, quote, fetch, now: new Date().toISOString().slice(0, 10) });
    const rel = excerptPath(workId, locus);
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), JSON.stringify(excerpt, null, 2) + '\n');
    console.log(rel);
    console.log(excerpt.sha256);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
