#!/bin/sh
# Draws src/data/map/land.svg, the walk map's land: Natural Earth 1:50m land (public domain), clipped to the map's
# box (lon -10..36, lat 28..52), simplified, in plain lon/lat at 20 SVG units a degree, north up (LAND in map.ts).
# The map's projection, equirectangular at 40°N (ruling R24), is applied where it is drawn: MapScene.astro narrows this
# by STRETCH (cos 40°), the same constant src/lib/map.ts projects the places with; tests/places.test.ts checks they agree.
# The download is cached in .cache/ (git-ignored). Usage: npm run build:basemap
set -eu
cd "$(dirname "$0")/.."

URL=https://naciscdn.org/naturalearth/50m/physical/ne_50m_land.zip
CACHE=.cache/naturalearth
BOX=-10,28,36,52   # west,south,east,north: BOX in src/lib/map.ts
WIDTH=920          # LAND.width in src/lib/map.ts (46 degrees at 20 units a degree)

mkdir -p "$CACHE" src/data/map
[ -f "$CACHE/ne_50m_land.zip" ] || curl -fsSL -A 'treeoflife-site-build/0.1 (build-basemap.sh)' -o "$CACHE/ne_50m_land.zip" "$URL"
unzip -o -q "$CACHE/ne_50m_land.zip" -d "$CACHE"
echo "sha256 of ne_50m_land.zip: $(shasum -a 256 "$CACHE/ne_50m_land.zip" | cut -d' ' -f1)"

# The frame layer fixes the SVG's extent to the box itself, whatever the land inside it reaches.
npx mapshaper "$CACHE/ne_50m_land.shp" name=land \
  -clip bbox=$BOX \
  -simplify 15% keep-shapes \
  -rectangle bbox=$BOX name=frame \
  -o target=land fit-extent=frame width=$WIDTH margin=0 precision=0.1 format=svg src/data/map/land.svg
