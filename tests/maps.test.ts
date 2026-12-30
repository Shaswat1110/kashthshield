import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAP_FILES, fetchMap } from "../src/check/maps";

const [, loss] = MAP_FILES;
const real = new Uint8Array(readFileSync(`public/${loss.path}`));
const never = (signal?: AbortSignal | null) => new Promise<Response>((_, no) => signal?.addEventListener("abort", () => no(new Error("stopped"))));

/** Answers for our own site and for the copy. */
function serve(own: (s?: AbortSignal | null) => Promise<Response>, copy: () => Promise<Response>) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    asked.push(url);
    return url.startsWith("https://cdn.") ? copy() : own(init?.signal);
  });
  return asked;
}
afterEach(() => vi.unstubAllGlobals());

describe("loading the maps", () => {
  it("never asks the copy when our own site answers", async () => {
    const asked = serve(async () => new Response(real), async () => new Response(real));
    expect((await fetchMap(loss, 20)).byteLength).toBe(real.byteLength);
    await new Promise((go) => setTimeout(go, 40));
    expect(asked.filter((u) => u.startsWith("https://cdn."))).toHaveLength(0);
  });
  it("uses the copy when our own site is slow or down", async () => {
    serve(never, async () => new Response(real));
    expect((await fetchMap(loss, 5)).byteLength).toBe(real.byteLength);
    serve(async () => new Response("", { status: 503 }), async () => new Response(real));
    expect((await fetchMap(loss, 5)).byteLength).toBe(real.byteLength);
  });
  it("refuses a copy that isn't exactly our file", async () => {
    const changed = real.slice();
    changed[1000] ^= 1;
    serve(async () => new Response("", { status: 503 }), async () => new Response(changed));
    await expect(fetchMap(loss, 5)).rejects.toThrow("didn't load");
  });
});
