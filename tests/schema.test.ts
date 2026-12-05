import { expect, test } from 'vitest';
import { pageSchema } from '../src/lib/schema';

const common = {
  label: 'tradition', period: 'Medieval', sources: [{ work: 'Sefer Yetzirah', locus: '1:1' }],
  status: 'draft', drafted_by: 'claude', drafted_on: '2026-12-05',
};
const validSefirah = { ...common, kind: 'sefirah', id: 'hesed', lang: 'es', title: 'Jésed', lens: 'jewish' };
const validLetter = { ...common, kind: 'letter', id: 'alef', lang: 'en', title: 'Alef', lens: 'jewish' };
const validSection = { ...common, kind: 'section', id: 'w2a', lang: 'en', title: 'Unfolding', chapter: 'ch2', order: 1 };

test('accepts a valid sefirah', () => expect(pageSchema.safeParse(validSefirah).success).toBe(true));
test('rejects a page with no sources', () => expect(pageSchema.safeParse({ ...validSefirah, sources: [] }).success).toBe(false));
test('rejects an inner lens on a letter', () => expect(pageSchema.safeParse({ ...validLetter, lens: 'inner' }).success).toBe(false));
test('accepts a section with a scene visual', () => expect(pageSchema.safeParse({ ...validSection, visual: { kind: 'scene', scene: 'map' } }).success).toBe(true));
test('rejects a malformed drafted_on date', () => expect(pageSchema.safeParse({ ...validSefirah, drafted_on: '5/12/2026' }).success).toBe(false));
