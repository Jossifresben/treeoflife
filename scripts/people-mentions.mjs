// Who's who (spec 2026-12-06 whos-who §9): every link a build makes to a person, with the words around it, so the editor
// can spot a false match (a sentence-initial «Vital» or «Pico» that is not the man). Prints a TSV: the page, the person,
// the linked words and up to 40 characters either side; then the count per person.
//   npm run people:mentions                 builds the site in preview mode into a temp dir, then reads it
//   npm run people:mentions -- <built dir>  reads a build already made
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromHtml } from 'hast-util-from-html';

const CONTEXT = 40;
// Elements whose edges separate words, so a page's paragraphs do not run together.
const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption',
  'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section',
  'summary', 'table', 'td', 'th', 'tr', 'ul']);
const norm = (s) => s.replace(/\s+/g, ' ');

/** One row per person link in a built page, in page order: `{ url, id, words, before, after }`. */
export function mentionsFrom(html, url) {
  let text = '';
  const marks = [];
  const walk = (node) => {
    for (const c of node.children ?? []) {
      if (c.type === 'text') text += c.value;
      if (c.type !== 'element' || c.tagName === 'script' || c.tagName === 'style' || c.tagName === 'template') continue;
      const block = BLOCKS.has(c.tagName);
      if (block) text += ' ';
      const cls = c.properties?.className;
      const person = c.tagName === 'a' && Array.isArray(cls) && cls.includes('person');
      const start = text.length;
      walk(c);
      if (person) marks.push({ id: String(c.properties.href ?? '').split('#')[1] ?? '', start, end: text.length });
      if (block) text += ' ';
    }
  };
  walk(fromHtml(html));
  return marks.map(({ id, start, end }) => ({
    url, id,
    words: norm(text.slice(start, end)).trim(),
    before: norm(text.slice(0, start)).trimStart().slice(-CONTEXT),
    after: norm(text.slice(end)).trimEnd().slice(0, CONTEXT),
  }));
}

const htmlFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  let dir = process.argv[2];
  if (!dir) {
    dir = mkdtempSync(join(tmpdir(), 'tol-mentions-'));
    process.stderr.write(`Building the site in preview mode into ${dir}…\n`);
    const r = spawnSync('npx', ['astro', 'build'], { cwd: root, encoding: 'utf8', env: { ...process.env, TOL_MODE: 'preview', TOL_OUT_DIR: dir } });
    if (r.status !== 0) {
      process.stderr.write(`${r.stdout}\n${r.stderr}\nastro build failed with status ${r.status}\n`);
      process.exit(1);
    }
  }
  const rows = htmlFiles(dir).sort().flatMap((f) => {
    const h = readFileSync(f, 'utf8');
    return h.includes('class="person"') ? mentionsFrom(h, `/${relative(dir, f).replace(/index\.html$/, '')}`) : [];
  });
  const cell = (s) => s.replace(/\t/g, ' ');
  console.log(['page', 'person', 'words', 'before', 'after'].join('\t'));
  for (const r of rows) console.log([r.url, r.id, r.words, r.before, r.after].map(cell).join('\t'));
  const counts = new Map();
  for (const r of rows) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
  console.log(`\n# links per person (${rows.length} in all, ${counts.size} people)`);
  for (const [id, n] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) console.log(`${id}\t${n}`);
}
