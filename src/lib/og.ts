// The link-preview images (scripts/og-images.mjs draws them into public/og/; its OG_WIDTH and OG_HEIGHT are these).
import type { Lang } from './i18n';

export type OgCard = Lang | 'both';
export const OG = { width: 1200, height: 630 } as const;
export const OG_CARDS: readonly OgCard[] = ['es', 'en', 'both'];
export const OG_LOCALE: Record<Lang, string> = { es: 'es_ES', en: 'en_US' };
export const ogImagePath = (card: OgCard) => `/og/${card}.png`;
