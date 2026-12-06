// Chapter 5's eras (spec 2026-12-06 chapter 5 §2, §5): src/data/eras.json, in walk order, approved by Jossi as the era
// table. An era's date is computed here from its stored Wikidata record (src/data/records/eras/<era>.json, written by
// scripts/fetch-era-dates.mjs), never typed (ruling R45): a century as Wikibase shows it, or a year.
import { existsSync, readFileSync } from 'node:fs';
import eras from '../data/eras.json';
import type { Bilingual } from './images';
import type { Lang } from './i18n';

export type Era = { id: string; name: Bilingual; dates: Array<{ qid: string; property: string }>; show: 'century' | 'year' };
export const ERAS = eras as Era[];

export function eraIndex(id: string): number {
  const i = ERAS.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`"${id}" is not an era (see src/data/eras.json)`);
  return i;
}

import { centuryOf, ordinal, roman, YEAR_PRECISION, yearOf, type WikidataTime } from './wikidata-time';

/** What an era's dates show: one century or a span of them, or one year or a span of years. Null with no dates. */
export function dateLabel(dates: WikidataTime[], show: Era['show'], lang: Lang): string | null {
  if (!dates.length) return null;
  if (show === 'year') {
    const bad = dates.find((d) => d.precision < YEAR_PRECISION);
    if (bad) throw new Error(`"${bad.time}" is at precision ${bad.precision}, coarser than a year`);
    const years = [...new Set(dates.map(yearOf))].sort((a, b) => a - b);
    return years.join('–');
  }
  const cs = [...new Set(dates.map((d) => centuryOf(yearOf(d))))].sort((a, b) => a - b);
  const [first, last] = [cs[0], cs[cs.length - 1]];
  if (lang === 'es') return first === last ? `siglo ${roman(first)}` : `siglos ${roman(first)}–${roman(last)}`;
  return first === last ? `${ordinal(first)} century` : `${ordinal(first)}–${ordinal(last)} centuries`;
}

/** The date an era shows, from its stored record; null for an era with no dates. */
export function eraDateLabel(id: string, lang: Lang): string | null {
  const era = ERAS[eraIndex(id)];
  if (!era.dates.length) return null;
  const path = `src/data/records/eras/${id}.json`;
  if (!existsSync(path)) throw new Error(`${path} is missing: run npm run fetch:era-dates`);
  const record = JSON.parse(readFileSync(path, 'utf8')) as { dates: WikidataTime[] };
  return dateLabel(record.dates, era.show, lang);
}
