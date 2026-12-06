// Shared by the build tests: the builds made once by setup.ts, and helpers that read a built page.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, inject } from 'vitest';

export type BuildName = 'fixtures-production' | 'fixtures-preview' | 'real-preview' | 'real-production';
export type Build = { dir: string; status: number | null; output: string };

declare module 'vitest' {
  export interface ProvidedContext {
    builds: Record<BuildName, Build>;
  }
}

export const builds = inject('builds');
// A fixtures build that failed fails every test that reads it, with the build's own output.
function fixtures(name: 'fixtures-production' | 'fixtures-preview') {
  const b = builds[name];
  if (b.status !== 0) throw new Error(`astro build (${name}) failed with status ${b.status}\n${b.output}`);
  return b.dir;
}
export const outs: Record<'production' | 'preview', string> = {
  get production() { return fixtures('fixtures-production'); },
  get preview() { return fixtures('fixtures-preview'); },
};

export const read = (m: 'production' | 'preview', p: string) => readFileSync(join(outs[m], p), 'utf8');
export const html = (p: string) => read('production', p);
export const exists = (p: string) => existsSync(join(outs.production, p));
export const htmlPreview = (p: string) => read('preview', p);
export const existsPreview = (p: string) => existsSync(join(outs.preview, p));
// An attribute value with its HTML entities decoded.
export const decode = (v: string) => {
  const ents: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'", '#x27': "'" };
  return v.replace(/&(quot|amp|lt|gt|#39|#x27);/g, (_, e) => ents[e]);
};
// The JSON in the first data-<name> attribute of a page, decoded.
export function dataAttr(h: string, name: string) {
  const m = h.match(new RegExp(`data-${name}="([^"]*)"`));
  if (!m) throw new Error(`no data-${name} attribute`);
  return JSON.parse(decode(m[1]));
}

// A chapter's section ids, in page order.
export const order = (h: string) => [...h.matchAll(/data-section="([^"]+)"/g)].map((m) => m[1]);
// The visual a chapter section carries, parsed.
export function visualOf(h: string, section: string) {
  const m = h.match(new RegExp(`data-section="${section}"[^>]*data-visual="([^"]*)"`));
  if (!m) throw new Error(`no data-visual on section ${section}`);
  return JSON.parse(decode(m[1]));
}
// The scenes in a chapter's pane, in page order.
export const scenes = (h: string) => [...h.matchAll(/<div[^>]*\bdata-scene="([a-z]+)"/g)].map((m) => m[1]);
// The unfold scene's steps, each with the attributes of the SVG elements it draws, by class (unfold-vessel, unfold-path, …).
export function unfoldLayers(h: string) {
  const attrs = (tag: string) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  return h.split(/<div class="unfold-step[^"]*" data-step="/).slice(1).map((s) => {
    const svg = s.slice(0, s.indexOf('</svg>'));
    const els = (cls: string) => [...svg.matchAll(/<(?:circle|line|path|rect)\b[^>]*>/g)].map((m) => attrs(m[0]))
      .filter((a) => (a.class ?? '').split(' ').includes(cls));
    return { n: Number(/^\d+/.exec(s)![0]), els };
  });
}
// The sentinel that marks the end of the walk (the inlined stylesheet also names the attribute).
export const END = /<div[^>]*\bdata-walk-end\b/;
// The walk's progress dots on a chapter page.
export function dots(h: string) {
  const ol = h.match(/<ol[^>]*class="walk-dots"[^>]*>([\s\S]*?)<\/ol>/);
  if (!ol) throw new Error('no progress dots');
  return [...ol[1].matchAll(/<a\b([^>]*)>/g)].map(([, a]) => ({
    href: a.match(/href="([^"]*)"/)?.[1], label: a.match(/aria-label="([^"]*)"/)?.[1], current: /aria-current="page"/.test(a),
  }));
}

export function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? htmlFiles(join(dir, d.name)) : d.name.endsWith('.html') ? [join(dir, d.name)] : []);
}
export function nodeAndAboutPages(m: 'production' | 'preview'): string[] {
  return ['es/arbol', 'en/tree', 'es/acerca', 'en/about', 'es/fuentes', 'en/sources'].flatMap((d) => (existsSync(join(outs[m], d)) ? htmlFiles(join(outs[m], d)) : []));
}

// The inline theme scripts of a page: no src, not a module, and about the stored theme.
export const themeScripts = (h: string) => [...h.matchAll(/<script(?![^>]*\b(?:src|type)=)[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).filter((c) => c.includes('tol:theme'));

export function filesWith(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? filesWith(join(dir, d.name), ext) : d.name.endsWith(ext) ? [join(dir, d.name)] : []);
}

// Temporary directories made by a test file; it removes them with removeTmp() in its afterAll.
const dirs: string[] = [];
export const mkTmp = () => { const d = mkdtempSync(join(tmpdir(), 'tol-err-')); dirs.push(d); return d; };
export const removeTmp = () => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); };

/** Builds the fixtures site (preview mode) with the given changes to its content, layouts or images; returns the output. */
export function buildWith(change: (content: string, layouts: string, images: string) => void, mode: 'production' | 'preview' = 'preview'): { status: number | null; out: string; outDir: string } {
  const [content, layouts, images, outDir] = [mkTmp(), mkTmp(), mkTmp(), mkTmp()];
  cpSync('tests/fixtures/content', content, { recursive: true });
  cpSync('tests/fixtures/layouts', layouts, { recursive: true });
  cpSync('tests/fixtures/images', images, { recursive: true });
  change(content, layouts, images);
  const r = spawnSync('npx', ['astro', 'build'], {
    encoding: 'utf8',
    env: { ...process.env, TOL_CONTENT_DIR: content, TOL_LAYOUTS_DIR: layouts, TOL_IMAGES_DIR: images, TOL_MODE: mode, TOL_OUT_DIR: outDir },
  });
  return { status: r.status, out: `${r.stderr}\n${r.stdout}`, outDir };
}

// The CSS a built page uses: its inlined <style> blocks and the stylesheets it links, read from the build in `outDir`.
export function cssOf(h: string, outDir: string) {
  const inline = [...h.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const linked = [...h.matchAll(/<link\b[^>]*>/g)].map((m) => m[0])
    .filter((tag) => /\brel="stylesheet"/.test(tag))
    .map((tag) => readFileSync(join(outDir, /\bhref="([^"]+)"/.exec(tag)![1]), 'utf8'));
  return [...inline, ...linked].join('\n');
}

/**
 * Ruling R37: the unfold scene draws its vessels on the Gra's tree (gra.json), and at the repair step (5), where it draws
 * the channels, four of them end at Da'at's point (ז ח ט י) and one runs through it (ב). So on a built page the scene
 * draws Da'at there, and only there, as the tree draws it: one unfilled circle with a dashed stroke, a little smaller
 * than a vessel. The vessels stay ten. `outDir` is the build the page comes from, for the CSS it loads.
 */
export function expectDaatWhereChannelsMeet(h: string, outDir: string) {
  const layers = unfoldLayers(h);
  expect(layers.map((l) => l.n)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  for (const l of layers) expect(l.els('unfold-daat'), `step ${l.n}`).toHaveLength(l.n === 5 ? 1 : 0);
  const repair = layers[5];
  expect(repair.els('unfold-vessel')).toHaveLength(10);
  const [daat] = repair.els('unfold-daat');
  expect(daat.class, 'Da’at is drawn as a vessel').toBe('unfold-daat');
  expect(daat.fill, 'Da’at is filled').toBeUndefined();
  const [x, y, r] = [Number(daat.cx), Number(daat.cy), Number(daat.r)];
  expect(r).toBeGreaterThan(0);
  expect(r).toBeLessThan(Number(repair.els('unfold-vessel')[0].r));
  const paths = repair.els('unfold-path').map((p) => [[Number(p.x1), Number(p.y1)], [Number(p.x2), Number(p.y2)]] as const);
  expect(paths).toHaveLength(22);
  const at = ([px, py]: readonly [number, number]) => Math.hypot(px - x, py - y) < 0.05;
  const ending = paths.filter(([a, b]) => at(a) || at(b));
  const through = paths.filter(([a, b]) => !at(a) && !at(b)
    && Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) < 0.5
    && Math.min(a[1], b[1]) < y && y < Math.max(a[1], b[1]));
  expect(ending, "channels ending at Da'at (ז ח ט י)").toHaveLength(4);
  expect(through, "channels through Da'at (ב)").toHaveLength(1);
  // The tree's style (tree.css), as the built page loads it: no fill, and a dash pattern of lengths above zero (a
  // pattern of zeros, or none, draws a solid line).
  const rule = /\.unfold-daat\s*\{([^}]*)\}/.exec(cssOf(h, outDir))?.[1] ?? '';
  expect(rule, 'no .unfold-daat rule in the CSS the page loads').toMatch(/fill:\s*none/);
  const dash = (/stroke-dasharray:\s*([^;}]+)/.exec(rule)?.[1] ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  expect(dash.length, 'Da’at’s stroke has no dash pattern').toBeGreaterThan(0);
  for (const d of dash) expect(d, `stroke-dasharray: ${dash.join(' ')}`).toBeGreaterThan(0);
}
