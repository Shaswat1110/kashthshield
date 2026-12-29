import QRCode from "qrcode";
import nacl from "tweetnacl";
import { BASE } from "../site";
import type { PassportFarm, PassportPayload, SignedPassport } from "../types";
import { KEY_ID, PUBLIC_KEY } from "./publicKey";

const ID = /^[a-z0-9-]{1,40}$/;
const MAX_DRAFT_LENGTH = 1200;
const MAX_FARMS = 20;

const toBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

// ---------- Shape check: used for signed files and for drafts ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown, min: number, max: number) => typeof v === "number" && v >= min && v <= max;
/** Not empty, not too long, and no control or text-direction characters that could disguise the text. */
const isText = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() !== "" && v.length <= max && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(v);
const isDate = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d\d-\d\d(T[\d:.]{5,12}Z)?$/.test(v) && !Number.isNaN(Date.parse(v));

function isFarm(f: unknown): f is PassportFarm {
  return isObject(f) && isText(f.name, 120) && isText(f.producer, 120) &&
    isNumber(f.areaHa, 0.0001, 100_000) && isNumber(f.lat, -90, 90) && isNumber(f.lon, -180, 180) &&
    // A farm with a warning must be reviewed. High-risk and no-data farms never get a passport.
    ((f.satelliteResult === "clear" && (f.clearance === "clear" || f.clearance === "reviewed")) ||
      (f.satelliteResult === "review" && f.clearance === "reviewed")) &&
    (f.reviewReason === undefined || isText(f.reviewReason, 1000));
}

function isPayload(p: unknown): p is PassportPayload {
  return isObject(p) && p.version === 1 && typeof p.id === "string" && ID.test(p.id) &&
    typeof p.sample === "boolean" && isDate(p.issuedAt) && isNumber(p.netKg, 0.001, 1e9) &&
    isObject(p.product) && isText(p.product.title, 120) && isText(p.product.hsCode, 20) &&
    isText(p.product.speciesCommon, 120) && isText(p.product.speciesScientific, 120) &&
    isDate(p.product.harvestFrom) && isDate(p.product.harvestTo) &&
    isObject(p.maps) && isText(p.maps.forest, 120) && isText(p.maps.loss, 120) &&
    Array.isArray(p.farms) && p.farms.length > 0 && p.farms.length <= MAX_FARMS && p.farms.every(isFarm);
}

// ---------- Signed passports ----------

export function verifyPassport(file: SignedPassport): { ok: boolean; payload: PassportPayload | null; message: string } {
  const fail = (message: string) => ({ ok: false, payload: null, message });
  try {
    if (file.keyId !== KEY_ID) return fail("This passport was not signed with the KashthShield key, so we cannot check it.");
    const signature = fromBase64(file.signature);
    const valid =
      toBase64(signature) === file.signature && // base64 can spell the same bytes in more than one way
      nacl.sign.detached.verify(new TextEncoder().encode(file.payload), signature, fromBase64(PUBLIC_KEY));
    if (!valid) return fail("The signature does not match. This file was changed after it was signed.");
    const payload: unknown = JSON.parse(file.payload);
    if (!isPayload(payload)) return fail("The signature matches, but the passport details are incomplete.");
    return {
      ok: true,
      payload,
      message: "The signature matches: this file was not changed after signing. It does not prove that the facts in it are true.",
    };
  } catch {
    return fail("This passport file is damaged or incomplete, so we cannot check it.");
  }
}

/** For the "Change one number" button: adds a zero to the weight but keeps the old signature. */
export function tamper(file: SignedPassport): SignedPassport {
  const payload = file.payload.replace(/("netKg":\s*)([\d.eE+-]+)/, (_, key, kg) => key + Number(kg) * 10);
  return { ...file, payload };
}

export async function loadPassport(id: string): Promise<SignedPassport> {
  if (!ID.test(id)) throw new Error("This passport link is not valid.");
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${BASE}passports/${id}.json`);
    text = await response.text();
  } catch {
    throw new Error("Could not load the passport. Check your internet connection and try again.");
  }
  if (!response.ok && response.status !== 404) throw new Error("Could not load the passport. Please try again later.");
  // For a missing file the server may send the app's HTML page instead of a 404 error.
  if (response.status === 404 || text.trimStart().startsWith("<")) throw new Error("We could not find this passport.");
  try {
    const file = JSON.parse(text);
    if ([file.payload, file.signature, file.keyId].every((v) => typeof v === "string")) return file;
  } catch {
    // Not JSON: fall through to the message below.
  }
  throw new Error("This passport file is damaged.");
}

// ---------- Unsigned drafts: the whole summary travels inside the link ----------

const round = (n: number, places: number) => Number(n.toFixed(places));

/** Turns the payload into a list without field names, to save space. `max` is the longest text allowed. */
function pack(p: PassportPayload, max: number, withReasons: boolean) {
  const short = (text: string) => {
    const letters = Array.from(text.replace(/\p{Cc}+/gu, " ").trim());
    return letters.length > max ? letters.slice(0, max - 1).join("") + "…" : letters.join("");
  };
  const { product: t, maps } = p;
  return [
    p.version, p.id, p.sample, p.issuedAt, round(p.netKg, 3),
    [short(t.title), t.hsCode, short(t.speciesCommon), short(t.speciesScientific), t.harvestFrom, t.harvestTo],
    [short(maps.forest), short(maps.loss)],
    p.farms.map((f) => [
      short(f.name), short(f.producer), round(f.areaHa, 4), round(f.lat, 5), round(f.lon, 5), f.clearance, f.satelliteResult,
      ...(withReasons && f.reviewReason ? [f.reviewReason.replace(/\p{Cc}+/gu, " ").trim()] : []),
    ]),
  ];
}

/** Drops the review reasons first, then shortens long names with "…", until the text fits in a QR code. */
export function encodeDraft(payload: PassportPayload): string {
  for (const [max, withReasons] of [[120, true], [120, false], [40, false], [20, false], [10, false], [6, false]] as const) {
    const json = JSON.stringify(pack(payload, max, withReasons));
    const text = toBase64(new TextEncoder().encode(json)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    if (text.length >= MAX_DRAFT_LENGTH) continue;
    if (!decodeDraft(text)) throw new Error("Some passport details are missing or not valid, so the draft link cannot be made.");
    return text;
  }
  throw new Error("This shipment has too many details for a draft link.");
}

/** Anyone can write a draft link by hand, so everything in it is checked. Returns null if anything is wrong. */
export function decodeDraft(text: string): PassportPayload | null {
  try {
    if (typeof text !== "string" || text.length >= MAX_DRAFT_LENGTH || !/^[\w-]+$/.test(text)) return null;
    const bytes = fromBase64(text.replace(/-/g, "+").replace(/_/g, "/"));
    const list = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!Array.isArray(list) || list.length !== 8) return null;
    const [version, id, sample, issuedAt, netKg, product, maps, farms] = list;
    if (product.length !== 6 || maps.length !== 2 || farms.some((f: unknown[]) => f.length < 7 || f.length > 8)) return null;
    const [title, hsCode, speciesCommon, speciesScientific, harvestFrom, harvestTo] = product;
    const payload: unknown = {
      version, id, sample, issuedAt, netKg,
      product: { title, hsCode, speciesCommon, speciesScientific, harvestFrom, harvestTo },
      maps: { forest: maps[0], loss: maps[1] },
      farms: farms.map(([name, producer, areaHa, lat, lon, clearance, satelliteResult, reviewReason]: unknown[]) => ({
        name, producer, areaHa, lat, lon, clearance, satelliteResult,
        ...(reviewReason === undefined ? {} : { reviewReason }),
      })),
    };
    return isPayload(payload) ? payload : null;
  } catch {
    return null;
  }
}

// ---------- Links and QR codes ----------

export const passportUrl = (site: string, id: string) => `${site}/p/${id}`;

/** The part after # stays in the browser: it is never sent to a server. */
export const draftUrl = (site: string, payload: PassportPayload) => `${site}/p/draft#draft=${encodeDraft(payload)}`;

export const qrSvg = (text: string): Promise<string> =>
  QRCode.toString(text, { type: "svg", errorCorrectionLevel: text.length > 200 ? "L" : "M", margin: 2 })
    .then((svg) => svg.replace('shape-rendering="crispEdges"', "")); // uneven squares are harder to scan
