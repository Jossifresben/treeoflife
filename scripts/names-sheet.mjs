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

/** The map's era labels as "key: label", read from the "era.*" keys of the Spanish i18n file. */
function eraLabels(files) {
  if (!files[ES_I18N]) return [];
  return Object.entries(JSON.parse(files[ES_I18N]))
    .filter(([k]) => k.startsWith('era.'))
    .map(([k, v]) => ({ name: `${k}: ${v}`, text: String(v) }));
}

const hits = (files, text) => Object.keys(files).filter((p) => files[p].includes(text)).sort();
const line = (name, found) => `- **${name}**: ${found.length ? found.map((p) => `\`${p}\``).join(', ') : NOT_FOUND}`;

/** names: {id: {es:{name,slug}, en:{name,slug}}}; sefirot: [{id,he}]; letters: [{id,glyph}]; files: {path: contents} under src/. */
export function namesSheet(names, sefirot, letters, files = {}) {
  const items = [...sefirot.map((s) => ({ id: s.id, he: s.he })), ...letters.map((l) => ({ id: l.id, he: l.glyph }))];
  const out = [
    '# Names review sheet', '',
    'Approve each transliteration, meaning and slug, in Spanish and English, before the content publishes.', '',
    '| id | Hebrew | ES name | ES slug | EN name | EN slug |',
    '|---|---|---|---|---|---|',
  ];
  for (const { id, he } of items) {
    const n = names[id] ?? {};
    out.push(`| \`${id}\` | ${noNiqqud(he)} | ${cell(n.es?.name)} | ${cell(n.es?.slug)} | ${cell(n.en?.name)} | ${cell(n.en?.slug)} |`);
  }
  out.push('', '## Flagged Spanish terms', '', 'Each term with every file under `src/` where it appears.', '');
  for (const t of FLAGGED) out.push(line(t, hits(files, t)));
  out.push('', '### Map era labels', '');
  const eras = eraLabels(files);
  if (!eras.length) out.push(`- **era labels**: ${NOT_FOUND}`);
  for (const e of eras) out.push(line(e.name, hits(files, e.text)));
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
