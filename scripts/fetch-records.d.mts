export const USER_AGENT: string;
export const FIELDS: string[];
export function recordUrl(index: string): string;
export function recordPath(workId: string): string;
export function recordFrom(workId: string, url: string, index: unknown, retrieved: string): { work: string; url: string; retrieved: string; record: Record<string, unknown> };
export function citedWorkIds(root: string): string[];
export function hasIndexRecord(work: { retrieve?: { route: string } } | undefined): boolean;
export function defaultRecordIds(root: string, works: Array<{ id: string; retrieve?: { route: string } }>): string[];
