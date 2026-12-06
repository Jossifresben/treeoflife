// The sign of a double letter's metal, shown under the Hebrew letter in the Hermetic lens (Jossi, 2026-12-06). The
// metal is the 777's (Table III, col. LXXXI, a stored excerpt the letter pages cite; tests/metal-signs.test.ts reads
// this table back against it). The sign is the planet's, which alchemy gives its metal; Jossi ruled that it needs no
// source of its own.
import type { Lens } from './routes';

export type Metal = 'mercury' | 'silver' | 'copper' | 'tin' | 'iron' | 'gold' | 'lead';

export const METAL_OF: Record<string, Metal> = {
  bet: 'mercury', gimel: 'silver', dalet: 'copper', kaf: 'tin', pe: 'iron', resh: 'gold', tav: 'lead',
};

const SIGN: Record<Metal, string> = { mercury: '☿', silver: '☽', copper: '♀', tin: '♃', iron: '♂', gold: '☉', lead: '♄' };

/** The metal's sign for a node in a lens, or null. U+FE0E asks for the text glyph: iOS draws ♀ and ♂ as emoji without it. */
export function metalSign(lens: Lens | undefined, id: string): { glyph: string; metal: Metal } | null {
  const metal = lens === 'western' ? METAL_OF[id] : undefined;
  return metal ? { glyph: `${SIGN[metal]}︎`, metal } : null;
}
