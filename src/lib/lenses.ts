import { mode } from './mode';
import { loadLayout, requireLayout, type LayoutId } from './layouts';

export const LENSES = ['jewish', 'inner', 'western'] as const;
export type Lens = (typeof LENSES)[number];

// The Hermetic lens draws Kircher's tree, the others the Gra's. Without the Gra's layout, preview falls back to Kircher's;
// production throws, naming the file, when the layout a lens needs is missing or a draft (ruling R44).
export function layoutForLens(lens: Lens): LayoutId {
  if (lens === 'western') return mode() === 'preview' ? 'kircher' : requireLayout('kircher').id;
  if (loadLayout('gra')) return 'gra';
  if (mode() === 'preview') return 'kircher';
  return requireLayout('gra').id;
}
