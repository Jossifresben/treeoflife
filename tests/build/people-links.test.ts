// Who's who on the real site (spec 2026-12-06 whos-who §8, §9): the first mention of each person on a page links to
// their entry on the Who's who page, never from a heading, a quote, a caption, the list of sources or another link. The
// footer's period line (who the content comes from) links the people it names on its own count, even when the text above
// already linked them (Jossi, 2026-12-07: «in these notes, we could link to Joseph in the who is who as well»); the page
// lists every live entry as a bio: its name, head line and sentences. The page and the first 27 bios are approved (Jossi,
// 2026-12-06: «bios approved»; «who is who is reviewed and approved»). Production shows and links only the people whose
// pair of entries is approved; preview shows the drafts too. Ezra and Azriel of Girona's bios, drafted 2026-12-07, were
// approved the same day (Jossi: «Approve all four»).
import type { Element, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import { matchersFor } from '../../src/lib/link-people';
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
const approved = (id: string) => LANGS.every((l) => /^status: approved$/m.test(readFileSync(`src/content/pages/${l}/people/${id}.md`, 'utf8')));
const shownIds = (b: Real) => PEOPLE.map((p) => p.id).filter((id) => b === 'real-preview' || approved(id));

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
const inFooter = (ancestors: Element[]) => ancestors.some((a) => hasClass(a, 'provenance'));

describe.each(LANGS)('first-mention links (%s)', (lang) => {
  test.each(['real-preview', 'real-production'] as const)('%s: every person link resolves to an entry on a built page', (b) => {
    const bad = pages(b, lang).flatMap((p) => personLinks(p.html).flatMap(({ href }) => {
      const [path, id] = decode(href).split('#');
      const f = fileOf(b, path);
      return existsSync(f) && id && readFileSync(f, 'utf8').includes(`<article id="${id}"`) ? [] : [`${p.url} → ${href}`];
    }));
    expect(bad).toEqual([]);
  });

  test.each(['real-preview', 'real-production'] as const)('%s: no page\'s text links one person twice, nor does one footer', (b) => {
    const twice = (url: string, hrefs: string[]) => hrefs.filter((h, i) => hrefs.indexOf(h) !== i).map((h) => `${url} → ${h}`);
    const bad = pages(b, lang).flatMap((p) => {
      const links = personLinks(p.html);
      const footers = [...p.html.matchAll(/<aside class="provenance"[\s\S]*?<\/aside>/g)].map((m) => personLinks(m[0]).map((l) => l.href));
      return [...twice(p.url, links.filter((l) => !inFooter(l.ancestors)).map((l) => l.href)), ...footers.flatMap((f) => twice(`${p.url} (footer)`, f))];
    });
    expect(bad).toEqual([]);
  });

  // Each person the build shows whom the period line names, under a string the registry matches, links to their entry.
  test.each(['real-preview', 'real-production'] as const)('%s: the footer\'s period line links the people it names', (b) => {
    const matchers = matchersFor(lang, PEOPLE).filter(({ id }) => shownIds(b).includes(id));
    const missing = pages(b, lang).flatMap((p) => [...p.html.matchAll(/<span class="period[^"]*">([\s\S]*?)<\/span><\/p>/g)].flatMap((m) => {
      const text = decode(m[1].replace(/<[^>]+>/g, ''));
      const hrefs = personLinks(m[1]).map((l) => decode(l.href).split('#')[1]);
      return matchers
        .filter(({ strings }) => strings.some((s) => new RegExp(`(?<![\\p{L}\\p{N}])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(text)))
        .filter(({ id }) => !hrefs.includes(id))
        .map(({ id }) => `${p.url}: ${id}`);
    }));
    expect(missing).toEqual([]);
    const tiferet = readFileSync(fileOf(b, lang === 'en' ? '/en/tree/tiferet/' : '/es/arbol/tiferet/'), 'utf8');
    expect(tiferet.match(/<span class="period[^"]*">[\s\S]*?<\/span><\/p>/)?.[0]).toMatch(/<a class="person" href="[^"]*#gikatilla">(Joseph|Yosef) Gikatilla<\/a>/);
  });

  test.each(['real-preview', 'real-production'] as const)('%s: no link sits in a heading, quote, caption, the list of sources or a link', (b) => {
    const banned = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figcaption', 'a']);
    const bad = pages(b, lang).flatMap((p) => personLinks(p.html)
      .filter(({ ancestors }) => ancestors.some((a) => banned.has(a.tagName)) || (inFooter(ancestors) && !ancestors.some((a) => hasClass(a, 'period'))))
      .map(({ href }) => `${p.url} → ${href}`));
    expect(bad).toEqual([]);
  });

  test.each(['real-preview', 'real-production'] as const)('%s: every person the build shows is linked somewhere', (b) => {
    const ids = new Set(pages(b, lang).flatMap((p) => personLinks(p.html).map((l) => decode(l.href).split('#')[1])));
    expect(shownIds(b).filter((id) => !ids.has(id))).toEqual([]);
  });

  // Each entry is the bio alone: the name, the head line and the drafted sentences. The pages that name the person and
  // the sources are not listed on it; About names the sources (Jossi, 2026-12-06: «these are distracting … keep just
  // the bios»).
  test.each(['real-preview', 'real-production'] as const)('%s: the Who\'s who page lists every person the build shows, each as a name, a head line and the bio, with no link', (b) => {
    const h = readFileSync(fileOf(b, WHOS_WHO[lang]), 'utf8');
    const articles = [...h.matchAll(/<article id="([^"]+)"[\s\S]*?<\/article>/g)];
    expect(articles.map((a) => a[1]).sort()).toEqual(shownIds(b).sort());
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
  test.each(['real-preview', 'real-production'] as const)('%s: the header menu links the Who\'s who page, before About, marked current on the page itself', (b) => {
    const menu = (url: string) => {
      const header = readFileSync(fileOf(b, url), 'utf8').match(/<header class="site-header"[\s\S]*?<\/header>/)![0];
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
});
