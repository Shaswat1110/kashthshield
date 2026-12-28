import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decodeDraft, draftUrl, encodeDraft, loadPassport, passportUrl, qrSvg, tamper, verifyPassport,
} from "../src/passport/passport";
import type { PassportPayload, SignedPassport } from "../src/types";

const root = join(import.meta.dirname, "..");
const read = (id: string): SignedPassport => JSON.parse(readFileSync(join(root, `public/passports/${id}.json`), "utf8"));
const clean = read("sample-clean");
const reviewed = read("sample-reviewed");
const payloadOf = (file: SignedPassport): PassportPayload => JSON.parse(file.payload);
const encodeRaw = (value: unknown) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

describe("signed passports", () => {
  it.each(["sample-clean", "sample-reviewed"])("%s matches its input and verifies", (id) => {
    const result = verifyPassport(read(id));
    expect(result.ok).toBe(true);
    expect(result.payload).toEqual(JSON.parse(readFileSync(join(root, `scripts/passports/${id}.json`), "utf8")));
    expect(result.message).toMatch(/not changed.*does not prove/);
  });

  it("fails after one number is changed", () => {
    const changed = tamper(clean);
    expect(payloadOf(changed)).toEqual({ ...payloadOf(clean), netKg: 1200 });
    expect(changed.signature).toBe(clean.signature);
    expect(verifyPassport(changed)).toMatchObject({ ok: false, payload: null });
  });

  it("tamper ignores other text that looks like the weight field", () => {
    const tricky = { ...payloadOf(clean), id: '"netKg":5' };
    expect(payloadOf(tamper({ ...clean, payload: JSON.stringify(tricky) }))).toEqual({ ...tricky, netKg: 1200 });
  });

  it("fails when any character of the payload or signature is changed", () => {
    for (const field of ["payload", "signature"] as const) {
      const text = clean[field];
      for (let i = 0; i < text.length; i++) {
        const other = String.fromCharCode(text.charCodeAt(i) ^ 1);
        const changed = { ...clean, [field]: text.slice(0, i) + other + text.slice(i + 1) };
        expect(verifyPassport(changed).ok, `${field} character ${i}`).toBe(false);
      }
    }
  }, 60_000);

  it("rejects another spelling of the same signature bytes", () => {
    const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const last = clean.signature.length - 3; // the character before "=="
    const twin = clean.signature.slice(0, last) + abc[abc.indexOf(clean.signature[last]) + 1] + "==";
    expect(Buffer.from(twin, "base64")).toEqual(Buffer.from(clean.signature, "base64"));
    expect(verifyPassport({ ...clean, signature: twin }).ok).toBe(false);
  });

  it("fails with a wrong key id", () => {
    expect(verifyPassport({ ...clean, keyId: "00000000" }).ok).toBe(false);
  });

  it("does not throw on malformed input", () => {
    const bad: unknown[] = [
      null, undefined, 5, "text", [], {}, { ...clean, payload: null }, { ...clean, payload: "" }, { ...clean, payload: {} },
      { ...clean, signature: "" }, { ...clean, signature: "not base64!" }, { ...clean, signature: "AAAA" }, { ...clean, signature: 7 },
    ];
    for (const file of bad) expect(verifyPassport(file as SignedPassport)).toMatchObject({ ok: false, payload: null });
  });
});

describe("the signing script refuses", () => {
  const farm = payloadOf(reviewed).farms[1];
  it.each([
    ["no farms", { farms: [] }],
    ["zero weight", { netKg: 0 }],
    ["negative weight", { netKg: -1 }],
    ["a high-risk farm", { farms: [{ ...farm, satelliteResult: "high" }] }],
    ["a farm without map data", { farms: [{ ...farm, satelliteResult: "nodata" }] }],
    ["a warning that was not reviewed", { farms: [{ ...farm, clearance: "clear" }] }],
    ["a review without a reason", { farms: [{ ...farm, reviewReason: " " }] }],
  ])("%s", async (_, change) => {
    const { reasonToRefuse } = await import(pathToFileURL(join(root, "scripts/sign_passports.mjs")).href);
    expect(reasonToRefuse(payloadOf(reviewed))).toBeNull();
    expect(reasonToRefuse({ ...payloadOf(reviewed), ...change })).toEqual(expect.any(String));
  });
});

describe("loadPassport", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: string, status = 200) => {
    const fetch = vi.fn(async () => new Response(body, { status }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };

  it("loads a passport", async () => {
    const fetch = reply(JSON.stringify(clean));
    expect(await loadPassport("sample-clean")).toEqual(clean);
    expect(fetch).toHaveBeenCalledWith("/passports/sample-clean.json");
  });

  it("does not fetch a bad id", async () => {
    const fetch = reply("{}");
    for (const id of ["", "../secret", "A", "a/b", "a".repeat(41)]) await expect(loadPassport(id)).rejects.toThrow("not valid");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("explains missing files, damaged files and network errors", async () => {
    reply("<!doctype html><html></html>");
    await expect(loadPassport("missing")).rejects.toThrow("could not find");
    reply("", 404);
    await expect(loadPassport("missing")).rejects.toThrow("could not find");
    reply("null");
    await expect(loadPassport("damaged")).rejects.toThrow("damaged");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(loadPassport("offline")).rejects.toThrow("internet connection");
  });
});

describe("drafts", () => {
  const draft: PassportPayload = { ...payloadOf(reviewed), id: "draft-1", sample: false };

  it("survives a round trip", () => {
    expect(decodeDraft(encodeDraft(draft))).toEqual(draft);
  });

  it("keeps Hindi text and rounds coordinates to 5 decimals", () => {
    const farm = { ...draft.farms[0], name: "बेहट के पास बाग़", producer: "राम सिंह", lat: 30.123456789, lon: 77.987654321 };
    const text = encodeDraft({ ...draft, farms: [farm] });
    expect(text).toMatch(/^[\w-]+$/);
    expect(decodeDraft(text)?.farms[0]).toEqual({ ...farm, lat: 30.12346, lon: 77.98765 });
  });

  it("stays under 1200 characters with 6 farms, dropping the reasons", () => {
    const farms = Array.from({ length: 6 }, (_, i) => ({ ...draft.farms[1], name: `Orchard number ${i + 1}` }));
    const text = encodeDraft({ ...draft, farms });
    expect(text.length).toBeLessThan(1200);
    expect(decodeDraft(text)?.farms).toEqual(farms.map(({ reviewReason, ...rest }) => rest));
  });

  it("stays under 1200 characters even with 6 very long Hindi names", () => {
    const long = "सहारनपुर ".repeat(30);
    const farm = { ...draft.farms[1], name: long, producer: long, reviewReason: long, areaHa: 12.3456, lat: 30.123456, lon: 77.123456 };
    const product = { ...draft.product, title: long, speciesCommon: long, speciesScientific: long };
    const text = encodeDraft({
      ...draft, id: "a".repeat(40), issuedAt: "2026-12-28T10:00:00.000Z", product, farms: Array(6).fill(farm),
    });
    expect(text.length).toBeLessThan(1200);
    expect(decodeDraft(text)?.farms).toHaveLength(6);
    expect(decodeDraft(text)?.farms[0].name).toMatch(/…$/);
  });

  it("refuses to make a draft with missing or blocked details", () => {
    expect(() => encodeDraft({ ...draft, farms: [] })).toThrow("missing or not valid");
    expect(() => encodeDraft({ ...draft, farms: [{ ...draft.farms[0], satelliteResult: "high" }] })).toThrow("missing or not valid");
  });

  it("rejects hostile drafts", () => {
    const good = JSON.parse(Buffer.from(encodeDraft(draft), "base64url").toString());
    expect(decodeDraft(encodeRaw(good))).not.toBeNull();
    /** The good draft with one value replaced, e.g. at(5, [7, 0, 0]). */
    const at = (value: unknown, path: number[]) => {
      const copy = structuredClone(good);
      const last = path.pop()!;
      path.reduce((list, i) => list[i], copy)[last] = value;
      return encodeRaw(copy);
    };
    const bad = [
      "", "%%%", "a b", "A".repeat(5000), encodeRaw("not json"), encodeRaw(null), encodeRaw({}), encodeRaw([]),
      encodeRaw([...good, 1]), Buffer.from([0xff, 0xfe]).toString("base64url"),
      at(2, [0]), at("../x", [1]), at("yes", [2]), at("yesterday", [3]), at(-5, [4]), at("120", [4]), at(null, [4]),
      at({ toString: 1 }, [5, 0]), at("", [5, 0]), at("x".repeat(121), [5, 0]), at("2026-99-99", [5, 4]),
      at([], [7]), at(null, [7]), at("farms", [7]), at(null, [7, 0]), at(Array(21).fill(["a", "b", 1, 1, 1, "clear", "clear"]), [7]),
      at("evil\u202egnp", [7, 0, 0]), at("line\nbreak", [7, 0, 0]), at(-1, [7, 0, 2]), at(91, [7, 0, 3]), at(181, [7, 0, 4]),
      at("blocked", [7, 0, 5]), at("high", [7, 0, 6]), at("nodata", [7, 0, 6]), at("clear", [7, 1, 5]), at(5, [7, 1, 7]),
    ];
    bad.forEach((text, i) => expect(decodeDraft(text), `hostile draft ${i}`).toBeNull());
    expect(decodeDraft(undefined as unknown as string)).toBeNull();
  });

  it("makes links and QR codes", async () => {
    expect(passportUrl("https://example.test", "sample-clean")).toBe("https://example.test/p/sample-clean");
    const url = draftUrl("https://example.test", draft);
    expect(url).toMatch(/^https:\/\/example\.test\/p\/draft#draft=[\w-]+$/);
    expect(await qrSvg(url)).toMatch(/^<svg/);
  });
});

it("keeps the private key out of the project folder", () => {
  const markers = [Buffer.from("PRIVATE" + " KEY-----"), Buffer.from('"secret' + 'Key":')];
  const keyFile = join(homedir(), ".kashthshield", "signing-key.json");
  if (existsSync(keyFile)) {
    // On the signing computer, also look for the real key. The first 32 bytes are the secret half.
    const secret = Buffer.from(JSON.parse(readFileSync(keyFile, "utf8")).secretKey, "base64").subarray(0, 32);
    const hex = secret.toString("hex");
    markers.push(secret, Buffer.from(hex), Buffer.from(hex.toUpperCase()));
    // 42 characters: the part of the base64 text that does not depend on what follows the secret.
    for (const format of ["base64", "base64url"] as const) markers.push(Buffer.from(secret.toString(format).slice(0, 42)));
  }
  const skip = ["node_modules", "dist", ".git"];
  const files = readdirSync(root, { withFileTypes: true })
    .filter((entry) => !skip.includes(entry.name))
    .flatMap((entry) => entry.isDirectory()
      ? readdirSync(join(root, entry.name), { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
      : [join(root, entry.name)]);
  const leaks = files.filter((path) => {
    const content = readFileSync(path);
    return path.endsWith("signing-key.json") || markers.some((marker) => content.includes(marker));
  });
  expect(files.length).toBeGreaterThan(10);
  expect(leaks).toEqual([]);
});
