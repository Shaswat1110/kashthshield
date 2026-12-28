import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { addToShipment, gate } from "../src/batches/ledger";
import { checkFarm, geometryKey } from "../src/check/checkFarm";
import { mapsFromBuffers } from "../src/check/maps";
import { clearanceIn, shipmentDraftUrl, shipmentLocationFile } from "../src/export/shipment";
import { decodeDraft } from "../src/passport/passport";
import { SAMPLE_PRODUCT, sampleFarms, sampleLedger } from "../src/sample";
import { DEMO } from "../src/ui/demo";
import type { Farm, Review } from "../src/types";

const file = (name: string) => {
  const b = readFileSync(new URL(`../public/rasters/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
let farms: Farm[];
beforeAll(async () => {
  const maps = await mapsFromBuffers(file("forest_gfc2020_v4.tif"), file("loss_hansen_v1_13.tif"));
  farms = await Promise.all(sampleFarms().map(async (f) => ({ ...f, check: (await checkFarm(f.geometry, maps)).result })));
});

/** The whole path with the real maps and the sample shipment. */
describe("sample shipment", () => {
  it("exports the clean shipment", () => {
    const ledger = sampleLedger();
    expect(JSON.parse(shipmentLocationFile(ledger, farms)).features).toHaveLength(1);
    const link = shipmentDraftUrl("https://example.test", ledger, farms, SAMPLE_PRODUCT);
    expect(decodeDraft(link.split("#draft=")[1])).toMatchObject({ netKg: 100, sample: true, farms: [{ satelliteResult: "clear" }] });
  });
  it("refuses to export blocked wood", () => {
    for (const lot of ["s2", "s3", "f2"]) {
      const ledger = addToShipment(sampleLedger(), lot, 5);
      expect(() => shipmentLocationFile(ledger, farms)).toThrow();
      expect(() => shipmentDraftUrl("https://example.test", ledger, farms, SAMPLE_PRODUCT)).toThrow();
    }
  });
  it("lets reviewed orchard wood through, but not after the outline changes", () => {
    const ledger = addToShipment(sampleLedger(), "s2", 5);
    const review = (f: Farm): Review => ({ landUse: "orchard", decision: "accept", evidence: "e", reason: "r", reviewer: "n", reviewedAt: "2026-12-28T00:00:00Z", geometryKey: geometryKey(f.geometry) });
    const reviewed = farms.map((f) => (f.id === "orchard" ? { ...f, review: review(f) } : f));
    expect(gate(ledger, clearanceIn(reviewed)).open).toBe(true);
    const moved = structuredClone(reviewed);
    moved.find((f) => f.id === "orchard")!.geometry.coordinates[0][1][0] += 0.0001;
    expect(gate(ledger, clearanceIn(moved)).open).toBe(false);
  });
  it("shows open and blocked shipments at the right demo steps", () => {
    const open = DEMO.map((s) => gate(s.ledger ? s.ledger(sampleLedger()) : sampleLedger(), clearanceIn(farms)).open);
    expect(open).toEqual([true, true, true, true, false, false, true]);
  });
});
