// A letter page names the trees its path is drawn in («the Gra's tree», «Kircher's tree»). Each name links, once, to the walk
// section that shows that tree and says whose it is (Jossi, 2026-12-06: the letter pages named the Gra without saying
// who he was). The section carries its id as an anchor.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import letters from '../../src/data/letters.json';
import names from '../../src/data/names.json';
import { t } from '../../src/lib/i18n';
import { loadLayout } from '../../src/lib/layouts';
import { nodeUrl } from '../../src/lib/routes';
import { builds } from './helpers';

const N = names as Record<string, Record<'es' | 'en', { slug: string }>>;
const cases = (['real-preview', 'real-production'] as const).flatMap((build) => (['es', 'en'] as const).map((lang) => [build, lang] as const));
const SECTION = { gra: 'twenty-two-paths-thirty-two', kircher: 'where-it-came-from-kircher-systema-sephiroticum' } as const;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('the trees a letter page names', () => {
  test.each(cases)("%s %s: each links to the walk section that shows it, on every letter page in both lenses", (build, lang) => {
    const dir = builds[build].dir;
    const problems: string[] = [];
    let links = 0;
    for (const { id } of letters) {
      for (const lens of ['jewish', 'western'] as const) {
        const h = readFileSync(join(dir, decodeURI(nodeUrl(lang, N[id][lang].slug, lens)), 'index.html'), 'utf8');
        const list = /<ul class="connections">[\s\S]*?<\/ul>/.exec(h)?.[0] ?? '';
        for (const layout of ['gra', 'kircher'] as const) {
          if (!loadLayout(layout)?.paths.some((p) => p.letter === id)) continue;
          const name = t(lang, `layout.${layout}`);
          const hrefs = [...list.matchAll(new RegExp(`<a href="([^"]+)">${esc(name)}</a>`, 'g'))].map((m) => m[1]);
          if (hrefs.length !== 1) { problems.push(`${id} ${lens}: «${name}» is linked ${hrefs.length} times, not once`); continue; }
          for (const href of hrefs) {
            const [path, hash] = href.split('#');
            const file = join(dir, decodeURI(path), 'index.html');
            if (hash !== SECTION[layout]) problems.push(`${id} ${lens}: «${name}» links to #${hash}`);
            else if (!existsSync(file) || !readFileSync(file, 'utf8').includes(`id="${hash}"`)) problems.push(`${id} ${lens}: ${href} does not resolve`);
            else links++;
          }
        }
      }
    }
    expect(problems).toEqual([]);
    expect(links).toBeGreaterThanOrEqual(44);
  });
});
