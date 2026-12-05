// Builds that must fail, and say why: bad input is caught at build time, naming the file and the id.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

const dirs: string[] = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'tol-err-')); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** Builds the fixtures site (preview mode) with the given changes to its content or layouts; returns the output. */
function build(change: (content: string, layouts: string) => void): { status: number | null; out: string } {
  const [content, layouts, outDir] = [tmp(), tmp(), tmp()];
  cpSync('tests/fixtures/content', content, { recursive: true });
  cpSync('tests/fixtures/layouts', layouts, { recursive: true });
  change(content, layouts);
  const r = spawnSync('npx', ['astro', 'build'], {
    encoding: 'utf8',
    env: { ...process.env, TOL_CONTENT_DIR: content, TOL_LAYOUTS_DIR: layouts, TOL_MODE: 'preview', TOL_OUT_DIR: outDir },
  });
  return { status: r.status, out: `${r.stderr}\n${r.stdout}` };
}

describe('bad input fails the build', () => {
  test('a page whose slug is the Sources route collides with it', () => {
    const r = build((content) => writeFileSync(join(content, 'en/pages/sources.md'), readFileSync(join(content, 'en/pages/about.md'), 'utf8')
      .replace('id: about', 'id: sources').replace('slug: about', 'slug: sources')));
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/same path: en\/sources/);
  }, 120_000);

  test('a typo in a section’s visual ids names the file and the id', () => {
    const r = build((content) => {
      const f = join(content, 'en/walk/w1-a.md');
      writeFileSync(f, readFileSync(f, 'utf8').replace('highlight: [hokhmah]', 'highlight: [chochma]'));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/w1-a\.md/);
    expect(r.out).toMatch(/chochma/);
  }, 120_000);

  test('a layout with a wrong wiring names its file and what is wrong', () => {
    const r = build((_, layouts) => {
      const f = join(layouts, 'ari.json');
      const l = JSON.parse(readFileSync(f, 'utf8'));
      l.paths.find((p: { letter: string }) => p.letter === 'aleph').to = 'daat';
      writeFileSync(f, JSON.stringify(l));
    });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/ari\.json/);
    expect(r.out).toMatch(/aleph: endpoint daat/);
  }, 120_000);
});
