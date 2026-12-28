import { addToShipment } from "../batches/ledger";
import type { View } from "./App";
import type { Ledger } from "../types";

export interface DemoStep {
  title: string;
  text: string;
  view: View;
  farmId?: string;
  reviewing?: boolean;
  /** The orchard review is filled in for the later steps. */
  orchardReviewed?: boolean;
  satellite?: boolean;
  ledger?: (sample: Ledger) => Ledger;
}

/** The two-and-a-half-minute demo. Every step starts from the sample data, so it can't go wrong. */
export const DEMO: DemoStep[] = [
  { title: "A normal farm", text: "Neither map shows a warning on this farm. Tap anywhere else on the map to run the same check there.", view: "farms", farmId: "south" },
  { title: "A warning on an orchard", text: "The 2020 forest map calls this land forest. That stops the wood until a person looks at it.", view: "farms", farmId: "orchard", satellite: true },
  { title: "Look at the evidence", text: "The older picture shows planted rows before the cut-off date. The reviewer adds evidence and a reason. The warning stays on the record.", view: "farms", farmId: "orchard", reviewing: true },
  { title: "Land that was cleared", text: "The 2020 map says forest, and the trees were lost later. A review can't clear this one. It needs a field check.", view: "farms", farmId: "cleared", satellite: true },
  { title: "Unknown wood stops the shipment", text: "Market wood without papers was added. It is still separate, so take it out and the shipment opens again.", view: "shipment", orchardReviewed: true, ledger: (l) => addToShipment(l, "s3", 30) },
  { title: "Milled in means stuck", text: "Batch 2 has 10 kg of the same unknown wood carved into it. Nobody can separate it, so the whole batch is blocked.", view: "wood", orchardReviewed: true, ledger: (l) => addToShipment(l, "f2", 24) },
  { title: "A passport for the buyer", text: "This shipment is clean. Open a signed sample below, then change one number and watch the check fail.", view: "shipment", orchardReviewed: true },
];
