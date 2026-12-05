import { expect, test } from 'vitest';
import { assertUniquePaths } from '../src/lib/routes';

test('assertUniquePaths passes distinct routes', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'a' }, { lang: 'es', path: 'a' }, { lang: 'en', path: 'b' }])).not.toThrow());
test('assertUniquePaths throws on a collision, naming it', () =>
  expect(() => assertUniquePaths([{ lang: 'en', path: 'about' }, { lang: 'en', path: 'about' }])).toThrow(/en\/about/));
