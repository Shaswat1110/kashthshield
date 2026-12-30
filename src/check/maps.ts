import { BASE } from "../site";
import { fromArrayBuffer, type GeoTIFFImage } from "geotiff";
import { LOSS_RATIO, type MapReader } from "./grid";

async function readWindow(image: GeoTIFFImage, x: number, y: number, width: number, height: number) {
  // Decodes only the small blocks that touch this window, not the whole map.
  const data = await image.readRasters({ window: [x, y, x + width, y + height], interleave: true });
  return data as unknown as ArrayLike<number>;
}

export async function mapsFromBuffers(forestFile: ArrayBuffer, lossFile: ArrayBuffer): Promise<MapReader> {
  const [forest, loss] = await Promise.all(
    [forestFile, lossFile].map(async (file) => (await fromArrayBuffer(file)).getImage()),
  );
  return {
    readForest: (w) => readWindow(forest, w.col, w.row, w.width, w.height),
    readLoss: (w) =>
      readWindow(loss, w.col / LOSS_RATIO, w.row / LOSS_RATIO, w.width / LOSS_RATIO, w.height / LOSS_RATIO),
  };
}

/** The two maps, with the SHA-256 fingerprint of each file. */
export const MAP_FILES = [
  { path: "rasters/forest_gfc2020_v4.tif", sha256: "3d28f91881de72c2d936595f46977561ea3fd135da0fce9e060282bf1d7443f2" },
  { path: "rasters/loss_hansen_v1_13.tif", sha256: "e70cfa3d66510c1416c9c1f877953f511fa39dfeaef9eec64fdaa0d6351da24c" },
];

/** A public copy of this repository at one fixed commit. Used only when our own site is slow or down. */
const COPY = "https://cdn.jsdelivr.net/gh/Shaswat1110/kashthshield@0213475/public/";
const PATIENCE_MS = 1200;

async function download(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Map file not found");
  return response.arrayBuffer();
}

/** Takes the copy only if it is exactly our file, so a farm can't be checked against a wrong map. */
async function downloadCopy(file: (typeof MAP_FILES)[number], signal: AbortSignal) {
  const data = await download(COPY + file.path, signal);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  if (Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !== file.sha256) throw new Error("The copy is different");
  return data;
}

/** Asks our own site first. If that fails or takes too long, asks the copy too, and the first answer wins. */
export async function fetchMap(file: (typeof MAP_FILES)[number], patience = PATIENCE_MS): Promise<ArrayBuffer> {
  const stop = new AbortController();
  const own = download(BASE + file.path, stop.signal);
  const late = new Promise<void>((go) => setTimeout(go, patience));
  const copy = Promise.race([own.then(() => true, () => false), late.then(() => false)]).then((done) => {
    if (done) throw new Error("Not needed");
    return downloadCopy(file, stop.signal);
  });
  copy.catch(() => {}); // not needed, or stopped, when our own file won
  try {
    return await Promise.any([own, copy]);
  } catch {
    throw new Error("The satellite maps didn't load. Check your connection and try again.");
  } finally {
    stop.abort();
  }
}

let shared: Promise<MapReader> | null = null;

/** Downloads both maps once (about 620 KB) and reuses them. */
export function loadMaps(): Promise<MapReader> {
  shared ??= Promise.all(MAP_FILES.map((file) => fetchMap(file)))
    .then(([forest, loss]) => mapsFromBuffers(forest, loss))
    .catch((error) => {
      shared = null; // let the next try start again
      throw error;
    });
  return shared;
}
