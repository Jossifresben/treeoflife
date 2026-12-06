// The Hermetic lens's window on a path (PathDialog.astro, path-dialog.ts), as built from the real content. The 22 letter
// entries are drafts (2026-12-06): preview builds the window with one entry per letter, each linking to the letter's own
// Hermetic page; production, which publishes no draft, builds neither the window nor its entries.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import letters from '../../src/data/letters.json';
import names from '../../src/data/names.json';
import { nodeUrl } from '../../src/lib/routes';
import { builds, dataAttr } from './helpers';

const home = (build: 'real-preview' | 'real-production', lang: string) => readFileSync(join(builds[build].dir, lang, 'index.html'), 'utf8');
const resolves = (dir: string, href: string) => existsSync(join(dir, decodeURI(href.split('#')[0]), 'index.html'));

describe('the window on a path', () => {
  test.each(['es', 'en'] as const)('preview: the %s home has the window and one Hermetic entry per letter, each linking to its page', (lang) => {
    const h = home('real-preview', lang);
    expect(h.match(/<dialog[^>]*\bdata-path-dialog\b/g)).toHaveLength(1);
    const entries = [...h.matchAll(/<template data-path-entry="([^"]+)">([\s\S]*?)<\/template>/g)].map((m) => ({ id: m[1], body: m[2] }));
    expect(entries.map((e) => e.id)).toEqual(letters.map((l) => l.id));
    const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
    const problems = entries.flatMap(({ id, body }) => {
      const href = /<p class="path-dialog-page"><a href="([^"]+)"/.exec(body)?.[1];
      const want = nodeUrl(lang, N[id][lang].slug, 'western');
      if (href !== want) return [`${id}: links to ${href}, not ${want}`];
      if (!resolves(builds['real-preview'].dir, href)) return [`${id}: ${href} was not built`];
      // Each entry carries its provenance and says it is a draft.
      return /class="draft-banner|data-draft/.test(body) && /provenance/.test(body) ? [] : [`${id}: no draft banner or provenance`];
    });
    expect(problems).toEqual([]);
  });

  // The tree draws the Kabbalah lens; the island applies another lens's link table (tree.ts), which in the Hermetic lens
  // now turns each path into a link to its letter's page. A click the window does not take (a modifier, another button)
  // follows that link, so each one must lead to a built page.
  test.each(['es', 'en'] as const)('preview: in the %s Hermetic lens, every path links to its built letter page', (lang) => {
    const lenses = dataAttr(home('real-preview', lang), 'lenses') as Record<string, { links: Record<string, string | null> }>;
    const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
    expect(letters.map((l) => lenses.western.links[l.id])).toEqual(letters.map((l) => nodeUrl(lang, N[l.id][lang].slug, 'western')));
    expect(letters.filter((l) => !resolves(builds['real-preview'].dir, lenses.western.links[l.id]!)).map((l) => l.id)).toEqual([]);
  });

  // Production publishes no draft: no window, no entry, and the Hermetic lens links no path (its script finds no window
  // and does nothing).
  test.each(['es', 'en'])('production: the %s home has no window, no entry and no Hermetic path link', (lang) => {
    const h = home('real-production', lang);
    expect(h).not.toMatch(/<dialog[^>]*data-path-dialog|<template data-path-entry/);
    const lenses = dataAttr(h, 'lenses') as Record<string, { links: Record<string, string | null> }>;
    expect(letters.filter((l) => lenses.western.links[l.id] !== null).map((l) => l.id)).toEqual([]);
  });
});
