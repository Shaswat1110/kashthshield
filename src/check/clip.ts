import type { Position } from "geojson";

/** Keep the part of a ring on one side of a vertical (axis 0) or horizontal (axis 1) line. */
function cut(ring: Position[], axis: 0 | 1, limit: number, keepGreater: boolean): Position[] {
  const inside = (p: Position) => (keepGreater ? p[axis] >= limit : p[axis] <= limit);
  const out: Position[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) {
      const t = (limit - a[axis]) / (b[axis] - a[axis]);
      const p: Position = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      p[axis] = limit;
      out.push(p);
    }
  }
  return out;
}

export function cutToRow(ring: Position[], row: number): Position[] {
  return cut(cut(ring, 1, row, true), 1, row + 1, false);
}

export function cutToCol(ring: Position[], col: number): Position[] {
  return cut(cut(ring, 0, col, true), 0, col + 1, false);
}

/** Shoelace formula. In grid units one full cell has area 1. */
export function ringArea(ring: Position[]): number {
  if (ring.length < 3) return 0;
  const [x0, y0] = ring[0]; // measure from a corner of the ring to keep precision
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += (a[0] - x0) * (b[1] - y0) - (b[0] - x0) * (a[1] - y0);
  }
  return Math.abs(sum) / 2;
}
