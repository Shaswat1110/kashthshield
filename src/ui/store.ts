import { emptyLedger, gate } from "../batches/ledger";
import { shapeProblems } from "../check/checkFarm";
import type { Farm, Ledger, Product } from "../types";

/** The user's own work. It is kept in this browser only and never holds demo data. */
export interface Work {
  farms: Farm[];
  ledger: Ledger;
  product: Product;
}

const KEY = "kashthshield-work-1";

/** Wooden products and their customs codes, which every exporter writes on the invoice. */
export const PRODUCTS: [code: string, name: string][] = [
  ["4414", "Wooden picture or mirror frames"],
  ["4419", "Wooden kitchen and table items"],
  ["4420", "Carved boxes and ornaments"],
  ["9403 60", "Wooden furniture"],
];

/** EU rules ask for the scientific name too, so it is filled in from the common one. */
export const WOODS: [common: string, scientific: string][] = [
  ["Mango", "Mangifera indica"],
  ["Sheesham", "Dalbergia sissoo"],
  ["Poplar", "Populus deltoides"],
  ["Neem", "Azadirachta indica"],
];

export const emptyWork = (): Work => ({
  farms: [],
  ledger: emptyLedger(),
  product: { title: "", hsCode: PRODUCTS[0][0], speciesCommon: WOODS[0][0], speciesScientific: WOODS[0][1], harvestFrom: "", harvestTo: "" },
});

let memory: Work | null = null; // used when the browser doesn't allow saving

export function loadWork(): Work {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return memory ?? emptyWork();
    const { farms, ledger, product } = JSON.parse(text) as Work;
    const work: Work = {
      // Results are never saved. Every farm is checked again against the maps.
      farms: farms.filter((f) => shapeProblems(f.geometry).length === 0).map((f) => ({ ...f, sample: false, check: null })),
      ledger,
      product: { ...emptyWork().product, ...product },
    };
    gate(work.ledger, () => "clear"); // throws if the saved records are damaged
    return work;
  } catch {
    return memory ?? emptyWork();
  }
}

export function saveWork(work: Work) {
  memory = work;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...work, farms: work.farms.map((f) => ({ ...f, check: null })) }));
  } catch {
    // Private window or full storage: the work stays until the page is closed.
  }
}

/** What is still missing before a passport can be made. */
export function productGaps(p: Product): string[] {
  const gaps: string[] = [];
  if (!p.title.trim()) gaps.push("a product name");
  if (!p.harvestFrom || !p.harvestTo) gaps.push("the harvest dates");
  else if (p.harvestFrom > p.harvestTo) gaps.push("harvest dates in the right order");
  return gaps;
}
