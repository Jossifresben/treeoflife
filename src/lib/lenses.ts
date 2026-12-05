import { mode } from './mode';
import { loadLayout, type LayoutId } from './layouts';

export const LENSES = ['jewish', 'inner', 'western'] as const;
export type Lens = (typeof LENSES)[number];

export function layoutForLens(lens: Lens): LayoutId {
  if (lens === 'western') return 'kircher';
  if (loadLayout('ari')) return 'ari';
  if (mode() === 'preview') return 'kircher';
  throw new Error('src/data/layouts/ari.json missing (Plan 2)');
}
