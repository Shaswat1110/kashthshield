/**
 * The two satellite maps share one grid: every tree-loss pixel is exactly 3 x 3 forest pixels.
 * So each small forest pixel ("cell") has one forest value and one loss value, and the overlap
 * needs no blending or guessing.
 */
export const BOUNDS = { west: 77.3, south: 29.8, east: 77.9, north: 30.4 };
export const CELLS_PER_DEGREE = 12000;
export const GRID_SIZE = 7200;
export const LOSS_RATIO = 3;
export const CELL_DEG = 1 / CELLS_PER_DEGREE;

export interface CellWindow {
  col: number;
  row: number;
  width: number;
  height: number;
}

export interface MapReader {
  /** Forest in 2020, one value per cell: 0 = no, 1 = yes. */
  readForest(w: CellWindow): Promise<ArrayLike<number>>;
  /** Tree-loss year, in loss pixels: 0 = none, 1-25 = 2001-2025. */
  readLoss(w: CellWindow): Promise<ArrayLike<number>>;
}

export const colToLon = (col: number) => BOUNDS.west + col / CELLS_PER_DEGREE;
export const rowToLat = (row: number) => BOUNDS.north - row / CELLS_PER_DEGREE;
export const lonToCol = (lon: number) => (lon - BOUNDS.west) * CELLS_PER_DEGREE;
export const latToRow = (lat: number) => (BOUNDS.north - lat) * CELLS_PER_DEGREE;

const EARTH_RADIUS_M = 6371008.8; // same radius as Turf.js
const rad = Math.PI / 180;

/** Area of one cell in hectares. Cells get slightly narrower towards the north. */
export function cellAreaHa(row: number): number {
  const top = Math.sin(rowToLat(row) * rad);
  const bottom = Math.sin(rowToLat(row + 1) * rad);
  return (EARTH_RADIUS_M ** 2 * CELL_DEG * rad * (top - bottom)) / 10000;
}
