// The source lists on the real About page, built in preview mode by setup.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { t } from '../../src/lib/i18n';
import { loadWorks } from '../../src/lib/works';
import { builds } from './helpers';

describe('the source lists on the real About page', () => {
  const outDir = builds['real-preview'].dir;
  const main = (page: string) => readFileSync(join(outDir, page, 'index.html'), 'utf8').match(/<main[\s\S]*?<\/main>/)![0];
  // Jossi, 2026-12-06: «In the about page describe what it is, who did it, declare the use of Opus 5.5 and list the
  // sources». The text comes first, then the two lists.
  test('About says who makes the site and that Claude Opus 5.5 wrote it, then lists the sources, in both languages', () => {
    const orcid = 'https://orcid.org/0009-0000-2026-0836';
    for (const [lang, page] of [['es', 'es/acerca'], ['en', 'en/about']] as const) {
      const h = main(page);
      for (const s of ['Jossi Fresco', `href="${orcid}"`, 'Claude Opus 5.5', 'Anthropic', 'href="https://doi.org/10.5281/zenodo.24899326"', 'zohar.digital'])
        expect(h, `${page}: ${s}`).toContain(s);
      const lists = [t(lang, 'sources.works'), t(lang, 'sources.other')].map((x) => h.indexOf(`<h2>${x}</h2>`));
      expect(lists[0], page).toBeGreaterThan(h.indexOf('Claude Opus 5.5'));
      expect(lists[1], page).toBeGreaterThan(lists[0]);
    }
  });
  // Final review I-7: the footer says «CC BY-SA 4.0, except where noted», so every listed work whose text is under
  // another licence shows its note on the same line, in the page's language: the Kehot Tanya and Likkutei Torah. (The
  // English page lists only what English pages cite; there are none yet, so the Spanish page carries the check today.)
  test('each listed work with a licence note shows it beside the work, in the page language', () => {
    const noted = loadWorks().filter((w) => w.licence_note);
    expect(noted.map((w) => w.id)).toEqual(expect.arrayContaining(['tanya', 'likkutei-torah']));
    let shown = 0;
    for (const [lang, page] of [['es', 'es/acerca'], ['en', 'en/about']] as const) {
      const items = [...readFileSync(join(outDir, page, 'index.html'), 'utf8').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1].replace(/&#39;|&#x27;/g, "'"));
      const listed = noted.filter((w) => items.some((li) => li.startsWith(w.title[lang])));
      if (lang === 'es') expect(listed.map((w) => w.id).sort(), page).toEqual(noted.map((w) => w.id).sort());
      for (const w of listed) expect(items.find((li) => li.startsWith(w.title[lang])), `${page}: ${w.id}`).toContain(t(lang, `sources.licence.${w.licence_note}`));
      expect(items.filter((li) => li.includes('licence-note')), page).toHaveLength(listed.length);
      shown += listed.length;
    }
    expect(shown).toBeGreaterThanOrEqual(2);
  });
});
