import { afterEach, describe, expect, it, vi } from "vitest";
import { addSource, addToShipment, editSource, emptyLedger, gate, remainingKg, renameLot, runProcess } from "../src/batches/ledger";
import { squareAround } from "../src/check/checkFarm";
import { emptyWork, loadWork, productGaps, saveWork, type Work } from "../src/ui/store";
import { verdictOf } from "../src/ui/FarmPanel";
import { sampleLedger } from "../src/sample";
import type { CheckResult, Review } from "../src/types";

const raw = () => addSource(emptyLedger(), { id: "A", name: "Logs", kg: 100, farmId: null });

describe("correcting wood", () => {
  it("changes the name, weight and farm of unused raw wood", () => {
    const l = editSource(raw(), "A", { name: "Mango logs", kg: 80, farmId: "f1" });
    expect(l.lots.A).toEqual({ type: "source", id: "A", name: "Mango logs", kg: 80, farmId: "f1" });
  });
  it("refuses once the wood is in a batch, so its origin can't be rewritten", () => {
    expect(() => editSource(sampleLedger(), "s3", { name: "x", kg: 40, farmId: "south" })).toThrow("already been used");
  });
  it("refuses a weight below what is already in the shipment, and bad weights", () => {
    const l = addToShipment(raw(), "A", 60);
    expect(() => editSource(l, "A", { name: "Logs", kg: 50, farmId: null })).toThrow("60 kg");
    expect(remainingKg(editSource(l, "A", { name: "Logs", kg: 70, farmId: null }), "A")).toBe(10);
    for (const kg of [0, -1, Number.NaN]) expect(() => editSource(raw(), "A", { name: "Logs", kg, farmId: null })).toThrow("above 0 kg");
  });
  it("renames a batch without touching its weights or sources", () => {
    const l = runProcess(raw(), { id: "p", name: "p", inputs: [{ lotId: "A", kg: 100 }], outputs: [{ id: "B", name: "Frames", kg: 90 }], wasteKg: 10 });
    expect(renameLot(l, "B", "New").lots.B).toEqual({ ...l.lots.B, name: "New" });
    expect(renameLot(l, "B", "New").processes).toEqual(l.processes);
  });
});

describe("the user's saved work", () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = () => {
    const data = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    return data;
  };
  const check = { status: "clear", geometryKey: "made up" } as CheckResult;
  const work: Work = { ...emptyWork(), farms: [{ id: "f", name: "Mine", producer: "Me", geometry: squareAround(77.6, 30, 200), check, review: null, sample: false }], ledger: raw() };

  it("comes back, but every farm is checked again", () => {
    const data = storage();
    saveWork(work);
    expect([...data.values()].join()).not.toContain("made up");
    expect(loadWork()).toEqual({ ...work, farms: [{ ...work.farms[0], check: null }] });
  });
  it("does not trust a result that someone typed into the browser's storage", () => {
    const data = storage();
    saveWork(work);
    const [key] = data.keys();
    data.set(key, JSON.stringify(work));
    expect(loadWork().farms[0].check).toBeNull();
  });
  it("survives damaged storage", () => {
    const data = storage();
    saveWork(emptyWork());
    const [key] = data.keys();
    for (const bad of ["{", "null", "[]", '{"farms":[]}', '{"farms":[{}],"ledger":{}}']) {
      data.set(key, bad);
      expect(gate(loadWork().ledger, () => "clear").open).toBe(false);
    }
  });
  it("lists what the passport still needs", () => {
    const p = emptyWork().product;
    expect(productGaps(p)).toHaveLength(2);
    expect(productGaps({ ...p, title: "Frame", harvestFrom: "2026-11-01", harvestTo: "2026-10-01" })).toEqual(["harvest dates in the right order"]);
    expect(productGaps({ ...p, title: "Frame", harvestFrom: "2026-10-01", harvestTo: "2026-11-01" })).toEqual([]);
  });
});

describe("the one status shown for a farm", () => {
  const check = (status: CheckResult["status"]) => ({ status, geometryKey: "k" }) as CheckResult;
  const review = (decision: Review["decision"], geometryKey = "k") => ({ decision, geometryKey }) as Review;
  it("replaces the warning only after a review of the same outline", () => {
    expect(verdictOf({ check: check("review"), review: null })).toBe("review");
    expect(verdictOf({ check: check("review"), review: review("accept") })).toBe("reviewed");
    expect(verdictOf({ check: check("review"), review: review("hold") })).toBe("held");
    expect(verdictOf({ check: check("review"), review: review("accept", "old") })).toBe("review");
    expect(verdictOf({ check: check("high"), review: review("accept") })).toBe("high");
  });
});
