import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import letters from '../data/letters.json';
import sefirot from '../data/sefirot.json';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import { hasWork } from './works';

export type SefirahId = 'keter' | 'hokhmah' | 'binah' | 'daat' | 'hesed' | 'gevurah' | 'tiferet' | 'netzah' | 'hod' | 'yesod' | 'malkhut';
export type LetterId = 'aleph' | 'bet' | 'gimel' | 'dalet' | 'he' | 'vav' | 'zayin' | 'het' | 'tet' | 'yod' | 'kaf' | 'lamed' | 'mem' | 'nun' | 'samekh' | 'ayin' | 'pe' | 'tsadi' | 'qof' | 'resh' | 'shin' | 'tav';
export type LayoutId = 'ari' | 'kircher';

export type Layout = {
  id: LayoutId;
  source: { work: string; locus?: string };
  /** Who the attributions and tarot come from, when not the plate's author. */
  attributions_source?: { work: string; locus?: string };
  /** Normalised [x, y] fractions of the 600 × 800 grid. */
  nodes: Record<SefirahId, [x: number, y: number]>;
  paths: Array<{ letter: LetterId; from: SefirahId; to: SefirahId; attribution: string; tarot?: string }>;
};

const ELEMENTS = ['air', 'water', 'fire'];
const PLANETS = ['mercury', 'moon', 'venus', 'jupiter', 'mars', 'sun', 'saturn'];
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const KIND = { mother: ELEMENTS, double: PLANETS, simple: SIGNS } as const;
const KIND_NAME = { mother: 'an element', double: 'a planet', simple: 'a sign' } as const;

const classOf = new Map(letters.map((l) => [l.id, l.class as keyof typeof KIND]));
const SEFIRAH_IDS = sefirot.map((s) => s.id);

// A layout is checked as it is read, so a hand-made file with a wrong wiring fails the build, naming the file.
export function loadLayout(id: LayoutId): Layout | null {
  const file = join(process.env.TOL_LAYOUTS_DIR ?? 'src/data/layouts', `${id}.json`);
  if (!existsSync(file)) return null;
  let layout: Layout;
  try { layout = JSON.parse(readFileSync(file, 'utf8')) as Layout; }
  catch (e) { throw new Error(`${file}: not valid JSON (${(e as Error).message})`); }
  const errors = layout?.id === id ? validateLayout(layout) : [`id is "${layout?.id}", but the file is the "${id}" layout`];
  if (errors.length) throw new Error(`${file}:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  return layout;
}

export function validateLayout(l: Layout): string[] {
  const errors: string[] = [];
  for (const key of ['source', 'attributions_source'] as const) {
    const w = l[key]?.work;
    if (key === 'source' && !w?.trim()) errors.push('source.work is empty');
    else if (w !== undefined && w.trim() && !hasWork(w)) errors.push(`${key}.work "${w}" is not a work id (see src/data/works.json)`);
  }
  for (const id of SEFIRAH_IDS) {
    const c = l.nodes?.[id as SefirahId];
    if (!Array.isArray(c) || c.length !== 2 || !c.every(Number.isFinite)) errors.push(`node ${id} has no coordinates`);
  }
  if (!Array.isArray(l.paths)) return [...errors, 'paths is missing or is not a list'];
  if (l.paths.length !== 22) errors.push(`expected 22 paths, found ${l.paths.length}`);
  const seenLetters = new Set<string>();
  const seenPairs = new Set<string>();
  for (const p of l.paths) {
    if (seenLetters.has(p.letter)) errors.push(`letter ${p.letter} appears twice`);
    seenLetters.add(p.letter);
    for (const end of [p.from, p.to])
      if (end === 'daat' || !SEFIRAH_IDS.includes(end)) errors.push(`${p.letter}: endpoint ${end} is not a valid path endpoint`);
    const pair = [p.from, p.to].sort().join('–');
    if (seenPairs.has(pair)) errors.push(`${p.letter}: endpoint pair ${pair} is repeated`);
    seenPairs.add(pair);
    for (const [lang, strings] of [['es', es], ['en', en]] as const)
      for (const key of [`attr.${p.attribution}`, p.tarot && `tarot.${p.tarot}`])
        if (key && !(key in strings)) errors.push(`${p.letter}: i18n key ${key} is missing in ${lang}.json (${lang})`);
    const cls = classOf.get(p.letter);
    if (!cls) errors.push(`unknown letter ${p.letter}`);
    else if (!KIND[cls].includes(p.attribution)) errors.push(`${p.letter} is a ${cls} letter and needs ${KIND_NAME[cls]}, not "${p.attribution}"`);
  }
  for (const { id } of letters) if (!seenLetters.has(id)) errors.push(`letter ${id} is missing`);
  return errors;
}
