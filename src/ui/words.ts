import type { CheckStatus, FarmClearance, LandUse } from "../types";

export const STATUS_WORDS: Record<CheckStatus, string> = {
  clear: "No warning",
  review: "Needs a review",
  high: "High risk",
  nodata: "Can't check",
};

export const CLEARANCE_WORDS: Record<FarmClearance, string> = {
  clear: "No warning",
  reviewed: "Reviewed",
  blocked: "Blocked",
};

export const LAND_USES: Record<LandUse, string> = {
  orchard: "Fruit orchard",
  farm: "Farm with trees",
  "timber-plantation": "Timber plantation",
  "natural-forest": "Natural forest",
  other: "Something else",
};

const small = (v: number) => (v > 0 && v < 0.1 ? v.toFixed(2) : v.toFixed(1));

export const formatHa = (v: number) => `${small(v)} hectares`;

/** Acres are more familiar in Uttar Pradesh. A bigha has a different size in each district. */
export const formatAcres = (ha: number) => `about ${ha * 2.471 < 3 ? (ha * 2.471).toFixed(1) : Math.round(ha * 2.471)} acres`;

export function formatShare(part: number, whole: number): string {
  if (!(whole > 0) || part <= 0) return "0%";
  const share = (100 * part) / whole;
  return share < 1 ? "under 1%" : `${Math.min(100, Math.round(share))}%`;
}

export const formatKg = (v: number) => `${Number(v.toFixed(2)).toLocaleString("en-IN")} kg`;

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function formatMonth(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
