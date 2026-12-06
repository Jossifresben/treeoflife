import { describe, expect, test } from 'vitest';
import { homeLast, LAST_KEY, readLast } from '../src/lib/last-page';
import { memStorage, throwingStorage } from './helpers/storage';

const stored = (v: unknown) => memStorage({ [LAST_KEY]: typeof v === 'string' ? v : JSON.stringify(v) });

describe('readLast', () => {
  test('a page of this site in the language asked, with its label', () => {
    expect(readLast(stored({ path: '/en/tree/chesed/hasidism/', label: 'Chesed · Hasidism' }), 'en'))
      .toEqual({ path: '/en/tree/chesed/hasidism/', label: 'Chesed · Hasidism' });
    expect(readLast(stored({ path: '/es/acerca/', label: 'Sobre el sitio' }), 'es')).toEqual({ path: '/es/acerca/', label: 'Sobre el sitio' });
  });
  test('nothing stored, storage that throws, or no storage gives null', () => {
    expect(readLast(memStorage(), 'en')).toBeNull();
    expect(readLast(throwingStorage, 'en')).toBeNull();
    expect(readLast(null, 'en')).toBeNull();
  });
  test('a value that does not parse, or is not an object of two strings, gives null', () => {
    for (const v of ['{', 'null', '"x"', '[]', JSON.stringify({ path: '/en/about/' }), JSON.stringify({ path: 1, label: 'x' })])
      expect(readLast(stored(v), 'en'), v).toBeNull();
  });
  test('a page in the other language, the home itself, or a path that is not one of this site’s gives null', () => {
    for (const path of ['/es/acerca/', '/en/', '/', 'https://evil.example/en/about/', '//evil.example/en/about/', '/en/about', '/en/../x/', 'javascript:alert(1)'])
      expect(readLast(stored({ path, label: 'About' }), 'en'), path).toBeNull();
  });
  test('an empty or overlong label gives null', () => {
    expect(readLast(stored({ path: '/en/about/', label: '  ' }), 'en')).toBeNull();
    expect(readLast(stored({ path: '/en/about/', label: 'x'.repeat(121) }), 'en')).toBeNull();
  });
});

describe('homeLast', () => {
  test('the last page, unless it is a chapter of the walk', () => {
    expect(homeLast(stored({ path: '/en/tree/aleph/hermetic/', label: 'Aleph · Hermetic' }), 'en', '/en/story/'))
      .toEqual({ path: '/en/tree/aleph/hermetic/', label: 'Aleph · Hermetic' });
    expect(homeLast(stored({ path: '/en/story/ten-lights/', label: 'Ten lights' }), 'en', '/en/story/')).toBeNull();
  });
});
