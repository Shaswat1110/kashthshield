import { area, buffer, kinks, polygon as turfPolygon } from "@turf/turf";
import type { Polygon } from "geojson";
import type { CheckResult, CheckStatus, FarmGeometry } from "../types";
import type { MapReader } from "./grid";
import { measure, type CellImage, type Measured } from "./measure";

/** Our starting limits, in hectares. They are engineering choices, not legal limits. */
export const LIMITS = {
  forestHa: 0.05,
  highOverlapHa: 0.2, // about 3 tree-loss pixels
  smallFarmHa: 0.5,
  smallestFarmHa: 0.01,
  largestFarmHa: 500,
  edgeMetres: 15, // half a tree-loss pixel
} as const;

/** Smaller than this is only rounding noise. */
const TINY_HA = 1e-6;

export const MAP_DATES = "The maps cover up to the end of 2025.";

/** Applies the three rules to one set of measurements. */
export function statusOf(m: Measured): CheckStatus {
  if (m.overlapHa >= LIMITS.highOverlapHa) return "high";
  if (m.forestHa >= LIMITS.forestHa || m.lossHa > TINY_HA || m.earlyLossHa > TINY_HA) return "review";
  return "clear";
}

/** The farm outline moved 15 m inwards. Null when nothing is left. */
export function shrink(geometry: Polygon): FarmGeometry | null {
  try {
    const inner = buffer(geometry, -LIMITS.edgeMetres, { units: "meters" });
    const g = inner?.geometry;
    if (!g || g.coordinates.length === 0) return null;
    const usable = g.type === "Polygon" ? g.coordinates[0]?.length >= 4 : g.coordinates.every((p) => p[0]?.length >= 4);
    return usable ? g : null;
  } catch {
    return null;
  }
}

/** Problems with the drawn shape, in plain words. Empty when the shape is fine. */
export function shapeProblems(geometry: Polygon): string[] {
  const ring = geometry.coordinates[0] ?? [];
  if (new Set(ring.map((p) => p.join())).size < 3) return ["Add at least three corners."];
  if (geometry.coordinates.length > 1) return ["The farm outline can't have holes."];
  if (kinks(turfPolygon(geometry.coordinates)).features.length > 0) return ["The outline crosses itself. Move a corner."];
  const size = area(turfPolygon(geometry.coordinates)) / 10_000;
  if (!(size >= LIMITS.smallestFarmHa)) return ["This outline is too small. Draw at least 100 square metres."];
  if (size > LIMITS.largestFarmHa) return [`This outline is ${Math.round(size)} hectares. Zoom in and draw one farm of up to ${LIMITS.largestFarmHa} hectares.`];
  return [];
}

const ha = (v: number) => `${v < 0.1 ? v.toFixed(2) : v.toFixed(1)} hectares`;

function reasonsFor(m: Measured, status: CheckStatus, edgeOnly: boolean, small: boolean): string[] {
  const out: string[] = [];
  if (m.overlapHa > TINY_HA) out.push(`${ha(m.overlapHa)} of this land was forest in 2020, and its trees were gone later.`);
  else if (m.lossHa > TINY_HA) out.push("Some trees disappeared here after 2020, but the map didn't count that spot as forest.");
  if (m.forestHa >= LIMITS.forestHa && m.overlapHa <= TINY_HA)
    out.push("The map counts this land as forest, but an orchard can look the same from space. A person has to check.");
  if (m.earlyLossHa > TINY_HA)
    out.push("Some trees here disappeared before 2021. The map keeps only one date for each spot, so it could miss a later loss.");
  if (edgeOnly) out.push("The warning is only along the edge, so it may be about the neighbour's land.");
  if (small) out.push("This farm is smaller than 0.5 hectares. The maps are less exact on land this small, so a person has to check.");
  if (status === "clear")
    out.push(m.forestHa > TINY_HA ? "Almost no forest in 2020, and no trees lost since then." : "No forest here in 2020, and no trees lost since then.");
  return out;
}

export interface FarmCheck {
  result: CheckResult;
  image: CellImage | null;
}

const EMPTY: Measured = { farmHa: 0, forestHa: 0, lossHa: 0, earlyLossHa: 0, overlapHa: 0 };

export async function checkFarm(geometry: Polygon, maps: MapReader): Promise<FarmCheck> {
  const key = geometryKey(geometry);
  const problems = shapeProblems(geometry);
  if (problems.length) return { result: { status: "nodata", reasons: problems, edgeOnly: false, ...EMPTY, geometryKey: key }, image: null };
  const full = await measure(geometry, maps);
  if (!full) {
    const reasons = ["This land isn't fully inside our map area, so we can't check it. A dashed line on the map shows the area."];
    return { result: { status: "nodata", reasons, edgeOnly: false, ...EMPTY, geometryKey: key }, image: null };
  }
  const m = full.measured;
  let status = statusOf(m);
  let edgeOnly = false;
  const small = m.farmHa < LIMITS.smallFarmHa;

  if (status !== "clear") {
    const innerGeometry = shrink(geometry);
    const inner = innerGeometry && (await measure(innerGeometry, maps));
    if (!inner) status = "review"; // too thin to look past the edge
    else if (statusOf(inner.measured) === "clear" || (status === "high" && inner.measured.overlapHa <= TINY_HA)) {
      // The warning exists only in the outer 15 m.
      status = "review";
      edgeOnly = true;
    }
  }
  // A small farm is never "clear", but it stays "high" so nobody can shrink a warning away.
  if (small && status === "clear") status = "review";
  return { result: { status, reasons: reasonsFor(m, status, edgeOnly, small), edgeOnly, ...m, geometryKey: key }, image: full.image };
}

/** Fingerprint of an outline. If a corner moves, the old review no longer matches. */
export function geometryKey(geometry: Polygon): string {
  return geometry.coordinates[0].map(([x, y]) => `${x},${y}`).join(" ");
}

/** A square around a point, used for the quick preview (100 m sides = 1 ha). */
export function squareAround(lon: number, lat: number, sideMetres: number): Polygon {
  const dLat = sideMetres / 2 / 111195;
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  const [w, e, s, n] = [lon - dLon, lon + dLon, lat - dLat, lat + dLat];
  return { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
}
