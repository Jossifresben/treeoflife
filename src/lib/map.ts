// The walk's map: equirectangular with its standard parallel at 40°N (ruling R24), so a degree of longitude is drawn
// cos 40° as wide as a degree of latitude and the map is true to scale across Iberia, Italy and Anatolia.
// scripts/build-basemap.sh draws src/data/map/land.svg in plain lon/lat (LAND, 20 units a degree, north up); the scene
// narrows it by STRETCH into VIEW, the frame project() places the places in. tests/places.test.ts checks they agree.

/** The map's box in degrees: Ireland to Mesopotamia, the Sahara's edge to the Baltic (chapter 5: Babylon, Berlin, Liadi). */
export const BOX = { west: -10, east: 46, south: 28, north: 56 } as const;
/** The standard parallel, in degrees north. */
export const PARALLEL = 40;
/** How much plain lon/lat is narrowed: cos 40°. */
export const STRETCH = Math.cos((PARALLEL * Math.PI) / 180);
/** land.svg's frame: plain lon/lat, viewBox="0 0 width height". */
export const LAND = { width: 1120, height: 560 } as const;
/** The map's frame: land.svg narrowed by STRETCH. */
export const VIEW = { width: LAND.width * STRETCH, height: LAND.height } as const;
export const VIEWBOX = `0 0 ${+VIEW.width.toFixed(2)} ${VIEW.height}`;

/** A point's place in the map's frame. */
export function project(lon: number, lat: number): [x: number, y: number] {
  return [
    ((lon - BOX.west) / (BOX.east - BOX.west)) * VIEW.width,
    ((BOX.north - lat) / (BOX.north - BOX.south)) * VIEW.height,
  ];
}

// A place's name sits beside its dot on the side with more room, level with it, unless the dot is so near the top or
// bottom of the map that the name would leave it: then the name hangs below the dot, or stands above it.
const EDGE = 0.15; // of the map's height
export type LabelAnchor = { side: 'left' | 'right'; level: 'below' | 'middle' | 'above' };

// Places of one era that stand close together set their own side or level in places.src.json (`label`), so their names
// do not print over each other; what a place leaves unset still comes from where it stands.
export function labelAnchor([x, y]: [number, number], set: Partial<LabelAnchor> = {}): LabelAnchor {
  return {
    side: set.side ?? (x > VIEW.width / 2 ? 'left' : 'right'),
    level: set.level ?? (y < VIEW.height * EDGE ? 'below' : y > VIEW.height * (1 - EDGE) ? 'above' : 'middle'),
  };
}
