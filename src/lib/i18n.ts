import es from '../i18n/es.json';
import en from '../i18n/en.json';

export const LANGS = ['es', 'en'] as const;
export type Lang = (typeof LANGS)[number];

const strings: Record<Lang, Record<string, string>> = { es, en };

export function t(lang: Lang, key: string): string {
  const v = strings[lang][key];
  if (v === undefined) throw new Error(`Missing i18n key "${key}" for "${lang}"`);
  return v;
}

export const otherLang = (l: Lang): Lang => (l === 'es' ? 'en' : 'es');
