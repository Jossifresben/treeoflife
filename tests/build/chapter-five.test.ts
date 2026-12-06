// Chapter 5's parts on the fixtures site (spec 2026-12-06 chapter 5 §2, §6): a section's influences, each with one of the
// four labels, under its heading; and an approved historical image in the walk's pane, as beside the lenses.
// Fixture chapter 2 holds a draft section, and production ships a chapter only when every section is approved in both
// languages (lib/publish.ts), so these read the preview build; build-variants.test.ts builds it for production.
import { describe, expect, test } from 'vitest';
import { t } from '../../src/lib/i18n';
import { decode, html, htmlPreview } from './helpers';

const section = (h: string, id: string) => h.match(new RegExp(`<section[^>]*data-section="${id}"[\\s\\S]*?</section>`))?.[0] ?? '';
const strip = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

describe('influences', () => {
  test.each([['en', 'en/story/walk-2/index.html', ['Neoplatonism', 'Sefer Yetzirah']], ['es', 'es/relato/walk-2/index.html', ['El neoplatonismo', 'El Séfer Yetsirá']]] as const)(
    'in %s, the tags sit right under the heading, in order, each naming the influence and its label', (lang, file, names) => {
      const s = section(htmlPreview(file), 'w2-d');
      expect(s).toMatch(new RegExp(`</h2>\\s*<ul class="influences" aria-label="${t(lang, 'influence.list')}">`));
      const items = [...s.matchAll(/<li data-influence="([a-z]+)"[^>]*>([\s\S]*?)<\/li>/g)];
      expect(items.map((m) => m[1])).toEqual(['debated', 'lineage']);
      expect(strip(items[0][2])).toBe(`${names[0]} ${t(lang, 'influence.debated')}`);
      expect(strip(items[1][2])).toBe(`${names[1]} ${t(lang, 'influence.lineage')}`);
    });
  test('a section without influences has no tags', () => expect(section(html('en/story/walk-1/index.html'), 'w1-a')).not.toContain('class="influences"'));
  test('the four labels read as the design names them', () => {
    expect(['lineage', 'debated', 'parallel', 'modern'].map((k) => t('es', `influence.${k}`)))
      .toEqual(['linaje', 'influencia discutida', 'solo un paralelo', 'añadido moderno']);
    expect(['lineage', 'debated', 'parallel', 'modern'].map((k) => t('en', `influence.${k}`)))
      .toEqual(['lineage', 'influence debated', 'parallel only', 'modern addition']);
  });
});

describe('an image in the pane', () => {
  test('the pane holds the approved image a section shows, with its caption, credit and licence, not hidden', () => {
    const h = htmlPreview('en/story/walk-2/index.html');
    const pane = h.slice(h.indexOf('class="walk-pane"'), h.indexOf('class="walk-text"'));
    const fig = pane.match(/<figure[^>]*data-pane-image="fixture-kircher-plate"[\s\S]*?<\/figure>/)?.[0] ?? '';
    expect(fig).toContain('class="historical-image');
    expect(fig).toMatch(/<img src="\/images\/fixture-kircher-plate\.png"/);
    expect(fig).toContain('<figcaption>');
    expect(fig).toContain('class="image-credit"');
    expect(fig).not.toMatch(/data-pane-image="[^"]*"[^>]*\bhidden\b/);
    expect(section(h, 'w2-d')).toContain('data-visual="{&quot;kind&quot;:&quot;image&quot;,&quot;id&quot;:&quot;fixture-kircher-plate&quot;}"');
  });
  test('preview shows the draft image, marked as a draft', () => {
    const fig = htmlPreview('en/story/walk-2/index.html').match(/<figure[^>]*data-pane-image="fixture-jewish-tree"[\s\S]*?<\/figure>/)?.[0] ?? '';
    expect(fig).toContain('data-status="draft"');
    expect(fig).toContain('data-draft');
  });
});
