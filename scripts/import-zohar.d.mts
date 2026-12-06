export type ZoharSymbol = { id: string; label_es: string; label_en: string; label_he: string; passages: number };
export type ZoharPassage = { id: string; es: string; en: string; interp_es?: string; interp_en?: string; model: string; created_at: string };
export type ZoharSnapshot = {
  tables_version: string;
  source_sha256: { tables: string; translations: string; interpretations: string };
  by_node: Record<string, { symbols: ZoharSymbol[]; passage: ZoharPassage | null }>;
};
export function buildSnapshot(dir: string): ZoharSnapshot;
export function writeSnapshot(dir: string, out: string): ZoharSnapshot;
