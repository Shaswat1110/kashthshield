import { squareAround } from "./check/checkFarm";
import { addSource, addToShipment, emptyLedger, runProcess } from "./batches/ledger";
import type { Farm, Ledger, Product } from "./types";

/** Real places, made-up growers. All of it is labelled as sample data in the app. */
const place = (id: string, name: string, producer: string, lat: number, lon: number): Farm => ({
  id,
  name,
  producer,
  geometry: squareAround(lon, lat, 200),
  check: null,
  review: null,
  sample: true,
});

export const sampleFarms = (): Farm[] => [
  place("south", "Farm south of the city", "Sample grower A", 29.85, 77.55),
  place("orchard", "Orchard near Behat", "Sample grower B", 30.2117, 77.6313),
  place("cleared", "Cleared land near Behat", "Sample grower C", 30.1669, 77.6046),
  place("shivalik", "Shivalik hills plot", "Sample grower D", 30.33, 77.7),
];

/** Dates of the pictures at the sample places, checked on 24 December 2026. */
export const KNOWN_PICTURE_DATES: Record<string, { before: string; middle: string; latest: string }> = {
  orchard: { before: "2019-12-06", middle: "2021-12-17", latest: "2026-04-06" },
  cleared: { before: "2019-12-06", middle: "2022-02-15", latest: "2026-04-06" },
};

export function sampleLedger(): Ledger {
  let l = emptyLedger();
  l = addSource(l, { id: "s1", name: "Mango logs, lot 1", kg: 150, farmId: "south" });
  l = addSource(l, { id: "s2", name: "Mango logs, lot 2", kg: 100, farmId: "orchard" });
  l = addSource(l, { id: "s3", name: "Market wood, no papers", kg: 40, farmId: null });
  l = runProcess(l, {
    id: "p1",
    name: "Carving, batch 1",
    inputs: [{ lotId: "s1", kg: 120 }],
    outputs: [{ id: "f1", name: "Picture frames, batch 1", kg: 100 }],
    wasteKg: 20,
  });
  l = runProcess(l, {
    id: "p2",
    name: "Carving, batch 2",
    inputs: [
      { lotId: "s1", kg: 20 },
      { lotId: "s3", kg: 10 },
    ],
    outputs: [{ id: "f2", name: "Picture frames, batch 2", kg: 24 }],
    wasteKg: 6,
  });
  return addToShipment(l, "f1", 100);
}

export const SAMPLE_PRODUCT: Product = {
  title: "Carved picture frame",
  hsCode: "4414",
  speciesCommon: "Mango",
  speciesScientific: "Mangifera indica",
  harvestFrom: "2026-10-01",
  harvestTo: "2026-11-15",
};
