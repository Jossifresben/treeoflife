import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { loadLayout, readLayout, requireLayout, validateLayout, type Layout, type LetterId, type SefirahId } from '../src/lib/layouts';
import { LENSES, layoutForLens } from '../src/lib/lenses';
import names from '../src/data/names.json';
import sefirot from '../src/data/sefirot.json';
import letters from '../src/data/letters.json';
import { t } from '../src/lib/i18n';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { workById } from '../src/lib/works';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const realKircher = readJson('src/data/layouts/kircher.json') as Layout;
const fixtureKircher = readJson('tests/fixtures/layouts/kircher.json') as Layout;
const fixtureGra = readJson('tests/fixtures/layouts/gra.json') as Layout;
const kircher = readLayout('kircher')!; // read whatever its status: kircher.json is a draft (R48)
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
  // The fixture is the real layout, approved, so the fixtures site builds in production (R48).
  test('fixture kircher equals the real one, but approved', () => {
    expect(fixtureKircher.status).toBe('approved');
    expect({ ...fixtureKircher, status: realKircher.status }).toEqual(realKircher);
  });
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
    expect(readLayout('kircher')).toEqual(realKircher);
    process.env.TOL_LAYOUTS_DIR = 'tests/fixtures/layouts';
    expect(loadLayout('gra')).toEqual(fixtureGra);
    expect(loadLayout('kircher')).toEqual(fixtureKircher);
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
  // The Gra's figure counts Da'at among the channel ends (the student's note on HebrewBooks 14435, p. 52); Kircher's does not.
  test('a path to daat is allowed on the Gra’s tree only', () => {
    const l = { ...clone(), id: 'gra' as const }; path(l, 'aleph').to = 'daat';
    expect(validateLayout(l)).toEqual([]);
  });
  test('each supporting passage names a registry work and a locus', () => {
    expect(validateLayout({ ...kircher, supports: [{ work: 'sefer-yetzirah', locus: '1:2', what: 'x' }] })).toEqual([]);
    expect(validateLayout({ ...kircher, supports: [{ work: 'Sefer Yetzirah', locus: '1:2', what: 'x' }] })).toContainEqual(expect.stringMatching(/supports\[0\]\.work "Sefer Yetzirah" is not a work id/));
    expect(validateLayout({ ...kircher, supports: [{ work: 'sefer-yetzirah', locus: ' ', what: 'x' }] })).toContainEqual(expect.stringMatching(/supports\[0\] has no locus/));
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
  // In production an approved Kircher layout is needed: the fixture's (the real one is a draft, R48).
  test('western is always kircher', () => {
    process.env.TOL_LAYOUTS_DIR = 'tests/fixtures/layouts';
    expect(layoutForLens('western')).toBe('kircher');
    process.env.TOL_MODE = 'preview';
    delete process.env.TOL_LAYOUTS_DIR;
    expect(layoutForLens('western')).toBe('kircher');
  });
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
    expect(() => layoutForLens('inner')).toThrow(/gra\.json missing \(Plan 2\)/);
  });
});

// Ruling R44: a layout carries its status. Production draws only an approved layout: a draft counts as absent, and the
// build fails naming the layout, as Plan 1 failed before gra.json existed. Preview draws the draft.
describe('the approval gate (R44)', () => {
  const write = (l: Layout) => { process.env.TOL_LAYOUTS_DIR = emptyDir; writeFileSync(join(emptyDir, `${l.id}.json`), JSON.stringify(l)); };
  test('a layout’s status is draft or approved, and nothing else', () => {
    expect(validateLayout({ ...kircher, status: 'draft' })).toEqual([]);
    const { status: _s, ...none } = kircher;
    expect(validateLayout(none as Layout)).toContainEqual(expect.stringMatching(/status/));
    expect(validateLayout({ ...kircher, status: 'pending' as Layout['status'] })).toContainEqual(expect.stringMatching(/status is "pending"/));
  });
  test('production treats a draft layout as absent and refuses it, naming the layout; preview draws it', () => {
    const draft = { ...clone(), id: 'gra' as const, status: 'draft' as const };
    write(draft);
    process.env.TOL_MODE = 'production';
    expect(readLayout('gra')).toEqual(draft);
    expect(loadLayout('gra')).toBeNull();
    for (const refuse of [() => requireLayout('gra'), () => layoutForLens('jewish'), () => layoutForLens('inner')])
      expect(refuse).toThrow(/gra\.json is a draft[\s\S]*the gra layout awaits approval/);
    process.env.TOL_MODE = 'preview';
    expect(loadLayout('gra')).toEqual(draft);
    expect(layoutForLens('jewish')).toBe('gra');
  });
  test('production refuses a draft Kircher layout for the Hermetic lens too', () => {
    write({ ...clone(), status: 'draft' });
    process.env.TOL_MODE = 'production';
    expect(() => layoutForLens('western')).toThrow(/kircher\.json is a draft[\s\S]*awaits approval/);
    process.env.TOL_MODE = 'preview';
    expect(layoutForLens('western')).toBe('kircher');
  });
  // R44, R48: a layout's status flips to approved only on Jossi's explicit word. The Gra's wiring rests on the R29 reading
  // of his figure, which awaits his confirmation; his sign-off of the 777 cells (ledger L193) covers the cells, not
  // Kircher's layout. So both shipped layouts are drafts, and the tests that need an approved layout use the fixtures.
  test('the shipped layouts: gra.json and kircher.json are drafts; the fixture layouts are approved', () => {
    expect(readJson('src/data/layouts/gra.json').status).toBe('draft');
    expect(readJson('src/data/layouts/kircher.json').status).toBe('draft');
    expect(readJson('tests/fixtures/layouts/gra.json').status).toBe('approved');
    expect(readJson('tests/fixtures/layouts/kircher.json').status).toBe('approved');
  });
  // I-3 of the final review: with the real data (no TOL_LAYOUTS_DIR) a production build can draw neither tree.
  test('production refuses the real gra.json and kircher.json with the named error, while they are drafts', () => {
    delete process.env.TOL_LAYOUTS_DIR;
    process.env.TOL_MODE = 'production';
    expect(loadLayout('gra')).toBeNull();
    expect(loadLayout('kircher')).toBeNull();
    expect(() => layoutForLens('jewish')).toThrow('src/data/layouts/gra.json is a draft (status: draft): the gra layout awaits approval');
    expect(() => layoutForLens('western')).toThrow('src/data/layouts/kircher.json is a draft (status: draft): the kircher layout awaits approval');
    process.env.TOL_MODE = 'preview';
    expect(layoutForLens('jewish')).toBe('gra');
    expect(layoutForLens('western')).toBe('kircher');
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

// Task 4 of Plan 2a, rulings R28–R30: the Gra's tree, read from his figure of the 22 letters (HebrewBooks 14435, p. 52).
describe('the Gra’s tree', () => {
  const gra = readLayout('gra')!;
  const excerpt = (work: string, locus: string) => JSON.parse(readFileSync(excerptPath(work, locus), 'utf8')) as Excerpt;
  const cited = () => [gra.source, ...(gra.supports ?? [])] as Array<{ work: string; locus?: string }>;
  const support = (work: string, locus: string) => {
    expect(gra.supports, `${work} ${locus} is among the layout's supports`).toContainEqual(expect.objectContaining({ work, locus }));
    return excerpt(work, locus).text;
  };
  const glyphOf = new Map(letters.map((l) => [l.glyph, l.id]));
  const pair = (a: string, b: string) => [a, b].sort().join('–');

  test('is shipped and passes validateLayout', () => {
    expect(gra).not.toBeNull();
    expect(validateLayout(gra)).toEqual([]);
  });
  test('its source is a primary work in the registry, cited at the figure’s page', () => {
    expect(workById(gra.source.work).kind).toBe('primary');
    expect(gra.source.locus).toBe('p. 52');
  });
  test('every letter appears once', () => {
    expect(gra.paths.map((p) => p.letter).sort()).toEqual(letters.map((l) => l.id).sort());
  });
  test('every passage it cites has an excerpt', () => {
    for (const s of cited()) {
      expect(s.locus, s.work).toBeTruthy();
      expect(existsSync(excerptPath(s.work, s.locus!)), `${s.work} ${s.locus}`).toBe(true);
    }
    // The attributions' work is cited, by locus, among the supports.
    expect(cited().map((s) => s.work)).toContain(gra.attributions_source!.work);
  });
  test('the figure’s excerpt is the model’s transcription of page 52 of the PDF the registry’s sha256 pins', () => {
    const e = excerpt(gra.source.work, gra.source.locus!);
    const route = workById(gra.source.work).retrieve as { route: string; url: string; pdf_url?: string; pdf_sha256: string };
    expect(route.route).toBe('scan');
    expect(e).toMatchObject({ page: 52, url: route.url, pdf_sha256: route.pdf_sha256 });
    // R31: Jossi's copy came from HebrewBooks by hand, and no download URL is known, so none is recorded.
    expect(route).not.toHaveProperty('pdf_url');
    expect(e).not.toHaveProperty('pdf_url');
    expect(e.transcription).toEqual({ by: 'model', note: 'punctuation spacing normalised' });
    expect(e.text).toContain('איך הם בקוי הספירות ואלכסונם');
    expect(e.text).toContain('בהחשב גם הדעת');
  });
  // Ruling R29: the figure read as A2 (Keter–Tiferet one channel through Da'at), Hokhmah on the viewer's right,
  // ת on the stem (docs/superpowers/review/gra-reading.md §5.2, the viewer's-right column).
  test('the wiring is the figure’s, as ruled', () => {
    const R29: Array<[LetterId, SefirahId, SefirahId]> = [
      ['shin', 'hokhmah', 'binah'], ['aleph', 'hesed', 'gevurah'], ['mem', 'netzah', 'hod'],
      ['bet', 'keter', 'tiferet'], ['resh', 'tiferet', 'yesod'], ['tav', 'yesod', 'malkhut'],
      ['he', 'keter', 'hokhmah'], ['vav', 'keter', 'binah'], ['gimel', 'hokhmah', 'hesed'], ['dalet', 'binah', 'gevurah'],
      ['zayin', 'hokhmah', 'daat'], ['het', 'binah', 'daat'], ['tet', 'daat', 'hesed'], ['yod', 'daat', 'gevurah'],
      ['kaf', 'hesed', 'netzah'], ['pe', 'gevurah', 'hod'], ['lamed', 'hesed', 'tiferet'], ['nun', 'gevurah', 'tiferet'],
      ['samekh', 'tiferet', 'netzah'], ['ayin', 'tiferet', 'hod'], ['tsadi', 'netzah', 'yesod'], ['qof', 'hod', 'yesod'],
    ];
    expect(Object.fromEntries(gra.paths.map((p) => [p.letter, pair(p.from, p.to)])))
      .toEqual(Object.fromEntries(R29.map(([l, a, b]) => [l, pair(a, b)])));
  });
  test('the figure’s second מ, beside the stem, is recorded as unexplained', () => expect(gra.note).toMatch(/second מ[\s\S]*unexplained/));
  test('the note says who made the reading: a model, Jossi’s side choice, and R29’s rulings awaiting his confirmation', () => {
    expect(gra.note).toMatch(/read by a model/);
    expect(gra.note).toMatch(/viewer's right is the choice of Jossi Fresco/);
    expect(gra.note).toMatch(/R29[\s\S]*await his confirmation/);
  });

  // The Hebrew of the texts, as the tests read it. Sefirot as the Gra's commentary names them.
  const SEFIRAH_HE: Record<string, SefirahId> = {
    'כתר': 'keter', 'חכמה': 'hokhmah', 'בינה': 'binah', 'חסד': 'hesed', 'גבורה': 'gevurah', 'ת"ת': 'tiferet',
    'נצח': 'netzah', 'הוד': 'hod', 'יסוד': 'yesod', 'מלכות': 'malkhut',
  };
  const ATTR_HE: Record<string, string> = {
    'רוח': 'air', 'מים': 'water', 'אש': 'fire',
    'לבנה': 'moon', 'מאדים': 'mars', 'חמה': 'sun', 'נוגה': 'venus', 'כוכב': 'mercury', 'שבתאי': 'saturn', 'צדק': 'jupiter',
    'טלה': 'aries', 'שור': 'taurus', 'תאומים': 'gemini', 'סרטן': 'cancer', 'אריה': 'leo', 'בתולה': 'virgo',
    'מאזנים': 'libra', 'עקרב': 'scorpio', 'קשת': 'sagittarius', 'גדי': 'capricorn', 'דלי': 'aquarius', 'דגים': 'pisces',
  };
  const hagra = () => support('gra-on-sefer-yetzirah', '5:2:4');

  test('the three mothers lie on the three horizontals, as HaGra 5:2:4 and Sefer Yetzirah 3:6–3:9 state', () => {
    // HaGra 5:2:4: "one from Hokhmah to Binah, and it is the head; one from Hesed to Gevurah, the body; one from Netzah to Hod, the belly".
    const across = Object.fromEntries([...hagra().matchAll(/(?:^|\s)ו?מ(\S+) ל(\S+) והוא ה(ראש|גויה|בטן)/g)]
      .map(([, a, b, part]) => [part, pair(SEFIRAH_HE[a], SEFIRAH_HE[b])]));
    expect(Object.keys(across).sort()).toEqual(['בטן', 'גויה', 'ראש']);
    // Sefer Yetzirah 3:7–3:9: each mother made king and formed into a part of the body (א the body, מ the belly, ש the head).
    const sy = support('sefer-yetzirah-gra', '3:6-9');
    const mothers = [...sy.matchAll(/המליך אות (\S)'[^:]*?ו(ראש|בטן|גויה) בנפש/g)];
    expect(mothers).toHaveLength(3);
    for (const [, glyph, part] of mothers) {
      const p = path(gra, glyphOf.get(glyph) as LetterId);
      expect(pair(p.from, p.to), glyph).toBe(across[part]);
    }
  });
  test('the seven doubles lie on the seven straight channels HaGra 5:2:4 lists', () => {
    const text = hagra();
    const straight = text.slice(text.indexOf('באורך ביושר'), text.indexOf('והמקבלין'));
    const channels = [...straight.matchAll(/(?:^|\s)ו?מ(\S+) ל(\S+)/g)].map(([, a, b]) => pair(SEFIRAH_HE[a], SEFIRAH_HE[b]));
    expect(channels).toHaveLength(7);
    const doubles = gra.paths.filter((p) => letters.find((l) => l.id === p.letter)!.class === 'double');
    expect(doubles.map((p) => pair(p.from, p.to)).sort()).toEqual(channels.sort());
  });
  test('each attribution is the one Sefer Yetzirah (Gra Version) gives its letter', () => {
    expect(workById(gra.attributions_source!.work).retrieve).toMatchObject({ route: 'sefaria', index: 'Sefer Yetzirah Gra Version' });
    const found = new Map<string, string>();
    // Mothers (3:7–3:9): "he made the letter א king over spirit (air)", over water, over fire.
    for (const [, glyph, el] of support('sefer-yetzirah-gra', '3:6-9').matchAll(/המליך אות (\S)' ב(רוח|מים|אש)/g)) found.set(glyphOf.get(glyph)!, ATTR_HE[el]);
    // Doubles (4:8–4:14) and simples (5:7–5:10): "… and formed with them <planet or sign> in the world".
    for (const locus of ['4:8-14', '5:7-10'])
      for (const [, glyph, name] of support('sefer-yetzirah-gra', locus).matchAll(/המליך אות (\S)'[^:]*?וצר בהם (\S+) בעולם/g)) found.set(glyphOf.get(glyph)!, ATTR_HE[name]);
    expect(found.size).toBe(22);
    expect(Object.fromEntries(gra.paths.map((p) => [p.letter, p.attribution]))).toEqual(Object.fromEntries(found));
    expect(gra.paths.every((p) => p.tarot === undefined)).toBe(true);
  });
  test('its nodes are Kircher’s, so a change of tree moves only paths; Da’at lies on the Keter–Tiferet line', () => {
    expect(gra.nodes).toEqual(realKircher.nodes);
    const [[kx, ky], [dx, dy], [tx, ty]] = [gra.nodes.keter, gra.nodes.daat, gra.nodes.tiferet];
    expect((dx - kx) * (ty - ky) - (dy - ky) * (tx - kx)).toBe(0);
    expect(ky < dy && dy < ty).toBe(true);
  });
});

// Task 9a of Plan 2a, rulings R26, R30, R31, R33: Kircher's tree takes its attributions and tarot from Crowley's 777
// (1909), Table I, cols. VII and XIV, key scale 11–32, with col. II giving the letter of each row. The book is a scan
// with no text layer, so each column is cited by its own excerpt, the model's transcription of one PDF page.
describe('Kircher’s tree: attributions and tarot from 777 (1909)', () => {
  const k = readLayout('kircher')!;
  const excerpt = (work: string, locus: string) => JSON.parse(readFileSync(excerptPath(work, locus), 'utf8')) as Excerpt;
  const COLS = [
    { locus: 'Table I, col. II, key scale 11–32', page: 19 },
    { locus: 'Table I, col. VII, key scale 11–32', page: 18 },
    { locus: 'Table I, col. XIV, key scale 11–32', page: 20 },
  ];
  // Key scale 11–32 only (the rows "31 bis" and "32 bis" are not cited): row number -> cell, as transcribed.
  const rows = (locus: string) => new Map([...excerpt('crowley-777', locus).text.matchAll(/^(\d+) (.+)$/gm)]
    .map(([, n, cell]) => [Number(n), cell.trim()] as const).filter(([n]) => n >= 11 && n <= 32));
  // How the 1909 table names each letter (col. II), attribution (col. VII) and card (col. XIV), as the site's ids.
  const LETTER: Record<string, LetterId> = {
    'אלף': 'aleph', 'בית': 'bet', 'גמל': 'gimel', 'דלת': 'dalet', 'הה': 'he', 'וו': 'vav', 'זין': 'zayin', 'חית': 'het',
    'טית': 'tet', 'יוד': 'yod', 'כף': 'kaf', 'למד': 'lamed', 'מים': 'mem', 'נון': 'nun', 'סמך': 'samekh', 'עין': 'ayin',
    'פה': 'pe', 'צדי': 'tsadi', 'קוף': 'qof', 'ריש': 'resh', 'שין': 'shin', 'תו': 'tav',
  };
  const ATTR: Record<string, string> = {
    Air: 'air', Water: 'water', Fire: 'fire', Mercury: 'mercury', Luna: 'moon', Venus: 'venus', Jupiter: 'jupiter',
    Mars: 'mars', Sol: 'sun', Saturn: 'saturn', Aries: 'aries', Taurus: 'taurus', Gemini: 'gemini', Cancer: 'cancer',
    Leo: 'leo', Virgo: 'virgo', Libra: 'libra', Scorpio: 'scorpio', Sagittarius: 'sagittarius', Capricornus: 'capricorn',
    Aquarius: 'aquarius', Pisces: 'pisces',
  };
  const TAROT: Record<string, string> = {
    'The Fool': 'fool', 'The Juggler': 'magician', 'The High Priestess': 'high-priestess', 'The Empress': 'empress',
    'The Emperor': 'emperor', 'The Hierophant': 'hierophant', 'The Lovers': 'lovers', 'The Chariot': 'chariot',
    Strength: 'strength', Hermit: 'hermit', 'Wheel of Fortune': 'wheel', Justice: 'justice', 'The Hanged Man': 'hanged-man',
    Death: 'death', Temperance: 'temperance', 'The Devil': 'devil', 'The House of God': 'tower', 'The Star': 'star',
    'The Moon': 'moon', 'The Sun': 'sun', 'The Angel or Last Judgment': 'judgement', 'The Universe': 'world',
  };

  test('cites 777, Table I, cols. VII and XIV, key scale 11–32, with the excerpts of cols. II, VII and XIV among its supports', () => {
    expect(k.attributions_source).toEqual({ work: 'crowley-777', locus: 'Table I, cols. VII and XIV, key scale 11–32' });
    const route = workById('crowley-777').retrieve as { route: string; url: string; pdf_url?: string; pdf_sha256: string };
    expect(route.route).toBe('scan');
    for (const { locus, page } of COLS) {
      expect(k.supports, locus).toContainEqual(expect.objectContaining({ work: 'crowley-777', locus }));
      expect(existsSync(excerptPath('crowley-777', locus)), locus).toBe(true);
      const e = excerpt('crowley-777', locus);
      expect(e, locus).toMatchObject({ page, url: route.url, pdf_url: route.pdf_url, pdf_sha256: route.pdf_sha256 });
      expect(e.transcription?.by, locus).toBe('model');
      expect(e.transcription, locus).not.toHaveProperty('checked_by');
      expect([...rows(locus).keys()].sort((a, b) => a - b), locus).toEqual(Array.from({ length: 22 }, (_, i) => 11 + i));
    }
  });
  test('each path’s attribution and tarot card are the ones 777 gives its letter’s row', () => {
    const [letters2, attrs7, tarot14] = COLS.map((c) => rows(c.locus));
    const byLetter = new Map([...letters2].map(([n, name]) => [LETTER[name], n]));
    expect(byLetter.size).toBe(22);
    for (const p of k.paths) {
      const n = byLetter.get(p.letter);
      expect(n, p.letter).toBeDefined();
      expect(ATTR[attrs7.get(n!)!], `${p.letter}: col. VII row ${n} is "${attrs7.get(n!)}"`).toBe(p.attribution);
      const card = tarot14.get(n!)!.split(/\s*—\s*/)[0];
      expect(TAROT[card], `${p.letter}: col. XIV row ${n} is "${tarot14.get(n!)}"`).toBe(p.tarot);
    }
  });
});
