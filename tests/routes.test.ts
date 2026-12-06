import { expect, test } from 'vitest';
import { assertUniquePaths, urlOf, walkOf } from '../src/lib/routes';

test('assertUniquePaths passes distinct routes', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'a' }, { lang: 'es', path: 'a' }, { lang: 'en', path: 'b' }])).not.toThrow());
test('assertUniquePaths throws on a collision, naming it', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'about' }, { lang: 'en', path: 'about' }])).toThrow(/en\/about/));

const chapter = (lang: 'es' | 'en', id: string, order: number) => ({ page: { entry: { data: {
  kind: 'chapter' as const, id, slug: `${id}-${lang}`, lang, order, title: `${id} ${lang}`,
  label: 'tradition' as const, period: 'Medieval', sources: [{ work: 'zohar' }],
  status: 'approved' as const, drafted_by: 'claude', drafted_on: '2026-12-05',
} } } });
const page = (lang: 'es' | 'en') => ({ page: { entry: { data: {
  kind: 'page' as const, id: 'about', slug: 'about', lang, title: 'About',
  label: 'tradition' as const, period: 'Medieval', sources: [{ work: 'zohar' }],
  status: 'approved' as const, drafted_by: 'claude', drafted_on: '2026-12-05',
} } } });

test('walkOf: the chapters of one language, in order, at their URLs', () =>
  expect(walkOf([chapter('en', 'c3', 3), page('en'), chapter('es', 'c1', 1), chapter('en', 'c1', 1)], 'en')).toEqual([
    { url: '/en/story/c1-en/', title: 'c1 en' },
    { url: '/en/story/c3-en/', title: 'c3 en' },
  ]));
test('walkOf: no chapters, no walk', () => expect(walkOf([page('es')], 'es')).toEqual([]));

// Who's who (spec 2026-12-06 whos-who §7): a person entry is shown on the Who's who page, never at a URL of its own.
test('a person entry has no URL of its own', () => {
  expect(urlOf({ kind: 'person', id: 'vital', lang: 'es', status: 'draft', drafted_by: 'x', drafted_on: '2026-12-06', sources: [], wiki: ['es'] } as never)).toBeNull();
});
