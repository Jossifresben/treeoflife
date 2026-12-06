// The head of a node page, as built from the real content (Jossi, 2026-12-06): the name and the Hebrew, with nothing
// under them that repeats the name; in the Hermetic lens a double letter's metal sign sits under the Hebrew letter.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import names from '../../src/data/names.json';
import { t } from '../../src/lib/i18n';
import { METAL_OF } from '../../src/lib/metal-signs';
import { nodeUrl, type Lens } from '../../src/lib/routes';
import { builds } from './helpers';

const N = names as Record<string, Record<'es' | 'en', { slug: string; name: string }>>;
const cases = (['real-preview', 'real-production'] as const).flatMap((build) => (['es', 'en'] as const).map((lang) => [build, lang] as const));
const head = (build: 'real-preview' | 'real-production', lang: 'es' | 'en', id: string, lens: Lens) => {
  const file = join(builds[build].dir, decodeURI(nodeUrl(lang, N[id][lang].slug, lens)), 'index.html');
  const h = readFileSync(file, 'utf8');
  return { h1: /<h1>[\s\S]*?<\/h1>/.exec(h)![0], after: h.slice(h.indexOf('</h1>') + 5).trimStart() };
};
const SIGNS: Record<string, string> = { mercury: '☿', silver: '☽', copper: '♀', tin: '♃', iron: '♂', gold: '☉', lead: '♄' };

describe('the head of a node page', () => {
  test.each(cases)("%s %s: a Hermetic double letter's head carries its metal's sign, hidden from screen readers and titled with the metal", (build, lang) => {
    for (const [id, metal] of Object.entries(METAL_OF)) {
      const { h1 } = head(build, lang, id, 'western');
      expect(h1, id).toContain(`<span class="metal-sign" aria-hidden="true" title="${t(lang, `metal.${metal}`)}">${SIGNS[metal]}︎</span>`);
      expect(head(build, lang, id, 'jewish').h1, `${id}, Kabbalah lens`).not.toContain('metal-sign');
    }
    expect(head(build, lang, 'aleph', 'western').h1).not.toContain('metal-sign');
  });

  test.each(cases)('%s %s: no node page repeats its name under the head', (build, lang) => {
    const dir = `src/content/pages/${lang}/tree`;
    const repeats = readdirSync(dir).flatMap((f) => {
      const [, id, lens] = /^(.+)-(jewish|western|inner)\.md$/.exec(f)!;
      if (!existsSync(join(builds[build].dir, decodeURI(nodeUrl(lang, N[id][lang].slug, lens as Lens)), 'index.html'))) return [];
      const { after } = head(build, lang, id, lens as Lens);
      return after.startsWith('<h2') ? [`${id} ${lens}: ${after.slice(0, 60)}`] : [];
    });
    expect(repeats).toEqual([]);
  });
});
