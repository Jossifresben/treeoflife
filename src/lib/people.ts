// Who's who (spec 2026-12-06 whos-who §6–§8): the people the pages name (src/data/people.json), their Wikidata records
// (src/data/records/people/, from npm run fetch:people) and Wikipedia snapshots (src/data/records/people-wiki/, from
// npm run fetch:people-wiki). An entry's head line, its dates and places, is written here from the record, never typed
// (ruling R45). Entries are grouped by birth century, historians last.
import { existsSync, readFileSync } from 'node:fs';
import people from '../data/people.json';
import type { Lang } from './i18n';
import type { Mode } from './mode';
import { published } from './publish';
import type { PageData } from './schema';
import { centuryOf, ordinal, roman, yearOf } from './wikidata-time';

export type Fact = 'born' | 'died' | 'birthplace' | 'deathplace';
export type Person = {
  id: string; qid: string; historian?: boolean;
  omit?: Partial<Record<Fact, string>>; // a fact known wrong, and why it is not shown
  // A fact Wikidata contests, settled by the editor: the year (a date) or the item (a place) to show, and why.
  pick?: Partial<Record<Fact, { value: string; why: string }>>;
  names: Record<Lang, { name: string; match: string[] }>;
};
export type WTime = { time: string; precision: number; circa: boolean };
export type Place = { qid: string; labels: Record<Lang, string>; from?: Partial<Record<Lang, string>> };
export type Contested = { born?: WTime[]; died?: WTime[]; birthplace?: Place[]; deathplace?: Place[] };
export type PersonRecord = {
  kind: 'wikidata'; person: string; qid: string; url: string; retrieved: string; labels: Partial<Record<Lang, string>>;
  born: WTime | null; died: WTime | null; birthplace: Place | null; deathplace: Place | null;
  wiki: Record<Lang, string | null>;
  contested?: Contested; // every claim of a fact Wikidata contests (none preferred, values that disagree)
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

/**
 * A record with the registry's rulings applied: a fact it omits (known wrong) is null; a contested fact it picks shows
 * the claim picked, by year or by item, and is no longer contested. A pick that matches no claim is an error.
 */
export function asShown(record: PersonRecord, p: Person): PersonRecord {
  const r: PersonRecord = { ...record, contested: { ...record.contested } };
  const contested = r.contested as Record<Fact, Array<WTime | Place> | undefined>;
  for (const [fact, { value }] of Object.entries(p.pick ?? {}) as Array<[Fact, { value: string }]>) {
    const claims = contested[fact];
    if (!claims) throw new Error(`${p.id}: the pick for ${fact} names a fact Wikidata does not contest`);
    const got = claims.find((c) => ('qid' in c ? c.qid === value : String(yearOf(c)) === value));
    if (!got) throw new Error(`${p.id}: the pick for ${fact}, ${value}, is none of the values Wikidata gives`);
    (r as Record<Fact, WTime | Place | null>)[fact] = got;
    delete contested[fact];
  }
  for (const fact of Object.keys(p.omit ?? {}) as Fact[]) {
    r[fact] = null;
    delete contested[fact];
  }
  return r;
}

/** The record as the page shows it, with the registry's rulings (asShown). */
export const shownRecord = (id: string): PersonRecord => asShown(personRecord(id), personById(id));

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
  const b = dateText(r, 'born', lang);
  const d = dateText(r, 'died', lang);
  if (b && !d) return `${lang === 'es' ? 'n.' : 'b.'} ${b}`;
  if (d && !b) return `${lang === 'es' ? 'm.' : 'd.'} ${d}`;
  if (!b || !d) return '';
  if (b === d) return b;
  const plain = (s: string) => /^\d+$/.test(s);
  return plain(b) && plain(d) ? `${b}–${d}` : `${b} – ${d}`;
}

// A date as the head line shows it. A date Wikidata contests shows every value it gives, earliest first, «c. 1240 /
// c. 1250»; a year beside the same year circa reads as the year circa, once (review, whos-who final).
function dateText(r: PersonRecord, fact: 'born' | 'died', lang: Lang): string | null {
  const t = r[fact];
  if (!t) return null;
  const texts = [...new Set([...(r.contested?.[fact] ?? [t])].sort((x, y) => yearOf(x) - yearOf(y)).map((x) => side(x, lang)))];
  return texts.filter((s) => !texts.includes(`c. ${s}`)).join(' / ');
}

// A place in the page language; a place Wikidata contests shows every place it gives, in its order, «Guadalajara / León».
function placeText(r: PersonRecord, fact: 'birthplace' | 'deathplace', lang: Lang): string | undefined {
  const p = r[fact];
  return p ? [...new Set((r.contested?.[fact] ?? [p]).map((x) => x.labels[lang]))].join(' / ') : undefined;
}

/** «Safed → Damasco»; a missing place is left out; null with neither. */
export function placesLine(r: PersonRecord, lang: Lang): string | null {
  const b = placeText(r, 'birthplace', lang);
  const d = placeText(r, 'deathplace', lang);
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
 * The person entries the Who's who page lists in `lang`: live in mode `m` (in production, the pair approved) and named
 * by some live page (`named`, from linkPeople). The same gate as peopleHref, so a listed entry is a linked one.
 */
export function shownPeople(all: PageData[], m: Mode, lang: Lang, named: Set<string>): PageData[] {
  return published(all, m).filter((d) => d.kind === 'person' && d.lang === lang && named.has(d.id));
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
