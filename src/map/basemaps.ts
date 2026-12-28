import type { StyleSpecification } from "maplibre-gl";
import { BOUNDS } from "../check/grid";

/** Set to false to remove every Esri picture from the app (see README, "Picture licence"). */
export const SHOW_ESRI_PICTURES = true;

export const STREET_STYLE = "https://tiles.openfreemap.org/styles/positron";

/** Used when the street map can't load: the farm check still works without it. */
export const PLAIN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#dfe6ea" } }],
};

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
