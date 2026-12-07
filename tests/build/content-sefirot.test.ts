// The real content (src/content/pages), built in preview mode by setup.ts: the sefirah pages of the three lenses
// (Plan 2a, Tasks 7, 8 and 9), and the guard that keeps Western works off the Cabalá and Jasidismo pages.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import sefirot from '../../src/data/sefirot.json';
import zohar from '../../src/data/zohar/zohar.json';
import { excerptPath } from '../../src/lib/excerpts';
import { t } from '../../src/lib/i18n';
import { LOCUS_WORDS, locusWordPattern } from '../../src/lib/locus-words';
import { nodeUrl } from '../../src/lib/routes';
import { loadWorks, workById } from '../../src/lib/works';
import { entries } from '../helpers/content';
import { builds, decode, htmlFiles } from './helpers';

// The text of a provenance line's period, its person links taken off (they link the people it names, Jossi 2026-12-07).
const periodText = (provenance: string | undefined) =>
  decode(provenance?.match(/<span class="period[^"]*">([\s\S]*?)<\/span><\/p>/)?.[1].replace(/<[^>]+>/g, '') ?? '');

describe('the real content: the sefirah pages', () => {
  const outDir = builds['real-preview'].dir;

  // Task 7 of Plan 2a: each of the eleven sefirot in sefirot.json has its Cabalá page in Spanish, built at the URL
  // nodeUrl gives for its Spanish slug in names.json (/es/arbol/<slug>/), under its Spanish name from names.json.
  test('each of the eleven sefirot has its Cabalá page at /es/arbol/<es slug>/', () => {
    expect(sefirot).toHaveLength(11);
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    for (const { id } of sefirot) {
      const url = nodeUrl('es', es[id].es.slug, 'jewish');
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(h, `${id}: ${url} is not titled ${es[id].es.name}`).toMatch(new RegExp(`<h1[^>]*>[\\s\\S]*?${es[id].es.name}[\\s\\S]*?</h1>`));
    }
    const files = entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'jewish').map((e) => e.id).sort();
    expect(files).toEqual(sefirot.map((s) => s.id).sort());
  });

  // Task 8 of Plan 2a: each of the eleven sefirot has its Jasidismo page in Spanish, built at the URL nodeUrl gives for
  // the inner lens (/es/arbol/<slug>/jasidismo/). Every page gives a power of the soul and shows it in its facts. Its
  // provenance line shows the label `later` and the period its front matter gives, which names Hasidism (ruling R25).
  // Ruling R27: Sefaria dates the Tanya as a whole, not its Part IV (Iggeret HaKodesh), so a page whose power of the soul
  // rests on Part IV gives the author's years from the registry instead of the book's date; the others give the book's.
  test('each of the eleven sefirot has its Jasidismo page, with its power of the soul, its label and its period', () => {
    expect(sefirot).toHaveLength(11);
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    const inner = new Map(entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'inner').map((e) => [e.id!, e]));
    expect([...inner.keys()].sort()).toEqual(sefirot.map((s) => s.id).sort());
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const fact = esc(t('es', 'fact.soul_power'));
    const edition = workById('tanya').edition ?? '';
    const book = /compDate (\d{4}–\d{4})/.exec(edition)?.[1];
    const life = /birthYear (\d{4}), deathYear (\d{4})/.exec(edition);
    expect(book, 'the registry gives no date for the Tanya').toBeDefined();
    expect(life, "the registry gives no author's years for the Tanya").not.toBeNull();
    const partIV = new Set(['keter', 'tiferet', 'netzah', 'hod', 'yesod', 'malkhut']);
    for (const { id } of sefirot) {
      const front = inner.get(id)!;
      const url = nodeUrl('es', es[id].es.slug, 'inner');
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(front.soul_power?.trim(), `${id}: no power of the soul in its front matter`).toBeTruthy();
      expect(h, `${id}: ${url} does not show its power of the soul`)
        .toMatch(new RegExp(`<dt[^>]*>${fact}</dt>\\s*<dd[^>]*>${esc(front.soul_power!)}</dd>`));
      expect(front.label, `${id}: the label is not later`).toBe('later');
      const provenance = h.match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${id}: ${url} has no provenance line`).toBeDefined();
      expect(provenance, `${id}: ${url} does not show its label`)
        .toMatch(new RegExp(`<span[^>]*data-label="later"[^>]*>${esc(t('es', 'label.later'))}</span>`));
      expect(periodText(provenance), `${id}: ${url} does not show its period`).toBe(front.period);
      expect(front.period, `${id}: the period does not name Hasidism`).toContain('(jasidismo)');
      if (partIV.has(id)) {
        expect(front.sources?.some((s) => s.work === 'tanya' && s.locus?.startsWith('Part IV;')), `${id}: cites no Part IV`).toBe(true);
        expect(front.period, `${id}: rests on Part IV but carries the whole Tanya's date`).not.toContain(book!);
        expect(front.period, `${id}: rests on Part IV but does not give the author's years`).toContain(`de ${life![1]} a ${life![2]}`);
      } else {
        expect(front.period, `${id}: does not carry the Tanya's date`).toContain(book!);
      }
    }
  });

  // Tasks 9a and 9b of Plan 2a: all eleven sefirot have their Hermética page in Spanish, built at the URL nodeUrl gives
  // for the western lens (/es/arbol/<slug>/hermetica/). Each carries the label christian-cabala (Kircher) or
  // western-esoteric (Lévi, Mathers, Crowley), shown in its provenance line with its period, and cites at least one work
  // of the western tradition at a locus whose excerpt is on file. A passage quoted in its own language (French, English,
  // Latin) is a blockquote that names the language, followed at once by its translation, so the stylesheet sets the
  // translation in italics as it does under Hebrew. 9a wrote the first six; 9b, tiferet to malkhut.
  test('all eleven sefirot have their Hermética page, labelled Christian Cabala or Western esoteric, citing a Western excerpt', () => {
    const eleven = ['keter', 'hokhmah', 'binah', 'daat', 'hesed', 'gevurah', 'tiferet', 'netzah', 'hod', 'yesod', 'malkhut'];
    expect([...eleven].sort()).toEqual(sefirot.map((s) => s.id).sort());
    const es = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    const western = new Map(entries().filter((e) => e?.kind === 'sefirah' && e.lang === 'es' && e.lens === 'western').map((e) => [e.id!, e]));
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const id of eleven) {
      const front = western.get(id);
      expect(front, `${id}: no Hermética file`).toBeDefined();
      const url = nodeUrl('es', es[id].es.slug, 'western');
      expect(url, id).toBe(`/es/arbol/${es[id].es.slug}/hermetica/`);
      const page = join(outDir, url, 'index.html');
      expect(existsSync(page), `${id}: no page at ${url}`).toBe(true);
      const h = readFileSync(page, 'utf8');
      expect(h, `${id}: ${url} is not titled ${es[id].es.name}`).toMatch(new RegExp(`<h1[^>]*>[\\s\\S]*?${es[id].es.name}[\\s\\S]*?</h1>`));
      expect(['christian-cabala', 'western-esoteric'], `${id}: label ${front!.label}`).toContain(front!.label);
      const provenance = h.match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${id}: ${url} has no provenance line`).toBeDefined();
      expect(provenance, `${id}: ${url} does not show its label`)
        .toMatch(new RegExp(`<span[^>]*data-label="${front!.label}"[^>]*>${esc(t('es', `label.${front!.label}`))}</span>`));
      expect(periodText(provenance), `${id}: ${url} does not show its period`).toBe(front!.period);
      const cited = (front!.sources ?? []).filter((s) => workById(s.work).tradition === 'western' && s.locus && existsSync(excerptPath(s.work, s.locus)));
      expect(cited.length, `${id}: cites no western work at a locus with an excerpt`).toBeGreaterThan(0);
      // R34: the text of Lévi's Dogme on file is its second edition, so a page that cites it says so, in its period line
      // and in its first paragraph. R45: no stored record gives that edition's year, so the page gives none.
      if ((front!.sources ?? []).some((s) => s.work === 'levi-dogme-rituel')) {
        expect(front!.period, `${id}: the period line does not name Lévi's second edition`).toContain('Éliphas Lévi, 2.ª ed.');
        const first = readFileSync(`src/content/pages/es/tree/${id}-western.md`, 'utf8').split(/^---$/m)[2].replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/)[0];
        expect(first, `${id}: the first paragraph does not name Lévi's second edition`).toContain('segunda edición');
      }
      // The page's own text: <main> up to the Zohar block, whose passage (a blockquote in the reader's language) is not a quote.
      const body = (h.match(/<main[\s\S]*?<\/main>/)?.[0] ?? h).split('<div data-zohar-slot>')[0];
      for (const m of body.matchAll(/<blockquote lang="(\w+)"[^>]*>[\s\S]*?<\/blockquote>\s*(<\w+)/g))
        expect(m[2], `${id}: the ${m[1]} quote is not followed at once by its translation`).toBe('<blockquote');
    }
  });

  // Review Focus 5 (Task 7 of Plan 2a): Hermetic material stays out of the Cabalá and Jasidismo lenses. No sefirah or
  // letter page of the jewish or inner lens cites a work whose registry `tradition` is `western`, in its front matter
  // or in the provenance line of its built page.
  test('no Cabalá or Jasidismo page cites a work of the western tradition', () => {
    const seg = { es: { tree: 'arbol', inner: 'jasidismo' }, en: { tree: 'tree', inner: 'hasidism' } } as const;
    const pages = entries().filter((e) => (e?.kind === 'sefirah' || e?.kind === 'letter') && (e.lens === 'jewish' || e.lens === 'inner'));
    expect(pages.length).toBeGreaterThan(0);
    const cited = pages.flatMap((e) => (e.sources ?? []).filter((s) => workById(s.work).tradition === 'western').map((s) => `${e.id} (${e.lens}, ${e.lang}): ${s.work}`));
    expect(cited).toEqual([]);
    const western = loadWorks().filter((w) => w.tradition === 'western');
    expect(western.length).toBeGreaterThan(0);
    for (const e of pages) {
      const lang = e.lang as 'es' | 'en';
      const slug = (names as Record<string, Record<'es' | 'en', { slug: string }>>)[e.id!][lang].slug;
      const page = join(outDir, lang, seg[lang].tree, slug, e.lens === 'inner' ? seg[lang].inner : '', 'index.html');
      expect(existsSync(page), page).toBe(true);
      const provenance = readFileSync(page, 'utf8').match(/<aside class="provenance"[\s\S]*?<\/aside>/)?.[0];
      expect(provenance, `${page} has no provenance line`).toBeDefined();
      for (const w of western) expect(provenance, `${page} cites ${w.id}`).not.toContain(w.title[lang]);
    }
  });

  // Final review I-6: a Spanish page's provenance line shows no English locus word of the site's own (Introduction,
  // Table, key scale, ch., note…); the incipits it quotes between «…» are the book's words and are not checked.
  test('no Spanish provenance line shows the site’s English locus words', () => {
    const lines = htmlFiles(join(outDir, 'es')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/<aside class="provenance"[\s\S]*?<\/aside>/g)]
      .map((m) => ({ f, text: m[0].replace(/<[^>]+>/g, ' ').replace(/«[^»]*»/g, '«»') })));
    expect(lines.length).toBeGreaterThan(0);
    for (const shown of ['Introducción §', 'Tabla I', 'escala clave', 'cap. X'])
      expect(lines.some(({ text }) => text.includes(shown)), `no page shows «${shown}»`).toBe(true);
    const english = lines.flatMap(({ f, text }) => LOCUS_WORDS.es.filter(([word]) => locusWordPattern(word).test(text)).map(([word]) => `${f.slice(outDir.length)}: ${word}`));
    expect(english).toEqual([]);
  });

  // Jossi 2026-12-07: the divine name is Hebrew, but its row reads like the others, so the value sits at the start of
  // its column. The dd keeps the page's direction; only the Hebrew inside it runs right to left.
  test('the divine name sits at the start of its row, like the other facts', () => {
    const rows = (['es', 'en'] as const).flatMap((lang) => {
      const row = new RegExp(`<dt[^>]*>${t(lang, 'fact.divine_name')}</dt>\\s*<dd([^>]*)>([\\s\\S]*?)</dd>`, 'g');
      return htmlFiles(join(outDir, lang)).flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(row)].map((m) => ({ f: f.slice(outDir.length), dd: m[1], inner: m[2] })));
    });
    expect(rows.length).toBeGreaterThanOrEqual(20);
    for (const { f, dd, inner } of rows) {
      expect(dd, `${f}: the divine name's dd turns the row right to left`).not.toMatch(/dir=/);
      expect(inner, `${f}: the divine name is not set as Hebrew`).toMatch(/<span[^>]*lang="he"[^>]*dir="rtl"|<span[^>]*dir="rtl"[^>]*lang="he"/);
    }
  });

  // Jossi 2026-12-07 («Kabbalah lenses only»): the Zohar block sits on the Cabalá and Jasidismo pages of the ten sefirot
  // the Zohar data covers, and links to the sefirah's own page on zohar.digital (all its symbols, and the sefirot it
  // appears with); the Hermética pages show no Zohar block.
  test('the Zohar block links to its sefirah on zohar.digital, on the Kabbalah lenses only', () => {
    const all = names as Record<string, Record<'es' | 'en', { name: string; slug: string }>>;
    const ids = Object.keys(zohar.by_node);
    expect(ids).toHaveLength(10);
    for (const lang of ['es', 'en'] as const) {
      const base = lang === 'es' ? 'https://zohar.digital/es' : 'https://zohar.digital';
      for (const id of ids) {
        for (const lens of ['jewish', 'inner', 'western'] as const) {
          const url = nodeUrl(lang, all[id][lang].slug, lens);
          const block = readFileSync(join(outDir, url, 'index.html'), 'utf8').match(/<section class="zohar"[\s\S]*?<\/section>/)?.[0];
          if (lens === 'western') {
            expect(block, `${url}: a Zohar block on the Hermetic lens`).toBeUndefined();
            continue;
          }
          expect(block, `${url}: no Zohar block`).toBeDefined();
          expect(block, `${url}: no link to the sefirah on zohar.digital`).toContain(`href="${base}/sefirah/${id}"`);
        }
      }
    }
  });
});
