// The historical images (spec §11; src/lib/images.ts): the data file and its checks, the approval gate (as for layouts,
// rulings R44 and R48), the numbers rule (R45), the Balance rule, and the stored records' helpers (scripts/image-lib.mjs).
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import {
  commonsRecordFrom, extensionOf, imageSize, numbersIn, sha256Hex, wikidataRecordFrom,
} from '../scripts/image-lib.mjs';
import {
  balanceErrors, imagesForLens, loadImages, readImages, recordNumbers, validateImage, walkImageErrors, type HistoricalImage,
} from '../src/lib/images';
import { workById } from '../src/lib/works';

const DIR = 'src/data/images';
const FIX = 'tests/fixtures/images';
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const crowley = readJson(`${DIR}/crowley-777-tree-1909.json`) as HistoricalImage;
const fixtureKircher = readJson(`${FIX}/fixture-kircher-plate.json`) as HistoricalImage;
const fixtureJewish = readJson(`${FIX}/fixture-jewish-tree.json`) as HistoricalImage;

const saved = { images: process.env.TOL_IMAGES_DIR, mode: process.env.TOL_MODE };
let tmp = '';
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), 'tol-images-')); });
afterEach(() => {
  rmSync(tmp, { recursive: true, force: true });
  for (const [k, v] of [['TOL_IMAGES_DIR', saved.images], ['TOL_MODE', saved.mode]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
/** A copy of the fixtures images directory in `tmp`, with `edit` applied to one data file. */
function fixturesWith(id: string, edit: (img: HistoricalImage) => void): string {
  for (const f of readdirSync(FIX)) copyFileSync(join(FIX, f), join(tmp, f));
  const img = readJson(join(tmp, `${id}.json`)) as HistoricalImage;
  edit(img);
  writeFileSync(join(tmp, `${id}.json`), JSON.stringify(img));
  return tmp;
}

describe('image-lib', () => {
  test('imageSize reads a PNG’s and a JPEG’s own header', () => {
    expect(imageSize(readFileSync(`${FIX}/fixture-kircher-plate.png`))).toEqual({ type: 'image/png', width: 3, height: 4 });
    // A JPEG: SOI, an APP0 segment, then SOF0 with height 0x0102 and width 0x0304.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x01, 0x02, 0x03, 0x04, 0x01, 0x01, 0x11, 0x00]);
    expect(imageSize(jpeg)).toEqual({ type: 'image/jpeg', width: 0x0304, height: 0x0102 });
    expect(() => imageSize(Buffer.from('GIF89a......'))).toThrow(/neither a PNG nor a JPEG/);
    expect(extensionOf('image/jpeg')).toBe('jpg');
    expect(extensionOf('image/gif')).toBeNull();
  });
  test('numbersIn finds every run of digits', () => {
    expect(numbersIn('Kraków 1632, p. 34; t. 2')).toEqual(['1632', '34', '2']);
    expect(numbersIn('no numbers')).toEqual([]);
  });
  test('a Commons record keeps the file’s size, hash and terms as plain text, and refuses a missing file', () => {
    const response = { query: { pages: { 1: { title: 'File:X.png', imageinfo: [{
      url: 'https://upload.wikimedia.org/x/X.png?utm_source=commons', descriptionurl: 'https://commons.wikimedia.org/wiki/File:X.png',
      size: 10, width: 3, height: 4, sha1: 'ab', mime: 'image/png',
      extmetadata: { ImageDescription: { value: '<a href="#">A plate</a>, p. 34' }, Categories: { value: 'dropped' }, LicenseShortName: { value: 'Public domain' } },
    }] } } } };
    expect(commonsRecordFrom('File:X.png', 'https://api', response, '2026-12-06')).toEqual({
      kind: 'commons', title: 'File:X.png', url: 'https://api', retrieved: '2026-12-06',
      file: { url: 'https://upload.wikimedia.org/x/X.png', page: 'https://commons.wikimedia.org/wiki/File:X.png', bytes: 10, width: 3, height: 4, sha1: 'ab', mime: 'image/png' },
      meta: { ImageDescription: 'A plate , p. 34', LicenseShortName: 'Public domain' },
    });
    expect(() => commonsRecordFrom('File:Y.png', 'https://api', { query: { pages: { '-1': { title: 'File:Y.png', missing: '' } } } }, '2026-12-06')).toThrow(/not on Wikimedia Commons/);
  });
  test('a Wikidata record keeps labels and the chosen claims’ values, never a deprecated one', () => {
    const response = { entities: { Q1: { labels: { en: { value: 'Pardes rimonim' } }, descriptions: {}, claims: {
      P577: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: { time: '+1632-00-00T00:00:00Z' } } } },
        { rank: 'deprecated', mainsnak: { snaktype: 'value', datavalue: { value: { time: '+1592-00-00T00:00:00Z' } } } }],
      P217: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'A 738' } } }],
      P9999: [{ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'dropped' } } }],
    } } } };
    expect(wikidataRecordFrom('Q1', 'https://api', response, '2026-12-06')).toEqual({
      kind: 'wikidata', qid: 'Q1', url: 'https://api', retrieved: '2026-12-06',
      labels: { en: 'Pardes rimonim' }, descriptions: {}, claims: { P577: ['+1632-00-00T00:00:00Z'], P217: ['A 738'] },
    });
    expect(() => wikidataRecordFrom('Q2', 'https://api', { entities: { Q2: { missing: '' } } }, '2026-12-06')).toThrow(/not in the Wikidata response/);
  });
});

describe('the image data files', () => {
  // The caption reads "author, title, locus": a locus that opens with the volume the title already names says it twice
  // ("Oedipus Aegyptiacus, vol. II, vol. II, part 1").
  test('no locus repeats the volume its work’s title names', () => {
    for (const img of readImages())
      for (const lang of ['es', 'en'] as const)
        if (/,\s*vol\.\s*[IVX]+$/.test(workById(img.work).title[lang]))
          expect(img.locus[lang], `${img.id} (${lang})`).not.toMatch(/^(?:vol\.|tomo)\s*[IVX]+\b/);
  });
  test('every real image is valid, with its hosted copy beside it and a draft or approved status', () => {
    const all = readImages();
    expect(all.map((i) => i.id)).toContain('crowley-777-tree-1909');
    for (const img of all) {
      expect(validateImage(img), img.id).toEqual([]);
      expect(sha256Hex(readFileSync(join(DIR, img.file.name))), img.id).toBe(img.file.sha256);
    }
  });
  test('the fixtures are valid', () => {
    expect(validateImage(fixtureKircher, FIX)).toEqual([]);
    expect(validateImage(fixtureJewish, FIX)).toEqual([]);
  });
  // Spec §11: Crowley's crop is Jossi's, and its sha256 is the one the spec records; it is cut from the registry's PDF.
  test('Crowley’s plate is Jossi’s crop as the spec records it, from the registry’s scan', () => {
    expect(crowley.file.sha256).toBe('4628d43b3b9c524893833ff04829ce2c9a9bba0727593b0f4fbe7031502c53da');
    const scan = workById('crowley-777').retrieve as { pdf_url: string; pdf_sha256: string };
    expect(crowley.source).toMatchObject({ url: scan.pdf_url, sha256: scan.pdf_sha256 });
    expect(crowley.lenses).toEqual(['western']);
    expect(crowley.layout).toBeUndefined(); // the Hermetic lens's layout comes from Kircher's plate, not from this one
  });
  test('a file that breaks a rule is refused, saying what is wrong', () => {
    const bad = (edit: (i: HistoricalImage) => void) => { const i = structuredClone(fixtureKircher); edit(i); return validateImage(i, FIX); };
    expect(bad((i) => { i.status = 'pending' as HistoricalImage['status']; })).toContainEqual(expect.stringMatching(/status is "pending"/));
    expect(bad((i) => { i.work = 'no-such-work'; })).toContainEqual(expect.stringMatching(/not a work id/));
    expect(bad((i) => { i.caption.en = ' '; })).toContainEqual('caption.en is empty');
    expect(bad((i) => { i.alt = { es: 'x' } as HistoricalImage['alt']; })).toContainEqual('alt.en is empty');
    expect(bad((i) => { i.lenses = ['western', 'western']; })).toContainEqual(expect.stringMatching(/not distinct lens ids/));
    expect(bad((i) => { i.lenses = ['jewish']; })).toContainEqual(expect.stringMatching(/stands beside no lens that draws it/));
    expect(bad((i) => { i.work = 'crowley-777'; })).toContainEqual(expect.stringMatching(/source of the kircher layout, whose source is "kircher-oedipus"/));
    expect(bad((i) => { i.file.sha256 = '0'.repeat(64); })).toContainEqual(expect.stringMatching(/hosted copy's sha256 is/));
    expect(bad((i) => { i.file.width = 30; })).toContainEqual(expect.stringMatching(/is a image\/png of 3×4, not the image\/png of 30×4/));
    expect(bad((i) => { i.file.name = 'other.png'; })).toContainEqual(expect.stringMatching(/file.name is "other.png"/));
    expect(bad((i) => { i.source.how = ''; })).toContainEqual(expect.stringMatching(/source.how is empty/));
    expect(bad((i) => { delete i.source.sha256; })).toContainEqual(expect.stringMatching(/never checked/));
    expect(bad((i) => { i.records = []; })).toContainEqual(expect.stringMatching(/records is empty/));
    expect(bad((i) => { i.records = ['no/such/record.json']; })).toContainEqual('record no/such/record.json does not exist');
  });
  test('a copy cut from a registry scan must come from that very PDF', () => {
    const i = structuredClone(crowley);
    i.source.sha256 = '0'.repeat(64);
    expect(validateImage(i)).toContainEqual(expect.stringMatching(/not the registry's pdf_sha256 for crowley-777/));
  });
  test('readImages names the file it refuses', () => {
    process.env.TOL_IMAGES_DIR = fixturesWith('fixture-kircher-plate', (i) => { i.status = 'pending' as HistoricalImage['status']; });
    expect(() => readImages()).toThrow(/fixture-kircher-plate\.json:\n {2}- status is "pending"/);
    writeFileSync(join(tmp, 'fixture-kircher-plate.json'), '{');
    expect(() => readImages()).toThrow(/fixture-kircher-plate\.json: not valid JSON/);
    writeFileSync(join(tmp, 'fixture-kircher-plate.json'), JSON.stringify({ ...fixtureKircher, id: 'other' }));
    expect(() => readImages()).toThrow(/id is "other", but the file is fixture-kircher-plate\.json/);
  });
});

// Ruling R45: the model never types a number the site shows. Every number in an image's shown text, and its year, is in
// one of the stored, retrieved records the data file names.
describe('the numbers rule (R45)', () => {
  test('a number in a caption, locus, credit, licence or alt that no record holds is refused, in either language', () => {
    for (const key of ['caption', 'locus', 'credit', 'licence', 'alt'] as const)
      for (const lang of ['es', 'en'] as const) {
        const i = structuredClone(fixtureKircher);
        i[key][lang] += ' 1653';
        expect(validateImage(i, FIX), `${key}.${lang}`).toContainEqual('the number 1653 is in none of its records (ruling R45)');
      }
    const i = structuredClone(fixtureKircher);
    i.year = 1654;
    expect(validateImage(i, FIX)).toContainEqual('the number 1654 is in none of its records (ruling R45)');
  });
  test('digits inside a hash do not back a number', () => {
    const p = join(tmp, 'rec.json');
    writeFileSync(p, JSON.stringify({ sha256: `${'ab'.repeat(14)}1653${'cd'.repeat(16)}`, text: 'published 1652' }));
    expect([...recordNumbers(p)]).toEqual(['1652']);
  });
  test('every real image’s numbers come from its records', () => {
    for (const img of readImages()) expect(validateImage(img).filter((e) => /R45/.test(e)), img.id).toEqual([]);
  });
});

// Rulings R44, R48, mirrored for images: production shows only an approved image; preview shows drafts too.
describe('the approval gate', () => {
  test('production shows the approved images only; preview shows the drafts too', () => {
    process.env.TOL_IMAGES_DIR = FIX;
    process.env.TOL_MODE = 'production';
    expect(loadImages().map((i) => i.id)).toEqual(['fixture-kircher-plate']);
    process.env.TOL_MODE = 'preview';
    expect(loadImages().map((i) => i.id)).toEqual(['fixture-jewish-tree', 'fixture-kircher-plate']);
  });
  test('the real images are all drafts until Jossi approves one, so production shows none of them', () => {
    delete process.env.TOL_IMAGES_DIR;
    process.env.TOL_MODE = 'production';
    const approved = readImages().filter((i) => i.status === 'approved').map((i) => i.id);
    expect(loadImages().map((i) => i.id)).toEqual(approved);
  });
  test('no images directory means no images', () => {
    process.env.TOL_IMAGES_DIR = join(tmp, 'none');
    expect(readImages()).toEqual([]);
  });
  // A status flips to approved only on Jossi's explicit word, in an `approve: images (<id>, …)` commit (as layouts and
  // pages are approved). Every commit in the history that set an image's status to approved must say so and name it.
  /** The commits of a `git log -p --format=%x00%H %s` that set an image's status to approved without naming it. */
  const offences = (log: string) => log.split('\0').slice(1).flatMap((c) => {
    const subject = c.slice(41, c.indexOf('\n'));
    const named = /^approve: images \(([^)]*)\)/.exec(subject)?.[1].split(',').map((s) => s.trim()) ?? [];
    const approved = c.split(/^diff --git /m).slice(1)
      .filter((d) => /^\+\s*"status": "approved"/m.test(d))
      .map((d) => /b\/src\/data\/images\/([a-z0-9-]+)\.json/.exec(d)?.[1] ?? '?');
    return approved.filter((id) => !named.includes(id)).map((id) => `${c.slice(0, 8)} "${subject}" approves ${id}`);
  });
  test('the history check catches an approval made under any other subject', () => {
    const commit = (subject: string, id: string) => `\0${'a'.repeat(40)} ${subject}\n\ndiff --git a/src/data/images/${id}.json b/src/data/images/${id}.json\n--- a/x\n+++ b/x\n-  "status": "draft",\n+  "status": "approved",\n`;
    expect(offences(commit('approve: images (x, y)', 'y'))).toEqual([]);
    expect(offences(commit('approve: images (x)', 'y'))).toEqual([`aaaaaaaa "approve: images (x)" approves y`]);
    expect(offences(commit('Tidy captions', 'x'))).toEqual([`aaaaaaaa "Tidy captions" approves x`]);
  });
  test('every commit that approved an image is an `approve: images (<id>)` commit naming it', () => {
    const r = spawnSync('git', ['log', '-p', '--format=%x00%H %s', '--', `${DIR}/*.json`], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    expect(offences(r.stdout)).toEqual([]);
  });
});

// Spec §11, Balance: every plate but Cordovero's is Christian Cabala or later, so beside the Kabbalah lens the Jewish
// images must never be outnumbered, or the gallery teaches the opposite of the text.
describe('balance', () => {
  const as = (work: string, lenses: HistoricalImage['lenses'], id = work): HistoricalImage => ({ ...structuredClone(fixtureJewish), id, work, lenses });
  test('beside the Kabbalah lens, Jewish images are never outnumbered', () => {
    expect(balanceErrors([as('kircher-oedipus', ['jewish'])])).toEqual([expect.stringMatching(/1 image\(s\) from outside the Jewish tradition outnumber 0 Jewish one\(s\): kircher-oedipus/)]);
    expect(balanceErrors([as('kircher-oedipus', ['jewish']), as('pardes-rimonim', ['jewish'])])).toEqual([]);
    expect(balanceErrors([as('kircher-oedipus', ['western']), as('crowley-777', ['western'])])).toEqual([]);
  });
  test('the build refuses an imbalance among the images it shows', () => {
    process.env.TOL_IMAGES_DIR = fixturesWith('fixture-kircher-plate', (i) => { i.lenses = ['western', 'jewish']; });
    process.env.TOL_MODE = 'production'; // the Jewish fixture is a draft, so production shows the Kircher plate alone
    expect(() => loadImages()).toThrow(/beside the Kabbalah lens, 1 image\(s\) from outside the Jewish tradition outnumber 0/);
    process.env.TOL_MODE = 'preview';
    expect(loadImages()).toHaveLength(2);
  });
  test('the real images are balanced, in production and in preview', () => {
    const all = readImages();
    expect(balanceErrors(all)).toEqual([]);
    expect(balanceErrors(all.filter((i) => i.status === 'approved'))).toEqual([]);
  });
});

describe('imagesForLens', () => {
  test('a lens’s images, the layout’s source first, then by year', () => {
    const a = { ...structuredClone(crowley), id: 'a', year: 1909 };
    const b = { ...structuredClone(fixtureKircher), id: 'b', year: 1652, layout: undefined };
    const c = { ...structuredClone(fixtureKircher), id: 'c', year: 1700 };
    expect(imagesForLens([a, b, c], 'western').map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(imagesForLens([a, b, c], 'inner')).toEqual([]);
  });
});

// Chapter 5 (2026-12-06): a walk section shows an image in the pane only if this build shows that image. In production a
// draft image is not shown, so an approved section that points at one must stop the build, naming both.
describe('walkImageErrors', () => {
  const sec = (id: string, image?: string) => ({ kind: 'section', lang: 'es', id, ...(image ? { visual: { kind: 'image', id: image } } : {}) });
  const shown = [{ id: 'ricius-portae-lucis-title' }] as HistoricalImage[];
  test('none when every image a section shows is among those shown', () =>
    expect(walkImageErrors([sec('a', 'ricius-portae-lucis-title'), sec('b')] as never, shown)).toEqual([]));
  test('one per section whose image is not shown (a draft, in production), naming section and image', () => {
    const errors = walkImageErrors([sec('a', 'ricius-portae-lucis-title'), sec('where-it-came-from-safed', 'pardes-draft')] as never, shown);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('es/where-it-came-from-safed');
    expect(errors[0]).toContain('pardes-draft');
  });
});
