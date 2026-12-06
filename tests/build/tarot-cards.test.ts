// The tarot cards on the Hermetic letter pages (design 2026-12-06 tarot-cards; TarotCard.astro), as built from the real
// content. Each card is a small thumbnail beside the text that opens the card, with its provenance, in a <dialog>
// (Jossi: "small as to not take over the path pages … click to show the image in a popup"). Jossi approved the 22 cards
// on 2026-12-06 ("approve all 22"): preview and production both show each on its letter's Hermetic page, unmarked, and
// write its file; no Kabbalah letter page shows one.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import kircher from '../../src/data/layouts/kircher.json';
import { nodeUrl, type Lens } from '../../src/lib/routes';
import { builds } from './helpers';

const BUILDS = ['real-preview', 'real-production'] as const;
type Build = (typeof BUILDS)[number];
const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
const page = (build: Build, lang: 'es' | 'en', letter: string, lens: Lens) =>
  readFileSync(join(builds[build].dir, nodeUrl(lang, N[letter][lang].slug, lens), 'index.html'), 'utf8');
const cards = (h: string) => [...h.matchAll(/data-tarot-card="([^"]+)"/g)].map((m) => m[1]);
const LANGS = ['es', 'en'] as const;

describe.each(BUILDS)('%s', (build) => {
  test.each(LANGS.flatMap((lang) => kircher.paths.map((p) => [lang, p.letter, p.tarot] as const)))('%s %s: %s', (lang, letter, tarot) => {
    const h = page(build, lang, letter, 'western');
    expect(cards(h)).toEqual([`waite-smith-${tarot}`]);
    const box = h.slice(h.indexOf('data-tarot-card='), h.indexOf('</dialog>'));
    // A thumbnail link to the file, which works without JS, and a window holding the figure, approved and unmarked.
    expect(box).toMatch(new RegExp(`<a class="tarot-thumb" href="/images/waite-smith-${tarot}\\.jpg" data-card-open`));
    expect(box).toMatch(/<dialog[^>]*class="path-dialog card-dialog"/);
    expect(box).toMatch(new RegExp(`<figure[^>]*data-image="waite-smith-${tarot}"[^>]*data-status="approved"`));
    expect(box).not.toMatch(/data-draft/);
  });

  test('the card files are written', () => {
    for (const { tarot } of kircher.paths) expect(existsSync(join(builds[build].dir, 'images', `waite-smith-${tarot}.jpg`)), tarot).toBe(true);
  });

  test.each(LANGS)('%s: the Kabbalah letter pages show no card', (lang) => {
    for (const { letter } of kircher.paths) expect(cards(page(build, lang, letter, 'jewish')), letter).toEqual([]);
  });

  // Jossi, 2026-12-06: «we need to update about page with the sourcing of the cards and the bios». The deck is a work the
  // site shows, so About lists it among the works cited; Wikimedia Commons, where the scans come from, among the data.
  test.each(LANGS)('%s: About lists the deck among the works cited, and Wikimedia Commons among the data', (lang) => {
    const h = readFileSync(join(builds[build].dir, lang === 'es' ? 'es/acerca' : 'en/about', 'index.html'), 'utf8');
    const works = h.slice(h.indexOf(lang === 'es' ? '<h2>Obras citadas</h2>' : '<h2>Works cited</h2>'));
    const cited = works.slice(0, works.indexOf('<h2>', 4));
    expect(cited).toContain(lang === 'es'
      ? '<li>El tarot de Waite y Smith (Pamela Colman Smith, dibujos para Arthur Edward Waite)'
      : '<li>The Waite–Smith tarot (Pamela Colman Smith, drawings for Arthur Edward Waite)');
    expect(works.slice(cited.length)).toContain('<a href="https://commons.wikimedia.org/">Wikimedia Commons</a>');
  });
});
