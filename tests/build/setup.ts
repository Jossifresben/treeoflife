// Vitest globalSetup for the build tests (tests/build/*.test.ts): it builds the site once per run, one build after the
// other, since two Astro builds at once trip over the shared .astro/ store, and hands each build's output directory, exit
// status and output to the test files (vitest's provide/inject). The files only read what was built; the builds that
// must change their input run in build-variants.test.ts, which runs its own one at a time.
//   fixtures-production, fixtures-preview: the fixtures site (tests/fixtures/content, tests/fixtures/layouts and
//     tests/fixtures/images);
//   real-preview: the real content (src/content/pages, src/data/layouts, src/data/images), in preview mode;
//   real-production: the same in production mode, as `npm run build` builds it (a draft layout fails it, ruling R44).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import type { Build, BuildName } from './helpers';

const PLANS: Record<BuildName, { mode: 'production' | 'preview'; fixtures: boolean }> = {
  'fixtures-production': { mode: 'production', fixtures: true },
  'fixtures-preview': { mode: 'preview', fixtures: true },
  'real-preview': { mode: 'preview', fixtures: false },
  'real-production': { mode: 'production', fixtures: false },
};

export default function setup(project: TestProject) {
  const builds = {} as Record<BuildName, Build>;
  for (const [name, { mode, fixtures }] of Object.entries(PLANS) as Array<[BuildName, (typeof PLANS)[BuildName]]>) {
    const dir = mkdtempSync(join(tmpdir(), `tol-${name}-`));
    const env: NodeJS.ProcessEnv = { ...process.env, TOL_MODE: mode, TOL_OUT_DIR: dir };
    if (mode === 'production') delete env.TOL_MODE; // as `npm run build` runs: production is TOL_MODE unset
    if (fixtures) Object.assign(env, { TOL_CONTENT_DIR: 'tests/fixtures/content', TOL_LAYOUTS_DIR: 'tests/fixtures/layouts', TOL_IMAGES_DIR: 'tests/fixtures/images' });
    else { delete env.TOL_CONTENT_DIR; delete env.TOL_LAYOUTS_DIR; delete env.TOL_IMAGES_DIR; }
    const r = spawnSync('npx', ['astro', 'build'], { encoding: 'utf8', env });
    builds[name] = { dir, status: r.status, output: `${r.stderr}\n${r.stdout}` };
  }
  project.provide('builds', builds);
  return () => { for (const { dir } of Object.values(builds)) rmSync(dir, { recursive: true, force: true }); };
}
