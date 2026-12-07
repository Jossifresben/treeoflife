import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'astro/zod';
import letters from '../data/letters.json';
import people from '../data/people.json';
import sefirot from '../data/sefirot.json';
import { ERAS } from './eras';
import { imagesDir } from './images';
import { hasWork, workById } from './works';

const slug = z.string().regex(/^[a-z0-9-]+$/);
// A source names a work of the registry (src/data/works.json) by id; a reference work is cited for background, so it takes no locus.
const source = z.object({ work: z.string().min(1), locus: z.string().optional() }).superRefine((s, ctx) => {
  if (!hasWork(s.work)) ctx.addIssue({ code: 'custom', path: ['work'], message: `"${s.work}" is not a work id (see src/data/works.json)` });
  else if (s.locus !== undefined && workById(s.work).kind === 'reference')
    ctx.addIssue({ code: 'custom', path: ['locus'], message: `"${s.work}" is a reference work and takes no locus` });
});
// YAML reads an unquoted 2026-12-05 as a date, not a string: accept either and keep the string form.
const drafted = z.preprocess(
  (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString().slice(0, 10) : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
);
const base = {
  id: slug, lang: z.enum(['es', 'en']), title: z.string().min(1),
  label: z.enum(['tradition', 'later', 'christian-cabala', 'western-esoteric', 'modern', 'authorial']),
  period: z.string().min(1), sources: z.array(source).min(1),
  status: z.enum(['draft', 'approved']), drafted_by: z.string().min(1),
  drafted_on: drafted,
};
const visual = z.union([
  z.object({ kind: z.literal('tree'), show: z.array(z.string()).optional(),
             highlight: z.array(z.string()).optional(), layout: z.enum(['gra', 'kircher']).optional(),
             letters: z.boolean().optional() }),   // letters: each path's Hebrew letter on its line
  z.object({ kind: z.literal('scene'), scene: z.enum(['unfold', 'map', 'body']), step: z.number().int().min(0).optional() }),
  z.object({ kind: z.literal('image'), id: slug }),   // chapter 5: a historical image (src/data/images/<id>.json) in the pane
]);
// Chapter 5: how an era relates to what came before it, one tag per influence (spec 2026-12-06 chapter 5 §2).
export const INFLUENCE_LABELS = ['lineage', 'debated', 'parallel', 'modern'] as const;
const influence = z.object({ name: z.string().trim().min(1), label: z.enum(INFLUENCE_LABELS) });
const SEFIROT: string[] = sefirot.map((s) => s.id);
const LETTERS: string[] = letters.map((l) => l.id);
const PEOPLE_IDS: string[] = people.map((p) => p.id);

const entries = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('chapter'), order: z.number().int().min(1), slug }),
  z.object({ ...base, kind: z.literal('section'), chapter: slug, order: z.number().int().min(1), visual: visual.optional(),
             influences: z.array(influence).min(1).optional() }),
  z.object({ ...base, kind: z.literal('sefirah'), lens: z.enum(['jewish', 'inner', 'western']),
             meaning: z.string().optional(), divine_name: z.string().optional(),   // spec §5.2 facts row
             body: z.string().optional(), soul_power: z.string().optional(),   // soul_power: Inner lens
             grade: z.string().optional() }),   // grade: Hermetic lens only, 777 col. CXXI (alchemy design §5)
  z.object({ ...base, kind: z.literal('letter'), lens: z.enum(['jewish', 'western']) }),
  z.object({ ...base, kind: z.literal('page'), slug }),
  // Who's who (spec 2026-12-06 whos-who §7): one person's entry, in one language. No title, label or period: the name
  // comes from src/data/people.json and the entry has no footer. `wiki`: the Wikipedia snapshots its sentences rest on.
  z.object({ kind: z.literal('person'), id: slug, lang: z.enum(['es', 'en']), status: z.enum(['draft', 'approved']),
             drafted_by: z.string().min(1), drafted_on: drafted, sources: z.array(source),
             wiki: z.array(z.enum(['es', 'en'])) }).strict(),
]);

// Ids that name a sefirah or a letter must be one the site has, or a typo would hide the tree or crash a page build.
export const pageSchema = entries.superRefine((d, ctx) => {
  const bad = (path: (string | number)[], id: string, among: string) =>
    ctx.addIssue({ code: 'custom', path, message: `"${id}" is not ${among}` });
  if (d.kind === 'sefirah' && !SEFIROT.includes(d.id)) bad(['id'], d.id, 'a sefirah id (see src/data/sefirot.json)');
  if (d.kind === 'sefirah' && d.grade !== undefined && d.lens !== 'western')
    ctx.addIssue({ code: 'custom', path: ['grade'], message: `a grade belongs to the Hermetic lens (western), not ${d.lens}` });
  if (d.kind === 'letter' && !LETTERS.includes(d.id)) bad(['id'], d.id, 'a letter id (see src/data/letters.json)');
  // A person entry rests on a Wikipedia snapshot; one with no article in either language rests on a work (Ezra of Girona,
  // Jossi 2026-12-07).
  if (d.kind === 'person' && d.wiki.length === 0 && d.sources.length === 0)
    ctx.addIssue({ code: 'custom', path: ['wiki'], message: 'a person entry rests on a Wikipedia snapshot, or on a work when there is none' });
  if (d.kind === 'person' && !PEOPLE_IDS.includes(d.id)) bad(['id'], d.id, 'a person id (see src/data/people.json)');
  if (d.kind === 'section' && d.visual?.kind === 'image' && !existsSync(join(imagesDir(), `${d.visual.id}.json`)))
    ctx.addIssue({ code: 'custom', path: ['visual', 'id'], message: `"${d.visual.id}" is not an image (see ${imagesDir()})` });
  // Chapter 5: the map steps by era, so its step must name one.
  if (d.kind === 'section' && d.visual?.kind === 'scene' && d.visual.scene === 'map' && d.visual.step !== undefined && d.visual.step >= ERAS.length)
    ctx.addIssue({ code: 'custom', path: ['visual', 'step'], message: `map step ${d.visual.step} is past the last era: there are ${ERAS.length} eras (see src/data/eras.json)` });
  if (d.kind === 'section' && d.visual?.kind === 'tree')
    for (const key of ['show', 'highlight'] as const)
      d.visual[key]?.forEach((id, i) => {
        if (!SEFIROT.includes(id) && !LETTERS.includes(id)) bad(['visual', key, i], id, 'a sefirah or letter id (see src/data/sefirot.json and letters.json)');
      });
});
export type PageData = z.infer<typeof entries>;
