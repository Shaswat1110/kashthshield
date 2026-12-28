import type { Feature, Polygon, Position } from "geojson";
import { describe, expect, it } from "vitest";
import { buildLocationFile, locationFileText, roundGeometry, validateFeature } from "../src/export/geojson";

const polygon = (...rings: Position[][]): Polygon => ({ type: "Polygon", coordinates: rings });
const square: Position[] = [[77.5, 29.9], [77.502, 29.9], [77.502, 29.902], [77.5, 29.902], [77.5, 29.9]];
const feature = (geometry: Feature["geometry"], properties: object = {}): Feature => ({
  type: "Feature", geometry, properties: { ProducerCountry: "IN", Area: 2, ...properties },
});
const farm = (geometry: Polygon, areaHa = 4.29) => ({ name: "Farm 1", producer: "Asha", geometry, areaHa });

describe("rounding", () => {
  it("keeps 6 decimals, drops repeated points and stays closed", () => {
    const start: Position = [77.50000012, 29.9];
    const ring = [start, [77.50000008, 29.90000004], [77.502, 29.9], [77.502, 29.902], start];
    expect(roundGeometry(polygon(ring)).coordinates).toEqual([[[77.5, 29.9], [77.502, 29.9], [77.502, 29.902], [77.5, 29.9]]]);
  });
});

describe("validation", () => {
  it("accepts a correct outline", () => expect(validateFeature(feature(polygon(square)))).toEqual([]));

  const swapped = square.map(([lon, lat]) => [lat, lon]);
  const bowTie = [square[0], square[2], square[1], square[3], square[0]];
  const pinch = [[77.5, 29.9], [77.501, 29.901], [77.502, 29.9], [77.502, 29.902], [77.501, 29.901], [77.5, 29.902], [77.5, 29.9]];
  const cornerOnEdge = [[77.5, 29.9], [77.504, 29.9], [77.504, 29.902], [77.502, 29.9], [77.5, 29.902], [77.5, 29.9]];
  const hole = [[77.5005, 29.9005], [77.501, 29.9005], [77.501, 29.901], [77.5005, 29.9005]];
  it.each<[string, Position[][], string]>([
    ["an open ring", [square.slice(0, 4)], "not closed"],
    ["too few corners", [[square[0], square[1], square[0]]], "at least 3"],
    ["a hole", [square, hole], "hole"],
    ["crossing lines", [bowTie], "crosses or touches"],
    ["a corner used twice", [pinch], "crosses or touches"],
    ["a corner lying on another side", [cornerOnEdge], "crosses or touches"],
    ["a flat line", [[[77.5, 29.9], [77.5, 29.901], [77.5, 29.902], [77.5, 29.9]]], "outline"],
    ["a coordinate that is not a number", [[square[0], [NaN, 29.9], ...square.slice(2)]], "not a number"],
    ["a latitude above 90", [[square[0], [77.5, 129], ...square.slice(2)]], "out of range"],
    ["swapped longitude and latitude", [swapped], "longitude comes first"],
    ["7 decimals", [[square[0], [77.5020001, 29.9], ...square.slice(2)]], "6 decimal"],
  ])("rejects %s", (_name, rings, message) => {
    expect(validateFeature(feature(polygon(...rings))).join()).toContain(message);
  });

  it.each(["India", "in", "", undefined])("rejects country %s", (ProducerCountry) => {
    expect(validateFeature(feature(polygon(square), { ProducerCountry })).join()).toContain("2-letter");
  });
  it.each(["2", 0, -1, NaN, undefined])("rejects area %j", (Area) => {
    expect(validateFeature(feature(polygon(square), { Area })).join()).toContain("above 0");
  });
  it("accepts a point up to 4 ha only", () => {
    const point: Feature["geometry"] = { type: "Point", coordinates: [77.5, 29.9] };
    expect(validateFeature(feature(point, { Area: 4 }))).toEqual([]);
    expect(validateFeature(feature(point, { Area: 4.1 })).join()).toContain("larger than 4 ha");
  });
});

describe("location file", () => {
  it("writes the published fields, with the area as a number", () => {
    const { collection, problems } = buildLocationFile([farm(polygon(square), 4.291234567)]);
    expect(problems).toEqual([]);
    const file = JSON.parse(locationFileText(collection));
    expect(file.type).toBe("FeatureCollection");
    expect(file.features[0].geometry).toEqual(polygon(square));
    expect(file.features[0].properties).toEqual({
      ProducerName: "Asha", ProducerCountry: "IN", ProductionPlace: "Farm 1", Area: 4.2912,
    });
  });
  it("finds an outline that breaks only because of rounding", () => {
    // The notch stops 0.0000002 degrees above the bottom side. Rounding puts it on that side.
    const notch: Position[] = [[77.5, 29.9], [77.504, 29.9], [77.504, 29.902], [77.502, 29.9000002], [77.5, 29.902], [77.5, 29.9]];
    const beforeRounding = validateFeature(feature(polygon(notch)));
    expect(beforeRounding).toEqual(["Coordinates must have at most 6 decimal places."]);
    expect(buildLocationFile([farm(polygon(notch))]).problems).toEqual(["Farm 1: The outline crosses or touches itself. Draw it again."]);
  });
  it("reports an empty list of farms", () => expect(buildLocationFile([]).problems).toHaveLength(1));
});
