import type { StyleSpecification } from "maplibre-gl";
import { BOUNDS } from "../check/grid";
import { BASE } from "../site";

/** Set to false to remove every Esri picture from the app (see README, "Picture licence"). */
export const SHOW_ESRI_PICTURES = true;

export const STREET_STYLE = "https://tiles.openfreemap.org/styles/positron";

export const STREET_CREDIT = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

/** Main towns, so the first picture has names before the live streets arrive. Positions from OpenStreetMap. */
const TOWNS: [string, number, number][] = [
  ["Saharanpur", 77.543, 29.964], ["Dehradun", 78.044, 30.325], ["Muzaffarnagar", 77.696, 29.466], ["Ambala", 76.77, 30.384],
  ["Karnal", 76.99, 29.68], ["Chandigarh", 76.78, 30.734], ["Meerut", 77.706, 28.996], ["Panipat", 76.977, 29.391],
  ["Yamunanagar", 77.288, 30.129], ["Haridwar", 78.164, 29.945], ["Roorkee", 77.89, 29.87], ["Deoband", 77.678, 29.693],
  ["Gangoh", 77.263, 29.781], ["Paonta Sahib", 77.621, 30.438], ["Nahan", 77.292, 30.56], ["Mussoorie", 78.078, 30.457],
];

/** The map starts with a small street picture of our own, so it is never empty. The live streets are laid over it. */
export const START_STYLE: StyleSpecification = {
  version: 8,
  // No "glyphs" address: names use the device's own font, so they never wait for a download.
  sources: {
    "street-picture": {
      type: "image",
      url: `${BASE}overlays/streets.webp`,
      coordinates: [[76.1, 31.604998], [79.1, 31.604998], [79.1, 28.594848], [76.1, 28.594848]],
    },
    "start-towns": {
      type: "geojson",
      data: { type: "FeatureCollection", features: TOWNS.map(([name, lon, lat]) => ({ type: "Feature", properties: { name }, geometry: { type: "Point", coordinates: [lon, lat] } })) },
    },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "#e9f0e6" } },
    { id: "street-picture", type: "raster", source: "street-picture", paint: { "raster-fade-duration": 0 } },
    {
      id: "start-towns", type: "symbol", source: "start-towns",
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 13 },
      paint: { "text-color": "#1f2a24", "text-halo-color": "#ffffffcc", "text-halo-width": 1.2 },
    },
  ],
};

let streets: Promise<StyleSpecification> | undefined;
/** Asked for early, before the map itself is ready. */
export const loadStreets = () => (streets ??= fetch(STREET_STYLE).then((r) => {
  if (!r.ok) throw new Error("No street map");
  return r.json() as Promise<StyleSpecification>;
}).catch((e) => {
  streets = undefined;
  throw e;
}));

export interface PictureRelease {
  id: number;
  /** When Esri published this version. The picture itself is older. */
  published: string;
  metadata: string;
}

const meta = (name: string) =>
  `https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_${name}/MapServer`;

/** Pinned versions of Esri's World Imagery Wayback archive. */
export const RELEASES: { before: PictureRelease; middle: PictureRelease; latest: PictureRelease } = {
  before: { id: 9812, published: "2021-02-24", metadata: meta("2021_r03") },
  middle: { id: 25982, published: "2023-06-13", metadata: meta("2023_r05") },
  latest: { id: 12718, published: "2026-12-17", metadata: meta("2026_r12") },
};

export const PICTURE_CREDIT = "Pictures: Esri World Imagery Wayback, Maxar, Vantor";

export const pictureTiles = (release: PictureRelease) =>
  `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${release.id}/{z}/{y}/{x}`;

export const waybackLink = (lon: number, lat: number) =>
  `https://livingatlas.arcgis.com/wayback/#mapCenter=${lon.toFixed(5)}%2C${lat.toFixed(5)}%2C17&mode=explore`;

/** Asks Esri when the picture at this place was taken. Null when the date isn't available. */
export async function captureDate(release: PictureRelease, lon: number, lat: number): Promise<string | null> {
  const query = new URLSearchParams({
    f: "json",
    geometry: `${lon},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    outFields: "SRC_DATE2",
    returnGeometry: "false",
  });
  try {
    const response = await fetch(`${release.metadata}/6/query?${query}`, { signal: AbortSignal.timeout(20000) });
    const time = (await response.json()).features?.[0]?.attributes?.SRC_DATE2;
    return typeof time === "number" ? new Date(time).toISOString().slice(0, 10) : null;
  } catch {
    return null;
  }
}

/** Corners of our map area, clockwise from the top left. */
export const AREA_CORNERS: [[number, number], [number, number], [number, number], [number, number]] = [
  [BOUNDS.west, BOUNDS.north],
  [BOUNDS.east, BOUNDS.north],
  [BOUNDS.east, BOUNDS.south],
  [BOUNDS.west, BOUNDS.south],
];
