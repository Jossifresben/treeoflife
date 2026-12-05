import { expect, test } from 'vitest';
import names from '../src/data/names.json';
import sefirot from '../src/data/sefirot.json';
import letters from '../src/data/letters.json';
import { namesSheet } from '../scripts/names-sheet.mjs';

const FLAGGED = ['Tsimtsum', 'el repliegue', 'Tikún', 'Atsilut', 'Beriá', 'Yetsirá', 'Asiyá', 'Adam Kadmón', 'Extremidades', 'Gerona', 'Girona'];
const rows = (md: string) => md.split('\n').filter((l) => /^\| `/.test(l));

test('33 rows, sefirot first in tree order, then letters', () => {
  const r = rows(namesSheet(names, sefirot, letters));
  expect(r).toHaveLength(33);
  expect(r[0]).toContain('`keter`');
  expect(r[0]).toContain('כתר');
  expect(r.some((l) => l.includes('`daat`'))).toBe(true);
  expect(r[11]).toContain('`aleph`');
});

test('the terms section lists every flagged term, with files when given', () => {
  const md = namesSheet(names, sefirot, letters);
  for (const t of FLAGGED) expect(md).toContain(t);
  expect(md).toContain('not found under src/');
  const files = { 'src/a.md': 'La Gerona del siglo', 'src/i18n/es.json': '{"era.gerona":"siglo XIII"}' };
  const md2 = namesSheet(names, sefirot, letters, files);
  expect(md2).toMatch(/Gerona[^\n]*src\/a\.md/);
  expect(md2).toContain('era.gerona');
});
