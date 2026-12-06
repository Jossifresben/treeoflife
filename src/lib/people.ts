// Who's who (spec 2026-12-06 whos-who §6–§8): the people the pages name (src/data/people.json), their Wikidata records
// (src/data/records/people/, from npm run fetch:people) and Wikipedia snapshots (src/data/records/people-wiki/, from
// npm run fetch:people-wiki). An entry's head line, its dates and places, is written here from the record, never typed
// (ruling R45). Entries are grouped by birth century, historians last.
import { existsSync, readFileSync } from 'node:fs';
import people from '../data/people.json';
import type { Lang } from './i18n';
import type { PageData } from './schema';
import { centuryOf, ordinal, roman, yearOf } from './wikidata-time';

export type Person = {
  id: string; qid: string; historian?: boolean;
  omit?: Partial<Record<'born' | 'died' | 'birthplace' | 'deathplace', string>>; // a fact known wrong, and why it is not shown
  names: Record<Lang, { name: string; match: string[] }>;
};
export type WTime = { time: string; precision: number; circa: boolean };
export type Place = { qid: string; labels: Record<Lang, string>; from?: Partial<Record<Lang, string>> };
export type PersonRecord = {
  kind: 'wikidata'; person: string; qid: string; url: string; retrieved: string; labels: Partial<Record<Lang, string>>;
  born: WTime | null; died: WTime | null; birthplace: Place | null; deathplace: Place | null;
  wiki: Record<Lang, string | null>;
};
export type Snapshot = { lang: Lang; title: string; url: string; oldid: number; revised: string; retrieved: string; extract: string };

export const PEOPLE = people as Person[];

export function personById(id: string): Person {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(`"${id}" is not a person (see src/data/people.json)`);
  return p;
}

const readJson = <T>(path: string, missing: string): T => {
  if (!existsSync(path)) throw new Error(`${path} is missing: ${missing}`);
  return JSON.parse(readFileSync(path, 'utf8')) as T;
};

/** The stored record, as Wikidata gave it. */
export const personRecord = (id: string): PersonRecord =>
  readJson<PersonRecord>(`src/data/records/people/${id}.json`, 'run npm run fetch:people');

/** The record as the page shows it: a fact the registry omits (known wrong) is null. */
export function shownRecord(id: string): PersonRecord {
  const r = { ...personRecord(id) };
  for (const k of Object.keys(personById(id).omit ?? {}) as Array<keyof NonNullable<Person['omit']>>) r[k] = null;
  return r;
}

/** The Wikipedia snapshot in `lang`, or null when Wikidata links no article in that language. */
export function wikiSnapshot(id: string, lang: Lang): Snapshot | null {
  if (personRecord(id).wiki[lang] === null) return null;
  return readJson<Snapshot>(`src/data/records/people-wiki/${id}.${lang}.json`, 'run npm run fetch:people-wiki');
}

// One side of a life span: a year, a decade or a century, as precise as the record, with «c.» when it says circa.
function side(t: WTime, lang: Lang): string {
  const y = yearOf(t);
  if (y < 1) throw new Error(`"${t.time}": years before the common era are not shown yet`);
  let s: string;
  if (t.precision >= 9) s = String(y);
  else if (t.precision === 8) s = lang === 'es' ? `década de ${y}` : `${y}s`;
  else if (t.precision === 7) s = lang === 'es' ? `s. ${roman(centuryOf(y))}` : `${ordinal(centuryOf(y))} c.`;
  else throw new Error(`"${t.time}" is at precision ${t.precision}, coarser than a century`);
  return t.circa ? `c. ${s}` : s;
}

/**
 * Birth and death, «1542–1620». The dash is spaced when either side is more than a plain year: circa, a decade or a
 * century («c. 1160 – 1235», «1230s – 1290», «s. XIII – 1350»: ruling, whos-who T3). The living: «n. 1947» / «b. 1947».
 * Two sides that read the same show once.
 */
export function lifeSpan(r: PersonRecord, lang: Lang): string {
  const b = r.born && side(r.born, lang);
  const d = r.died && side(r.died, lang);
  if (b && !d) return `${lang === 'es' ? 'n.' : 'b.'} ${b}`;
  if (d && !b) return `${lang === 'es' ? 'm.' : 'd.'} ${d}`;
  if (!b || !d) return '';
  if (b === d) return b;
  const plain = (t: WTime) => t.precision >= 9 && !t.circa;
  return plain(r.born!) && plain(r.died!) ? `${b}–${d}` : `${b} – ${d}`;
}

/** «Safed → Damasco»; a missing place is left out; null with neither. */
export function placesLine(r: PersonRecord, lang: Lang): string | null {
  const b = r.birthplace?.labels[lang];
  const d = r.deathplace?.labels[lang];
  if (b && d) return `${b} → ${d}`;
  if (b) return b;
  if (d) return `→ ${d}`;
  return null;
}

/** The group an entry sits in: its birth century («Siglo XVI» / «16th century»), or the historians, last. */
export function groupOf(p: Person, r: PersonRecord, lang: Lang): { key: string; heading: string; order: number } {
  if (p.historian) return { key: 'historians', heading: lang === 'es' ? 'Historiadores' : 'Historians', order: Infinity };
  if (!r.born) throw new Error(`${p.id}: no birth date to group by`);
  const c = centuryOf(yearOf(r.born));
  return { key: `c${c}`, heading: lang === 'es' ? `Siglo ${roman(c)}` : `${ordinal(c)} century`, order: c };
}

/** Earlier births first; a record with no birth date last. */
export function byBirth(a: PersonRecord, b: PersonRecord): number {
  if (!a.born || !b.born) return a.born ? -1 : b.born ? 1 : 0;
  return yearOf(a.born) - yearOf(b.born) || a.born.time.localeCompare(b.born.time);
}

/**
 * Where a name links (spec §9): the person's entry on the Who's who page, `/<lang>/<slug>/#<id>`, when that page and the
 * entry are both live in `lang`; otherwise null, and the name stays text. `live` is the published entries.
 */
export function peopleHref(lang: Lang, live: PageData[]): (id: string) => string | null {
  const page = live.find((d) => d.kind === 'page' && d.id === 'whos-who' && d.lang === lang);
  if (!page || page.kind !== 'page') return () => null;
  const entries = new Set(live.filter((d) => d.kind === 'person' && d.lang === lang).map((d) => d.id));
  return (id) => (entries.has(id) ? `/${lang}/${page.slug}/#${id}` : null);
}
