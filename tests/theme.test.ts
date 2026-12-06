import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import en from '../src/i18n/en.json';
import es from '../src/i18n/es.json';

const tokens = readFileSync('src/styles/tokens.css', 'utf8');

test('tokens.css has no prefers-color-scheme block', () => expect(tokens).not.toMatch(/prefers-color-scheme/));
test('no stylesheet has its own prefers-color-scheme rule', () => {
  for (const f of readdirSync('src/styles')) expect(readFileSync(join('src/styles', f), 'utf8'), f).not.toMatch(/prefers-color-scheme/);
});
test('every colour token is declared once, with light-dark()', () => {
  const decls = [...tokens.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)];
  const colours = decls.filter(([, name, v]) => /#[0-9a-f]{3,8}\b/i.test(v) || /^light-dark\(/.test(v) || (/^(?:bg|surface|ink|ink-2|rule|path|node-)/.test(name.slice(2))));
  expect(colours.length).toBeGreaterThan(20);
  for (const [, name, v] of colours) expect(v, name).toMatch(/^light-dark\(\s*#[0-9a-f]{6}\s*,\s*#[0-9a-f]{6}\s*\)$/i);
  const names = decls.map((d) => d[1]);
  expect(new Set(names).size).toBe(names.length);
  expect(tokens).not.toMatch(/^\s*--[\w-]+:\s*#/m);
});
test('the colour scheme follows the system unless a theme is chosen', () => {
  expect(tokens).toMatch(/:root\s*\{[^}]*color-scheme:\s*light dark/);
  expect(tokens).toMatch(/:root\[data-theme='light'\]\s*\{\s*color-scheme:\s*light;?\s*\}/);
  expect(tokens).toMatch(/:root\[data-theme='dark'\]\s*\{\s*color-scheme:\s*dark;?\s*\}/);
});
test('LangSwitch is gone, with its CSS', () => {
  expect(existsSync('src/components/LangSwitch.astro')).toBe(false);
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  for (const f of walk('src').filter((f) => /\.(astro|ts|css)$/.test(f))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/LangSwitch|nav:has\(> a\[hreflang\]\)/);
});
test('the header strings exist in both languages', () => {
  for (const k of ['lang.code', 'theme.dark']) { expect(es).toHaveProperty(k); expect(en).toHaveProperty(k); }
  expect(en['lang.code']).toBe('ES');
  expect(es['lang.code']).toBe('EN');
  expect(en['theme.dark']).toBe('Dark theme');
  expect(es['theme.dark']).toBe('Tema oscuro');
});
// A passage quoted in its own language is followed by its translation, set in italics: under Hebrew (Jossi, 2026-12-05)
// and under French, English or Latin alike (Task 9a). The quoted passage names its language; the translation does not.
// A blockquote in Spanish, the reader's language (the Zohar block's passage), is no quote in another language, so the
// blockquote after it stays upright (Task 9a review, Minor 15).
test('the translation right after a quoted passage that names its language is set in italics, whatever the language', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  expect(css).toMatch(/(^|[\s,}])blockquote\[lang\]:not\(\[lang=(['"])es\2\]\)\s*\+\s*blockquote\s*\{\s*font-style:\s*italic;?\s*\}/m);
});
