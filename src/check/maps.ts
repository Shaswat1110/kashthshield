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

let shared: Promise<MapReader> | null = null;

/** Downloads both maps once (about 620 KB) and reuses them. */
export function loadMaps(): Promise<MapReader> {
  shared ??= (async () => {
    const files = await Promise.all(
      ["rasters/forest_gfc2020_v4.tif", "rasters/loss_hansen_v1_13.tif"].map((file) => BASE + file).map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error("The satellite maps didn't load. Check your connection and try again.");
        return response.arrayBuffer();
      }),
    );
    return mapsFromBuffers(files[0], files[1]);
  })().catch((error) => {
    shared = null; // let the next try start again
    throw error;
  });
  return shared;
}
