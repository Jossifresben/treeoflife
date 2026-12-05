// The walk's map: plain lon/lat (equirectangular) on a fixed box. scripts/build-basemap.sh draws src/data/map/land.svg
// in the same frame (20 units a degree, north up); tests/places.test.ts checks the two agree.

/** The map's box in degrees: Ireland to the Levant, the Sahara's edge to the North German plain. */
export const BOX = { west: -10, east: 36, south: 28, north: 52 } as const;
/** The SVG frame: viewBox="0 0 width height". */
export const VIEW = { width: 920, height: 480 } as const;

/** A point's place in the SVG frame. */
export function project(lon: number, lat: number): [x: number, y: number] {
  return [
    ((lon - BOX.west) / (BOX.east - BOX.west)) * VIEW.width,
    ((BOX.north - lat) / (BOX.north - BOX.south)) * VIEW.height,
  ];
}
