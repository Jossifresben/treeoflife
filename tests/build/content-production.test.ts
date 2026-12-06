// The real content (src/content/pages, src/data/layouts) built in production mode by setup.ts, as `npm run build` builds it.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { builds, cssOf } from './helpers';

describe('the real content in production', () => {
  // Rulings R44, R52: both layouts are approved, and on 2026-12-06 Jossi approved every page («assume for now that
  // everything has been reviewed and approved everywhere»), so production publishes the tree and the walk in both
  // languages. Every model translation is marked checked (checked_by "editor"); R52 would publish one that is not.
  test('the build succeeds and publishes the tree and the walk in both languages', () => {
    const b = builds['real-production'];
    expect(b.status, b.output).toBe(0);
    for (const p of ['es/index.html', 'en/index.html', 'es/fuentes/index.html', 'en/sources/index.html']) expect(existsSync(join(b.dir, p)), p).toBe(true);
    for (const p of ['es/arbol/keter', 'es/camino/antes-del-arbol', 'en/tree/keter', 'en/walk/before-the-tree']) expect(existsSync(join(b.dir, p, 'index.html')), p).toBe(true);
  });
  // Jossi, 2026-12-06: «The sephirots in the Tree view should be at top, followed by the images»; later the same day,
  // «the order should be, the sephirot, then the paths and after that the images».
  test.each(['es', 'en'])('the %s home lists the sefirot first, then the paths, then the images', (lang) => {
    const h = readFileSync(join(builds['real-production'].dir, lang, 'index.html'), 'utf8');
    const at = (re: RegExp) => { const i = h.search(re); expect(i, String(re)).toBeGreaterThan(-1); return i; };
    const sefirot = at(/<ul class="tree-index-sefirot"/), images = at(/<div class="lens-images-all"/), paths = at(/<ul class="tree-index-paths"/);
    expect(sefirot).toBeLessThan(paths);
    expect(paths).toBeLessThan(images);
    expect(h.slice(images)).toMatch(/<figure class="historical-image"/);
  });
  // Jossi, 2026-12-06: the lens tabs «remain while scrolling down, so that users can switch tab without scrolling to the top».
  test.each(['es', 'en'])('the %s home keeps its lens tabs in view while scrolling', (lang) => {
    const dir = builds['real-production'].dir;
    const css = cssOf(readFileSync(join(dir, lang, 'index.html'), 'utf8'), dir).replace(/\s+/g, '');
    const rule = /\.tree-home>\.lens-tabs\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('position:sticky');
    expect(rule).toMatch(/background:var\(--bg\)/);
  });
});
