// The tarot cards on the Hermetic letter pages (design 2026-12-06 tarot-cards; TarotCard.astro), as built from the real
// content. Each card is a small thumbnail beside the text that opens the card, with its provenance, in a <dialog>
// (Jossi: "small as to not take over the path pages … click to show the image in a popup"). The 22 cards are drafts:
// preview shows each on its letter's Hermetic page, marked a draft in its window; production shows none and writes no file.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import kircher from '../../src/data/layouts/kircher.json';
import { nodeUrl, type Lens } from '../../src/lib/routes';
import { builds } from './helpers';

type Build = 'real-preview' | 'real-production';
const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
const page = (build: Build, lang: 'es' | 'en', letter: string, lens: Lens) =>
  readFileSync(join(builds[build].dir, nodeUrl(lang, N[letter][lang].slug, lens), 'index.html'), 'utf8');
const cards = (h: string) => [...h.matchAll(/data-tarot-card="([^"]+)"/g)].map((m) => m[1]);
const LANGS = ['es', 'en'] as const;

describe('preview: each Hermetic letter page shows its card', () => {
  test.each(LANGS.flatMap((lang) => kircher.paths.map((p) => [lang, p.letter, p.tarot] as const)))('%s %s: %s', (lang, letter, tarot) => {
    const h = page('real-preview', lang, letter, 'western');
    expect(cards(h)).toEqual([`waite-smith-${tarot}`]);
    const box = h.slice(h.indexOf('data-tarot-card='), h.indexOf('</dialog>'));
    // A thumbnail link to the file, which works without JS, and a window holding the figure, marked a draft.
    expect(box).toMatch(new RegExp(`<a class="tarot-thumb" href="/images/waite-smith-${tarot}\\.jpg" data-card-open`));
    expect(box).toMatch(/<dialog[^>]*class="path-dialog card-dialog"/);
    expect(box).toMatch(new RegExp(`<figure[^>]*data-image="waite-smith-${tarot}"`));
    expect(box).toMatch(/data-draft/);
  });

  test('the card files are written', () => {
    for (const { tarot } of kircher.paths) expect(existsSync(join(builds['real-preview'].dir, 'images', `waite-smith-${tarot}.jpg`)), tarot).toBe(true);
  });

  test.each(LANGS)('%s: the Kabbalah letter pages show no card', (lang) => {
    for (const { letter } of kircher.paths) expect(cards(page('real-preview', lang, letter, 'jewish')), letter).toEqual([]);
  });
});

describe('production: no card while they are drafts', () => {
  test.each(LANGS)('%s: no Hermetic letter page shows a card, and no card file is written', (lang) => {
    for (const { letter, tarot } of kircher.paths) {
      expect(cards(page('real-production', lang, letter, 'western')), letter).toEqual([]);
      expect(existsSync(join(builds['real-production'].dir, 'images', `waite-smith-${tarot}.jpg`)), tarot).toBe(false);
    }
  });
});
