// The real content (src/content/pages, src/data/layouts) built in production mode by setup.ts, as `npm run build` builds it.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';
import { builds } from './helpers';

describe('the real content in production', () => {
  // Rulings R44, R52: both layouts are approved, and on 2026-12-06 Jossi approved every page («I want the site as if all
  // was reviewed and approved. I will later review»), so production publishes the tree and the walk in both languages.
  // The model translations are not yet checked: each page that quotes one says so, and the build does not stop (R52).
  test('the build succeeds and publishes the tree and the walk in both languages', () => {
    const b = builds['real-production'];
    expect(b.status, b.output).toBe(0);
    for (const p of ['es/index.html', 'en/index.html', 'es/fuentes/index.html', 'en/sources/index.html']) expect(existsSync(join(b.dir, p)), p).toBe(true);
    for (const p of ['es/arbol/keter', 'es/camino/antes-del-arbol', 'en/tree/keter', 'en/walk/before-the-tree']) expect(existsSync(join(b.dir, p, 'index.html')), p).toBe(true);
  });

  test('a page quoting an unchecked model translation says so, in its own language', () => {
    const b = builds['real-production'];
    const page = (p: string) => readFileSync(join(b.dir, p, 'index.html'), 'utf8');
    expect(page('es/arbol/keter')).toContain(es['prov.unreviewed']);
    expect(page('en/tree/keter')).toContain(en['prov.unreviewed']);
  });
});
