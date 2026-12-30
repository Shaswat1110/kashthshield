import { addToShipment } from "../batches/ledger";
import type { Ledger } from "../types";
import type { View } from "./App";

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
  { title: "A normal farm", text: "No forest, no trees lost. Its wood can be used.", view: "farms", farmId: "south", satellite: true },
  { title: "A warning on an orchard", text: "The map thinks this orchard is a forest. Its wood has to wait until a person checks.", view: "farms", farmId: "orchard", satellite: true },
  { title: "Look at the evidence", text: "The 2019 picture already shows tree rows. Fill in the review and save it.", view: "farms", farmId: "orchard", reviewing: true },
  { title: "Land that was cleared", text: "This was forest in 2020, and the trees are gone. Nobody can approve it inside the app.", view: "farms", farmId: "cleared", satellite: true },
  { title: "Unknown wood stops the shipment", text: "Someone added 30 kg of market wood with no papers. Take it out, and the shipment can go.", view: "shipment", orchardReviewed: true, ledger: (l) => addToShipment(l, "s3", 30) },
  { title: "Mixed-in wood blocks the whole batch", text: "10 kg of that unknown wood was carved into batch 2. You can't take it back out.", view: "wood", orchardReviewed: true, ledger: (l) => addToShipment(l, "f2", 24) },
  { title: "A passport for the buyer", text: "This shipment is clean. Open a signed passport and try to change it.", view: "shipment", orchardReviewed: true },
];
