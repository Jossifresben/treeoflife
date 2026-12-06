// The tarot cards of the Hermetic path pages (design 2026-12-06 tarot-cards): writes src/data/images/waite-smith-<card>.json
// for each card of the Kircher layout, from that card's stored Commons record (fetch:image-record, named
// waite-smith-1909-<card>-commons) and the card names in the i18n files. The text is code's: the trump's number comes
// from the Commons file title, the year from the record, the card from the layout (777, Table I, col. XIV).
//   npm run tarot:images
// A file already written keeps its status and its hosted copy (`file`); host each copy with
//   npm run host:image -- waite-smith-<card> --url <the record's file.url>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROMAN = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const roman = (n) => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; };
/** The trump as the deck numbers it: a Roman numeral, or the word for the Fool's 00. */
export const trump = (n, lang) => (n === 0 ? { es: 'cero', en: 'zero' }[lang] : roman(n));

/** The data file of one card, from its Commons record and the card's names. */
export function cardImage(card, names, rec, recordPath) {
  const m = /^File:RWS1909 - (\d\d) (.+)\.jpeg$/.exec(rec.title);
  if (!m) throw new Error(`${card}: ${rec.title} is not a card of the 1909 deck`);
  if (m[2] !== names.en.replace(/^The /, '')) throw new Error(`${card}: ${rec.title} is not ${names.en}`);
  const year = Number(rec.meta?.DateTimeOriginal);
  if (year !== 1909) throw new Error(`${card}: the record dates the file ${rec.meta?.DateTimeOriginal}, not the 1909 printing`);
  const n = Number(m[1]);
  const [es, en] = [trump(n, 'es'), trump(n, 'en')];
  return {
    id: `waite-smith-${card}`,
    status: 'draft',
    work: 'waite-smith-tarot',
    locus: { es: `arcano ${es}`, en: `trump ${en}` },
    year,
    label: 'western-esoteric',
    lenses: [],
    tarot: card,
    caption: {
      es: `${names.es} en la primera tirada de la baraja, impresa en Londres en ${year}. Waite no dio letras hebreas a las cartas; la letra de este sendero es la que dan las tablas de Crowley.`,
      en: `${names.en} in the deck’s first printing, London, ${year}. Waite gave the cards no Hebrew letters; this path’s letter is the one Crowley’s tables give.`,
    },
    alt: {
      es: `Carta del tarot de Waite y Smith: ${names.es} (arcano ${es}).`,
      en: `Waite–Smith tarot card: ${names.en} (trump ${en}).`,
    },
    credit: {
      es: `Escaneo de Saskia Jansen de su baraja de ${year}, vía Wikimedia Commons`,
      en: `Scanned by Saskia Jansen from her ${year} deck, via Wikimedia Commons`,
    },
    licence: { es: 'Dominio público', en: 'Public domain' },
    source: {
      url: rec.file.url, page: rec.file.page, sha1: rec.file.sha1,
      how: 'The Commons file, downloaded on Jossi’s yes (2026-12-06, «1909 colour deck»), hosted as is.',
    },
    records: [recordPath],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
  const [es, en] = [read('src/i18n/es.json'), read('src/i18n/en.json')];
  for (const { tarot: card } of read('src/data/layouts/kircher.json').paths) {
    const recordPath = `src/data/records/images/waite-smith-1909-${card}-commons.json`;
    const img = cardImage(card, { es: es[`tarot.${card}`], en: en[`tarot.${card}`] }, read(recordPath), recordPath);
    const out = join(root, 'src/data/images', `${img.id}.json`);
    if (existsSync(out)) {
      const old = JSON.parse(readFileSync(out, 'utf8'));
      Object.assign(img, { status: old.status, ...(old.file && { file: old.file }) });
    }
    writeFileSync(out, JSON.stringify(img, null, 2) + '\n');
    console.log(`src/data/images/${img.id}.json`);
  }
}
