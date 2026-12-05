import type { CollectionEntry } from 'astro:content';
import names from '../data/names.json';
import { LANGS, otherLang, type Lang } from './i18n';
import { mode } from './mode';
import { published } from './publish';
import type { PageData } from './schema';

export const SEGMENTS = {
  es: { tree: 'arbol', walk: 'camino', about: 'acerca', sources: 'fuentes', lens: { inner: 'jasidismo', western: 'hermetica' } },
  en: { tree: 'tree', walk: 'walk', about: 'about', sources: 'sources', lens: { inner: 'hasidism', western: 'hermetic' } },
} as const;

export type Lens = 'jewish' | 'inner' | 'western';

export const homeUrl = (l: Lang): string => `/${l}/`;

export function nodeUrl(l: Lang, slug: string, lens: Lens): string {
  const seg = lens === 'jewish' ? '' : `${SEGMENTS[l].lens[lens]}/`;
  return `/${l}/${SEGMENTS[l].tree}/${slug}/${seg}`;
}

export const chapterUrl = (l: Lang, slug: string): string => `/${l}/${SEGMENTS[l].walk}/${slug}/`;

export type RoutePage = {
  entry: CollectionEntry<'pages'>;
  sections: CollectionEntry<'pages'>[]; // published sections, in order (chapters only)
  alt: string; // same page in the other language, or that language's home when absent
};

const nameSlug = (id: string, lang: Lang): string => {
  const n = (names as Record<string, Record<Lang, { slug: string }>>)[id];
  if (!n) throw new Error(`names.json has no entry for "${id}"`);
  return n[lang].slug;
};

// URL of an entry, or null when it has none of its own (sections).
export function urlOf(d: PageData): string | null {
  switch (d.kind) {
    case 'chapter': return chapterUrl(d.lang, d.slug);
    case 'sefirah':
    case 'letter': return nodeUrl(d.lang, nameSlug(d.id, d.lang), d.lens);
    case 'page': return `/${d.lang}/${d.slug}/`;
    case 'section': return null;
  }
}

/** The generated Sources pages (src/pages/[lang]/[...path].astro), which no entry may take the path of. */
export const sourcesPaths = (): Array<{ lang: Lang; path: string }> => LANGS.map((lang) => ({ lang, path: SEGMENTS[lang].sources }));

export type WalkStop = { url: string; title: string };

// The walk in one language: its published chapters in order, so chapter n of the walk is walk[n - 1].
export function walkOf(routes: Array<{ page: { entry: { data: PageData } } }>, l: Lang): WalkStop[] {
  return routes.map((r) => r.page.entry.data)
    .filter((d): d is Extract<PageData, { kind: 'chapter' }> => d.kind === 'chapter' && d.lang === l)
    .sort((a, b) => a.order - b.order)
    .map((d) => ({ url: chapterUrl(l, d.slug), title: d.title }));
}

// Two routes at one path would silently overwrite each other in the build: fail loudly instead.
export function assertUniquePaths(routes: Array<{ lang: string; path: string }>): void {
  const seen = new Set<string>();
  for (const r of routes) {
    const k = `${r.lang}/${r.path}`;
    if (seen.has(k)) throw new Error(`Two routes resolve to the same path: ${k}`);
    seen.add(k);
  }
}

export async function allRoutes(): Promise<Array<{ lang: Lang; path: string; page: RoutePage }>> {
  const { getCollection } = await import('astro:content');
  const all = await getCollection('pages');
  const keep = new Set(published(all.map((e) => e.data), mode()));
  const live = all.filter((e) => keep.has(e.data));
  const urls = new Map<PageData, string>();
  for (const e of live) { const u = urlOf(e.data); if (u) urls.set(e.data, u); }
  const pairKey = (d: PageData) => `${d.kind}|${d.id}|${'lens' in d ? d.lens : ''}`;
  const byPair = new Map<string, string>();
  for (const [d, u] of urls) byPair.set(`${d.lang}|${pairKey(d)}`, u);

  const routes: Array<{ lang: Lang; path: string; page: RoutePage }> = [];
  for (const e of live) {
    const url = urls.get(e.data);
    if (!url) continue;
    const d = e.data;
    const sections = d.kind === 'chapter'
      ? live.filter((s) => s.data.kind === 'section' && s.data.chapter === d.id && s.data.lang === d.lang)
          .sort((a, b) => (a.data as { order: number }).order - (b.data as { order: number }).order)
      : [];
    const alt = byPair.get(`${otherLang(d.lang)}|${pairKey(d)}`) ?? homeUrl(otherLang(d.lang));
    routes.push({ lang: d.lang, path: url.replace(`/${d.lang}/`, '').replace(/\/$/, ''), page: { entry: e, sections, alt } });
  }
  assertUniquePaths([...routes, ...sourcesPaths()]);
  return routes;
}
