import type { MultiPolygon, Polygon } from "geojson";

export type FarmGeometry = Polygon | MultiPolygon;

/** Result of comparing one farm with the two satellite maps. */
export type CheckStatus = "clear" | "review" | "high" | "nodata";

export interface CheckResult {
  status: CheckStatus;
  /** Plain-language reasons, shown to the user as they are. */
  reasons: string[];
  /** True when the warning disappears once the outline is shrunk by 15 m. */
  edgeOnly: boolean;
  farmHa: number;
  forestHa: number;
  /** Tree loss recorded in 2021-2025. */
  lossHa: number;
  /** Tree loss recorded in 2001-2020. */
  earlyLossHa: number;
  /** Land that is both forest in 2020 and lost in 2021-2025. */
  overlapHa: number;
  /** Fingerprint of the outline that was checked. The result counts for no other outline. */
  geometryKey: string;
}

export type LandUse = "orchard" | "farm" | "timber-plantation" | "natural-forest" | "other";

/** A person's decision about a satellite warning. The original warning always stays visible. */
export interface Review {
  landUse: LandUse;
  /** "hold" keeps the wood blocked even though a person has looked at it. */
  decision: "accept" | "hold";
  evidence: string;
  reason: string;
  /** Typed in by the user. Self-declared, not verified. */
  reviewer: string;
  reviewedAt: string;
  beforeImage?: string;
  afterImage?: string;
  /** Fingerprint of the outline that was reviewed. A different outline cancels the review. */
  geometryKey: string;
}

export interface Farm {
  id: string;
  name: string;
  producer: string;
  geometry: Polygon;
  check: CheckResult | null;
  review: Review | null;
  sample: boolean;
}

/** What the shipment gate sees for one farm. */
export type FarmClearance = "clear" | "reviewed" | "blocked";

/** Wood that enters the ledger from a farm, or from an unknown seller (farmId = null). */
export interface SourceLot {
  type: "source";
  id: string;
  name: string;
  kg: number;
  farmId: string | null;
}

/** Wood made by processing earlier lots. */
export interface MadeLot {
  type: "made";
  id: string;
  name: string;
  kg: number;
  processId: string;
}

export type Lot = SourceLot | MadeLot;

/** One irreversible step, such as sawing or carving. */
export interface Process {
  id: string;
  name: string;
  inputs: { lotId: string; kg: number }[];
  outputs: string[];
  wasteKg: number;
}

export interface Ledger {
  lots: Record<string, Lot>;
  processes: Record<string, Process>;
  shipment: { lotId: string; kg: number }[];
}

export interface Product {
  title: string;
  hsCode: string;
  speciesCommon: string;
  speciesScientific: string;
  harvestFrom: string;
  harvestTo: string;
}

export interface PassportFarm {
  name: string;
  producer: string;
  areaHa: number;
  lat: number;
  lon: number;
  clearance: Exclude<FarmClearance, "blocked">;
  /** Original satellite result, kept even after a review. */
  satelliteResult: CheckStatus;
  reviewReason?: string;
}

export interface PassportPayload {
  version: 1;
  id: string;
  sample: boolean;
  issuedAt: string;
  product: Product;
  netKg: number;
  farms: PassportFarm[];
  maps: { forest: string; loss: string };
}

/** `payload` is the exact JSON text that was signed, so checking never depends on key order. */
export interface SignedPassport {
  payload: string;
  signature: string;
  keyId: string;
}
