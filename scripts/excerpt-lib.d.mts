export const USER_AGENT: string;
export function normaliseLocus(locus: string): string;
export function excerptPath(work: string, locus: string): string;
export function findQuote(page: string, quote: string): number;
export function bibleLocus(locus: string, lang: 'es' | 'en'): string;
export function hebrewNumeral(n: number): string;
export function wikisourceHeTitle(locus: string): string;
export function wikisourceEsPage(locus: string): { page: string; chapter: number; verse: number };
export function buildExcerpt(o: { work: { id: string; licence?: string; retrieve?: unknown }; locus: string; quote?: string; fetch: (url: string, init?: any) => Promise<any>; now: string }): Promise<import('../src/lib/excerpts').Excerpt>;
