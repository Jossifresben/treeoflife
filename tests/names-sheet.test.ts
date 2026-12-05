import { expect, test } from 'vitest';
import names from '../src/data/names.json';
import sefirot from '../src/data/sefirot.json';
import letters from '../src/data/letters.json';
import { namesSheet } from '../scripts/names-sheet.mjs';

const FLAGGED = ['Tsimtsum', 'el repliegue', 'Tikún', 'Atsilut', 'Beriá', 'Yetsirá', 'Asiyá', 'Adam Kadmón', 'Extremidades', 'Gerona', 'Girona'];
const rows = (md: string) => md.split('\n').filter((l) => /^\| `/.test(l));
const lineOf = (md: string, label: string) => md.split('\n').find((l) => l.startsWith(`- **${label}**`)) ?? '';

test('33 rows, sefirot first in tree order, then letters', () => {
  const r = rows(namesSheet(names, sefirot, letters));
  expect(r).toHaveLength(33);
  expect(r[0]).toContain('`keter`');
  expect(r[0]).toContain('כתר');
  expect(r.some((l) => l.includes('`daat`'))).toBe(true);
  expect(r[11]).toContain('`aleph`');
});

test('every flagged term has its own line, "not found" when nothing is injected', () => {
  const md = namesSheet(names, sefirot, letters);
  for (const t of FLAGGED) expect(lineOf(md, t)).toContain('not found under src/');
});

test('term lines list exactly their injected files', () => {
  const files = {
    'src/a.md': 'La Gerona del siglo',
    'src/b.md': 'Girona y Gerona',
    'src/c.md': 'Girona sola',
    'src/i18n/es.json': '{}',
  };
  const md = namesSheet(names, sefirot, letters, files);
  expect(lineOf(md, 'Gerona')).toBe('- **Gerona**: `src/a.md`, `src/b.md`');
  expect(lineOf(md, 'Girona')).toBe('- **Girona**: `src/b.md`, `src/c.md`');
  expect(lineOf(md, 'Tsimtsum')).toContain('not found under src/');
});

test('an era label line shows key, ES and EN values and the files that use the key', () => {
  const files = {
    'src/i18n/es.json': '{"era.gerona":"siglo XIII"}',
    'src/i18n/en.json': '{"era.gerona":"13th century"}',
    'src/x.astro': "t(lang, 'era.gerona')",
    'src/y.astro': 'nothing here',
  };
  const l = lineOf(namesSheet(names, sefirot, letters, files), 'era.gerona');
  expect(l).toContain('siglo XIII');
  expect(l).toContain('13th century');
  expect(l).toContain('`src/x.astro`');
  expect(l).not.toContain('src/y.astro');
  expect(l).not.toContain('not found');
});

test('a dynamically built era key is said so and names the file that builds it', () => {
  const files = {
    'src/i18n/es.json': '{"era.safed":"siglo XVI"}',
    'src/i18n/en.json': '{"era.safed":"16th century"}',
    'src/Map.astro': 't(lang, `era.${p.era}`)',
    'src/places.json': '{"era": "safed"}',
  };
  const l = lineOf(namesSheet(names, sefirot, letters, files), 'era.safed');
  expect(l).toContain('built dynamically');
  expect(l).toContain('`src/Map.astro`');
  expect(l).toContain('`src/places.json`');
});

test('niqqud is stripped, "|" is escaped, a missing id is flagged', () => {
  const md = namesSheet(
    { a: { es: { name: 'A|B', slug: 'a' }, en: { name: 'A', slug: 'a' } } },
    [{ id: 'a', he: 'שָׁלוֹם' }, { id: 'zz', he: 'ב' }],
    [],
  );
  const r = rows(md);
  expect(r[0]).toContain('שלום');
  expect(r[0]).not.toMatch(/[֑-ׇ]/);
  expect(r[0]).toContain('A\\|B');
  expect(r[1]).toContain('MISSING in names.json');
  expect(md).toContain('`meaning` facts');
  expect(md).not.toContain('transliteration, meaning');
});
