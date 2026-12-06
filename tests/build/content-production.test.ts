// The real content (src/content/pages, src/data/layouts) built in production mode by setup.ts, as `npm run build` builds it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { builds } from './helpers';

describe('the real content in production', () => {
  // Rulings R44, R51: both layouts are approved (2026-12-06), so production builds. A page publishes only when its Spanish
  // and English are both approved, and no English is adapted yet, so production ships the homes and Sources and no page.
  test('the build succeeds and publishes no tree or walk page while the English is unwritten', () => {
    const b = builds['real-production'];
    expect(b.status, b.output).toBe(0);
    for (const p of ['es/index.html', 'en/index.html', 'es/fuentes/index.html', 'en/sources/index.html']) expect(existsSync(join(b.dir, p)), p).toBe(true);
    for (const p of ['es/arbol', 'es/camino', 'en/tree', 'en/walk']) expect(existsSync(join(b.dir, p)), p).toBe(false);
  });
});
