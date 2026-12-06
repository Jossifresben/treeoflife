// Plan 2b: the English twins of the approved Spanish pages. The checker (tests/helpers/twins.ts) pins what an English
// page may not do: drift from its Spanish twin, keep Spanish in it, or quote a source with a translation the stored
// excerpt does not hold. Every Spanish page has its twin (Task 7), and every translation the English quotes is stored.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildExcerpt, excerptPath as libExcerptPath } from '../scripts/excerpt-lib.mjs';
import { excerptPath, type Excerpt } from '../src/lib/excerpts';
import { quoteProblems, readPages, translatedExcerpts, twinOf, twinProblems, type Page } from './helpers/twins';

const rec = (f: string) => readFileSync(`tests/fixtures/excerpts/${f}`, 'utf8');
const JPS = 'The Holy Scriptures: A New Translation (JPS 1917)';
const fakeFetch = (body: string) => {
  const calls: string[] = [];
  const f = async (url: string) => { calls.push(url); return { ok: true, status: 200, statusText: 'OK', json: async () => JSON.parse(body), text: async () => body }; };
  return { f, calls };
};

describe('jps1917', () => {
  const work = { id: 'jps1917', retrieve: { route: 'sefaria', index: 'Bible', verses: 'bible', version: `english|${JPS}` } };

  test('jps1917 is fetched from Sefaria with its version, plain text, at the Hebrew numbering', async () => {
    const { f, calls } = fakeFetch(rec('sefaria-jps1917-genesis-31-53.json'));
    const e = await buildExcerpt({ work, locus: 'Genesis 31:53', fetch: f, now: '2026-12-06' });
    expect(calls).toEqual([`https://www.sefaria.org/api/v3/texts/Genesis%2031%3A53?version=${encodeURIComponent(`english|${JPS}`)}`]);
    expect(e.text).not.toMatch(/[<*]/);
    expect(e.text).toMatch(/^The God of Abraham, and the God of Nahor/);
    expect(e.version).toBe(JPS);
    expect(e.url).toBe('https://www.sefaria.org/Genesis.31.53');
    expect(libExcerptPath('jps1917', 'Psalms 22:29')).toMatch(/jps1917\/psalms-22-29\.json$/);
  });

  test('jps1917 drops footnote markers and footnote text', async () => {
    const body = JSON.stringify({ versions: [{ versionTitle: JPS, license: 'Public Domain', text: 'I have got<sup class="footnote-marker">a</sup><i class="footnote">Heb. <i>kanithi</i>.</i>ten a <b>man</b>.' }] });
    const e = await buildExcerpt({ work, locus: '1 Samuel 15:29', fetch: fakeFetch(body).f, now: '2026-12-06' });
    expect(e.text).toBe('I have gotten a man.');
    expect(e.url).toBe('https://www.sefaria.org/1_Samuel.15.29');
  });

  test('the registry entry reads the way the route expects', () => {
    const w = JSON.parse(readFileSync('src/data/works.json', 'utf8')).find((x: { id: string }) => x.id === 'jps1917');
    expect(w.retrieve).toEqual(work.retrieve);
    expect(w.kind).toBe('primary');
    expect(w.tradition).toBe('bible');
  });
});

// The Hebrew and RV numbering differ in two cited Psalms; every other pair has the same locus.
const KNOWN_PAIRS = new Set(['Psalms 22:29|Psalms 22:28', 'Psalms 42:3|Psalms 42:2']);

describe('every Spanish rv1909 citation', () => {
  test('every Spanish rv1909 citation sits right after its tanakh-he citation', () => {
    const bad: string[] = [];
    for (const p of readPages('es')) {
      (p.front.sources ?? []).forEach((s, i) => {
        const prev = p.front.sources?.[i - 1];
        if (s.work !== 'rv1909') return;
        if (prev?.work !== 'tanakh-he') bad.push(`${p.file}: rv1909 ${s.locus}`);
        else if (!KNOWN_PAIRS.has(`${prev.locus}|${s.locus}`) && String(prev.locus) !== String(s.locus)) bad.push(`${p.file}: tanakh-he ${prev.locus} is paired with rv1909 ${s.locus}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

// One real Spanish page, and an English twin made by hand, then broken one thing at a time.
describe('twinProblems', () => {
  const es = readPages('es').find((p) => p.file.endsWith('tree/hesed-jewish.md'))!;
  const enBody = [
    'Below Chokhmah, on the right side of the drawing, comes the fourth sefirah: Chesed (<span lang="he" dir="rtl">חסד</span>).',
    'Sha’arei Orah, *The Gates of Light*, by Yosef Gikatilla, explains the word. Chesed is what someone does without being bound by right: they do it because they want to, with nothing forcing them, out of kindness. It is the opposite of what is done from necessity. That is how, he says, God created the world: by chesed, lacking nothing, to do good to his creatures.',
    'In the gate he gives to Chesed, Gikatilla speaks of the holy name El (<span lang="he" dir="rtl">א&quot;ל</span>). It is the name in charge of chesed and mercy, he writes, and the quality Abraham inherited. In the book’s introduction he tells it another way: Abraham took the right side, which is the quality of chesed.',
    'Abraham, according to Gikatilla, served God from chesed. Nobody taught him. He had no teacher and no father to instruct him, and no prophet came to warn him. He looked, searched and understood by himself, until he came to know the kingdom of God. As God created the world by chesed, Abraham came to know his Creator by chesed.',
    'Gikatilla gives each patriarch the name of his quality. Abraham is called chesed. Isaac, who took the left side, is called pachad (<span lang="he" dir="rtl">פחד</span>), “fear,” the word the JPS 1917 translation uses in Genesis 31:53: “the Fear of his father Isaac.” Jacob, who held both without leaning right or left, is called truth.',
    'When Elijah, in the Tikunei ha-Zohar, tells God which part of the body each sefirah is, he starts with Chesed: “Chesed, the right arm.”',
  ].join('\n\n');
  const en: Page = {
    file: 'src/content/pages/en/tree/hesed-jewish.md',
    front: {
      ...es.front, lang: 'en', title: 'Chesed', period: 'Yosef Gikatilla, 1260–1300; Tikunei ha-Zohar', meaning: 'Kindness', divine_name: 'א"ל', body: 'Right arm', status: 'draft',
      sources: es.front.sources!.map((s) => (s.work === 'rv1909' ? { work: 'jps1917', locus: s.locus } : s)),
    },
    body: enBody,
  };
  const words = (s: string) => s.replace(/<[^>]*>/g, '').split(/\s+/).filter(Boolean).length;
  const only = (page: Page, re: RegExp) => {
    const got = twinProblems(es, page);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatch(re);
    expect(got[0]).toContain(page.file);
  };

  test('the real Spanish page is the one the checks expect', () => {
    expect(es.body.split(/\n\s*\n/).length).toBe(6);
    expect(es.front.sources!.some((s) => s.work === 'rv1909')).toBe(true);
    expect(twinOf(en, readPages('es'))?.file).toBe(es.file);
  });
  test('the clean twin yields no problems', () => expect(twinProblems(es, en)).toEqual([]));
  test('lens differs', () => only({ ...en, front: { ...en.front, lens: 'inner' } }, /lens/));
  test('rv1909 left in the sources', () => only({ ...en, front: { ...en.front, sources: es.front.sources } }, /sources/));
  test('jps1917 at the RV locus where the Hebrew has another', () => {
    const sources = [...es.front.sources!.slice(0, 5), { work: 'tanakh-he', locus: 'Psalms 22:29' }, { work: 'jps1917', locus: 'Psalms 22:28' }];
    const pair = { ...es, front: { ...es.front, sources: [...es.front.sources!.slice(0, 5), { work: 'tanakh-he', locus: 'Psalms 22:29' }, { work: 'rv1909', locus: 'Psalms 22:28' }] } };
    expect(twinProblems(pair, { ...en, front: { ...en.front, sources: sources.map((s) => (s.locus === 'Psalms 22:28' ? { ...s, locus: 'Psalms 22:29' } : s)) } })).toEqual([]);
    const got = twinProblems(pair, { ...en, front: { ...en.front, sources } });
    expect(got).toHaveLength(1);
    expect(got[0]).toMatch(/sources/);
  });
  test('rv1909 with no tanakh-he before it in the Spanish sources', () => {
    const lone = { ...es, front: { ...es.front, sources: [{ work: 'rv1909', locus: 'Genesis 31:53' }] } };
    const got = twinProblems(lone, { ...en, front: { ...en.front, sources: [{ work: 'jps1917', locus: 'Genesis 31:53' }] } });
    expect(got).toHaveLength(1);
    expect(got[0]).toMatch(/sources.*no tanakh-he/);
    expect(got[0]).not.toMatch(/undefined/);
  });
  test('a parsed visual object is compared by value: an identical one passes, a changed one is one message', () => {
    const visual = { kind: 'scene', scene: 'unfold', show: ['keter', 'hokhmah'] } as unknown as string;
    const esV = { ...es, front: { ...es.front, visual } };
    expect(twinProblems(esV, { ...en, front: { ...en.front, visual: structuredClone(visual) } })).toEqual([]);
    const changed = twinProblems(esV, { ...en, front: { ...en.front, visual: { kind: 'scene', scene: 'unfold', show: ['keter'] } as unknown as string } });
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatch(/visual/);
  });
  test('a paragraph added', () => only({ ...en, body: `${enBody}\n\nOne more paragraph.` }, /paragraphs: 6 vs 7/));
  test('B15: an English quote the Spanish follows with its translation takes none on the English page', () => {
    const q = '<blockquote lang="en">the Great Mother of us all.</blockquote>';
    const esQ = { ...es, body: `${es.body.trimEnd()}\n\n${q}\n\n> la Gran Madre de todos nosotros.\n` };
    expect(twinProblems(esQ, { ...en, body: `${enBody}\n\n${q}` })).toEqual([]);
    const kept = twinProblems(esQ, { ...en, body: `${enBody}\n\n${q}\n\n> the Great Mother of us all.` });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatch(/paragraphs: 8 vs 8 .*7 expected/);
  });
  test('a Hebrew span dropped', () => only({ ...en, body: enBody.replace(' (<span lang="he" dir="rtl">חסד</span>)', '') }, /hebrew/));
  test('a Spanish name in the body', () => only({ ...en, body: enBody.replace('Chesed (', 'Jésed (') }, /Spanish/));
  test('Spanish quotation marks in the body', () => only({ ...en, body: enBody.replace('“Chesed, the right arm.”', '«Chesed, the right arm.»') }, /Spanish/));
  test('the word «según» in the body', () => only({ ...en, body: enBody.replace('according to', 'según') }, /Spanish/));
  test('a Spanish name in the title', () => only({ ...en, front: { ...en.front, title: 'Jésed' } }, /Spanish/));
  test('status approved', () => only({ ...en, front: { ...en.front, status: 'approved' } }, /draft/));
  test('the body padded to 1.3 times the Spanish word count', () => {
    const pad = Array(Math.ceil(1.3 * words(es.body)) - words(enBody)).fill('word').join(' ');
    only({ ...en, body: `${enBody} ${pad}` }, /words/);
  });
  test('a name that is the same in both languages is not flagged', () => expect(twinProblems(es, { ...en, body: enBody.replace('Chesed (', 'Hod (') })).toEqual([]));
});

describe('quoteProblems', () => {
  const ex = (e: Partial<Excerpt>) => e as Excerpt;
  const store: Record<string, Excerpt> = {
    [excerptPath('levi-dogme-rituel', 'Chapter 1')]: ex({ work: 'levi-dogme-rituel', locus: 'Chapter 1', text: 'La Couronne, le pouvoir équilibrant.', translation: { by: 'model', checked_by: null, es: 'La Corona, el poder que equilibra.', en: 'The Crown, the balancing power.' } }),
    [excerptPath('mathers-kabbalah-unveiled', '1:1')]: ex({ work: 'mathers-kabbalah-unveiled', locus: '1:1', text: 'From the third cavity there go forth a thousand times a thousand conclaves and assemblies, wherein Daath, Knowledge, is contained and dwelleth.' }),
    [excerptPath('tanakh-he', 'Genesis 31:53')]: ex({ work: 'tanakh-he', locus: 'Genesis 31:53', text: 'אֱלֹהֵי אַבְרָהָם וֵאלֹהֵי נָחוֹר יִשְׁפְּטוּ בֵינֵינוּ.' }),
    [excerptPath('jps1917', 'Genesis 31:53')]: ex({ work: 'jps1917', locus: 'Genesis 31:53', text: 'The God of Abraham, and the God of Nahor, the God of their father, judge betwixt us.' }),
  };
  const read = (p: string) => store[p] ?? null;
  const page = (work: string, locus: string, body: string, extra: Array<{ work: string; locus: string }> = []): Page => ({
    file: 'src/content/pages/en/tree/x.md', front: { lang: 'en', sources: [{ work, locus }, ...extra] }, body,
  });
  const fr = '<blockquote lang="fr">La Couronne, le pouvoir équilibrant.</blockquote>';

  test('quoteProblems: a translation under a quote must be the cited excerpt’s, verbatim', () => {
    expect(quoteProblems(page('levi-dogme-rituel', 'Chapter 1', `${fr}\n\n> The Crown, the balancing power.`), read)).toEqual([]);
    const paraphrase = quoteProblems(page('levi-dogme-rituel', 'Chapter 1', `${fr}\n\n> The Crown, the power that balances.`), read);
    expect(paraphrase).toHaveLength(1);
    expect(paraphrase[0]).toContain('src/content/pages/en/tree/x.md');
    expect(paraphrase[0]).toContain('levi-dogme-rituel');
    const mathers = '<blockquote lang="en">From the third cavity there go forth a thousand times a thousand conclaves and assemblies, wherein […] Daath, Knowledge, is contained and dwelleth.</blockquote>';
    expect(quoteProblems(page('mathers-kabbalah-unveiled', '1:1', `${mathers}\n\n> From the third cavity there go forth a thousand times a thousand conclaves and assemblies, wherein Daath, Knowledge, is contained and dwelleth.`), read)).toEqual([]);
    const bible = '<blockquote lang="he" dir="rtl">אֱלֹהֵי אַבְרָהָם וֵאלֹהֵי נָחוֹר</blockquote>';
    const cited = [{ work: 'jps1917', locus: 'Genesis 31:53' }];
    expect(quoteProblems(page('tanakh-he', 'Genesis 31:53', `${bible}\n\n> The God of Abraham, and the God of Nahor, the God of their father, judge betwixt us.`, cited), read)).toEqual([]);
    const reTranslated = quoteProblems(page('tanakh-he', 'Genesis 31:53', `${bible}\n\n> The God of Abraham and the God of Nahor judge between us.`, cited), read);
    expect(reTranslated).toHaveLength(1);
    expect(reTranslated[0]).toContain('tanakh-he');
  });
  test('a quote found in no cited excerpt is one problem, and a quote with no translation under it is another', () => {
    expect(quoteProblems(page('levi-dogme-rituel', 'Chapter 1', '<blockquote lang="fr">Une autre phrase.</blockquote>\n\n> Another sentence.'), read)).toHaveLength(1);
    expect(quoteProblems(page('levi-dogme-rituel', 'Chapter 1', `${fr}\n\nA paragraph.`), read)).toHaveLength(1);
    const spaced = quoteProblems(page('levi-dogme-rituel', 'Chapter 1', `${fr}\n\n\n> The Crown, the balancing power.`), read);
    expect(spaced).toHaveLength(1);
    expect(spaced[0]).toContain('src/content/pages/en/tree/x.md');
    expect(quoteProblems(page('levi-dogme-rituel', 'Chapter 1', `${fr}\n\nA paragraph.\n\n> The Crown, the balancing power.`), read)).toHaveLength(1);
  });
  test('B15: on an English page an English quote needs no block under it; on a Spanish page it still does', () => {
    const mathers = '<blockquote lang="en">From the third cavity there go forth a thousand times a thousand conclaves and assemblies, wherein Daath, Knowledge, is contained and dwelleth.</blockquote>';
    expect(quoteProblems(page('mathers-kabbalah-unveiled', '1:1', `${mathers}\n\nA paragraph.`), read)).toEqual([]);
    const es = page('mathers-kabbalah-unveiled', '1:1', `${mathers}\n\nUn párrafo.`);
    expect(quoteProblems({ ...es, front: { ...es.front, lang: 'es' } }, read)).toHaveLength(1);
  });
  test('a quote made only of elisions is not found', () => {
    expect(quoteProblems(page('levi-dogme-rituel', 'Chapter 1', '<blockquote lang="fr">[…]</blockquote>\n\n> […]'), read)).toHaveLength(1);
  });
});

describe('the English pages', () => {
  const es = readPages('es');
  const en = readPages('en');
  const read = (p: string) => { try { return JSON.parse(readFileSync(p, 'utf8')) as Excerpt; } catch { return null; } };

  test('every English page is the twin of a Spanish page, with no problems', () => {
    const problems = en.flatMap((p) => {
      const twin = twinOf(p, es);
      return twin ? [...twinProblems(twin, p), ...quoteProblems(p, read)] : [`${p.file}: no Spanish twin`];
    });
    expect(problems).toEqual([]);
  });

  test('period lines naming Vital say "Isaac Luria, according to Chaim Vital"', () => {
    expect(en.filter((p) => /Vital/.test(p.front.period ?? '') && !/Isaac Luria, according to Chaim Vital/.test(p.front.period ?? '')).map((p) => p.file)).toEqual([]);
  });

  // Task 7: the plan is done when every approved Spanish page has exactly one English twin, at the Spanish file name.
  test('all 56 Spanish pages have an English twin', () => {
    expect(es).toHaveLength(56);
    expect(en).toHaveLength(56);
    const lacking = es.flatMap((p) => {
      const twins = en.filter((x) => twinOf(x, [p]) === p);
      if (twins.length !== 1) return [`${p.file}: ${twins.length} English twins`];
      const want = p.file.replace('src/content/pages/es/', 'src/content/pages/en/');
      return twins[0].file === want ? [] : [`${p.file}: its twin is ${twins[0].file}, not ${want}`];
    });
    expect(lacking).toEqual([]);
  });

  // Every quote the English shows in translation has its English stored with the excerpt (translation.en), so production
  // can show it once the editor checks it. That is each excerpt an English page cites whose Spanish is a model translation
  // (translation.es), save the works already in English (Mathers, Crowley: ruling B15), and each excerpt an English page
  // quotes in a blockquote that is neither English nor the Hebrew Bible (a Latin column of Crowley's: ruling B16).
  // The editor decided (2026-12-06) to check the English at the end and not to be recorded as checker, so this plan sets
  // no checked_by: every translation.en in the store has checked_by null until he says how a check is marked.
  const ENGLISH_WORKS = new Set(['mathers-kabbalah-unveiled', 'crowley-777']);
  test('every excerpt an English page quotes in translation has translation.en, and none has checked_by set by this plan', () => {
    const missing = new Set<string>();
    for (const p of en) {
      for (const s of p.front.sources ?? []) {
        if (s.locus === undefined || ENGLISH_WORKS.has(s.work)) continue;
        const e = read(excerptPath(s.work, String(s.locus)));
        if (e?.translation && !e.translation.en?.trim()) missing.add(`${p.file}: ${s.work} ${s.locus} has a Spanish translation and no translation.en`);
      }
      for (const h of translatedExcerpts(p, read)) {
        if (!h.excerpt.translation?.en?.trim()) missing.add(`${p.file}: ${h.work} ${h.locus} is quoted in translation and has no translation.en`);
      }
    }
    expect([...missing]).toEqual([]);

    const store = readdirSync('src/data/excerpts', { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.json')).map((d) => join(d.parentPath, d.name));
    const english = store.map((f) => ({ f, e: read(f)! })).filter(({ e }) => e.translation?.en !== undefined);
    expect(english.length).toBeGreaterThanOrEqual(122);
    expect(english.filter(({ e }) => e.translation!.checked_by !== null).map(({ f, e }) => `${f}: checked_by ${JSON.stringify(e.translation!.checked_by)}`)).toEqual([]);
    expect(english.filter(({ e }) => e.translation!.by !== 'model').map(({ f }) => f)).toEqual([]);
  });
});
