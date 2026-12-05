# Tree of Life

[Español](README.es.md)

A bilingual (Spanish and English) guide to the Kabbalistic Tree of Life for curious readers who are not scholars. It is a static site: an interactive tree, a guided walk through its history, and a page for each sefirah and letter, each seen through up to three lenses (Kabbalah, Inner, Hermetic). Every text carries its provenance: a label for the tradition it comes from and the works it rests on.

The site is open source and open access.

## Run it

```
npm install
npm run dev            # dev server, in preview mode
npm test               # the test suite (it also builds the fixtures site twice)
npm run build:preview  # a full build that includes drafts
```

## Modes and approval

`TOL_MODE` sets what ships.

- `preview` builds every entry, drafts included, each marked as a draft. `npm run dev` and `npm run build:preview` use it.
- `production` (the default, and what `npm run build` uses) builds only entries whose Spanish and English versions are both approved. A chapter ships only if all its sections do. One approved language alone never ships.

A production build of the real site needs `src/data/layouts/gra.json`, which is not in this repository yet (Plan 2 adds it). Until then `npm run build` fails on purpose. Use `npm run build:preview`.

## Data scripts

These fetch data once and write files that are committed, so the site build itself never touches the network.

- `npm run import:zohar` reads a local checkout of zohar-symbols (`ZOHAR_SYMBOLS_DIR`, default `../zohar-symbols`) and writes `src/data/zohar/zohar.json` and `SNAPSHOT.md`, the Zohar passages and interpretations the site shows.
- `npm run fetch:places` asks Wikidata for the coordinates of the places on the walk's map and writes `src/data/places.json`.
- `npm run build:basemap` downloads Natural Earth land data and draws the map's land into `src/data/map/land.svg`.

## Licences and credits

- Code: MIT (`LICENSE`).
- Text: CC BY-SA 4.0 (`LICENSE-CONTENT.md`).
- The Zohar text is from Hebrew Wikisource (CC BY-SA 4.0) through zohar-symbols and zohar.digital. Its translations and interpretations are model-generated and not reviewed by specialists.
- Place coordinates: Wikidata (CC0). Basemap: Natural Earth (public domain).
- Fonts (Source Serif 4, Inter, Frank Ruhl Libre): SIL OFL 1.1, with their licence files in `public/fonts`.

To cite this work, see `CITATION.cff`.
