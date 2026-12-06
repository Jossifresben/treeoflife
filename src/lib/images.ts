// Historical images (spec §11). One data file each, src/data/images/<id>.json, with its hosted copy beside it
// (src/data/images/<id>.png|jpg). An image is content: like a layout (ruling R44), it carries a status, production shows
// only an approved image (the page draws it and the build writes its file, src/pages/images/[file].ts) and preview shows
// a draft, marked. A status flips to approved only on Jossi's explicit word, in an `approve: images (<id>)` commit
// (R44, R48; tests/images.test.ts reads the history). Every number an image's text shows is in a stored, retrieved
// record the file names (ruling R45), and the build refuses a file that breaks any of this, naming it.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { extensionOf, imageSize, numbersIn, sha256Hex } from '../../scripts/image-lib.mjs';
import { readLayout, type LayoutId } from './layouts';
import { LENSES, type Lens } from './lenses';
import { mode } from './mode';
import type { PageData } from './schema';
import { hasWork, workById } from './works';

export type Bilingual = { es: string; en: string };
export const IMAGE_LABELS = ['tradition', 'later', 'christian-cabala', 'western-esoteric', 'modern'] as const;

export type HistoricalImage = {
  id: string;
  status: 'draft' | 'approved';
  /** The work the image comes from, by registry id (src/data/works.json). */
  work: string;
  /** Where in the work: volume, page or plate, as the reader sees it. */
  locus: Bilingual;
  /** The year the image was printed or drawn, as a stored record gives it: chapter 5's timeline places it by this. */
  year: number;
  /** The provenance label, as on pages (src/lib/schema.ts). */
  label: (typeof IMAGE_LABELS)[number];
  /** The lenses of the home tree beside which the image stands; none means it waits for the timeline (chapter 5). */
  lenses: Lens[];
  /** Set when the image is the source of that layout; otherwise the image is shown as an example. */
  layout?: LayoutId;
  /** Set when the image is a tarot card: the Kircher layout's card id (its `tarot`, from 777). The card stands on the
   * Hermetic page of the letter that carries it, beside no lens (design 2026-12-06 tarot-cards). */
  tarot?: string;
  caption: Bilingual;
  alt: Bilingual;
  credit: Bilingual;
  licence: Bilingual & { url?: string };
  /** Where the hosted copy comes from: the exact file (url) and its own hash when it was checked, and how it was made. */
  source: { url: string; page?: string; sha256?: string; sha1?: string; how: string };
  /** The hosted copy, in the images directory: its name, type, sha256 and size in pixels. */
  file: { name: string; type: 'image/png' | 'image/jpeg'; sha256: string; width: number; height: number };
  /** The stored, retrieved records (repository paths) that back every number the image's text shows (R45). */
  records: string[];
};

// The layout each lens draws (lib/lenses.ts): an image that is a layout's source stands beside a lens that draws it.
const DRAWS: Record<Lens, LayoutId> = { jewish: 'gra', inner: 'gra', western: 'kircher' };
const TEXTS = ['locus', 'caption', 'alt', 'credit', 'licence'] as const;

export const imagesDir = () => process.env.TOL_IMAGES_DIR ?? 'src/data/images';
export const imageFile = (img: HistoricalImage) => join(imagesDir(), img.file.name);
export const imageUrl = (img: HistoricalImage) => `/images/${img.file.name}`;

/** The numbers a stored record holds: every run of digits in its values, except inside a hash (a long hex digest
 * holds runs of digits by chance, and would back any number). */
export function recordNumbers(path: string): Set<string> {
  const found: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'number') found.push(...numbersIn(String(v)));
    else if (typeof v === 'string') found.push(...numbersIn(v.replace(/\b[0-9a-f]{32,}\b/gi, ' ')));
    else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(JSON.parse(readFileSync(path, 'utf8')));
  return new Set(found);
}

export function validateImage(img: HistoricalImage, dir = imagesDir()): string[] {
  const errors: string[] = [];
  const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
  if (!/^[a-z0-9-]+$/.test(img.id ?? '')) errors.push(`id "${img.id}" is not a slug`);
  if (img.status !== 'draft' && img.status !== 'approved') errors.push(`status is ${JSON.stringify(img.status)}, not "draft" or "approved"`);
  if (!text(img.work) || !hasWork(img.work)) errors.push(`work "${img.work}" is not a work id (see src/data/works.json)`);
  if (!Number.isInteger(img.year)) errors.push('year is not a whole number');
  if (!IMAGE_LABELS.includes(img.label)) errors.push(`label "${img.label}" is not one of ${IMAGE_LABELS.join(', ')}`);
  for (const key of TEXTS) for (const lang of ['es', 'en'] as const)
    if (!text(img[key]?.[lang])) errors.push(`${key}.${lang} is empty`);
  if (img.licence?.url !== undefined && !/^https:\/\//.test(img.licence.url)) errors.push('licence.url is not an https URL');
  if (!Array.isArray(img.lenses) || img.lenses.some((l) => !LENSES.includes(l)) || new Set(img.lenses).size !== img.lenses.length)
    errors.push(`lenses ${JSON.stringify(img.lenses)} are not distinct lens ids (${LENSES.join(', ')})`);
  if (img.layout !== undefined) {
    const layout = img.layout === 'gra' || img.layout === 'kircher' ? readLayout(img.layout) : null;
    if (!layout) errors.push(`layout "${img.layout}" is not a layout the site has`);
    else if (layout.source.work !== img.work) errors.push(`it names itself the source of the ${img.layout} layout, whose source is "${layout.source.work}", not "${img.work}"`);
    if (Array.isArray(img.lenses) && !img.lenses.some((l) => DRAWS[l] === img.layout)) errors.push(`it is the ${img.layout} layout's source but stands beside no lens that draws it`);
  }
  if (img.tarot !== undefined) {
    const cards = readLayout('kircher')?.paths.map((p) => p.tarot) ?? [];
    if (!cards.includes(img.tarot)) errors.push(`tarot "${img.tarot}" is not a card of the Kircher layout`);
    if (Array.isArray(img.lenses) && img.lenses.length)
      errors.push(`a card stands on its letter's page, beside no lens: its lenses are ${JSON.stringify(img.lenses)}`);
  }
  if (!/^https:\/\//.test(img.source?.url ?? '')) errors.push('source.url is not an https URL');
  if (!text(img.source?.how)) errors.push('source.how is empty: say how the hosted copy was made from the source');
  if (!img.source?.sha256 && !img.source?.sha1) errors.push('source has neither sha256 nor sha1: the source file was never checked');
  // A copy cut from a scanned book the registry holds must come from that very PDF.
  const scan = text(img.work) && hasWork(img.work) ? workById(img.work).retrieve : undefined;
  if (scan?.route === 'scan' && img.source?.url === (scan.pdf_url ?? scan.url) && img.source?.sha256 !== scan.pdf_sha256)
    errors.push(`source.sha256 is not the registry's pdf_sha256 for ${img.work} (${scan.pdf_sha256})`);

  const f = img.file;
  const ext = f && extensionOf(f.type);
  if (!f || !ext) errors.push(`file.type ${JSON.stringify(f?.type)} is not image/png or image/jpeg`);
  else if (f.name !== `${img.id}.${ext}`) errors.push(`file.name is "${f.name}", not "${img.id}.${ext}"`);
  else if (!existsSync(join(dir, f.name))) errors.push(`the hosted copy ${join(dir, f.name)} is missing`);
  else {
    const bytes = readFileSync(join(dir, f.name));
    const got = sha256Hex(bytes);
    if (got !== f.sha256) errors.push(`the hosted copy's sha256 is ${got}, not file.sha256 ${f.sha256}`);
    try {
      const size = imageSize(bytes);
      if (size.type !== f.type || size.width !== f.width || size.height !== f.height)
        errors.push(`the hosted copy is a ${size.type} of ${size.width}×${size.height}, not the ${f.type} of ${f.width}×${f.height} the file says`);
    } catch (e) { errors.push(`the hosted copy is not an image: ${(e as Error).message}`); }
  }

  // Ruling R45: every number the image's text shows, and its year, is in one of its stored records.
  if (!Array.isArray(img.records) || !img.records.length) errors.push('records is empty: name the stored records its numbers come from');
  else {
    const missing = img.records.filter((p) => !existsSync(p));
    for (const p of missing) errors.push(`record ${p} does not exist`);
    if (!missing.length) {
      const known = new Set(img.records.flatMap((p) => [...recordNumbers(p)]));
      const shown = [String(img.year), ...TEXTS.flatMap((k) => (['es', 'en'] as const).flatMap((l) => numbersIn(img[k]?.[l] ?? '')))];
      for (const n of new Set(shown)) if (!known.has(n)) errors.push(`the number ${n} is in none of its records (ruling R45)`);
    }
  }
  return errors;
}

/** Every image data file, whatever its status, each checked as it is read: a bad file throws, naming it. */
export function readImages(dir = imagesDir()): HistoricalImage[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((name) => {
    const file = join(dir, name);
    let img: HistoricalImage;
    try { img = JSON.parse(readFileSync(file, 'utf8')) as HistoricalImage; }
    catch (e) { throw new Error(`${file}: not valid JSON (${(e as Error).message})`); }
    const errors = img?.id === name.replace(/\.json$/, '') ? validateImage(img, dir) : [`id is "${img?.id}", but the file is ${name}`];
    if (errors.length) throw new Error(`${file}:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
    return img;
  });
}

/**
 * Balance (spec §11): beside the Kabbalah lens, images from the Jewish tradition are never outnumbered by the rest.
 * The errors, one per lens that breaks it; checked on what a build shows, so approving one image alone cannot tip it.
 */
export function balanceErrors(images: HistoricalImage[]): string[] {
  const beside = images.filter((i) => i.lenses.includes('jewish'));
  const jewish = beside.filter((i) => workById(i.work).tradition === 'jewish').length;
  return jewish >= beside.length - jewish ? [] : [
    `beside the Kabbalah lens, ${beside.length - jewish} image(s) from outside the Jewish tradition outnumber ${jewish} Jewish one(s): ${beside.map((i) => i.id).join(', ')}`,
  ];
}

/** One image per tarot card: the errors, one per card that has more, naming its images. */
export function cardImageErrors(images: HistoricalImage[]): string[] {
  const by = new Map<string, string[]>();
  for (const i of images) if (i.tarot) by.set(i.tarot, [...(by.get(i.tarot) ?? []), i.id]);
  return [...by].filter(([, ids]) => ids.length > 1).map(([card, ids]) => `the card "${card}" has two images: ${ids.join(', ')}`);
}

/** The image of a tarot card among `images`, if there is one. */
export const cardFor = (images: HistoricalImage[], tarot: string | undefined): HistoricalImage | undefined =>
  tarot ? images.find((i) => i.tarot === tarot) : undefined;

/** The images this build shows: in production the approved ones only; preview shows drafts too. Throws on imbalance,
 * and on a card with two images. */
export function loadImages(): HistoricalImage[] {
  const shown = readImages().filter((i) => i.status === 'approved' || mode() === 'preview');
  const errors = [...balanceErrors(shown), ...cardImageErrors(shown)];
  if (errors.length) throw new Error(`${imagesDir()}: ${errors.join('; ')}`);
  return shown;
}

/** The images that stand beside a lens on the home tree, in a stable order: layout sources first, then by year. */
export function imagesForLens(images: HistoricalImage[], lens: Lens): HistoricalImage[] {
  return images.filter((i) => i.lenses.includes(lens))
    .sort((a, b) => Number(!!b.layout) - Number(!!a.layout) || a.year - b.year || a.id.localeCompare(b.id));
}

/**
 * Chapter 5: the sections whose image visual names an image this build does not show (a draft, in production), one
 * error each, naming the section and the image. The walk refuses to build with any: the pane would be empty.
 */
export function walkImageErrors(sections: PageData[], images: Pick<HistoricalImage, 'id'>[]): string[] {
  const shown = new Set(images.map((i) => i.id));
  return sections.flatMap((s) => (s.kind === 'section' && s.visual?.kind === 'image' && !shown.has(s.visual.id)
    ? [`${s.lang}/${s.id} shows the image "${s.visual.id}", which this build does not show (a draft, in production?)`] : []));
}
