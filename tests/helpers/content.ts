// The real content (src/content/pages): its Markdown files, and the front matter of each.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export type Front = { kind?: string; lang?: string; lens?: string; chapter?: string; id?: string; order?: number; label?: string; period?: string; soul_power?: string; grade?: string; status?: string; title?: string; meaning?: string; divine_name?: string; body?: string; slug?: string; visual?: unknown; drafted_by?: string; drafted_on?: string; sources?: Array<{ work: string; locus?: string }> };
export const contentFiles = (d: string): string[] => readdirSync(d, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => join(e.parentPath, e.name));
export const frontOf = (text: string) => parseYaml(/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') as Front;
export const entries = () => contentFiles('src/content/pages').map((f) => frontOf(readFileSync(f, 'utf8')));
