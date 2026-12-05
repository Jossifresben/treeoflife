import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

const outs: Record<'production' | 'preview', string> = {
  production: mkdtempSync(join(tmpdir(), 'tol-prod-')),
  preview: mkdtempSync(join(tmpdir(), 'tol-prev-')),
};

function build(mode: 'production' | 'preview') {
  const r = spawnSync('npx', ['astro', 'build'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      TOL_CONTENT_DIR: 'tests/fixtures/content',
      TOL_LAYOUTS_DIR: 'tests/fixtures/layouts',
      TOL_MODE: mode,
      TOL_OUT_DIR: outs[mode],
    },
  });
  if (r.status !== 0) throw new Error(`astro build (${mode}) failed with status ${r.status}\n${r.stderr}\n${r.stdout}`);
}
const read = (m: 'production' | 'preview', p: string) => readFileSync(join(outs[m], p), 'utf8');
const html = (p: string) => read('production', p);
const exists = (p: string) => existsSync(join(outs.production, p));
const htmlPreview = (p: string) => read('preview', p);
const existsPreview = (p: string) => existsSync(join(outs.preview, p));

beforeAll(() => { build('production'); build('preview'); }, 600_000);
afterAll(() => { for (const d of Object.values(outs)) rmSync(d, { recursive: true, force: true }); });

describe('production', () => {
  test('root page offers both languages without JS', () =>
    expect(html('index.html')).toMatch(/<noscript>[\s\S]*href="\/es\/"[\s\S]*href="\/en\/"/));
  test('root page redirects by browser language', () => expect(html('index.html')).toContain('location.replace'));
  test('draft page absent', () => expect(exists('es/arbol/tiferet/index.html')).toBe(false));
  test('half-approved pair absent', () => {
    expect(exists('es/arbol/guevura/index.html')).toBe(false);
    expect(exists('en/tree/gevurah/index.html')).toBe(false);
  });
  test('html lang matches', () => {
    expect(html('en/tree/chesed/index.html')).toContain('<html lang="en"');
    expect(html('es/arbol/jesed/index.html')).toContain('<html lang="es"');
  });
  test('lens routes exist; missing lens does not', () => {
    expect(exists('es/arbol/jesed/interior/index.html')).toBe(true);
    expect(exists('en/tree/chesed/inner/index.html')).toBe(true);
    expect(exists('en/tree/aleph/western/index.html')).toBe(true);
    expect(exists('es/arbol/jesed/occidental/index.html')).toBe(false);
  });
  test('es and en chapters with the same slug both build', () => {
    expect(html('es/camino/walk-1/index.html')).toContain('Chapter walk-1 es');
    expect(html('en/walk/walk-1/index.html')).toContain('Chapter walk-1 en');
  });
  test('chapter lists its sections in order', () => {
    const h = html('en/walk/walk-1/index.html');
    expect(h.indexOf('Section w1-a en')).toBeGreaterThan(-1);
    expect(h.indexOf('Section w1-b en')).toBeGreaterThan(h.indexOf('Section w1-a en'));
  });
  test('chapter with a half-approved section is absent', () => {
    expect(exists('es/camino/walk-2/index.html')).toBe(false);
    expect(exists('en/walk/walk-2/index.html')).toBe(false);
  });
  test('about routes at its front-matter slug', () => {
    expect(html('es/acerca/index.html')).toContain('About es');
    expect(html('en/about/index.html')).toContain('About en');
  });
  test('home stub has the tree slot', () => {
    expect(html('es/index.html')).toContain('Árbol de la Vida');
    expect(html('en/index.html')).toContain('data-tree-slot');
  });
  test('language switch links to the same page in the other language', () => {
    expect(html('en/tree/chesed/index.html')).toContain('href="/es/arbol/jesed/"');
    expect(html('es/arbol/jesed/interior/index.html')).toContain('href="/en/tree/chesed/inner/"');
    expect(html('es/camino/walk-1/index.html')).toContain('href="/en/walk/walk-1/"');
    expect(html('es/acerca/index.html')).toContain('href="/en/about/"');
  });
  test('approved pages carry no draft banner', () => expect(html('en/tree/chesed/index.html')).not.toContain('data-draft'));
  test('no script outside the root page', () => {
    expect(html('en/tree/chesed/index.html')).not.toContain('<script');
    expect(html('es/index.html')).not.toContain('<script');
  });
});

describe('preview', () => {
  test('draft page present with banner', () => expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('data-draft'));
  test('half-approved pair present', () => {
    expect(existsPreview('es/arbol/guevura/index.html')).toBe(true);
    expect(existsPreview('en/tree/gevurah/index.html')).toBe(true);
  });
  test('chapter with a draft section is present and lists it', () => {
    expect(htmlPreview('en/walk/walk-2/index.html')).toContain('Section w2-a en');
  });
  test('language switch pairs draft pages', () =>
    expect(htmlPreview('es/arbol/tiferet/index.html')).toContain('href="/en/tree/tiferet/"'));
});
