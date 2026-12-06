import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import es from '../src/i18n/es.json';
import en from '../src/i18n/en.json';
import { fill, LANGS, licenceUrl, otherLang, t } from '../src/lib/i18n';
import { chapterUrl, homeUrl, nodeUrl } from '../src/lib/routes';

test('es and en have the same keys', () => expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort()));
test('no empty strings', () => {
  for (const d of [es, en]) for (const v of Object.values(d)) expect(v.trim()).not.toBe('');
});
test('t returns the string for the language', () => {
  expect(t('es', 'site.title')).toBe('Árbol de la Vida');
  expect(t('en', 'site.title')).toBe('Tree of Life');
});
test('t throws on a missing key', () => expect(() => t('en', 'no.such.key')).toThrow());
test('fill puts values into placeholders', () =>
  expect(fill('Chapter {n} of {total}', { n: 2, total: 6 })).toBe('Chapter 2 of 6'));
test('fill throws on a placeholder with no value', () => expect(() => fill('{a} and {b}', { a: 'x' })).toThrow(/\{b\}/));
test('LANGS and otherLang', () => {
  expect([...LANGS]).toEqual(['es', 'en']);
  expect(otherLang('es')).toBe('en');
  expect(otherLang('en')).toBe('es');
});
test('homeUrl and chapterUrl', () => {
  expect(homeUrl('es')).toBe('/es/');
  expect(chapterUrl('en', 'walk-1')).toBe('/en/story/walk-1/');
  expect(chapterUrl('es', 'walk-1')).toBe('/es/relato/walk-1/');
});
test('nodeUrl', () => {
  expect(nodeUrl('es', 'jesed', 'inner')).toBe('/es/arbol/jesed/jasidismo/');
  expect(nodeUrl('en', 'chesed', 'jewish')).toBe('/en/tree/chesed/');
  expect(nodeUrl('en', 'aleph', 'western')).toBe('/en/tree/aleph/hermetic/');
  expect(nodeUrl('es', 'alef', 'western')).toBe('/es/arbol/alef/hermetica/');
});
test('licenceUrl', () => {
  expect(licenceUrl('en')).toBe('https://creativecommons.org/licenses/by-sa/4.0/');
  expect(licenceUrl('es')).toBe('https://creativecommons.org/licenses/by-sa/4.0/deed.es');
});
test('the provenance labels read as the spec names them', () => {
  expect([t('en', 'label.later'), t('en', 'label.modern'), t('en', 'label.authorial')]).toEqual(['Later development', 'Modern reading', 'Jossi Fresco\'s reading']);
  expect([t('es', 'label.later'), t('es', 'label.modern'), t('es', 'label.authorial')]).toEqual(['Desarrollo posterior', 'Lectura moderna', 'Lectura de Jossi Fresco']);
});
test('no Spanish string carries the English name "Hebrew Wikisource"', () => {
  for (const v of Object.values(es)) expect(v).not.toMatch(/Hebrew Wikisource/);
});
test('the READMEs name the lenses as the site does, in their lens table', () => {
  for (const [lang, file] of [['en', 'README.md'], ['es', 'README.es.md']] as const) {
    const rows = [...readFileSync(file, 'utf8').matchAll(/^\| \*\*([^*]+)\*\* \|/gm)].map((m) => m[1]);
    expect(rows, file).toEqual(['jewish', 'western', 'inner'].map((l) => t(lang, `lens.${l}`)));
  }
});
test('the unused root.choose key is gone from both languages', () => {
  expect('root.choose' in es).toBe(false);
  expect('root.choose' in en).toBe(false);
});
test('CITATION.cff agrees with package.json on version, and names both licences', () => {
  const cff = readFileSync('CITATION.cff', 'utf8');
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(cff.match(/^version:\s*"?([^"\n]+)"?/m)?.[1]).toBe(version);
  expect(cff).toMatch(/^license:\s*\n\s*- MIT\s*\n\s*- CC-BY-SA-4\.0/m);
});
// Jossi, 2026-12-06: the chapters are «El relato» / "The story", no longer «El camino» / "the walk". The old name
// suggested walking the twenty-two paths (senderos), which the chapters don't do. Code keeps `walk` as its own name.
test('the chapters are called the story, never the walk, wherever the reader meets the name', () => {
  const old = { es: /\b(camino|recorrid[oa]|recorrer)\b/i, en: /\bwalk(s|ing)?\b/i };
  for (const [k, v] of Object.entries(es)) expect(v, `es ${k}`).not.toMatch(old.es);
  for (const [k, v] of Object.entries(en)) expect(v, `en ${k}`).not.toMatch(old.en);
  expect([es['nav.walk'], es['walk.nav'], es['walk.take'], es['walk.continue']]).toEqual(['Relato', 'El relato', 'Leer el relato', 'Seguir el relato ({n}/{total})']);
  expect([en['nav.walk'], en['walk.nav'], en['walk.take'], en['walk.continue']]).toEqual(['Story', 'The story', 'Read the story', 'Continue the story ({n}/{total})']);
  // Where the site describes itself, in both languages, and in the files that describe the project.
  const self = ['pages/about.md', 'walk/before-the-tree.md', 'walk/where-it-came-from.md'];
  for (const f of self) {
    expect(readFileSync(`src/content/pages/es/${f}`, 'utf8'), `es/${f}`).not.toMatch(old.es);
    expect(readFileSync(`src/content/pages/en/${f}`, 'utf8'), `en/${f}`).not.toMatch(old.en);
  }
  for (const f of ['README.md', 'CITATION.cff', '.zenodo.json']) {
    const prose = readFileSync(f, 'utf8').replace(/`[^`]*`|\([^)]*\.png\)/g, '');
    expect(prose, f).not.toMatch(old.en);
  }
  expect(readFileSync('README.es.md', 'utf8').replace(/`[^`]*`|\([^)]*\.png\)/g, ''), 'README.es.md').not.toMatch(old.es);
});
