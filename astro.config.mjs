import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  outDir: process.env.TOL_OUT_DIR ?? 'dist',
  // The site's address, for the absolute URLs link previews need (src/components/SocialMeta.astro). Netlify gives the
  // build its main address as URL, so a custom domain added later is picked up; elsewhere, the Netlify address.
  site: process.env.URL || 'https://etzhachaim.netlify.app',
});
