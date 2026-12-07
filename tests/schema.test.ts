import { expect, test } from 'vitest';
import { ERAS } from '../src/lib/eras';
import { pageSchema } from '../src/lib/schema';

const common = {
  label: 'tradition', period: 'Medieval', sources: [{ work: 'sefer-yetzirah', locus: '1:1' }],
  status: 'draft', drafted_by: 'claude', drafted_on: '2026-12-05',
};
const validSefirah = { ...common, kind: 'sefirah', id: 'hesed', lang: 'es', title: 'Jésed', lens: 'jewish' };
const validLetter = { ...common, kind: 'letter', id: 'alef', lang: 'en', title: 'Alef', lens: 'jewish' };
const validSection = { ...common, kind: 'section', id: 'w2a', lang: 'en', title: 'Unfolding', chapter: 'ch2', order: 1 };

test('accepts a valid sefirah', () => expect(pageSchema.safeParse(validSefirah).success).toBe(true));
test('rejects a page with no sources', () => expect(pageSchema.safeParse({ ...validSefirah, sources: [] }).success).toBe(false));
test('rejects an inner lens on a letter', () => expect(pageSchema.safeParse({ ...validLetter, lens: 'inner' }).success).toBe(false));
test('accepts a section with a scene visual', () => expect(pageSchema.safeParse({ ...validSection, visual: { kind: 'scene', scene: 'map' } }).success).toBe(true));
// Chapter 5: the map steps by era, so a step past the last era is a typo the build must catch.
test('a map step is an era: the last is accepted, one past it refused, naming the count', () => {
  expect(pageSchema.safeParse({ ...validSection, visual: { kind: 'scene', scene: 'map', step: ERAS.length - 1 } }).success).toBe(true);
  const r = pageSchema.safeParse({ ...validSection, visual: { kind: 'scene', scene: 'map', step: ERAS.length } });
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.error?.issues)).toContain(`${ERAS.length} eras`);
});
test('rejects a malformed drafted_on date', () => expect(pageSchema.safeParse({ ...validSefirah, drafted_on: '5/12/2026' }).success).toBe(false));

const treeSection = (visual: object) => ({ ...validSection, visual: { kind: 'tree', ...visual } });
test('accepts a tree visual that names known sefirot and letters', () =>
  expect(pageSchema.safeParse(treeSection({ show: ['keter', 'aleph'], highlight: ['daat'] })).success).toBe(true));
test('rejects a visual.show id that is not a sefirah or letter, naming the id', () => {
  const r = pageSchema.safeParse(treeSection({ show: ['keter', 'chesed'] }));
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.error?.issues)).toContain('chesed');
});
test('rejects a visual.highlight id that is not known', () =>
  expect(pageSchema.safeParse(treeSection({ highlight: ['nope'] })).success).toBe(false));
test('rejects a sefirah file with a letter id, and a letter file with a sefirah id', () => {
  expect(pageSchema.safeParse({ ...validSefirah, id: 'aleph' }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validLetter, id: 'hesed' }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validLetter, id: 'aleph' }).success).toBe(true);
});
test('accepts an unquoted YAML date and normalises it to YYYY-MM-DD', () => {
  const r = pageSchema.safeParse({ ...validSefirah, drafted_on: new Date('2026-12-05T00:00:00Z') });
  expect(r.success).toBe(true);
  expect(r.success && r.data.drafted_on).toBe('2026-12-05');
});
test('rejects an invalid Date', () => expect(pageSchema.safeParse({ ...validSefirah, drafted_on: new Date('nope') }).success).toBe(false));

// The Hermetic lens's grade of the Order (777 col. CXXI): a fact of Hermetic sefirah pages only (alchemy design §5).
test('accepts a grade on a Hermetic sefirah', () =>
  expect(pageSchema.safeParse({ ...validSefirah, lens: 'western', grade: 'Adeptus Exemptus (7°=4□)' }).success).toBe(true));
test.each(['jewish', 'inner'])('rejects a grade on a %s sefirah, naming the field', (lens) => {
  const r = pageSchema.safeParse({ ...validSefirah, lens, grade: 'Magus (9°=2□)' });
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.error?.issues)).toContain('grade');
});
// Chapter 5 (2026-12-06): a section's influences, each with one of four labels, and an image visual naming an image data file.
test('accepts influences with the four labels, and refuses any other label', () => {
  for (const label of ['lineage', 'debated', 'parallel', 'modern'])
    expect(pageSchema.safeParse({ ...validSection, influences: [{ name: 'El neoplatonismo', label }] }).success, label).toBe(true);
  expect(pageSchema.safeParse({ ...validSection, influences: [{ name: 'El neoplatonismo', label: 'influence' }] }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validSection, influences: [{ name: '', label: 'lineage' }] }).success).toBe(false);
});
test('an image visual names an image data file; an unknown id is refused, naming it', () => {
  expect(pageSchema.safeParse({ ...validSection, visual: { kind: 'image', id: 'ricius-portae-lucis-title' } }).success).toBe(true);
  const r = pageSchema.safeParse({ ...validSection, visual: { kind: 'image', id: 'no-such-image' } });
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.error?.issues)).toContain('no-such-image');
});

// Who's who (spec 2026-12-06 whos-who §7): a person entry is the approved prose of one person's entry, in one language.
// It has no title, label or period of its own: its name comes from src/data/people.json, and it has no footer.
const validPerson = { kind: 'person', id: 'vital', lang: 'es', status: 'draft', drafted_by: 'claude-opus-5-5', drafted_on: '2026-12-06', sources: [], wiki: ['es'] };
test('accepts a person entry with no sources of its own and the Wikipedia snapshots it rests on', () =>
  expect(pageSchema.safeParse(validPerson).success).toBe(true));
test('a person entry names a person of the registry, naming the id it does not know', () => {
  const r = pageSchema.safeParse({ ...validPerson, id: 'nobody' });
  expect(r.success).toBe(false);
  expect(JSON.stringify(r.error?.issues)).toContain('nobody');
});
// A person with no Wikipedia article in either language rests on a work instead (Ezra of Girona, Jossi 2026-12-07).
test('a person entry rests on a Wikipedia snapshot of a known language, or on a work when it has none', () => {
  expect(pageSchema.safeParse({ ...validPerson, wiki: [] }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validPerson, wiki: ['fr'] }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validPerson, wiki: [], sources: [{ work: 'scholem-major-trends' }] }).success).toBe(true);
});
test('a person entry has no title, label or period of its own', () => {
  expect(pageSchema.safeParse({ ...validPerson, title: 'Jaim Vital' }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validPerson, label: 'tradition' }).success).toBe(false);
  expect(pageSchema.safeParse({ ...validPerson, period: 'Safed' }).success).toBe(false);
});
