// Names review sheet for Jossi: every transliteration, meaning and slug in ES and EN, to approve before publishing.
// namesSheet() is pure; the file scan (CLI part, below) feeds it the contents of the files under src/.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const FLAGGED = ['Tsimtsum', 'el repliegue', 'Tikún', 'Atsilut', 'Beriá', 'Yetsirá', 'Asiyá', 'Adam Kadmón', 'Extremidades', 'Gerona', 'Girona'];
const NOT_FOUND = 'not found under src/';
const ES_I18N = 'src/i18n/es.json';

const noNiqqud = (s) => s.replace(/[֑-ׇ]/g, '');
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');

const I18N = { es: 'src/i18n/es.json', en: 'src/i18n/en.json' };
const parse = (files, p) => { try { return JSON.parse(files[p] ?? '{}'); } catch { return {}; } };

/** One line per era label: key, ES and EN values, files that use the key (literal, dynamic or via an "era" field). */
function eraLines(files) {
  const es = parse(files, I18N.es);
  const en = parse(files, I18N.en);
  const keys = Object.keys(es).filter((k) => k.startsWith('era.'));
  if (!keys.length) return [`- **era labels**: ${NOT_FOUND}`];
  const code = Object.keys(files).filter((p) => !Object.values(I18N).includes(p)).sort();
  const dynamic = code.filter((p) => /era\.\$\{/.test(files[p]));
  return keys.map((k) => {
    const id = k.slice(4);
    const literal = code.filter((p) => files[p].includes(k));
    const field = code.filter((p) => new RegExp(`"era"\\s*:\\s*"${id}"`).test(files[p]));
    const parts = [];
    if (literal.length) parts.push(`key used in ${literal.map((p) => `\`${p}\``).join(', ')}`);
    if (dynamic.length) parts.push(`built dynamically (\`era.\${\u2026}\`) in ${dynamic.map((p) => `\`${p}\``).join(', ')}`);
    if (field.length) parts.push(`era id "${id}" set in ${field.map((p) => `\`${p}\``).join(', ')}`);
    return `- **${k}** (ES: ${es[k]}; EN: ${en[k] ?? 'MISSING in en.json'}): ${parts.length ? parts.join('; ') : NOT_FOUND}`;
  });
}

const hits = (files, text) => Object.keys(files).filter((p) => files[p].includes(text)).sort();
const line = (name, found) => `- **${name}**: ${found.length ? found.map((p) => `\`${p}\``).join(', ') : NOT_FOUND}`;

/** names: {id: {es:{name,slug}, en:{name,slug}}}; sefirot: [{id,he}]; letters: [{id,glyph}]; files: {path: contents} under src/. */
export function namesSheet(names, sefirot, letters, files = {}) {
  const items = [...sefirot.map((s) => ({ id: s.id, he: s.he })), ...letters.map((l) => ({ id: l.id, he: l.glyph }))];
  const out = [
    '# Names review sheet', '',
    'Approve each transliteration and slug, in Spanish and English, before the content publishes. Meanings are not in this sheet: they arrive later as `meaning` facts on the Cabalá-lens sefirah pages, and Jossi approves them with those pages.', '',
    '| id | Hebrew | ES name | ES slug | EN name | EN slug |',
    '|---|---|---|---|---|---|',
  ];
  for (const { id, he } of items) {
    const n = names[id];
    if (!n) { out.push(`| \`${id}\` | ${noNiqqud(he)} | MISSING in names.json | | MISSING in names.json | |`); continue; }
    out.push(`| \`${id}\` | ${noNiqqud(he)} | ${cell(n.es?.name)} | ${cell(n.es?.slug)} | ${cell(n.en?.name)} | ${cell(n.en?.slug)} |`);
  }
  out.push('', '## Flagged Spanish terms', '', 'Each term with every file under `src/` where it appears.', '');
  for (const t of FLAGGED) out.push(line(t, hits(files, t)));
  out.push('', '### Map era labels', '');
  out.push(...eraLines(files));
  return out.join('\n') + '\n';
}

// ---- CLI ----
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(import.meta.url), '..', '..');
  const readJson = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
  const files = {};
  for (const f of walk(join(root, 'src'))) {
    if (/\.(svg|png|jpe?g|webp|woff2?|ico)$/i.test(f)) continue;
    files[relative(root, f)] = readFileSync(f, 'utf8');
  }
  const md = namesSheet(readJson('src/data/names.json'), readJson('src/data/sefirot.json'), readJson('src/data/letters.json'), files);
  const outDir = join(root, 'docs/superpowers/review');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'names.md'), md);
  console.log(`wrote ${join(outDir, 'names.md')}`);
}
