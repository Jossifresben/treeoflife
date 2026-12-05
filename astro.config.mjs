import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  outDir: process.env.TOL_OUT_DIR ?? 'dist',
});
