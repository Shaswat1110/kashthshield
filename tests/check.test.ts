import { readFileSync } from "node:fs";
import type { Polygon, Position } from "geojson";
import { beforeAll, describe, expect, it } from "vitest";
import { checkFarm, geometryKey, shapeProblems, shrink, squareAround } from "../src/check/checkFarm";
import type { CellWindow, MapReader } from "../src/check/grid";
import { mapsFromBuffers } from "../src/check/maps";
import { measure, type Measured } from "../src/check/measure";
import reference from "./reference.json";

const file = (name: string) => {
  const b = readFileSync(new URL(`../public/rasters/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
let maps: MapReader;
beforeAll(async () => {
  maps = await mapsFromBuffers(file("forest_gfc2020_v4.tif"), file("loss_hansen_v1_13.tif"));
});

/** Made-up maps, for testing one rule at a time. */
const fake = (forest: (col: number, row: number) => number, loss: (col: number, row: number) => number): MapReader => {
  const fill = (w: CellWindow, k: number, f: (c: number, r: number) => number) =>
    Array.from({ length: (w.width / k) * (w.height / k) }, (_, i) =>
      f(w.col / k + (i % (w.width / k)), w.row / k + Math.floor(i / (w.width / k))));
  return { readForest: async (w) => fill(w, 1, forest), readLoss: async (w) => fill(w, 3, loss) };
};
const square = (m = 200) => squareAround(77.6, 30.1, m);

describe("known places on the real maps (200 m squares)", () => {
  it.each([
    ["farmland south of the city", 29.85, 77.55, 0, 0, 0, "clear"],
    ["suspected orchard near Behat", 30.2117, 77.6313, 4.0, 0, 0, "review"],
    ["cleared land near Behat", 30.1669, 77.6046, 3.6, 3.2, 3.1, "high"],
    ["Shivalik hills", 30.33, 77.7, 4.0, 0, 0, "review"],
  ])("%s", async (_n, lat, lon, forest, loss, overlap, status) => {
    const { result } = await checkFarm(squareAround(lon, lat, 200), maps);
    expect(result.farmHa).toBeCloseTo(4, 1);
    expect(Math.abs(result.forestHa - forest)).toBeLessThan(0.06);
    expect(Math.abs(result.lossHa - loss)).toBeLessThan(0.06);
    expect(Math.abs(result.overlapHa - overlap)).toBeLessThan(0.06);
    expect(result.status).toBe(status);
  });
});

it("matches a separate Python calculation on 40 random farms", async () => {
  for (const { ring, expected } of reference) {
    const out = await measure({ type: "Polygon", coordinates: [ring as Position[]] }, maps);
    for (const key of Object.keys(expected) as (keyof Measured)[]) {
      expect(Math.abs(out!.measured[key] - expected[key]), key).toBeLessThan(0.01 + expected.farmHa * 0.005);
    }
  }
});

describe("rules", () => {
  it("forest and loss in different corners is not an overlap", async () => {
    const { result } = await checkFarm(square(), fake((c) => (c < 3600 ? 1 : 0), (c) => (c >= 1200 ? 22 : 0)));
    expect(result.forestHa).toBeGreaterThan(1);
    expect(result.lossHa).toBeGreaterThan(1);
    expect(result.overlapHa).toBe(0);
    expect(result.status).toBe("review");
  });
  it("loss before 2021 goes to review", async () => {
    const { result } = await checkFarm(square(), fake(() => 0, () => 20));
    expect([result.status, result.lossHa]).toEqual(["review", 0]);
  });
  it("counts 2021 as later loss", async () => {
    expect((await checkFarm(square(), fake(() => 1, () => 21))).result.status).toBe("high");
  });
  it("a warning only along the edge goes to review, even above 0.2 ha", async () => {
    // The farm starts 0.6 of a cell in, so two cut cells give a strip about 13 m wide: less than 15 m.
    const west = 77.3 + 3600.6 / 12000;
    const farm = squareAround(west + 0.00104, 30.1, 200);
    const shift = west - farm.coordinates[0][0][0];
    farm.coordinates[0].forEach((p) => (p[0] += shift));
    const { result } = await checkFarm(farm, fake((c) => (c <= 3601 ? 1 : 0), (c) => (c <= 1200 ? 23 : 0)));
    expect(result.overlapHa).toBeGreaterThan(0.2);
    expect([result.status, result.edgeOnly]).toEqual(["review", true]);
  });
  it("a clean farm under 0.5 ha goes to review", async () => {
    expect((await checkFarm(square(60), fake(() => 0, () => 0))).result.status).toBe("review");
  });
  it("a high-risk place stays high when the outline is made small", async () => {
    expect((await checkFarm(squareAround(77.6046, 30.1669, 60), maps)).result.status).toBe("high");
  });
  it("refuses an outline with no area", async () => {
    const line: Polygon = { type: "Polygon", coordinates: [[[77.6, 30.1], [77.601, 30.1], [77.602, 30.1], [77.6, 30.1]]] };
    expect((await checkFarm(line, maps)).result.status).toBe("nodata");
  });
  it("a farm too thin to shrink goes to review", async () => {
    const thin: Polygon = { type: "Polygon", coordinates: [[[77.6, 30.1], [77.61, 30.1], [77.61, 30.1002], [77.6, 30.1002], [77.6, 30.1]]] };
    expect(shrink(thin)).toBeNull();
    expect((await checkFarm(thin, fake(() => 1, () => 22))).result.status).toBe("review");
  });
  it("handles a farm that splits in two when shrunk", async () => {
    const x = 77.6, y = 30.1, u = 0.001;
    const p: Position[] = [[0, 0], [2, 0], [2, 0.9], [3, 0.9], [3, 0], [5, 0], [5, 2], [3, 2], [3, 1.1], [2, 1.1], [2, 2], [0, 2], [0, 0]].map(([a, b]) => [x + a * u, y + b * u]);
    const farm: Polygon = { type: "Polygon", coordinates: [p] };
    expect(shrink(farm)?.type).toBe("MultiPolygon");
    expect((await checkFarm(farm, fake(() => 1, () => 22))).result.status).toBe("high");
  });
  it("says no data when any part is outside the map", async () => {
    expect((await checkFarm(squareAround(77.3, 30.1, 200), maps)).result.status).toBe("nodata");
  });
  it("finds outlines that cross themselves", () => {
    expect(shapeProblems({ type: "Polygon", coordinates: [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]] })).toHaveLength(1);
    expect(shapeProblems(square())).toEqual([]);
  });
  it("moving a corner changes the fingerprint", () => {
    const moved = structuredClone(square());
    moved.coordinates[0][1][0] += 0.00001;
    expect(geometryKey(moved)).not.toBe(geometryKey(square()));
  });
});
