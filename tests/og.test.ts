// The link-preview images (scripts/og-images.mjs): one per card, committed in public/og, each a PNG of the size the
// tags announce (src/lib/og.ts).
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { imageSize } from '../scripts/image-lib.mjs';
import { OG, OG_CARDS, ogImagePath } from '../src/lib/og';

test.each([...OG_CARDS])('public/og has the %s image, a PNG of the announced size', (card) => {
  const file = `public${ogImagePath(card)}`;
  expect(existsSync(file), file).toBe(true);
  expect(imageSize(readFileSync(file))).toEqual({ type: 'image/png', width: OG.width, height: OG.height });
});
