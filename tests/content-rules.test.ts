// Rules the real content (src/content/pages) keeps, read from its files; no build needed.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { versesDiffer } from '../scripts/excerpt-lib.mjs';
import { excerptPath, uncheckedTranslations, type Excerpt } from '../src/lib/excerpts';
import { firstPublishedFrom } from '../scripts/fetch-first-published.mjs';
import { recordPath } from '../scripts/fetch-records.mjs';
import { eraRecordPath } from '../scripts/fetch-era-dates.mjs';
import { ERAS } from '../src/lib/eras';
import { recordNumbers } from '../src/lib/images';
import { published } from '../src/lib/publish';
import { workById } from '../src/lib/works';
import type { PageData } from '../src/lib/schema';
import { contentFiles, entries, frontOf, type Front } from './helpers/content';

const probe = mkdtempSync(join(tmpdir(), 'tol-rules-'));
afterAll(() => rmSync(probe, { recursive: true, force: true }));

// Ruling R45: the years a page may show are those in the stored records of the works it cites (their Sefaria index
// record, src/data/records/, `npm run fetch:records`; their Wikidata first publication, tests/fixtures/wikidata/,
// `npm run fetch:first-published`) and in the text of the excerpts it cites.
const yearsIn = (s: string): string[] => s.match(/(?<!\d)\d{4}(?!\d)/g) ?? [];
const recorded = (work: string): string[] => {
  const sefaria = existsSync(recordPath(work)) ? yearsIn(JSON.stringify(JSON.parse(readFileSync(recordPath(work), 'utf8')).record)) : [];
  const fp = workById(work).first_published;
  const wikidata = fp ? [String(firstPublishedFrom(JSON.parse(readFileSync(`tests/fixtures/wikidata/${work}.json`, 'utf8')), fp.qid).year)] : [];
  return [...sefaria, ...wikidata];
};
const citedYears = (sources: Front['sources'] = []): string[] => [
  ...[...new Set(sources.map((s) => s.work))].flatMap(recorded),
  ...sources.filter((s) => s.locus && existsSync(excerptPath(s.work, String(s.locus))))
    .flatMap((s) => yearsIn((JSON.parse(readFileSync(excerptPath(s.work, String(s.locus)), 'utf8')) as Excerpt).text)),
];

// Chapter 5 (spec 2026-12-06 chapter 5 §5; ruling R45, Jossi's rule that the model never produces a number): each year
// in a chapter 5 page, its period line or its text, is in a stored record: of its era (the map step its visual takes,
// src/data/records/eras/), of a work or excerpt it cites, or of the image its visual shows (the image's year and its
// records). Any other number is written in words, and no century is typed: the eras strip computes it from the record.
const CHAPTER_5 = 'where-it-came-from';
// A span of time counted in words («dos siglos después», "a hundred years later") is a number too (final review I-3).
const SPAN = new RegExp([
  String.raw`\b(?:un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|cien|doscientos|trescientos|quinientos|mil|medio)\s+(?:siglos?|años|décadas|milenios?)\b`,
  String.raw`\b(?:a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|a hundred|hundred|a thousand|thousand|half a)\s+(?:centur(?:y|ies)|years|decades|millenni(?:um|a))\b`,
].join('|'), 'gi');
type Visual = { kind: string; scene?: string; step?: number; id?: string };
function chapterFiveProblems(dir: string): string[] {
  return contentFiles(dir).flatMap((f) => {
    const text = readFileSync(f, 'utf8');
    const front = frontOf(text);
    if (front.id !== CHAPTER_5 && front.chapter !== CHAPTER_5) return [];
    const v = front.visual as Visual | undefined;
    const era = v?.kind === 'scene' && v.scene === 'map' && v.step !== undefined ? ERAS[v.step]?.id : undefined;
    const image = v?.kind === 'image' ? JSON.parse(readFileSync(`src/data/images/${v.id}.json`, 'utf8')) as { year: number; records: string[] } : null;
    const known = new Set([
      ...citedYears(front.sources),
      ...(era && existsSync(eraRecordPath(era)) ? yearsIn(readFileSync(eraRecordPath(era), 'utf8')) : []),
      ...(image ? [String(image.year), ...image.records.flatMap((r) => [...recordNumbers(r)])] : []),
    ]);
    const shown = `${front.period ?? ''}\n${text.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/<!--[\s\S]*?-->/g, '')}`;
    return [
      ...yearsIn(shown).filter((y) => !known.has(y)).map((y) => `${f}: ${y} is in no record it rests on`),
      ...(shown.match(/\d+/g) ?? []).filter((n) => n.length !== 4).map((n) => `${f}: ${n} is not a year; write it in words`),
      ...(shown.match(/\bsiglos?\s+[IVXLC]+\b|\b\d+(?:st|nd|rd|th)\s+centur(?:y|ies)/gi) ?? []).map((c) => `${f}: «${c}» types a century`),
      ...(image && !yearsIn(front.period ?? '').includes(String(image.year)) ? [`${f}: its period line does not give the image's year, ${image.year}`] : []),
      ...(shown.match(SPAN) ?? []).map((c) => `${f}: «${c}» counts a span of time; tie it to a recorded year or leave it out`),
    ];
  });
}

describe('the real content', () => {
  // Final review I-3: the publishing gate over the real content. A page publishes only when its pair is approved in both
  // languages. Jossi approved every page on 2026-12-06 («assume for now that everything has been reviewed and approved everywhere»), so
  // production publishes every one. A page set back to draft takes its twin out with it.
  // The 22 Hermetic letter entries, drafted on 2026-12-06, were approved by Jossi the same day («approve the 22 Hermetic
  // entries»), so production again publishes every page.
  // The 34 Hermetic pages the alchemy work revised (the ten sefirot but Da'at, the seven double letters, in both
  // languages) were approved by Jossi on 2026-12-06 («Approve all 34»).
  // Ezra and Azriel of Girona's entries, drafted on 2026-12-07, were approved by Jossi the same day («Approve all four»).
  // Chapter 2's «Nombres en un versículo» (1 Chronicles 29:11), drafted on 2026-12-09, waits for Jossi's approval. A
  // chapter ships only when every section of it is approved (src/lib/publish.ts), so until then production holds back
  // the whole of chapter 2: its page and its six sections, in both languages. Approve before main is pushed.
  test('production publishes only pairs approved in both languages: today, every real page but chapter 2, held back by its draft', () => {
    const all = entries() as unknown as PageData[];
    expect(all.length).toBeGreaterThan(0);
    const live = published(all, 'production');
    const key = (e: PageData) => `${e.kind}|${e.id}|${'lens' in e ? e.lens : ''}|${e.kind === 'section' ? e.chapter : ''}`;
    for (const e of live) {
      expect(e.status, `${e.lang} ${key(e)}`).toBe('approved');
      expect(all.some((x) => x.lang !== e.lang && key(x) === key(e) && x.status === 'approved'), `${e.lang} ${key(e)} has no approved pair`).toBe(true);
    }
    // Chapter 5 is approved in both languages (Jossi, 2026-12-06), and so are the 54 Who's who bios (Jossi, 2026-12-06:
    // «bios approved») and the Who's who page pair (Jossi, 2026-12-06: «who is who is reviewed and approved»).
    // Production publishes every page but chapter 2, held back by its draft.
    const chapter2 = all.filter((e) => (e.kind === 'chapter' && e.id === 'ten-lights') || (e.kind === 'section' && e.chapter === 'ten-lights'));
    expect(chapter2).toHaveLength(14);
    expect(all.filter((e) => !live.includes(e)).map((e) => `${e.lang} ${key(e)}`).sort())
      .toEqual(chapter2.map((e) => `${e.lang} ${key(e)}`).sort());
    expect(live.filter((e) => e.kind === 'page' && e.id === 'whos-who')).toHaveLength(2);
    expect(live.filter((e) => e.kind === 'person')).toHaveLength(58);
  });

  // Rulings R47, R52: the translations left to review are the model translations with no `checked_by` in the excerpts the
  // pages cite. The list names each page and excerpt; a checked translation, and an excerpt with no translation, are not on it.
  test('uncheckedTranslations names each page and excerpt with an unchecked model translation', () => {
    const store: Record<string, Excerpt> = {
      [excerptPath('etz-chaim', '1:2:1')]: { translation: { by: 'model', checked_by: null } } as Excerpt,
      [excerptPath('etz-chaim', '1:2:2')]: { translation: { by: 'model', checked_by: 'editor' } } as Excerpt,
      [excerptPath('rv1909', 'Gen 1:1')]: {} as Excerpt,
    };
    const read = (p: string) => store[p] ?? null;
    const cite = (locus: string, work = 'etz-chaim') => ({ lang: 'es', id: 'keter', sources: [{ work, locus }] });
    expect(uncheckedTranslations([cite('1:2:1')], read)).toEqual(['es/keter: etz-chaim 1:2:1']);
    expect(uncheckedTranslations([cite('1:2:2'), cite('Gen 1:1', 'rv1909'), cite('9:9')], read)).toEqual([]);
  });

  // Ruling R45 (final review I-5): the model never types a year. Each year in a page's period line is found in a stored,
  // retrieved record of a work the page cites: its Sefaria index record (src/data/records/, `npm run fetch:records`), its
  // Wikidata first publication (tests/fixtures/wikidata/, `npm run fetch:first-published`), or the text of an excerpt
  // the page cites. A year with no record leaves the page.
  test('every year in a period line is in a stored record of a work the page cites, or in an excerpt it cites', () => {
    const pages = entries().filter((e) => e.id !== CHAPTER_5 && e.chapter !== CHAPTER_5);
    expect(pages.filter((e) => yearsIn(e.period ?? '').length).length).toBeGreaterThan(0);
    const unbacked = pages.flatMap((e) => {
      const known = new Set(citedYears(e.sources));
      return yearsIn(e.period ?? '').filter((y) => !known.has(y)).map((y) => `${e.lang}/${e.id}${e.lens ? `-${e.lens}` : ''}: ${y}`);
    });
    expect(unbacked).toEqual([]);
  });

  test('chapter 5 shows only years from its records, writes other numbers in words and types no century', () => {
    const dir = join(probe, 'chapter-5');
    mkdirSync(dir);
    const page = (name: string, front: string, body: string, chapter = CHAPTER_5) =>
      writeFileSync(join(dir, `${name}.md`), `---\nchapter: ${chapter}\n${front}\n---\n${body}\n`);
    page('expulsion', 'visual:\n  kind: scene\n  scene: map\n  step: 4\nperiod: Edicto de Granada, 1492', 'En 1492 salieron de Castilla.<!-- PENDING: nota 22 -->');
    page('kircher', 'visual:\n  kind: image\n  id: kircher-systema-sephiroticum\nperiod: Athanasius Kircher, 1653\nsources:\n  - work: kircher-oedipus', 'Kircher lo publicó en 1652; la lámina es de 1653.');
    page('bad', 'visual:\n  kind: scene\n  scene: map\n  step: 4\nperiod: Edicto de Granada, 1493', 'Hacia el siglo XV, 22 senderos; in the 15th century.');
    page('elsewhere', 'id: other', 'En 1999, 22 senderos, siglo XIII.', 'ten-lights');
    // Final review I-1: Kircher's plate is of 1653; 1652 is tome I's first publication, a record of the work but not of
    // the plate. An image section's period line gives the image's own year.
    page('plate', 'visual:\n  kind: image\n  id: kircher-systema-sephiroticum\nperiod: Athanasius Kircher, 1652\nsources:\n  - work: kircher-oedipus', 'La lámina.');
    // Final review I-3: a span of time in words is a number the model worked out.
    page('spans', 'visual:\n  kind: scene\n  scene: map\n  step: 4', 'Dos siglos después, y cien años más tarde. For two centuries, a hundred years later, a century on.');
    const bad = join(dir, 'bad.md');
    const plate = join(dir, 'plate.md');
    const spans = join(dir, 'spans.md');
    expect(chapterFiveProblems(dir).sort()).toEqual([
      `${bad}: 15 is not a year; write it in words`,
      `${bad}: 1493 is in no record it rests on`,
      `${bad}: 22 is not a year; write it in words`,
      `${bad}: «15th century» types a century`,
      `${bad}: «siglo XV» types a century`,
      `${plate}: its period line does not give the image's year, 1653`,
      `${spans}: «Dos siglos» counts a span of time; tie it to a recorded year or leave it out`,
      `${spans}: «cien años» counts a span of time; tie it to a recorded year or leave it out`,
      `${spans}: «two centuries» counts a span of time; tie it to a recorded year or leave it out`,
      `${spans}: «a hundred years» counts a span of time; tie it to a recorded year or leave it out`,
      `${spans}: «a century» counts a span of time; tie it to a recorded year or leave it out`,
    ].sort());
    expect(chapterFiveProblems('src/content/pages')).toEqual([]);
  });

  // A `<!-- CONFLICT: … -->` comment marks a draft whose retrieved text contradicts the spec (Plan 2a, «Contradictions»);
  // a `<!-- PENDING … -->` comment marks a draft that rests on a reading awaiting Jossi's confirmation (R29; ruling R44).
  // Neither ships: a page whose status is not draft carries none. The check is run on a page made to fail, then on the content.
  test.each(['CONFLICT', 'PENDING'])('a page whose status is not draft carries no %s comment', (marker) => {
    const markedOutsideDrafts = (dir: string) => contentFiles(dir).filter((f) => {
      const text = readFileSync(f, 'utf8');
      const front = frontOf(text);
      return front?.status !== 'draft' && text.includes(`<!-- ${marker}`);
    });
    const dir = join(probe, marker);
    mkdirSync(dir);
    const page = (status: string) => `---\nstatus: ${status}\n---\n<!-- ${marker}: the page rests on something not yet settled. -->\n\nText.\n`;
    writeFileSync(join(dir, 'draft.md'), page('draft'));
    writeFileSync(join(dir, 'approved.md'), page('approved'));
    expect(markedOutsideDrafts(dir)).toEqual([join(dir, 'approved.md')]);
    expect(markedOutsideDrafts('src/content/pages')).toEqual([]);
  });

  // Final review I1 (ruling R29): the walk sections whose sentences rest on the model's reading of the Gra's figure carry
  // the PENDING R29 marker, and the marker names the readings Jossi has still to confirm, for as long as gra.json is a
  // draft (ruling R44). twenty-two-paths-mothers.md is not in the list: its three letters rest on the text (HaGra 5:2:4,
  // SY 3:6-9), and their channels run across, so neither a glyph reading nor the side Jojmá takes moves them.
  const R29_PAGES = ['twenty-two-paths', 'twenty-two-paths-thirty-two', 'twenty-two-paths-doubles', 'twenty-two-paths-simples',
    'twenty-two-paths-figure', 'how-the-world-unfolds', 'how-the-world-unfolds-tikkun'];
  // Jossi confirmed R29 (question 30, «all approved», 2026-12-06): A2, ת on the stem and the four glyph readings stand, the
  // Gra layout is approved, and the pages that rested on the reading no longer carry the marker.
  test('the Gra layout is approved and no page resting on its reading still carries a PENDING R29 marker', () => {
    const gra = JSON.parse(readFileSync('src/data/layouts/gra.json', 'utf8')) as { status: string };
    expect(gra.status).toBe('approved');
    for (const id of R29_PAGES) expect(readFileSync(`src/content/pages/es/walk/${id}.md`, 'utf8'), id).not.toMatch(/PENDING R29/);
  });

  // Ruling R46 (final review I3): an Ets Jaim passage has one "who" line across the site, «Isaac Luria, según Jaim Vital».
  // A period line that names Vital names him so, and a page that names Luria, in its period line or its text, cites the
  // two passages of Sha'ar HaHakdamot (Introductions 1:11-12) in which Vital names his master and his book.
  test('Vital is credited «Isaac Luria, según Jaim Vital», and a page that names Luria cites where Vital names him', () => {
    const pages = contentFiles('src/content/pages').map((f) => ({ f, text: readFileSync(f, 'utf8') })).map((p) => ({ ...p, front: frontOf(p.text) }));
    // The English twins say it in English («Isaac Luria, according to Chaim Vital»); tests/content-english.test.ts checks them.
    expect(pages.filter(({ front }) => front.lang !== 'en' && /Vital/.test(front.period ?? '') && !/Isaac Luria, según Jaim Vital/.test(front.period ?? '')).map(({ f }) => f)).toEqual([]);
    const cites = (front: (typeof pages)[number]['front'], locus: string) => !!front.sources?.some((s) => s.work === 'shaar-hahakdamot' && s.locus === locus);
    const naming = pages.filter(({ text }) => /Luria/.test(text));
    expect(naming.length).toBeGreaterThan(0);
    expect(naming.filter(({ front }) => !cites(front, 'Introductions 1:11') || !cites(front, 'Introductions 1:12')).map(({ f }) => f)).toEqual([]);
  });

  // No template sentences across pages (drafting rules; final review L125, L147, L165): the frames the final review found
  // repeated, each on one page at most. The sefirah opener «X (heb) es la N sefirá. En el dibujo…» on none.
  test('the template frames the final review found repeated stand on one page at most', () => {
    const bodies = contentFiles('src/content/pages').map((f) => ({ f, body: readFileSync(f, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '') }));
    const frames = ['otro libro de la Cabalá', 'Yosef Gikatilla, en Sha’arei Orá, *Las puertas de la luz*,', 'Empecemos por',
      'tienen un pasaje en que Elías habla a Dios y nombra las sefirot como partes de un cuerpo'];
    for (const frame of frames) {
      const on = bodies.filter(({ body }) => body.toLowerCase().includes(frame.toLowerCase())).map(({ f }) => f);
      expect(on.length, `«${frame}» on ${on.join(', ')}`).toBeLessThanOrEqual(1);
    }
    const opener = /^[^\s(]+ \(<span lang="he"[^>]*>[^<]*<\/span>\) es la [^\s.]+ sefirá\. En el dibujo/m;
    expect(bodies.filter(({ body }) => opener.test(body)).map(({ f }) => f)).toEqual([]);
  });

  // The final review's content fixes, kept from coming back: each phrase it corrected stays off every page.
  // A Spanish spelling fix holds on the Spanish pages only: English writes *ilan*, with no accent.
  test.each([
    ['Para la Cabalá, Dios no tiene límite', 'I2: Ets Jaim 1:2:1 says it of the light of Ein Sof, in Vital\'s words'],
    ['akudim', 'I6: a term the chapter 4 page never explained'],
    ['Por el medio bajan', 'L122: four down the middle of the drawing, three in Cordovero\'s figure'],
    ['*ilan*', 'L125: ilán', 'src/content/pages/es'],
    ['koaj', 'L184: kóaj'],
    ['saca su fuerza a la obra', 'L184: a calque of מוציא כחו אל הפועל'],
    ['su contención', 'L224: glossed guevurá, not midá'],
  ])('«%s» is on no page (%s)', (phrase, _why, root = 'src/content/pages') => {
    const on = contentFiles(root).filter((f) => readFileSync(f, 'utf8').includes(phrase));
    expect(on).toEqual([]);
  });

  // Final review I5: on Guevurá's pages *pájad* is «temor» in every lens, never «pavor».
  test('Guevurá’s pages call pájad «temor», never «pavor»', () => {
    const pages = contentFiles('src/content/pages').filter((f) => frontOf(readFileSync(f, 'utf8')).id === 'gevurah' && frontOf(readFileSync(f, 'utf8')).lens !== 'western');
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const f of pages) expect(readFileSync(f, 'utf8'), f).not.toMatch(/pavor/);
  });

  // Fix wave, item 3: the Tanya's פחד is «temor» on every page, told apart from yirá where both stand, so no page says
  // «pavor». Today every «pavor» the pages had translated פחד (Tanya I 3:7, I 41:8, IV 15:17, IV 15:31).
  test('no page renders pájad as «pavor»', () => {
    const on = contentFiles('src/content/pages').filter((f) => /pavor/i.test(readFileSync(f, 'utf8')));
    expect(on).toEqual([]);
  });

  // Each Bible work is cited under its own locus. Where the Hebrew and the Reina-Valera number a chapter differently,
  // a page that cites both under one locus quotes two different verses: refuse it.
  test('no page cites the Hebrew and the Reina-Valera under one locus where their numbering differs', () => {
    const shared = entries().flatMap((e) => {
      const he = new Set((e?.sources ?? []).filter((s) => s.work === 'tanakh-he').map((s) => String(s.locus)));
      return (e?.sources ?? []).filter((s) => s.work === 'rv1909' && he.has(String(s.locus)) && versesDiffer(String(s.locus)))
        .map((s) => `${e.id} (${e.lang}): ${s.locus}`);
    });
    expect(shared).toEqual([]);
  });
});
