import type { Position } from "geojson";
import type { FarmGeometry } from "../types";
import { cutToCol, cutToRow, ringArea } from "./clip";
import { GRID_SIZE, LOSS_RATIO, cellAreaHa, latToRow, lonToCol, type CellWindow, type MapReader } from "./grid";

export interface Measured {
  farmHa: number;
  forestHa: number;
  lossHa: number;
  earlyLossHa: number;
  overlapHa: number;
}

/** What one cell shows, used to draw the check on the map. */
export type CellKind = 0 | 1 | 2 | 3 | 4; // nothing, forest, later loss, both, older loss

export interface CellImage extends CellWindow {
  kinds: Uint8Array;
}

/** Corners in grid units. Tiny float errors on the map edge are pulled back in. */
function toGrid(ring: Position[]): Position[] {
  const snap = (v: number) => (v < 0 && v > -1e-6 ? 0 : v > GRID_SIZE && v < GRID_SIZE + 1e-6 ? GRID_SIZE : v);
  return ring.slice(0, -1).map(([lon, lat]) => [snap(lonToCol(lon)), snap(latToRow(lat))]);
}

function polygonsOf(geometry: FarmGeometry): Position[][][] {
  return geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
}

/** The block of cells around a farm, lined up with the loss pixels. Null if it leaves our map. */
export function windowFor(geometry: FarmGeometry): CellWindow | null {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const polygon of polygonsOf(geometry)) {
    for (const [x, y] of toGrid(polygon[0])) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (!(minX >= 0 && minY >= 0 && maxX <= GRID_SIZE && maxY <= GRID_SIZE)) return null;
  const down = (v: number) => Math.floor(v / LOSS_RATIO) * LOSS_RATIO;
  const up = (v: number) => Math.ceil(v / LOSS_RATIO) * LOSS_RATIO;
  const col = down(minX);
  const row = down(minY);
  return { col, row, width: Math.max(up(maxX) - col, LOSS_RATIO), height: Math.max(up(maxY) - row, LOSS_RATIO) };
}

/**
 * Adds up forest, loss and overlap inside a farm outline.
 * A cell on the border counts only for the share that is inside the farm.
 */
export async function measure(
  geometry: FarmGeometry,
  maps: MapReader,
): Promise<{ measured: Measured; image: CellImage } | null> {
  const w = windowFor(geometry);
  if (!w) return null;
  const [forest, loss] = await Promise.all([maps.readForest(w), maps.readLoss(w)]);
  const lossWidth = w.width / LOSS_RATIO;
  const kinds = new Uint8Array(w.width * w.height);
  const m: Measured = { farmHa: 0, forestHa: 0, lossHa: 0, earlyLossHa: 0, overlapHa: 0 };

  for (const polygon of polygonsOf(geometry)) {
    polygon.forEach((lonLatRing, ringIndex) => {
      const sign = ringIndex === 0 ? 1 : -1; // later rings are holes
      const ring = toGrid(lonLatRing);
      for (let r = 0; r < w.height; r++) {
        const strip = cutToRow(ring, w.row + r);
        if (strip.length < 3) continue;
        const cellHa = cellAreaHa(w.row + r);
        const xs = strip.map((p) => p[0]);
        const first = Math.max(Math.floor(Math.min(...xs)) - w.col, 0);
        const last = Math.min(Math.ceil(Math.max(...xs)) - w.col, w.width);
        for (let c = first; c < last; c++) {
          const share = ringArea(cutToCol(strip, w.col + c));
          if (share <= 0) continue;
          const ha = sign * share * cellHa;
          const isForest = forest[r * w.width + c] === 1;
          const year = loss[Math.floor(r / LOSS_RATIO) * lossWidth + Math.floor(c / LOSS_RATIO)];
          const later = year >= 21 && year <= 25;
          const early = year >= 1 && year <= 20;
          m.farmHa += ha;
          if (isForest) m.forestHa += ha;
          if (later) m.lossHa += ha;
          if (early) m.earlyLossHa += ha;
          if (isForest && later) m.overlapHa += ha;
          kinds[r * w.width + c] = isForest && later ? 3 : later ? 2 : early ? 4 : isForest ? 1 : 0;
        }
      }
    });
  }
  return { measured: m, image: { ...w, kinds } };
}
