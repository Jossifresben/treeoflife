// The two body maps of the walk (scenes/BodyMaps.astro): the Zohar's Adam Kadmon and Steiner's four groups (GA 353).
// src/data/body.json holds them; checkBody says what is wrong with it. Region ids name parts of the one figure.
import sefirot from '../data/sefirot.json';
import type { SefirahId } from './layouts';
import { hasWork } from './works';

export const STEINER_REGIONS = ['head', 'chest', 'limbs', 'earth'] as const;
export const REGIONS = [...STEINER_REGIONS, 'right-arm', 'left-arm', 'trunk'] as const;
export type Region = (typeof REGIONS)[number];
type SteinerRegion = (typeof STEINER_REGIONS)[number];
type Source = { work: string; locus?: string };

export type Body = {
  adam_kadmon: { source: Source; regions: Partial<Record<SefirahId, Region>> };
  steiner: { source: Source; groups: Array<{ region: SteinerRegion; nodes: SefirahId[] }> };
};

const SEFIRAH_IDS: string[] = sefirot.map((s) => s.id);
const TEN = SEFIRAH_IDS.filter((id) => id !== 'daat');

export function checkBody(b: Body): string[] {
  const errors: string[] = [];
  for (const [name, { source }] of Object.entries(b)) {
    if (!source?.work?.trim()) errors.push(`${name}: source.work is empty`);
    else if (!hasWork(source.work)) errors.push(`${name}: source.work "${source.work}" is not a work id (see src/data/works.json)`);
  }

  for (const [id, region] of Object.entries(b.adam_kadmon.regions)) {
    if (!SEFIRAH_IDS.includes(id)) errors.push(`adam_kadmon: ${id} is not a sefirah`);
    if (!(REGIONS as readonly string[]).includes(region)) errors.push(`adam_kadmon: ${id} is on "${region}", which the figure does not have`);
  }

  const seen = new Map<string, number>();
  const regions = new Set<string>();
  for (const { region, nodes } of b.steiner.groups) {
    if (!(STEINER_REGIONS as readonly string[]).includes(region)) errors.push(`steiner: ${region} is not head, chest, limbs or earth`);
    else if (regions.has(region)) errors.push(`steiner: ${region} is used twice`);
    regions.add(region);
    for (const id of nodes) {
      if (!TEN.includes(id)) errors.push(`steiner: ${id} is not one of the ten sefirot`);
      seen.set(id, (seen.get(id) ?? 0) + 1);
    }
  }
  for (const id of TEN) {
    const n = seen.get(id) ?? 0;
    if (n === 0) errors.push(`steiner: ${id} is in no group`);
    if (n > 1) errors.push(`steiner: ${id} is in more than one group`);
  }
  return errors;
}
