// Pure helpers for the historical images (spec §11), shared by src/lib/images.ts, the image scripts and the tests:
// hashes, an image's type and size read from its own bytes, the stored records of the Commons and Wikidata answers
// (ruling R45: a number the site shows comes from a retrieved record, never from the model), and the numbers a text holds.
import { createHash } from 'node:crypto';

export const USER_AGENT = 'treeoflife-site-build/0.1 (image records)';

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const sha1Hex = (bytes) => createHash('sha1').update(bytes).digest('hex');

/** { type, width, height } read from a PNG's IHDR or a JPEG's first SOF marker. Throws on anything else. */
export function imageSize(bytes) {
  const b = Buffer.from(bytes);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.toString('latin1', 12, 16) === 'IHDR')
    return { type: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) throw new Error(`not a well-formed JPEG: no marker at byte ${i}`);
      const marker = b[i + 1];
      if (marker === 0xff) { i += 1; continue; } // fill byte
      const len = b.readUInt16BE(i + 2);
      // SOF0–SOF15, except DHT (C4), JPG (C8) and DAC (CC), carry the frame's height and width
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { type: 'image/jpeg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
    throw new Error('not a well-formed JPEG: no frame header');
  }
  throw new Error('neither a PNG nor a JPEG');
}

/** The file extension for an image type. */
export const extensionOf = (type) => ({ 'image/png': 'png', 'image/jpeg': 'jpg' })[type] ?? null;

/** Every run of digits in a text, as strings ("Kraków 1632, p. 34" -> ["1632", "34"]). */
export const numbersIn = (text) => String(text).match(/\d+/g) ?? [];

/** Where a stored image record lives, from the repository root. */
export const imageRecordPath = (name) => `src/data/records/images/${name}.json`;

const stripHtml = (s) => String(s)
  .replace(/<[^>]+>/g, ' ')
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

/** The extmetadata fields a Commons record keeps: what the file shows, who made it, when, where from, under what terms. */
export const COMMONS_FIELDS = ['ObjectName', 'ImageDescription', 'DateTimeOriginal', 'Artist', 'Credit', 'LicenseShortName', 'UsageTerms', 'LicenseUrl', 'AttributionRequired', 'Copyrighted'];

/** The Commons API URL that answers a file's imageinfo (metadata only: it never returns the image's bytes). */
export const commonsApiUrl = (title) => `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
  action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|size|sha1|mime|extmetadata', titles: title,
})}`;

/** The stored record of a Commons file: its imageinfo, with extmetadata trimmed to COMMONS_FIELDS as plain text. */
export function commonsRecordFrom(title, url, response, retrieved) {
  const page = Object.values(response?.query?.pages ?? {})[0];
  const ii = page?.imageinfo?.[0];
  if (!page || 'missing' in page || !ii) throw new Error(`${title}: not on Wikimedia Commons`);
  const meta = Object.fromEntries(COMMONS_FIELDS.filter((k) => ii.extmetadata?.[k]).map((k) => [k, stripHtml(ii.extmetadata[k].value)]));
  return {
    kind: 'commons', title: page.title, url, retrieved,
    file: { url: ii.url.split('?')[0], page: ii.descriptionurl, bytes: ii.size, width: ii.width, height: ii.height, sha1: ii.sha1, mime: ii.mime },
    meta,
  };
}

/** The Wikidata properties a record keeps: what the item is, its title, date, place, holder and inventory number. */
export const WIKIDATA_PROPERTIES = ['P31', 'P1476', 'P577', 'P571', 'P291', 'P195', 'P217', 'P276', 'P50', 'P170', 'P4258', 'P18'];

/** The Wikidata API URL for an item. */
export const wikidataApiUrl = (qid) => `https://www.wikidata.org/w/api.php?${new URLSearchParams({
  action: 'wbgetentities', format: 'json', ids: qid, props: 'labels|descriptions|claims', languages: 'en|es|fr|he',
})}`;

/** The stored record of a Wikidata item: labels, descriptions and the WIKIDATA_PROPERTIES claims' values. */
export function wikidataRecordFrom(qid, url, response, retrieved) {
  const e = response?.entities?.[qid];
  if (!e || 'missing' in e) throw new Error(`${qid}: not in the Wikidata response`);
  const flat = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v.value]));
  const claims = Object.fromEntries(WIKIDATA_PROPERTIES.filter((p) => e.claims?.[p]).map((p) => [p, e.claims[p]
    .filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value')
    .map((c) => {
      const v = c.mainsnak.datavalue.value;
      return typeof v === 'object' && v !== null ? (v.id ?? v.time ?? v.text ?? v) : v;
    })]));
  return { kind: 'wikidata', qid, url, retrieved, labels: flat(e.labels), descriptions: flat(e.descriptions), claims };
}
