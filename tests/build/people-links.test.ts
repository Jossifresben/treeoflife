// Who's who on the real site (spec 2026-12-06 whos-who §8, §9): the first mention of each person on a page links to
// their entry on the Who's who page, never from a heading, a quote, a caption, a source footer or another link; the page
// lists every live entry as a bio: its name, head line and sentences. The bios are approved (Jossi, 2026-12-06) and the
// page itself is a draft, so preview shows them all and production none: with no page live, no name links.
import type { Element, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import { PEOPLE } from '../../src/lib/people';
import { builds, decode, htmlFiles } from './helpers';

type Real = 'real-preview' | 'real-production';
const LANGS = ['es', 'en'] as const;
const WHOS_WHO = { es: '/es/quien-es-quien/', en: '/en/whos-who/' } as const;
const dirOf = (b: Real) => {
  const x = builds[b];
  if (x.status !== 0) throw new Error(`astro build (${b}) failed with status ${x.status}\n${x.output}`);
  return x.dir;
};
const pages = (b: Real, lang: 'es' | 'en') => {
  const dir = dirOf(b);
  return htmlFiles(join(dir, lang)).map((f) => ({ url: `/${relative(dir, f).replace(/index\.html$/, '')}`, html: readFileSync(f, 'utf8') }));
};
const fileOf = (b: Real, url: string) => join(dirOf(b), url, 'index.html');

// Each a.person on a page, with the tags and classes of its ancestors.
function personLinks(html: string) {
  const out: Array<{ href: string; ancestors: Element[] }> = [];
  const walk = (n: Root | Element, up: Element[]) => {
    for (const c of n.children) {
      if (c.type !== 'element') continue;
      const cls = c.properties.className;
      if (c.tagName === 'a' && Array.isArray(cls) && cls.includes('person')) out.push({ href: String(c.properties.href), ancestors: up });
      walk(c, [...up, c]);
    }
  };
  walk(fromHtml(html), []);
  return out;
}
const hasClass = (e: Element, c: string) => Array.isArray(e.properties.className) && e.properties.className.includes(c);

describe.each(LANGS)('first-mention links (%s)', (lang) => {
  test.each(['real-preview', 'real-production'] as const)('%s: every person link resolves to an entry on a built page', (b) => {
    const bad = pages(b, lang).flatMap((p) => personLinks(p.html).flatMap(({ href }) => {
      const [path, id] = decode(href).split('#');
      const f = fileOf(b, path);
      return existsSync(f) && id && readFileSync(f, 'utf8').includes(`<article id="${id}"`) ? [] : [`${p.url} → ${href}`];
    }));
    expect(bad).toEqual([]);
  });

  test.each(['real-preview', 'real-production'] as const)('%s: no page links one person twice', (b) => {
    const twice = pages(b, lang).flatMap((p) => {
      const hrefs = personLinks(p.html).map((l) => l.href);
      return hrefs.filter((h, i) => hrefs.indexOf(h) !== i).map((h) => `${p.url} → ${h}`);
    });
    expect(twice).toEqual([]);
  });

  test.each(['real-preview', 'real-production'] as const)('%s: no link sits in a heading, quote, caption, source footer or link', (b) => {
    const banned = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figcaption', 'a']);
    const bad = pages(b, lang).flatMap((p) => personLinks(p.html)
      .filter(({ ancestors }) => ancestors.some((a) => banned.has(a.tagName) || hasClass(a, 'provenance')))
      .map(({ href }) => `${p.url} → ${href}`));
    expect(bad).toEqual([]);
  });

  test('preview: every person of the registry is linked somewhere', () => {
    const ids = new Set(pages('real-preview', lang).flatMap((p) => personLinks(p.html).map((l) => decode(l.href).split('#')[1])));
    expect(ids.size).toBeGreaterThanOrEqual(PEOPLE.length);
  });

  // Each entry is the bio alone: the name, the head line and the drafted sentences. The pages that name the person and
  // the sources are not listed on it; About names the sources (Jossi, 2026-12-06: «these are distracting … keep just
  // the bios»).
  test('preview: the Who\'s who page lists every person, each as a name, a head line and the bio, with no link', () => {
    const h = readFileSync(fileOf('real-preview', WHOS_WHO[lang]), 'utf8');
    const articles = [...h.matchAll(/<article id="([^"]+)"[\s\S]*?<\/article>/g)];
    expect(articles.map((a) => a[1]).sort()).toEqual(PEOPLE.map((p) => p.id).sort());
    for (const [a, id] of articles) {
      expect(a.match(/class="person-head"[^>]*>([^<]+)</)?.[1].trim(), `${id}: head line`).toBeTruthy();
      expect(a.match(/<p>[^<]{20,}/), `${id}: bio`).toBeTruthy();
      expect(a, `${id}: a link in the entry`).not.toMatch(/<a\b/);
    }
  });

  test('preview: About names Wikidata and Wikipedia among the data the site uses', () => {
    const about = readFileSync(fileOf('real-preview', lang === 'es' ? '/es/acerca/' : '/en/about/'), 'utf8');
    expect(about).toMatch(/<a href="https:\/\/www\.wikidata\.org\/">Wikidata<\/a>/);
    expect(about).toContain(`<a href="https://${lang}.wikipedia.org/">Wikipedia</a>`);
  });

  // Jossi, 2026-12-06: «it is not in the menu». The header menu links the page where it is live, before About.
  test('preview: the header menu links the Who\'s who page, before About, marked current on the page itself', () => {
    const menu = (url: string) => {
      const header = readFileSync(fileOf('real-preview', url), 'utf8').match(/<header class="site-header"[\s\S]*?<\/header>/)![0];
      return [...header.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)![1].matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(([, attrs, text]) => ({ attrs, text: decode(text) }));
    };
    const name = lang === 'es' ? 'Quién es quién' : 'Who\'s who';
    const about = lang === 'es' ? 'Sobre el sitio' : 'About';
    for (const url of [`/${lang}/`, WHOS_WHO[lang]]) {
      const texts = menu(url).map((a) => a.text);
      expect(texts.indexOf(name), url).toBeGreaterThan(-1);
      expect(texts.indexOf(name), url).toBe(texts.indexOf(about) - 1);
    }
    const link = menu(WHOS_WHO[lang]).find((a) => a.text === name)!;
    expect(link.attrs).toContain(`href="${WHOS_WHO[lang]}"`);
    expect(link.attrs).toContain('aria-current="page"');
  });

  test('production: no person link, no Who\'s who page, no link to it', () => {
    const all = pages('real-production', lang);
    expect(all.filter((p) => personLinks(p.html).length).map((p) => p.url)).toEqual([]);
    expect(existsSync(fileOf('real-production', WHOS_WHO[lang]))).toBe(false);
    expect(all.filter((p) => p.html.includes(`href="${WHOS_WHO[lang]}`)).map((p) => p.url)).toEqual([]);
  });
});
