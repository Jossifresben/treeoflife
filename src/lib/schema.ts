import { z } from 'astro/zod';

const slug = z.string().regex(/^[a-z0-9-]+$/);
const source = z.object({ work: z.string().min(1), locus: z.string().optional() });
const base = {
  id: slug, lang: z.enum(['es', 'en']), title: z.string().min(1),
  label: z.enum(['tradition', 'later', 'christian-cabala', 'western-esoteric', 'modern', 'authorial']),
  period: z.string().min(1), sources: z.array(source).min(1),
  status: z.enum(['draft', 'approved']), drafted_by: z.string().min(1),
  drafted_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
};
const visual = z.union([
  z.object({ kind: z.literal('tree'), show: z.array(z.string()).optional(),
             highlight: z.array(z.string()).optional(), layout: z.enum(['ari', 'kircher']).optional() }),
  z.object({ kind: z.literal('scene'), scene: z.enum(['unfold', 'map', 'body']), step: z.number().int().min(0).optional() }),
]);
export const pageSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('chapter'), order: z.number().int().min(1), slug }),
  z.object({ ...base, kind: z.literal('section'), chapter: slug, order: z.number().int().min(1), visual: visual.optional() }),
  z.object({ ...base, kind: z.literal('sefirah'), lens: z.enum(['jewish', 'inner', 'western']),
             meaning: z.string().optional(), divine_name: z.string().optional(),   // spec §5.2 facts row
             body: z.string().optional(), soul_power: z.string().optional() }),   // soul_power: Inner lens
  z.object({ ...base, kind: z.literal('letter'), lens: z.enum(['jewish', 'western']) }),
  z.object({ ...base, kind: z.literal('page'), slug }),
]);
export type PageData = z.infer<typeof pageSchema>;
