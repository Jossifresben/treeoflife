// Reading a Wikidata time value, shared by the eras (src/lib/eras.ts) and the people (src/lib/people.ts). A time is
// stored as Wikibase gives it, «+1542-10-11T00:00:00Z» with a precision; these turn it into the year or the century
// the site shows. Nothing here types a date: every number comes from a stored record.
export type WikidataTime = { time: string; precision: number };
export const YEAR_PRECISION = 9; // Wikidata: 7 century, 8 decade, 9 year, 10 month, 11 day

export const yearOf = ({ time }: WikidataTime): number => {
  const m = /^([+-])(\d+)-/.exec(time);
  if (!m) throw new Error(`"${time}" is not a Wikidata time`);
  return Number(m[2]) * (m[1] === '-' ? -1 : 1);
};
// The century Wikibase itself displays for a year: 1201–1300 is the 13th.
export const centuryOf = (year: number): number => Math.floor((year - 1) / 100) + 1;
const ROMAN: Array<[number, string]> = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export const roman = (n: number): string => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; };
export const ordinal = (n: number): string =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
