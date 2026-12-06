// Fetches the passage a page cites and stores it as src/data/excerpts/<work>/<locus>.json.
// Usage: npm run fetch:excerpt -- <work-id> <locus> [--quote "<exact span>" [--through "<exact span>"]]
// A url route stores the paragraph that holds the quote; with --through, the run of paragraphs from that one to the
// first that holds the through span, one per line (a title page the text file breaks into one-line paragraphs).
// A scan-route work (a scanned book with no text layer) is never downloaded. Name the local PDF (its sha256 must be the
// registry's), the page, the transcription of what is cited (the model's reading of the page image), and optionally a
// note on the transcription:
//   npm run fetch:excerpt -- <work-id> <locus> --pdf <local.pdf> --page <n> (--text "<transcription>" | --text-file <path>) [--note "<note>"]
// Prints the file's path and sha256. Exits 1, writing nothing, when the route returns no text,
// when a url route has no --quote, when the quote is not found, or when the local PDF's sha256 is not the registry's.
// TOL_EXCERPT_ROOT, when set, is the directory the file is written under instead of the repository (for tests).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExcerpt, excerptPath, excerptRoot } from './excerpt-lib.mjs';

const USAGE = 'Usage: npm run fetch:excerpt -- <work-id> <locus> [--quote "<exact span>" [--through "<exact span>"]] [--pdf <local.pdf> --page <n> (--text "<transcription>" | --text-file <path>) [--note "<note>"]]';
const OPTIONS = ['--quote', '--through', '--pdf', '--page', '--text', '--text-file', '--note'];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const opt = {};
  for (const name of OPTIONS) {
    const i = args.indexOf(name);
    if (i >= 0) { opt[name] = args[i + 1]; args.splice(i, 2); }
  }
  const [workId, locus] = args;
  try {
    if (!workId || !locus || args.length > 2) throw new Error(USAGE);
    const works = JSON.parse(readFileSync(join(root, 'src/data/works.json'), 'utf8'));
    const work = works.find((w) => w.id === workId);
    if (!work) throw new Error(`Unknown work "${workId}" (see src/data/works.json)`);
    const scan = opt['--pdf'] === undefined ? undefined : {
      pdf: readFileSync(resolve(opt['--pdf'])),
      page: Number(opt['--page']),
      text: opt['--text-file'] !== undefined ? readFileSync(resolve(opt['--text-file']), 'utf8') : opt['--text'],
      note: opt['--note'],
    };
    const excerpt = await buildExcerpt({ work, locus, quote: opt['--quote'], through: opt['--through'], fetch, now: new Date().toISOString().slice(0, 10), scan });
    const rel = excerptPath(workId, locus);
    const out = join(excerptRoot(root), rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(excerpt, null, 2) + '\n');
    console.log(rel);
    console.log(excerpt.sha256);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
