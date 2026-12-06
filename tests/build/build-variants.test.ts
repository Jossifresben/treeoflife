// Builds of the fixtures site with one change each, one at a time (two Astro builds at once trip over each other).
// Builds that must fail, and say why: bad input is caught at build time, naming the file and the id.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildWith, expectDaatWhereChannelsMeet, removeTmp } from './helpers';

afterAll(removeTmp);

describe('hand-written content builds', () => {
  test('an unquoted YAML date in drafted_on is accepted', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/walk/w1-a.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('drafted_on: "2026-12-05"', 'drafted_on: 2026-12-05'));
    });
    expect(r.out).not.toMatch(/drafted_on/);
    expect(r.status).toBe(0);
  }, 120_000);
});

describe('the unfold scene on the Gra’s tree', () => {
  let [h, out] = ['', ''];
  beforeAll(() => {
    const r = buildWith((_, layouts) => cpSync('src/data/layouts/gra.json', join(layouts, 'gra.json')));
    expect(r.status, r.out).toBe(0);
    out = r.outDir;
    h = readFileSync(join(out, 'en/story/walk-2/index.html'), 'utf8');
  }, 120_000);

  test("draws Da'at's dashed circle at the repair step, where the Gra's channels meet", () => expectDaatWhereChannelsMeet(h, out));
});

describe('the header with About unpublished', () => {
  // About holds the source lists too, so with it unpublished no page links to either.
  test('there is no About link in the header or the footer, and the other links remain', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/pages/about.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('status: approved', 'status: draft'));
    }, 'production');
    expect(r.status).toBe(0);
    for (const [page, about] of [['en/tree/chesed', '/en/about/'], ['es/arbol/jesed', '/es/acerca/']]) {
      const h = readFileSync(join(r.outDir, page, 'index.html'), 'utf8');
      expect(h, page).not.toContain(`href="${about}"`);
      expect(h, page).toMatch(/<header[\s\S]*<a class="site-title"/);
      expect(h, page).not.toMatch(/href="\/(?:en\/sources|es\/fuentes)\/"/);
      expect(h, page).toContain(page.startsWith('en') ? 'href="/en/"' : 'href="/es/"');
    }
  }, 120_000);
});

describe('bad input fails the build', () => {
  test('a page whose slug is About’s collides with it', () => {
    const r = buildWith((content) => writeFileSync(join(content, 'en/pages/other.md'), readFileSync(join(content, 'en/pages/about.md'), 'utf8')
      .replace('id: about', 'id: other')));
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/same path: en\/about/);
  }, 120_000);

  // Ruling R52 (replaces R51): `npm run build` (what Render and Netlify run) publishes an approved pair that cites an
  // unchecked model translation, with no note on the page.
  test('production publishes a page citing an unchecked model translation, unmarked, in each language', () => {
    const r = buildWith((content) => {
      for (const lang of ['es', 'en']) {
        const f = join(content, `${lang}/tree/hesed-jewish.md`);
        writeFileSync(f, readFileSync(f, 'utf8').replace('work: pardes-rimonim\n    locus: "8:1"', 'work: etz-chaim\n    locus: "1:2:1"'));
      }
    }, 'production');
    expect(r.status, r.out).toBe(0);
    for (const p of ['en/tree/chesed', 'es/arbol/jesed']) {
      const h = readFileSync(join(r.outDir, p, 'index.html'), 'utf8');
      expect(h, p).toContain(p.startsWith('en') ? 'Etz Chaim' : 'Ets Jaim'); // the citation is on the page
      expect(h, p).not.toMatch(/data-draft|role="note"/); // and nothing marks it
    }
  }, 120_000);

  test('a typo in a section’s visual ids names the file and the id', () => {
    const r = buildWith((content) => {
      const f = join(content, 'en/walk/w1-a.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('highlight: [hokhmah]', 'highlight: [chochma]'));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/w1-a\.md/);
    expect(r.out).toMatch(/chochma/);
  }, 120_000);

  // Kircher's tree has no channel to Da'at (the Gra's has four), so a path to it there is a wrong wiring.
  test('a layout with a wrong wiring names its file and what is wrong', () => {
    const r = buildWith((_, layouts) => {
      const f = join(layouts, 'kircher.json');
      const l = JSON.parse(readFileSync(f, 'utf8'));
      l.paths.find((p: { letter: string }) => p.letter === 'aleph').to = 'daat';
      writeFileSync(f, JSON.stringify(l));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/kircher\.json/);
    expect(r.out).toMatch(/aleph: endpoint daat/);
  }, 120_000);
});

// Historical images (src/lib/images.ts): the build refuses a bad image file, naming it (tests/build/images.test.ts reads
// the builds setup.ts makes; these change the fixtures' images, so they run here, one build at a time).
describe('the build refuses a bad image file, naming it', () => {
  const fixture = (id: string) => JSON.parse(readFileSync(`tests/fixtures/images/${id}.json`, 'utf8'));
  test('a number no record holds (R45)', () => {
    const r = buildWith((_, __, images) => {
      const img = fixture('fixture-jewish-tree');
      writeFileSync(join(images, 'fixture-jewish-tree.json'), JSON.stringify({ ...img, caption: { ...img.caption, en: 'A test tree, printed in 1592.' } }));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/fixture-jewish-tree\.json:[\s\S]*the number 1592 is in none of its records \(ruling R45\)/);
  }, 120_000);
  test('a non-Jewish image outnumbering the Jewish ones beside the Kabbalah lens', () => {
    const r = buildWith((_, __, images) => {
      writeFileSync(join(images, 'fixture-kircher-plate.json'), JSON.stringify({ ...fixture('fixture-kircher-plate'), lenses: ['western', 'jewish'] }));
    }, 'production');
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/beside the Kabbalah lens, 1 image\(s\) from outside the Jewish tradition outnumber 0 Jewish one\(s\): fixture-kircher-plate/);
  }, 120_000);
});

// Chapter 5: a historical image in the walk's pane, in production. Fixture chapter 2 ships once its draft section w2-a
// is approved in both languages; w2-e, approved too, shows a draft image.
describe('an image in the walk pane, in production', () => {
  const both = (content: string, id: string) => [join(content, 'es/walk', `${id}.md`), join(content, 'en/walk', `${id}.md`)];
  const approve = (content: string, id: string) =>
    both(content, id).forEach((f) => writeFileSync(f, readFileSync(f, 'utf8').replace('status: draft', 'status: approved')));
  test('production shows the approved image in the pane, and no draft image', () => {
    const r = buildWith((content) => { approve(content, 'w2-a'); both(content, 'w2-e').forEach((f) => rmSync(f)); }, 'production');
    expect(r.status, r.out).toBe(0);
    const h = readFileSync(join(r.outDir, 'en/story/walk-2/index.html'), 'utf8');
    expect(h).toMatch(/<figure[^>]*data-pane-image="fixture-kircher-plate"/);
    expect(h).not.toContain('data-pane-image="fixture-jewish-tree"');
  }, 120_000);
  test('production refuses an approved section that shows a draft image, naming both', () => {
    const r = buildWith((content) => { approve(content, 'w2-a'); approve(content, 'w2-e'); }, 'production');
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/(es|en)\/w2-e shows the image "fixture-jewish-tree"/);
  }, 120_000);
});
