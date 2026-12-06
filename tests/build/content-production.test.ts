// The real content (src/content/pages, src/data/layouts) built in production mode by setup.ts, as `npm run build` builds it.
import { describe, expect, test } from 'vitest';
import { builds } from './helpers';

describe('the real content in production', () => {
  // Ruling R44 (final review I-1, I-3): the Gra's layout is a draft until Jossi confirms the R29 reading, so production
  // cannot draw the home page's tree and the build fails, naming the layout, as it did before gra.json existed.
  test('the build fails, naming gra.json and saying it awaits approval, while the Gra’s layout is a draft', () => {
    const b = builds['real-production'];
    expect(b.status).not.toBe(0);
    expect(b.output).toContain('src/data/layouts/gra.json is a draft (status: draft): the gra layout awaits approval');
  });
});
