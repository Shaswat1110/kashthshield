import { area, kinks } from "@turf/turf";
import type { Feature, FeatureCollection, Polygon, Position } from "geojson";

export interface LocationFarm { name: string; producer: string; geometry: Polygon; areaHa: number }

const DECIMALS = 6;
/** Larger places must be drawn as a polygon, not a point. */
const MAX_POINT_HA = 4;
/** Rough box around India: used to notice swapped longitude and latitude. */
const INDIA = { west: 68, east: 98, south: 6, north: 38 };

const round = (n: number, decimals: number) => Number(n.toFixed(decimals));
const same = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

/** Rounds to 6 decimals and drops neighbouring points that became identical. */
export function roundGeometry(polygon: Polygon): Polygon {
  const coordinates = polygon.coordinates.map((ring) =>
    ring
      .map(([lon, lat]): Position => [round(lon, DECIMALS), round(lat, DECIMALS)])
      .filter((point, i, points) => i === 0 || !same(point, points[i - 1])),
  );
  return { type: "Polygon", coordinates };
}

function positionProblems(points: Position[], country: unknown): string[] {
  if (!points.every(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))) return ["A coordinate is not a number."];
  if (!points.every(([lon, lat]) => Math.abs(lon) <= 180 && Math.abs(lat) <= 90)) {
    return ["A coordinate is out of range. Longitude must come first, then latitude."];
  }
  const problems: string[] = [];
  const inIndia = ([lon, lat]: Position) =>
    lon >= INDIA.west && lon <= INDIA.east && lat >= INDIA.south && lat <= INDIA.north;
  if (country === "IN" && !points.every(inIndia)) {
    problems.push("A point is outside India. Check that longitude comes first, then latitude.");
  }
  if (!points.every((p) => p.every((n) => round(n, DECIMALS) === n))) {
    problems.push("Coordinates must have at most 6 decimal places.");
  }
  return problems;
}

function outlineProblems(polygon: Polygon): string[] {
  const problems: string[] = [];
  const ring = polygon.coordinates[0];
  if (polygon.coordinates.length > 1) problems.push("The outline has a hole. Holes are not allowed.");
  const closed = same(ring[0], ring[ring.length - 1]);
  if (!closed) problems.push("The outline is not closed. The last point must equal the first.");
  if (ring.length < 4) problems.push("The outline needs at least 3 different corners.");
  if (!closed || ring.length < 4) return problems;

  // kinks() finds crossing lines but not a corner that is used twice, so check that too.
  const corners = new Set(ring.map((p) => p.join()));
  if (corners.size < ring.length - 1 || kinks(polygon).features.length > 0) {
    problems.push("The outline crosses or touches itself. Draw it again.");
  } else if (area(polygon) === 0) {
    problems.push("The outline is a flat line with no area. Draw it again.");
  }
  return problems;
}

/** Lists everything wrong with one place, in plain English. An empty list means it is fine. */
export function validateFeature(feature: Feature): string[] {
  const { geometry } = feature;
  const { ProducerCountry: country, Area: areaHa } = feature.properties ?? {};
  const problems: string[] = [];

  if (geometry?.type === "Polygon" && geometry.coordinates[0]?.length) {
    const badPositions = positionProblems(geometry.coordinates.flat(), country);
    problems.push(...badPositions, ...outlineProblems(geometry));
  } else if (geometry?.type === "Point") {
    problems.push(...positionProblems([geometry.coordinates], country));
    if (areaHa > MAX_POINT_HA) problems.push("A place larger than 4 ha needs an outline, not a single point.");
  } else {
    problems.push("The place needs an outline.");
  }

  if (typeof country !== "string" || !/^[A-Z]{2}$/.test(country)) {
    problems.push("The country must be a 2-letter code, such as IN.");
  }
  if (typeof areaHa !== "number" || !Number.isFinite(areaHa) || areaHa <= 0) {
    problems.push("The area must be a number above 0 hectares.");
  }
  return problems;
}

/** Builds the location file. Outlines are checked after rounding, because rounding can break them. */
export function buildLocationFile(farms: LocationFarm[]): { collection: FeatureCollection; problems: string[] } {
  const features = farms.map((farm): Feature => ({
    type: "Feature",
    properties: {
      ProducerName: farm.producer,
      ProducerCountry: "IN",
      ProductionPlace: farm.name,
      Area: round(farm.areaHa, 4),
    },
    geometry: roundGeometry(farm.geometry),
  }));
  const problems = features.flatMap((f, i) => validateFeature(f).map((problem) => `${farms[i].name}: ${problem}`));
  if (farms.length === 0) problems.push("There are no farms to export.");
  return { collection: { type: "FeatureCollection", features }, problems };
}

export function locationFileText(collection: FeatureCollection): string {
  return JSON.stringify(collection, null, 2);
}
