import { defineConfig } from 'vitest/config';

// Two projects. The build tests (tests/build/) read builds of the site that tests/build/setup.ts makes once per run; the
// unit tests need none, so a run of unit tests alone builds nothing.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/*.test.ts'] } },
      { test: { name: 'build', include: ['tests/build/*.test.ts'], globalSetup: ['tests/build/setup.ts'] } },
    ],
  },
});
