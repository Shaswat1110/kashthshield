import { pointOnFeature, polygon } from "@turf/turf";
import { farmClearance, gate } from "../batches/ledger";
import { geometryKey } from "../check/checkFarm";
import { draftUrl } from "../passport/passport";
import type { Farm, FarmClearance, Ledger, PassportPayload, Product } from "../types";
import { buildLocationFile, locationFileText } from "./geojson";

/*
 * The only way the app makes a location file or a passport.
 * Both work out the shipment gate again, so nothing can be exported for blocked wood.
 */

export const clearanceIn = (farms: Farm[]) => (farmId: string): FarmClearance => {
  const farm = farms.find((f) => f.id === farmId);
  return farm ? farmClearance(farm, geometryKey(farm.geometry)) : "blocked";
};

function openShipment(ledger: Ledger, farms: Farm[]) {
  const result = gate(ledger, clearanceIn(farms));
  if (!result.open) throw new Error(result.reason);
  return { netKg: result.netKg, supplying: farms.filter((f) => result.farmIds.includes(f.id)) };
}

export function shipmentLocationFile(ledger: Ledger, farms: Farm[]): string {
  const { supplying } = openShipment(ledger, farms);
  const { collection, problems } = buildLocationFile(
    supplying.map((f) => ({ name: f.name, producer: f.producer.trim() || "Not recorded", geometry: f.geometry, areaHa: f.check!.farmHa })),
  );
  if (problems.length) throw new Error(problems.join(" "));
  return locationFileText(collection);
}

export function shipmentDraftUrl(site: string, ledger: Ledger, farms: Farm[], product: Product, sample = true): string {
  const { netKg, supplying } = openShipment(ledger, farms);
  const clearanceOf = clearanceIn(farms);
  const payload: PassportPayload = {
    version: 1,
    id: "draft",
    sample,
    issuedAt: new Date().toISOString().slice(0, 10),
    product,
    netKg,
    farms: supplying.map((f) => {
      // A point that is inside the farm even when the farm has a bent shape.
      const [lon, lat] = pointOnFeature(polygon(f.geometry.coordinates)).geometry.coordinates;
      const clearance = clearanceOf(f.id) === "reviewed" ? "reviewed" : "clear";
      return {
        name: f.name.trim() || "Farm", producer: f.producer.trim() || "Not recorded", areaHa: f.check!.farmHa, lat, lon, clearance,
        satelliteResult: f.check!.status, reviewReason: clearance === "reviewed" ? f.review?.reason : undefined,
      };
    }),
    maps: { forest: "JRC GFC2020 V4", loss: "Hansen GFC v1.13 (2001-2025)" },
  };
  return draftUrl(site, payload);
}
