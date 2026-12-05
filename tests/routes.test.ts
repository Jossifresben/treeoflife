import { expect, test } from 'vitest';
import { assertUniquePaths, sourcesPaths, walkOf } from '../src/lib/routes';

test('assertUniquePaths passes distinct routes', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'a' }, { lang: 'es', path: 'a' }, { lang: 'en', path: 'b' }])).not.toThrow());
test('assertUniquePaths throws on a collision, naming it', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'about' }, { lang: 'en', path: 'about' }])).toThrow(/en\/about/));

const chapter = (lang: 'es' | 'en', id: string, order: number) => ({ page: { entry: { data: {
  kind: 'chapter' as const, id, slug: `${id}-${lang}`, lang, order, title: `${id} ${lang}`,
  label: 'tradition' as const, period: 'Medieval', sources: [{ work: 'Zohar' }],
  status: 'approved' as const, drafted_by: 'claude', drafted_on: '2026-12-05',
} } } });
const page = (lang: 'es' | 'en') => ({ page: { entry: { data: {
  kind: 'page' as const, id: 'about', slug: 'about', lang, title: 'About',
  label: 'tradition' as const, period: 'Medieval', sources: [{ work: 'Zohar' }],
  status: 'approved' as const, drafted_by: 'claude', drafted_on: '2026-12-05',
} } } });

test('walkOf: the chapters of one language, in order, at their URLs', () =>
  expect(walkOf([chapter('en', 'c3', 3), page('en'), chapter('es', 'c1', 1), chapter('en', 'c1', 1)], 'en')).toEqual([
    { url: '/en/walk/c1-en/', title: 'c1 en' },
    { url: '/en/walk/c3-en/', title: 'c3 en' },
  ]));
test('walkOf: no chapters, no walk', () => expect(walkOf([page('es')], 'es')).toEqual([]));

test('the Sources routes are part of the uniqueness check', () => {
  expect(sourcesPaths()).toEqual([{ lang: 'es', path: 'fuentes' }, { lang: 'en', path: 'sources' }]);
  expect(() => assertUniquePaths([{ lang: 'en', path: 'sources' }, ...sourcesPaths()])).toThrow(/en\/sources/);
  expect(() => assertUniquePaths([{ lang: 'es', path: 'sources' }, ...sourcesPaths()])).not.toThrow();
});
