// The Sources page of the real content, built in preview mode by setup.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { t } from '../../src/lib/i18n';
import { loadWorks } from '../../src/lib/works';
import { builds } from './helpers';

describe('the real Sources page', () => {
  const outDir = builds['real-preview'].dir;
  // Final review I-7: the footer says «CC BY-SA 4.0, except where noted», so every listed work whose text is under
  // another licence shows its note on the same line, in the page's language: the Kehot Tanya and Likkutei Torah. (The
  // English page lists only what English pages cite; there are none yet, so the Spanish page carries the check today.)
  test('each listed work with a licence note shows it beside the work, in the page language', () => {
    const noted = loadWorks().filter((w) => w.licence_note);
    expect(noted.map((w) => w.id)).toEqual(expect.arrayContaining(['tanya', 'likkutei-torah']));
    let shown = 0;
    for (const [lang, page] of [['es', 'es/fuentes'], ['en', 'en/sources']] as const) {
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
