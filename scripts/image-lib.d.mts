export const USER_AGENT: string;
export function sha256Hex(bytes: Uint8Array | string): string;
export function sha1Hex(bytes: Uint8Array | string): string;
export function imageSize(bytes: Uint8Array): { type: 'image/png' | 'image/jpeg'; width: number; height: number };
export function extensionOf(type: string): 'png' | 'jpg' | null;
export function numbersIn(text: unknown): string[];
export function imageRecordPath(name: string): string;
export const COMMONS_FIELDS: string[];
export function commonsApiUrl(title: string): string;
export function commonsRecordFrom(title: string, url: string, response: unknown, retrieved: string): {
  kind: 'commons'; title: string; url: string; retrieved: string;
  file: { url: string; page: string; bytes: number; width: number; height: number; sha1: string; mime: string };
  meta: Record<string, string>;
};
export const WIKIDATA_PROPERTIES: string[];
export function wikidataApiUrl(qid: string): string;
export function wikidataRecordFrom(qid: string, url: string, response: unknown, retrieved: string): {
  kind: 'wikidata'; qid: string; url: string; retrieved: string;
  labels: Record<string, string>; descriptions: Record<string, string>; claims: Record<string, unknown[]>;
};
