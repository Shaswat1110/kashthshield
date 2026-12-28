import type { CheckStatus, FarmClearance, LandUse } from "../types";

export const STATUS_WORDS: Record<CheckStatus, string> = {
  clear: "No mapped alert",
  review: "Review required",
  high: "High-risk overlap",
  nodata: "No data here",
};

export const CLEARANCE_WORDS: Record<FarmClearance, string> = {
  clear: "No mapped alert",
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

export const formatHa = (v: number) => (v > 0 && v < 0.1 ? v.toFixed(2) : v.toFixed(1));

export const formatKg = (v: number) => `${Number(v.toFixed(2)).toLocaleString("en-IN")} kg`;

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
