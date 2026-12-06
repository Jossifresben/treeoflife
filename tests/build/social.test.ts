// Link previews on the real site in production: every page's head carries the description and the Open Graph and
// Twitter card tags, with absolute URLs on the site's address and the image for its language (src/components/SocialMeta.astro).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { t, type Lang } from '../../src/lib/i18n';
import { builds, decode, htmlFiles } from './helpers';

// As astro.config.mjs sets it: Netlify's URL when the build runs there, otherwise the Netlify address.
const SITE = process.env.URL || 'https://etzhachaim.netlify.app';
const dir = () => {
  const b = builds['real-production'];
  if (b.status !== 0) throw new Error(`real-production build failed\n${b.output}`);
  return b.dir;
};
const head = (page: string) => readFileSync(join(dir(), page), 'utf8').match(/<head>[\s\S]*?<\/head>/)![0];
const meta = (h: string, key: string) => {
  const m = h.match(new RegExp(`<meta (?:property|name)="${key.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`));
  return m ? decode(m[1]) : undefined;
};

describe('link previews in production', () => {
  const pages: [string, Lang, string][] = [
    ['es/index.html', 'es', '/es/'], ['en/index.html', 'en', '/en/'],
    ['es/arbol/keter/index.html', 'es', '/es/arbol/keter/'], ['en/story/before-the-tree/index.html', 'en', '/en/story/before-the-tree/'],
    ['es/acerca/index.html', 'es', '/es/acerca/'],
  ];
  test.each(pages)('%s carries its language\'s card', (page, lang, path) => {
    const h = head(page);
    const title = decode(h.match(/<title>([^<]*)<\/title>/)![1]);
    expect(meta(h, 'description')).toBe(t(lang, 'site.description'));
    expect(meta(h, 'og:type')).toBe('website');
    expect(meta(h, 'og:site_name')).toBe(t(lang, 'site.title'));
    expect(meta(h, 'og:title')).toBe(title);
    expect(meta(h, 'og:description')).toBe(t(lang, 'site.description'));
    expect(meta(h, 'og:url')).toBe(`${SITE}${path}`);
    expect(meta(h, 'og:locale')).toBe(lang === 'es' ? 'es_ES' : 'en_US');
    expect(meta(h, 'og:locale:alternate')).toBe(lang === 'es' ? 'en_US' : 'es_ES');
    expect(meta(h, 'og:image')).toBe(`${SITE}/og/${lang}.png`);
    expect(meta(h, 'og:image:width')).toBe('1200');
    expect(meta(h, 'og:image:height')).toBe('630');
    expect(meta(h, 'og:image:alt')).toBe(t(lang, 'og.alt'));
    expect(meta(h, 'twitter:card')).toBe('summary_large_image');
  });
  test('the root page carries the card with both titles', () => {
    const h = head('index.html');
    expect(meta(h, 'og:title')).toBe('Tree of Life · Árbol de la Vida');
    expect(meta(h, 'og:url')).toBe(`${SITE}/`);
    expect(meta(h, 'og:image')).toBe(`${SITE}/og/both.png`);
    expect(meta(h, 'og:image:alt')).toBe(t('en', 'og.alt.both'));
    expect(meta(h, 'description')).toBe(`${t('en', 'site.description')} / ${t('es', 'site.description')}`);
  });
  test('every page with a layout has an og:image, and every image it names is in the build', () => {
    const named = new Set<string>();
    for (const f of htmlFiles(dir()).filter((f) => !f.endsWith('404.html'))) {
      const img = meta(readFileSync(f, 'utf8'), 'og:image');
      expect(img, f).toMatch(new RegExp(`^${SITE.replace(/[.]/g, '\\.')}/og/(es|en|both)\\.png$`));
      named.add(new URL(img!).pathname);
    }
    expect([...named].sort()).toEqual(['/og/both.png', '/og/en.png', '/og/es.png']);
    for (const p of named) expect(existsSync(join(dir(), p)), p).toBe(true);
  });
});
