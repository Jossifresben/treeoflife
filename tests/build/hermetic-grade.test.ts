// The Hermetic lens's grade of the Order (alchemy design §5): a fact row on Hermetic sefirah pages, from 777 col. CXXI,
// and on no other lens.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import sefirot from '../../src/data/sefirot.json';
import { frontOf } from '../helpers/content';
import { t } from '../../src/lib/i18n';
import { nodeUrl } from '../../src/lib/routes';
import { builds } from './helpers';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slug = (id: string, lang: 'es' | 'en') => (names as Record<string, Record<'es' | 'en', { slug: string }>>)[id][lang].slug;
const page = (dir: string, lang: 'es' | 'en', id: string, lens: 'jewish' | 'western') =>
  readFileSync(join(dir, nodeUrl(lang, slug(id, lang), lens), 'index.html'), 'utf8');

describe('the grade row, on the fixtures', () => {
  const dir = builds['fixtures-preview'].dir;
  test('a Hermetic sefirah page shows its grade under «Grado (777)»', () => {
    expect(t('es', 'fact.grade')).toBe('Grado (777)');
    expect(t('en', 'fact.grade')).toBe('Grade (777)');
    expect(page(dir, 'es', 'hesed', 'western'))
      .toMatch(new RegExp(`<dt[^>]*>${esc(t('es', 'fact.grade'))}</dt>\\s*<dd[^>]*>${esc('Adeptus Exemptus (7°=4□)')}</dd>`));
  });
  test('the Kabbalah page of the same sefirah shows no grade row', () => {
    expect(page(dir, 'es', 'hesed', 'jewish')).not.toContain('Grado (777)');
  });
});

describe('the grade row, on the real Hermetic pages', () => {
  const dir = builds['real-preview'].dir;
  const front = (lang: 'es' | 'en', id: string) => frontOf(readFileSync(`src/content/pages/${lang}/tree/${id}-western.md`, 'utf8'));
  const TEN = sefirot.map((s) => s.id).filter((id) => id !== 'daat');
  test.each(TEN.flatMap((id) => (['es', 'en'] as const).map((lang) => [lang, id] as const)))('%s %s shows its grade', (lang, id) => {
    const grade = front(lang, id).grade ?? '';
    expect(grade).toBeTruthy();
    expect(page(dir, lang, id, 'western'))
      .toMatch(new RegExp(`<dt[^>]*>${esc(t(lang, 'fact.grade'))}</dt>\\s*<dd[^>]*>${esc(grade)}</dd>`));
  });
});
