# Tree of Life

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24899326.svg)](https://doi.org/10.5281/zenodo.24899326)

[Español](README.es.md) · **Live site: [etzhachaim.netlify.app](https://etzhachaim.netlify.app)**

A bilingual (Spanish and English) guide to the Kabbalistic Tree of Life, written for curious readers who are not
scholars. It shows the tree, tells where it comes from, and gives each sefirah a page seen through three
traditions, Kabbalah, the Hermetic tradition and Hasidism. Every claim rests on a cited source the reader can check.

![The home page: the tree drawn after the Gra, the lens buttons, the list of sefirot and the start of the paths](docs/screenshots/home-en.png)

## What is on the site

### The tree

The home page draws the ten sefirot, the hidden Da’at and the twenty-two paths. Three buttons switch the **lens**:

| Lens | The tree it draws | What its pages read from |
|---|---|---|
| **Kabbalah** | The Gra’s tree, as printed with his commentary on Sefer Yetzirah | Gikatilla’s *Sha’arei Orah*, the *Tikkunei ha-Zohar*, Cordovero’s *Pardes Rimonim* |
| **Hermetic Qabalah** | Kircher’s tree (*Oedipus Aegyptiacus*) | Lévi, Mathers’ *Kabbalah Unveiled*, Crowley’s *777*, the alchemical *Aesch Mezareph* |
| **Hasidism** | The same drawing, placing the sefirot only: no letters or attributions on the paths | The *Tanya* and *Likkutei Torah*: each sefirah as a power of the soul |

When the lens changes, the circles and lines move to the other tree, and every link and caption changes with them.
The lens buttons stay at the top of the window as you scroll. Below the tree come the sefirot, the twenty-two paths,
then the **historical images** for the current lens: plates from Cordovero, Ricius, Kircher, Fludd and others, each with its own credit and
licence. Beside the Kabbalah lens, images from the Jewish tradition are never outnumbered by the rest.

### The story

A guided reading in five chapters. The text scrolls on one side, and the tree on the other changes with it:

1. **What the Tree of Life is:** the garden, the tree of life in Genesis, and the light before anything was made (Luria, through
   Chaim Vital’s *Etz Chaim*).
2. **Ten lights:** the tree builds up sefirah by sefirah, right, left and middle, and ends with the hidden Da’at.
3. **Twenty-two paths:** Sefer Yetzirah’s thirty-two paths, the three mothers, seven doubles and twelve simples, each
   letter drawn on its line, and the Gra’s own figure.
4. **How the world unfolds:** an animated scene, from Ein Sof’s light to the four worlds.
5. **Where it came from:** the tree’s history era by era on a map, from the Merkavah texts to today. Each era is tagged
   lineage, influence debated or modern addition, and four old prints show the tree as it was drawn.

![The story in Spanish: «La figura del Gra», with the Hebrew letter of each path on the tree](docs/screenshots/walk-es.png)

### A page for each sefirah, in each lens

Each page gives the sefirah’s Hebrew name, its meaning, divine name and place in the body (in Hasidism, its power of
the soul), a short text built from the sources, and the Zohar’s own symbols for it with a passage from the Zohar.

### The twenty-two paths

A click on a path, on the tree or in the list below it, opens a window with that path’s entry. In the Kabbalah and
Hasidism lenses, the entry gives what Sefer Yetzirah, in the Gra’s version, forms with its letter (an element, planet or
sign in the world, a season, day or month in the year, a part of the body in the soul) and where the Gra’s tree puts
the path. In the Hermetic lens, it gives the letter, its planet or sign and its tarot trump as Crowley’s *777* tables
them, and what Waite’s *Pictorial Key to the Tarot* says of the card. Each entry also has its own page.

### About

The About page says what the site is and who makes it, declares that its texts, translations and code were written
with Claude Opus 5.5, and ends with the sources: every work the site cites, and the data and texts it uses.

## How it is made

- **Provenance on every text.** Each section carries a label for where its content comes from (Tradition, Later
  development, Christian Cabala, Western esoteric, Modern reading, or Jossi Fresco’s reading), the period, and the
  works and passages it rests on.
- **Quotations come from stored excerpts.** Every primary citation points to an excerpt kept in the repository
  (`src/data/excerpts/`), fetched from Sefaria, Wikisource, another online text or a checked scan, never typed from
  memory. Bible verses
  quote the Hebrew Tanakh, the Reina-Valera 1909 and the JPS 1917. Other quoted lines carry a translation made by a
  language model from the original, which the site’s editor checks before a page is published.
- **Numbers come from records.** A date the site shows comes from a retrieved record (Sefaria, Wikidata, Wikimedia
  Commons) stored in `src/data/records/`. The tests check every page’s dates against those records, and the build
  refuses an image whose text shows a number no record holds.
- **Spanish first, both languages always.** Each page is written in Spanish and adapted into English. A page ships
  only when both versions are approved; one language alone never ships.
- **Images are approved one by one.** An image ships only after an `approve: images (<id>)` commit, and the tests read
  the git history to check it.
- **Nothing from other hosts.** The fonts (EB Garamond, Frank Ruhl Libre) are self-hosted. There are no
  analytics, no trackers and no third-party requests, and the tests check every built page for them.
- **It works without JavaScript.** Without it, the tree is still drawn and listed as links, and every image group shows.
  Light and dark themes follow the system, with a switch in the header.

## Run it

```
npm install
npm run dev            # dev server, in preview mode (drafts shown, marked)
npm test               # the test suite: unit tests and four full builds
npm run build          # the production build, into dist/
npm run build:preview  # a full build that includes drafts
```

Node 22.23.4 or later. `npx astro check` type-checks the project.

## Modes and approval

`TOL_MODE` sets what ships.

- `preview` builds every entry, drafts included, each marked as a draft. `npm run dev` and `npm run build:preview`
  use it.
- `production` (the default, and what `npm run build` uses) builds only entries whose Spanish and English versions are
  both approved, and only approved images. A chapter ships only if all its sections do.

A production build of the real site needs `src/data/layouts/gra.json`, the Gra’s tree; without it `npm run build`
fails on purpose.

## Where things are

| Path | What it holds |
|---|---|
| `src/content/pages/{es,en}/` | The texts: `tree/` (sefirah pages, one per lens) and `walk/` (chapters and their sections), Markdown with front matter |
| `src/data/layouts/` | The two trees (the Gra’s and Kircher’s): node positions and the wiring of the 22 paths |
| `src/data/works.json` | The registry of every cited work: edition, licence, where its text is retrieved from |
| `src/data/excerpts/` | The stored excerpts every citation points to |
| `src/data/records/` | Retrieved records behind every date and number |
| `src/data/images/` | The historical images: a data file and the hosted copy for each |
| `src/data/zohar/` | The Zohar passages and symbols, imported from zohar-symbols |
| `src/components/`, `src/lib/` | The Astro components, and the logic they share |
| `scripts/` | The data scripts (below) |
| `tests/` | Vitest: unit tests, and build tests that read the built HTML |

## Data scripts

These fetch data once and write files that are committed, so the site build itself never touches the network.

- `npm run fetch:excerpt -- <work> <locus>` stores the passage a page cites, from the work’s source (or from a local
  scan whose hash matches the registry).
- `npm run fetch:records` stores the Sefaria index record of each cited Sefaria work.
- `npm run fetch:first-published -- <work> <qid>` stores when a work first appeared, from Wikidata.
- `npm run fetch:image-record -- commons|wikidata …` stores the record behind a historical image.
- `npm run host:image -- <id> …` hosts an image’s copy and writes its size and hash into its data file.
- `npm run import:zohar` reads a local checkout of zohar-symbols (`ZOHAR_SYMBOLS_DIR`, default `../zohar-symbols`) and
  writes `src/data/zohar/zohar.json` and `SNAPSHOT.md`.
- `npm run fetch:places` asks Wikidata for the coordinates of the places on the story’s map.
- `npm run build:basemap` draws the map’s land from Natural Earth into `src/data/map/land.svg`.
- `npm run og:images` draws the link-preview images (`public/og/`) with headless Chrome.
- `npm run readme:screenshots` takes this README’s screenshots from the live site.

## Deploying

`netlify.toml` builds with `npm run build` and publishes `dist/` on Node 24; `render.yaml` does the same on Render.
Link previews use the address Netlify gives the build (`URL`), else `https://etzhachaim.netlify.app`.

## Licences and credits

- Code: MIT (`LICENSE`).
- Text: CC BY-SA 4.0 (`LICENSE-CONTENT.md`).
- Each historical image keeps its own licence and credit, shown beside it. All are in the public domain, from
  Wikimedia Commons and a scan of Crowley’s *777*.
- The Zohar text is from Hebrew Wikisource (CC BY-SA 4.0) through zohar-symbols and zohar.digital. Its translations and
  interpretations are model-generated and not reviewed by specialists.
- Place coordinates: Wikidata (CC0). Basemap: Natural Earth (public domain).
- Fonts (EB Garamond, Frank Ruhl Libre): SIL OFL 1.1, with their licence files in `public/fonts`.

To cite this work, see `CITATION.cff`, or use its DOI, which always points to the latest version archived on Zenodo:
[10.5281/zenodo.24899326](https://doi.org/10.5281/zenodo.24899326).
