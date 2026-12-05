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

/** Puts values into a string's {placeholders}; throws on a placeholder with no value, like t on a missing key. */
export function fill(s: string, v: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => {
    if (!(k in v)) throw new Error(`No value for {${k}} in "${s}"`);
    return String(v[k]);
  });
}

export const otherLang = (l: Lang): Lang => (l === 'es' ? 'en' : 'es');

export const LICENCE_NAME = 'CC BY-SA 4.0';
export const licenceUrl = (l: Lang): string =>
  `https://creativecommons.org/licenses/by-sa/4.0/${l === 'es' ? 'deed.es' : ''}`;
