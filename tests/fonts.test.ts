// The type system (Claude design, 2026-12-06): EB Garamond for all text, Frank Ruhl Libre for Hebrew, both self-hosted.
// Source Serif 4 and Inter, the faces before it, are named nowhere.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { expect, test } from 'vitest';

const TEXT = new Set(['.css', '.astro', '.ts', '.mjs', '.json', '.md', '.txt', '.html', '.svg']);
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  return statSync(p).isDirectory() ? walk(p) : TEXT.has(extname(p)) ? [p] : [];
});

test('the tokens name the two faces as the design does', () => {
  const tokens = readFileSync('src/styles/tokens.css', 'utf8');
  expect(tokens).toContain(`--font-text: 'EB Garamond', Garamond, Georgia, serif;`);
  expect(tokens).toContain(`--font-hebrew: 'Frank Ruhl Libre', 'Times New Roman', serif;`);
});

test('no source, script or public file names Source Serif 4 or Inter', () => {
  const old = /Source Serif|source-serif|['"]Inter['"]|inter-latin/;
  for (const f of ['src', 'scripts', 'public'].flatMap(walk)) expect(readFileSync(f, 'utf8'), f).not.toMatch(old);
});

test('every font file in public/fonts has its OFL licence beside it, and only the two faces are there', () => {
  const files = readdirSync('public/fonts');
  const faces = new Set(files.filter((f) => f.endsWith('.woff2')).map((f) => f.replace(/-(?:latin|latin-ext|hebrew)-wght-(?:normal|italic)\.woff2$/, '')));
  expect([...faces].sort()).toEqual(['eb-garamond', 'frank-ruhl-libre']);
  for (const face of faces) expect(files).toContain(`OFL-${face}.txt`);
});
