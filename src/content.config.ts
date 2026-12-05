import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { pageSchema } from './lib/schema';

const base = process.env.TOL_CONTENT_DIR ?? 'src/content/pages';

export const collections = {
  pages: defineCollection({ loader: glob({ pattern: '**/*.md', base }), schema: pageSchema }),
};
