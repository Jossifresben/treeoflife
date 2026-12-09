// The real content (src/content/pages), built in preview mode by setup.ts with no TOL_CONTENT_DIR or TOL_LAYOUTS_DIR:
// it builds, every primary citation in it has an excerpt, and the walk's chapters (Plan 2a, Tasks 5, 6, 10a, 10b; chapter 5 plan).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import gra from '../../src/data/layouts/gra.json';
import letters from '../../src/data/letters.json';
import sefirot from '../../src/data/sefirot.json';
import { excerptPath, missingExcerpts } from '../../src/lib/excerpts';
import { workById } from '../../src/lib/works';
import type { Layout } from '../../src/lib/layouts';
import { glyphPoints } from '../../src/lib/tree-geometry';
import { entries } from '../helpers/content';
import { builds, expectDaatWhereChannelsMeet, order, scenes, visualOf } from './helpers';

describe('the real content: the walk', () => {
  const outDir = builds['real-preview'].dir;
  const NAMES = 'ten-lights-names';

  test('builds in preview mode, and every primary citation in it has an excerpt', () => {
    expect(builds['real-preview'].status, builds['real-preview'].output).toBe(0);
    expect(missingExcerpts(entries().map((e) => ({ sources: e?.sources ?? [] })), (p) => existsSync(p))).toEqual([]);
  });

  // Chapters 1, 2 and 3 (Tasks 5, 6 and 10a of Plan 2a): each page exists and lists its sections by their `order`, read
  // from the files; chapter 1 has at least three, chapter 2 at least four, chapter 3 three to five.
  test.each([
    ['antes-del-arbol', 'before-the-tree', 3, Infinity],
    ['diez-luces', 'ten-lights', 4, Infinity],
    ['veintidos-senderos', 'twenty-two-paths', 3, 5],
  ] as const)('es/relato/%s/ lists its sections in order', (slug, chapter, min, max) => {
    const page = join(outDir, `es/relato/${slug}/index.html`);
    expect(existsSync(page)).toBe(true);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === chapter)
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(min);
    expect(expected.length).toBeLessThanOrEqual(max);
    expect(order(readFileSync(page, 'utf8'))).toEqual(expected);
  });

  // Chapter 2 builds the tree up: each section's `show` keeps every sefirah the one before it showed and adds more.
  // It names sefirot only, so the paths stay hidden; it starts from Kéter and Maljut and ends with every sefirah but Dáat.
  // The last section, the hidden one, then shows the whole tree, paths and Dáat (Jossi, 2026-12-06: «we should show the
  // paths between the sephirots, and showing the hidden Da'at»): no `show`, and Dáat highlighted. One section adds no
  // sefirah: «Nombres en un versículo» (1 Crónicas 29:11), placed after the middle line (Jossi, 2026-12-09), keeps the
  // tree the middle line drew and lights the seven sefirot the verse names.
  test('es/relato/diez-luces/ shows the tree growing, sefirot only, from Kéter and Maljut, then the whole tree with Dáat', () => {
    const h = readFileSync(join(outDir, 'es/relato/diez-luces/index.html'), 'utf8');
    const ids = sefirot.map((s) => s.id);
    const sections = order(h);
    const last = visualOf(h, sections.at(-1)!) as { show?: string[]; highlight?: string[] };
    expect(sections.at(-1)).toBe('ten-lights-daat');
    expect(last.show).toBeUndefined();
    expect(last.highlight).toContain('daat');
    const shows = sections.slice(0, -1).map((id) => visualOf(h, id).show as string[] | undefined);
    expect(shows.length).toBeGreaterThanOrEqual(3);
    shows.forEach((s, i) => {
      expect(s, `section ${i + 1} has no show list`).toBeDefined();
      for (const id of s!) expect(ids, `section ${i + 1} shows "${id}", not a sefirah`).toContain(id);
      if (i > 0) {
        if (sections[i] !== NAMES) expect(s!.length, `section ${i + 1} adds no sefirah`).toBeGreaterThan(shows[i - 1]!.length);
        expect(s, `section ${i + 1} drops a sefirah`).toEqual(expect.arrayContaining(shows[i - 1]!));
      }
    });
    expect([...shows[0]!].sort()).toEqual(['keter', 'malkhut']);
    expect([...shows.at(-1)!].sort()).toEqual(ids.filter((id) => id !== 'daat').sort());
  });

  // 1 Crónicas 29:11 names the seven lower sefirot, in the tree's order, as Cordovero reads it (Pardes Rimonim 1:8:4).
  test('es/relato/diez-luces/: «Nombres en un versículo» comes before the hidden one, keeps the drawing and lights the seven lower', () => {
    const h = readFileSync(join(outDir, 'es/relato/diez-luces/index.html'), 'utf8');
    const sections = order(h);
    expect(sections.at(-2)).toBe(NAMES);
    const names = visualOf(h, NAMES) as { show?: string[]; highlight?: string[] };
    const before = visualOf(h, sections.at(-3)!) as { show?: string[] };
    expect([...names.show!].sort()).toEqual([...before.show!].sort());
    expect([...names.highlight!].sort()).toEqual(['gevurah', 'hesed', 'hod', 'malkhut', 'netzah', 'tiferet', 'yesod']);
  });

  // Chapter 3 lights the paths as it names them, on the Gra's tree. Every section's visual is a tree on the Gra's layout
  // whose ids are sefirot or letters; it shows what it highlights; each path it shows joins two circles it shows, by
  // gra.json's wiring. The first section, «Treinta y dos», shows the whole tree (Jossi, 2026-12-06: «the diagram of the tree
  // needs to have the lines connecting the sephirots»); from the mothers on, the paths shown only grow, and end with all 22.
  // Each of Sefer Yetzirah's three classes (letters.json) is lit on its own in some section: the three mothers, the seven
  // doubles, the twelve simples. Every section draws each shown path's letter on its line (Jossi, 2026-12-06).
  test('es/relato/veintidos-senderos/ lights the paths as it names them: mothers, doubles, simples, then all 22', () => {
    const h = readFileSync(join(outDir, 'es/relato/veintidos-senderos/index.html'), 'utf8');
    const sefirotIds = sefirot.map((s) => s.id);
    const letterIds = letters.map((l) => l.id);
    const ends = new Map(gra.paths.map((p) => [p.letter, [p.from, p.to]]));
    const visuals = order(h).map((id) => ({ id, v: visualOf(h, id) as { kind: string; show?: string[]; highlight?: string[]; layout?: string } }));
    expect(visuals.length).toBeGreaterThanOrEqual(3);
    expect(visuals[0].v.show, `${visuals[0].id} hides part of the tree`).toBeUndefined();
    let before: string[] = [];
    for (const [i, { id, v }] of visuals.entries()) {
      expect(v.kind, id).toBe('tree');
      expect((v as { letters?: boolean }).letters, `${id} does not draw the letters`).toBe(true);
      expect(v.layout ?? 'gra', `${id} draws another tree`).toBe('gra');
      const show = v.show ?? [...sefirotIds, ...letterIds];
      for (const x of [...show, ...(v.highlight ?? [])]) expect([...sefirotIds, ...letterIds], `${id}: "${x}"`).toContain(x);
      for (const x of v.highlight ?? []) expect(show, `${id} highlights "${x}" but hides it`).toContain(x);
      const paths = show.filter((x) => letterIds.includes(x));
      for (const l of paths) for (const end of ends.get(l)!) expect(show, `${id} shows ${l} without ${end}`).toContain(end);
      if (i > 1) expect(paths, `${id} drops a path`).toEqual(expect.arrayContaining(before));
      before = paths;
    }
    expect([...before].sort()).toEqual([...letterIds].sort());
    for (const cls of ['mother', 'double', 'simple']) {
      const members = letters.filter((l) => l.class === cls).map((l) => l.id).sort();
      const lit = visuals.some(({ v }) => JSON.stringify((v.highlight ?? []).filter((x) => letterIds.includes(x)).sort()) === JSON.stringify(members));
      expect(lit, `no section lights the ${cls} letters on their own`).toBe(true);
    }
  });

  // Chapter 3 draws the letters: the tree's SVG carries each path's Hebrew letter (letters.json) on its line, at the spot
  // glyphPoints gives on the Gra's layout, the one the chapter draws.
  test('es/relato/veintidos-senderos/ carries each path\u2019s letter on its line', () => {
    const h = readFileSync(join(outDir, 'es/relato/veintidos-senderos/index.html'), 'utf8');
    const svg = h.match(/<svg class="tree-svg"[\s\S]*?<\/svg>/)![0];
    const at = glyphPoints(gra as Layout);
    for (const l of letters) {
      const path = svg.match(new RegExp(`<(?:a|g) class="path" data-id="${l.id}"[\\s\\S]*?</(?:a|g)>`));
      expect(path, l.id).not.toBeNull();
      const text = path![0].match(/<text class="glyph" lang="he" aria-hidden="true" x="([^"]+)" y="([^"]+)">([^<]+)<\/text>/);
      expect(text, `${l.id} has no letter`).not.toBeNull();
      expect(text![3]).toBe(l.glyph);
      expect([Number(text![1]), Number(text![2])].map((v) => Math.round(v))).toEqual(at[l.id as keyof typeof at].map((v) => Math.round(v)));
    }
  });

  // Chapter 3's citations: every primary work it cites has a locus with an excerpt on file. A section that draws paths
  // cites the Gra's figure, which the wiring follows (gra.json's `source`). The chapter cites each Sefer Yetzirah passage
  // gra.json takes the element, planet and sign of each letter from; and it cites neither Luria nor a Western work.
  test('es/relato/veintidos-senderos/ cites only loci with excerpts, the Gra’s figure wherever it draws paths, and the attributions’ passages', () => {
    const own = entries().filter((e) => e?.lang === 'es' && (e.id === 'twenty-two-paths' || (e.kind === 'section' && e.chapter === 'twenty-two-paths')));
    expect(own.length).toBeGreaterThanOrEqual(4);
    const sources = own.flatMap((e) => (e.sources ?? []).map((s) => ({ ...s, page: e.id })));
    for (const s of sources.filter((s) => workById(s.work).kind === 'primary')) {
      expect(s.locus, `${s.page}: ${s.work} has no locus`).toBeTruthy();
      expect(existsSync(excerptPath(s.work, s.locus!)), `${s.page}: no excerpt for ${s.work} ${s.locus}`).toBe(true);
    }
    const letterIds = letters.map((l) => l.id);
    const h = readFileSync(join(outDir, 'es/relato/veintidos-senderos/index.html'), 'utf8');
    for (const e of own.filter((e) => e.kind === 'section')) {
      const v = visualOf(h, e.id!) as { show?: string[] };
      if (!(v.show ?? letterIds).some((x) => letterIds.includes(x))) continue;
      expect(e.sources, `${e.id} draws paths but does not cite the Gra's figure`).toContainEqual(gra.source);
    }
    for (const s of gra.supports.filter((s) => s.work === gra.attributions_source.work))
      expect(sources.some((c) => c.work === s.work && c.locus === s.locus), `the chapter does not cite ${s.work} ${s.locus}`).toBe(true);
    expect(sources.filter((s) => s.work === 'etz-chaim' || workById(s.work).tradition === 'western')).toEqual([]);
  });

  // Chapter 4 (Task 10b of Plan 2a), «Cómo se despliega el mundo»: three to five sections, in `order`, and each one is a
  // step of the unfold scene. Seven steps and at most five sections, so the sections pass over some steps, but they go
  // forward only: from Ein Sof's light (step 0) to the four worlds (step 6). The pane holds that scene and no other.
  test('es/relato/como-se-despliega-el-mundo/ lists its sections in order, and they drive the unfold scene from step 0 to step 6', () => {
    const page = join(outDir, 'es/relato/como-se-despliega-el-mundo/index.html');
    expect(existsSync(page)).toBe(true);
    const h = readFileSync(page, 'utf8');
    expect(h).toMatch(/<h1[^>]*>Cómo se despliega el mundo<\/h1>/);
    const expected = entries()
      .filter((e) => e?.kind === 'section' && e.lang === 'es' && e.chapter === 'how-the-world-unfolds')
      .sort((a, b) => a.order! - b.order!)
      .map((e) => e.id);
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(expected.length).toBeLessThanOrEqual(5);
    expect(order(h)).toEqual(expected);
    const steps = order(h).map((id) => {
      const v = visualOf(h, id) as { kind: string; scene?: string; step?: number };
      expect({ kind: v.kind, scene: v.scene }, id).toEqual({ kind: 'scene', scene: 'unfold' });
      expect(Number.isInteger(v.step), `${id} names no step`).toBe(true);
      return v.step!;
    });
    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(6);
    steps.slice(1).forEach((s, i) => expect(s, `section ${i + 2} goes back`).toBeGreaterThan(steps[i]));
    expect(scenes(h)).toEqual(['unfold']);
  });

  // Chapter 4's citations: every primary work it cites has a locus with an excerpt on file, and every page is labelled
  // `later` with its period (Cordovero and Luria). The section on the repair step, where the scene draws the channels,
  // cites the Gra's figure, which the wiring follows (gra.json's `source`, ruling R37), and its text says so. The four
  // worlds' verse is quoted from the Hebrew excerpt and the Reina-Valera excerpt of Isaiah 43:7, as stored.
  test('es/relato/como-se-despliega-el-mundo/ cites only loci with excerpts, the Gra’s figure at the repair step, and Isaiah 43:7 as stored', () => {
    const own = entries().filter((e) => e?.lang === 'es' && (e.id === 'how-the-world-unfolds' || (e.kind === 'section' && e.chapter === 'how-the-world-unfolds')));
    expect(own.length).toBeGreaterThanOrEqual(4);
    for (const e of own) {
      expect(e.label, e.id).toBe('later');
      expect(e.period?.trim(), `${e.id} has no period`).toBeTruthy();
      for (const s of (e.sources ?? []).filter((s) => workById(s.work).kind === 'primary')) {
        expect(s.locus, `${e.id}: ${s.work} has no locus`).toBeTruthy();
        expect(existsSync(excerptPath(s.work, s.locus!)), `${e.id}: no excerpt for ${s.work} ${s.locus}`).toBe(true);
      }
    }
    const h = readFileSync(join(outDir, 'es/relato/como-se-despliega-el-mundo/index.html'), 'utf8');
    const repair = own.find((e) => e.kind === 'section' && visualOf(h, e.id!).step === 5);
    expect(repair, 'no section shows the repair step').toBeDefined();
    expect(repair!.sources, `${repair!.id} shows the channels but does not cite the Gra's figure`).toContainEqual(gra.source);
    const section = (id: string) => h.match(new RegExp(`<section[^>]*data-section="${id}"[\\s\\S]*?</section>`))?.[0] ?? '';
    // Read as text: «Gra» may carry its Who's who link (whos-who plan, Task 6).
    expect(section(repair!.id!).replace(/<[^>]+>/g, ''), `${repair!.id} does not say whose tree the channels follow`).toMatch(/canales[\s\S]*?árbol del Gra/);
    const verse = (work: string) => JSON.parse(readFileSync(excerptPath(work, 'Isaiah 43:7'), 'utf8')).text as string;
    const cites = (w: string) => own.some((e) => (e.sources ?? []).some((s) => s.work === w && s.locus === 'Isaiah 43:7'));
    expect(cites('tanakh-he') && cites('rv1909'), 'Isaiah 43:7 is not cited from both tanakh-he and rv1909').toBe(true);
    expect(h).toContain(`<blockquote lang="he" dir="rtl">${verse('tanakh-he')}</blockquote>`);
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(h).toMatch(new RegExp(`</blockquote>\\s*<blockquote>\\s*<p>${esc(verse('rv1909'))}</p>`));
  });

  // Ruling R37 on the real page: the chapter's unfold scene draws the Gra's tree, and at the repair step Da'at's dashed
  // circle sits where four channels end and one runs through.
  test('es/relato/como-se-despliega-el-mundo/ draws Da’at’s dashed circle at the repair step', () =>
    expectDaatWhereChannelsMeet(readFileSync(join(outDir, 'es/relato/como-se-despliega-el-mundo/index.html'), 'utf8'), outDir));
});
