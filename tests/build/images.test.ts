// The historical images on the built site (spec §5.2, §11; src/components/LensImages.astro, src/pages/images/[file].ts).
// Fixtures: tests/fixtures/images holds an approved Kircher plate beside the Hermetic lens and a draft Jewish tree beside
// the Kabbalah lens. Production shows and writes the approved one only; preview both, the draft marked.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { builds, cssOf, outs } from './helpers';

// An element of the image groups (the inlined tree.css names the classes too, so a bare substring would not do).
const GROUP = /<(?:section|div) class="lens-images/;

const sha256 = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const data = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const KIRCHER = data('tests/fixtures/images/fixture-kircher-plate.json');
const JEWISH = data('tests/fixtures/images/fixture-jewish-tree.json');
const CROWLEY = data('src/data/images/crowley-777-tree-1909.json');

/** The image groups of a home page, in page order: each group's lens, heading and figures. */
function groups(h: string) {
  return h.split('<section class="lens-images"').slice(1).map((s) => {
    const sec = s.slice(0, s.indexOf('</section>'));
    return {
      lens: /data-images-lens="([a-z]+)"/.exec(sec)![1],
      heading: /<h2[^>]*>([^<]*)<\/h2>/.exec(sec)![1],
      figures: sec.split('<figure').slice(1).map((f) => ({
        id: /data-image="([^"]+)"/.exec(f)![1],
        draft: /data-draft/.test(f),
        img: /<img\b[^>]*>/.exec(f)![0],
        text: f.replace(/<[^>]+>/g, ''),
        role: /<p class="image-role">([^<]*)<\/p>/.exec(f)?.[1],
        html: f,
      })),
    };
  });
}

describe('fixtures, production: only the approved image', () => {
  test.each([
    ['es', 'Imágenes históricas · Cábala hermética', 'Esta lente dibuja su árbol según esta lámina.'],
    ['en', 'Historical images · Hermetic Qabalah', 'This lens draws its tree after this plate.'],
  ] as const)('/%s/ shows the Kircher plate beside the Hermetic lens, with its own terms', (lang, heading, role) => {
    const h = readFileSync(join(outs.production, lang, 'index.html'), 'utf8');
    const g = groups(h);
    expect(g.map((x) => x.lens)).toEqual(['western']);
    expect(g[0].heading).toBe(heading);
    const [f] = g[0].figures;
    expect(g[0].figures).toHaveLength(1);
    expect(f.id).toBe('fixture-kircher-plate');
    expect(f.draft).toBe(false);
    expect(f.img).toContain(`src="/images/fixture-kircher-plate.png"`);
    expect(f.img).toContain(`width="${KIRCHER.file.width}" height="${KIRCHER.file.height}"`);
    expect(f.img).toContain(`alt="${KIRCHER.alt[lang]}"`);
    for (const t of [KIRCHER.caption[lang], KIRCHER.locus[lang], KIRCHER.credit[lang], role]) expect(f.text).toContain(t);
    expect(f.html).toMatch(new RegExp(`<a href="${KIRCHER.licence.url}" rel="license">${KIRCHER.licence[lang]}</a>`));
    expect(h).not.toContain('fixture-jewish-tree');
    // The site's CC BY-SA does not cover the images, and the page says so beside them.
    expect(h).toMatch(/<p class="image-terms">[^<]*<a href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/[^"]*" rel="license">CC BY-SA 4\.0<\/a>/);
  });
  test('the build writes the approved copy, byte for byte, and not the draft one', () => {
    expect(sha256(join(outs.production, 'images/fixture-kircher-plate.png'))).toBe(KIRCHER.file.sha256);
    expect(existsSync(join(outs.production, 'images/fixture-jewish-tree.png'))).toBe(false);
  });
});

describe('fixtures, preview: drafts too, marked', () => {
  test.each(['es', 'en'] as const)('/%s/ shows the Jewish tree beside the Kabbalah lens as a draft example, then the Kircher plate', (lang) => {
    const g = groups(readFileSync(join(outs.preview, lang, 'index.html'), 'utf8'));
    expect(g.map((x) => [x.lens, x.figures.map((f) => [f.id, f.draft])])).toEqual([
      ['jewish', [['fixture-jewish-tree', true]]],
      ['western', [['fixture-kircher-plate', false]]],
    ]);
    expect(g[0].figures[0].text).toContain(lang === 'es' ? 'Esta lente dibuja el árbol del Gra; esta imagen se muestra como ejemplo.' : 'This lens draws the Gra’s tree; this image is shown as an example.');
    expect(g[0].figures[0].text).toContain(lang === 'es' ? 'Borrador: esta imagen aún no ha sido aprobada.' : 'Draft: this image has not been approved yet.');
  });
  test('the build writes both copies', () => {
    expect(sha256(join(outs.preview, 'images/fixture-jewish-tree.png'))).toBe(JEWISH.file.sha256);
    expect(sha256(join(outs.preview, 'images/fixture-kircher-plate.png'))).toBe(KIRCHER.file.sha256);
  });
  test('the walk’s chapters carry no images: they stand beside the lenses on the home tree only', () => {
    expect(readFileSync(join(outs.preview, 'en/story/walk-1/index.html'), 'utf8')).not.toMatch(GROUP);
  });
});

// Without JS the page shows every lens's group under its lens's name. With JS, the island unhides the lens buttons, and
// tree.css then hides every group but the current lens's: the rule needs the buttons live, so it never hides a group on
// a page without JS, where the buttons stay hidden.
describe('the lens switch', () => {
  test('the lens buttons ship hidden, and the CSS hides another lens’s group only once they are live', () => {
    const h = readFileSync(join(outs.preview, 'en/index.html'), 'utf8');
    expect(h).toMatch(/<div class="lens-tabs" role="group"[^>]*data-tree-lenses hidden>/);
    const css = cssOf(h, outs.preview).replace(/\s+/g, '');
    for (const lens of ['jewish', 'inner', 'western'])
      expect(css).toContain(`[data-tree]:has(>[data-tree-lenses]:not([hidden]))[data-lens=${lens}].lens-images:not([data-images-lens=${lens}])`);
    expect(css).toMatch(/\.historical-imageimg\{[^}]*width:100%[^}]*height:auto/);
  });
});

describe('the real images', () => {
  // Crowley's plate was approved on 2026-12-06 (commit «approve: images (crowley-777-tree-1909)»): both modes show it, unmarked.
  test.each(['real-production', 'real-preview'] as const)('%s shows Crowley’s plate beside the Hermetic lens, unmarked, and writes its copy byte for byte', (build) => {
    const b = builds[build];
    expect(b.status, b.output).toBe(0);
    for (const lang of ['es', 'en'] as const) {
      const g = groups(readFileSync(join(b.dir, lang, 'index.html'), 'utf8'));
      const western = g.find((x) => x.lens === 'western');
      expect(western?.figures.map((f) => [f.id, f.draft])).toContainEqual(['crowley-777-tree-1909', false]);
      expect(g.find((x) => x.lens === 'inner')).toBeUndefined(); // Hasidism: none until a source is found
      const f = western!.figures.find((x) => x.id === 'crowley-777-tree-1909')!;
      for (const t of [CROWLEY.caption[lang], CROWLEY.credit[lang], CROWLEY.licence[lang]]) expect(f.text).toContain(t);
    }
    expect(sha256(join(b.dir, 'images/crowley-777-tree-1909.png'))).toBe(CROWLEY.file.sha256);
  });
});

// The role lines on the real site (Jossi, 2026-12-06: the «An example…» line under every image was noise). Beside the
// Hermetic lens, Kircher's plate says the lens draws its tree after it and the other images carry no role line; beside
// the Kabbalah lens, whose drawing comes from no image shown, Cordovero's figure names the Gra's tree and is an example.
describe('the role lines on the real site', () => {
  test.each(['es', 'en'] as const)('/%s/ marks the source plate, leaves the Hermetic examples bare, and names the Gra beside Kabbalah', (lang) => {
    const b = builds['real-production'];
    expect(b.status, b.output).toBe(0);
    const g = groups(readFileSync(join(b.dir, lang, 'index.html'), 'utf8'));
    const western = g.find((x) => x.lens === 'western')!;
    const jewish = g.find((x) => x.lens === 'jewish')!;
    expect(western.figures.find((f) => f.id === 'kircher-systema-sephiroticum')!.role)
      .toBe(lang === 'es' ? 'Esta lente dibuja su árbol según esta lámina.' : 'This lens draws its tree after this plate.');
    const bare = western.figures.filter((f) => f.id !== 'kircher-systema-sephiroticum');
    expect(bare.length).toBeGreaterThanOrEqual(5);
    for (const f of bare) expect(f.role, f.id).toBeUndefined();
    expect(jewish.figures.map((f) => [f.id, f.role])).toEqual([['pardes-rimonim-aleph-figure',
      lang === 'es' ? 'Esta lente dibuja el árbol del Gra; esta imagen se muestra como ejemplo.' : 'This lens draws the Gra’s tree; this image is shown as an example.']]);
  });
});
