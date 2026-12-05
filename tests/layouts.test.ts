import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { loadLayout, validateLayout, type Layout, type LetterId, type SefirahId } from '../src/lib/layouts';
import { LENSES, layoutForLens } from '../src/lib/lenses';
import names from '../src/data/names.json';
import sefirot from '../src/data/sefirot.json';
import letters from '../src/data/letters.json';
import { t } from '../src/lib/i18n';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const realKircher = readJson('src/data/layouts/kircher.json') as Layout;
const fixtureKircher = readJson('tests/fixtures/layouts/kircher.json') as Layout;
const fixtureGra = readJson('tests/fixtures/layouts/gra.json') as Layout;
const kircher = loadLayout('kircher')!;
const path = (l: Layout, letter: LetterId) => l.paths.find((p) => p.letter === letter)!;
const clone = (): Layout => structuredClone(kircher);

const saved = { dir: process.env.TOL_LAYOUTS_DIR, mode: process.env.TOL_MODE };
let emptyDir = '';
beforeEach(() => { emptyDir = mkdtempSync(join(tmpdir(), 'tol-empty-')); });
afterEach(() => {
  rmSync(emptyDir, { recursive: true, force: true });
  for (const [k, v] of [['TOL_LAYOUTS_DIR', saved.dir], ['TOL_MODE', saved.mode]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe('kircher', () => {
  test('is valid', () => expect(validateLayout(kircher)).toEqual([]));
  test('spot checks', () => {
    expect(path(kircher, 'aleph')).toMatchObject({ from: 'keter', to: 'hokhmah', attribution: 'air', tarot: 'fool' });
    expect(path(kircher, 'tav')).toMatchObject({ from: 'yesod', to: 'malkhut', attribution: 'saturn', tarot: 'world' });
    expect(path(kircher, 'qof')).toMatchObject({ from: 'netzah', to: 'malkhut', attribution: 'pisces', tarot: 'moon' });
  });
  test('geometry', () => {
    expect(kircher.nodes.keter).toEqual([0.5, 0.08]);
    expect(kircher.nodes.daat).toEqual([0.5, 0.29]);
    expect(kircher.nodes.malkhut).toEqual([0.5, 0.92]);
    expect(kircher.nodes.hokhmah).toEqual([0.78, 0.185]);
    expect(kircher.nodes.binah).toEqual([0.22, 0.185]);
  });
});

describe('fixtures', () => {
  test('fixture gra is valid', () => expect(validateLayout(fixtureGra)).toEqual([]));
  test('fixture kircher equals the real one', () => expect(fixtureKircher).toEqual(realKircher));
  test('fixture gra permutes five letters and leaves the rest', () => {
    const moved = fixtureGra.paths.filter((p) => {
      const k = path(fixtureKircher, p.letter);
      return k.from !== p.from || k.to !== p.to;
    }).map((p) => p.letter).sort();
    expect(moved).toEqual(['he', 'het', 'tet', 'vav', 'zayin']);
    expect(path(fixtureGra, 'he')).toMatchObject({ from: 'binah', to: 'tiferet', attribution: 'aries' });
    expect(path(fixtureGra, 'bet')).toEqual(path(fixtureKircher, 'bet'));
    expect(fixtureGra.source.locus).toMatch(/fixture/i);
  });
});

describe('loadLayout', () => {
  test('reads from TOL_LAYOUTS_DIR', () => {
    process.env.TOL_LAYOUTS_DIR = 'tests/fixtures/layouts';
    expect(loadLayout('gra')).toEqual(fixtureGra);
  });
  test('returns null when the file is absent', () => {
    process.env.TOL_LAYOUTS_DIR = emptyDir;
    expect(loadLayout('gra')).toBeNull();
  });
});

describe('loadLayout validates what it reads', () => {
  const write = (name: string, v: unknown) => { process.env.TOL_LAYOUTS_DIR = emptyDir; writeFileSync(join(emptyDir, `${name}.json`), JSON.stringify(v)); };
  test('a broken file throws an error that names the file and says what is wrong', () => {
    const l = clone(); l.paths.pop(); l.id = 'gra';
    write('gra', l);
    expect(() => loadLayout('gra')).toThrow(/gra\.json[\s\S]*22/);
  });
  test('a file whose id is another layout’s throws', () => {
    write('gra', kircher);
    expect(() => loadLayout('gra')).toThrow(/gra\.json[\s\S]*kircher/);
  });
  test('a file with no paths throws a clear error, not a TypeError', () => {
    const { paths: _p, ...rest } = clone();
    write('gra', { ...rest, id: 'gra' });
    expect(() => loadLayout('gra')).toThrow(/gra\.json[\s\S]*paths/);
    expect(() => loadLayout('gra')).not.toThrow(TypeError);
  });
  test('a file that is not JSON throws, naming the file', () => {
    process.env.TOL_LAYOUTS_DIR = emptyDir; writeFileSync(join(emptyDir, 'gra.json'), '{ nope');
    expect(() => loadLayout('gra')).toThrow(/gra\.json/);
  });
  test('an attribution or tarot with no i18n key in both languages throws', () => {
    const a = { ...clone(), id: 'gra' as const }; path(a, 'aleph').attribution = 'air'; path(a, 'aleph').tarot = 'no-such-card';
    write('gra', a);
    expect(() => loadLayout('gra')).toThrow(/tarot\.no-such-card/);
  });
  test('the shipped and fixture layouts load', () => {
    expect(loadLayout('kircher')).toEqual(realKircher);
    process.env.TOL_LAYOUTS_DIR = 'tests/fixtures/layouts';
    expect(loadLayout('gra')).toEqual(fixtureGra);
  });
});

describe('validateLayout', () => {
  test('missing paths is reported, not thrown', () => {
    const l = clone(); delete (l as Partial<Layout>).paths;
    expect(validateLayout(l)).toContainEqual(expect.stringMatching(/paths/));
  });
  test('missing i18n keys are reported once per language', () => {
    const l = clone(); path(l, 'aleph').tarot = 'nope';
    expect(validateLayout(l)).toEqual(expect.arrayContaining([expect.stringMatching(/tarot\.nope.*\bes\b/), expect.stringMatching(/tarot\.nope.*\ben\b/)]));
  });
  test('duplicate letter', () => {
    const l = clone(); l.paths[1] = { ...l.paths[1], letter: 'aleph' };
    expect(validateLayout(l)).toContainEqual(expect.stringMatching(/aleph.*twice/));
  });
  test('wrong path count', () => {
    const l = clone(); l.paths.pop();
    expect(validateLayout(l)).toContainEqual(expect.stringMatching(/22/));
  });
  test('mother letter with a planet', () => {
    const l = clone(); path(l, 'aleph').attribution = 'mercury';
    expect(validateLayout(l)).not.toEqual([]);
  });
  test('double letter with a sign', () => {
    const l = clone(); path(l, 'bet').attribution = 'aries';
    expect(validateLayout(l)).not.toEqual([]);
  });
  test('simple letter with an element', () => {
    const l = clone(); path(l, 'he').attribution = 'fire';
    expect(validateLayout(l)).not.toEqual([]);
  });
  test('path to daat', () => {
    const l = clone(); path(l, 'aleph').to = 'daat';
    expect(validateLayout(l)).not.toEqual([]);
  });
  test('repeated endpoint pair, in either direction', () => {
    const l = clone(); const b = path(l, 'bet'); b.from = 'hokhmah'; b.to = 'keter';
    expect(validateLayout(l)).toContainEqual(expect.stringMatching(/pair|twice|repeat/i));
  });
  test('missing node coordinates', () => {
    const l = clone(); delete (l.nodes as Partial<Record<SefirahId, unknown>>).daat;
    expect(validateLayout(l)).not.toEqual([]);
  });
  test('a source or attributions source that is not a registry id', () => {
    expect(validateLayout({ ...kircher, source: { work: 'Kircher' } })).toContainEqual(expect.stringMatching(/source\.work "Kircher" is not a work id/));
    expect(validateLayout({ ...kircher, attributions_source: { work: '777' } })).toContainEqual(expect.stringMatching(/attributions_source\.work "777" is not a work id/));
  });
  test('no source', () => expect(validateLayout({ ...kircher, source: { work: '' } })).not.toEqual([]));
});

describe('lenses', () => {
  test('LENSES', () => expect([...LENSES]).toEqual(['jewish', 'inner', 'western']));
  test('western is always kircher', () => expect(layoutForLens('western')).toBe('kircher'));
  test('with gra present, jewish and inner use it', () => {
    process.env.TOL_LAYOUTS_DIR = 'tests/fixtures/layouts';
    expect(layoutForLens('jewish')).toBe('gra');
    expect(layoutForLens('inner')).toBe('gra');
  });
  test('without gra: preview falls back to kircher', () => {
    process.env.TOL_LAYOUTS_DIR = emptyDir;
    process.env.TOL_MODE = 'preview';
    expect(layoutForLens('jewish')).toBe('kircher');
  });
  test('without gra: production throws', () => {
    process.env.TOL_LAYOUTS_DIR = emptyDir;
    process.env.TOL_MODE = 'production';
    expect(() => layoutForLens('inner')).toThrow('src/data/layouts/gra.json missing (Plan 2)');
  });
});

describe('data', () => {
  test('names cover every sefirah and letter in both languages', () => {
    const missing: string[] = [];
    const n = names as Record<string, Record<'es' | 'en', { name?: string; slug?: string }>>;
    for (const id of [...sefirot.map((s) => s.id), ...letters.map((l) => l.id)])
      for (const lang of ['es', 'en'] as const)
        if (!n[id]?.[lang]?.name || !n[id]?.[lang]?.slug) missing.push(`${id}.${lang}`);
    expect(missing).toEqual([]);
  });
  test('sefirot and letters', () => {
    expect(sefirot).toHaveLength(11);
    expect(letters).toHaveLength(22);
    expect(letters.filter((l) => l.class === 'mother').map((l) => l.id)).toEqual(['aleph', 'mem', 'shin']);
    expect(letters.filter((l) => l.class === 'double')).toHaveLength(7);
    expect(letters.filter((l) => l.class === 'simple')).toHaveLength(12);
  });
  test('slugs are unique per language and ASCII', () => {
    for (const lang of ['es', 'en'] as const) {
      const slugs = Object.values(names).map((v) => v[lang].slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const s of slugs) expect(s).toMatch(/^[a-z]+$/);
    }
  });
  test('every attribution and tarot id has a display name in both languages', () => {
    for (const p of kircher.paths) for (const lang of ['es', 'en'] as const) {
      expect(t(lang, `attr.${p.attribution}`)).toBeTruthy();
      expect(t(lang, `tarot.${p.tarot}`)).toBeTruthy();
    }
  });
});
