import { describe, expect, it } from "vitest";
import {
  LedgerError, addSource, addToShipment, emptyLedger, farmClearance, gate, lotStatus, remainingKg,
  removeFromShipment, removeSource, runProcess, sourcesOf, type NewProcess,
} from "../src/batches/ledger";
import type { CheckStatus, Farm, FarmClearance, Ledger, Review } from "../src/types";

/** Logs A and B come from farms; log X has an unknown origin. Each weighs 100 kg. */
const logs = () => {
  let l = addSource(emptyLedger(), { id: "A", name: "Log A", kg: 100, farmId: "farmA" });
  l = addSource(l, { id: "B", name: "Log B", kg: 100, farmId: "farmB" });
  return addSource(l, { id: "X", name: "Log X", kg: 100, farmId: null });
};
/** Saws whole or part logs into one new lot, without waste. */
const mill = (l: Ledger, out: string, inputs: Record<string, number>, change: Partial<NewProcess> = {}) => {
  const list = Object.entries(inputs).map(([lotId, kg]) => ({ lotId, kg }));
  const kg = list.reduce((t, i) => t + i.kg, 0);
  return runProcess(l, { id: `p-${out}`, name: "Sawing", inputs: list, outputs: [{ id: out, name: out, kg }], wasteKg: 0, ...change });
};
const out = (kg: number, id = "M") => [{ id, name: id, kg }];
const allClear = (): FarmClearance => "clear";

describe("weights", () => {
  it("does not let 100 kg become 80 + 80 kg in two processes", () => {
    const l = mill(logs(), "M1", { A: 80 });
    expect(remainingKg(l, "A")).toBe(20);
    expect(() => mill(l, "M2", { A: 80 })).toThrow("Only 20 kg");
  });
  it("counts shipment use as well as process use", () => {
    const l = addToShipment(mill(logs(), "M", { A: 50 }), "A", 30);
    expect(remainingKg(l, "A")).toBe(20);
    expect(() => mill(l, "M2", { A: 30 })).toThrow("Only 20 kg");
    expect(() => addToShipment(l, "A", 30)).toThrow("Only 20 kg");
  });
  it("adds up repeated shipment entries, and gives the weight back on removal", () => {
    const l = addToShipment(addToShipment(logs(), "A", 30), "A", 40);
    expect(l.shipment).toEqual([{ lotId: "A", kg: 70 }]);
    expect(remainingKg(removeFromShipment(l, "A"), "A")).toBe(100);
    expect(() => removeFromShipment(l, "B")).toThrow(LedgerError);
  });
  it("rejects more wood out than in", () => {
    expect(() => mill(logs(), "M", { A: 100 }, { outputs: out(95), wasteKg: 10 })).toThrow("5 kg more");
  });
  it("asks to record missing wood as waste", () => {
    expect(() => mill(logs(), "M", { A: 100 }, { outputs: out(80) })).toThrow("Record the difference as waste");
    expect(mill(logs(), "M", { A: 100 }, { outputs: out(80), wasteKg: 20 }).lots.M.kg).toBe(80);
  });
  it("accepts a 0.01 kg difference but not 0.02 kg", () => {
    for (const kg of [99.99, 100.01]) expect(() => mill(logs(), "M", { A: 100 }, { outputs: out(kg) })).not.toThrow();
    for (const kg of [99.98, 100.02]) expect(() => mill(logs(), "M", { A: 100 }, { outputs: out(kg) })).toThrow(LedgerError);
  });
  it("is not confused by decimal rounding", () => {
    const l = mill(mill(logs(), "M1", { A: 99.7 }), "M2", { A: 0.1 });
    expect(() => mill(l, "M3", { A: 0.2 })).not.toThrow();
  });
  it.each([0, -1, NaN, Infinity])("rejects a weight of %s everywhere", (kg) => {
    expect(() => addSource(logs(), { id: "C", name: "C", kg, farmId: null })).toThrow(LedgerError);
    expect(() => mill(logs(), "M", { A: kg }, { outputs: out(10) })).toThrow("above 0 kg");
    expect(() => mill(logs(), "M", { A: 10 }, { outputs: out(kg) })).toThrow("above 0 kg");
    expect(() => addToShipment(logs(), "A", kg)).toThrow(LedgerError);
  });
  it.each([-1, NaN])("rejects waste of %s", (wasteKg) => {
    expect(() => mill(logs(), "M", { A: 10 }, { wasteKg })).toThrow("Waste must be");
  });
});

describe("records", () => {
  it("rejects unknown lots", () => {
    expect(() => mill(logs(), "M", { nope: 10 })).toThrow("does not exist");
    expect(() => addToShipment(logs(), "constructor", 10)).toThrow("does not exist");
  });
  it("rejects duplicate ids", () => {
    const l = mill(logs(), "M", { A: 10 });
    expect(() => addSource(l, { id: "A", name: "again", kg: 1, farmId: null })).toThrow("already used");
    expect(() => mill(l, "N", { A: 10 }, { id: "p-M" })).toThrow("already used");
    expect(() => mill(l, "N", { A: 10 }, { outputs: [...out(5, "N"), ...out(5, "N")] })).toThrow("already used");
  });
  it("does not let a lot feed into itself", () => {
    expect(() => mill(logs(), "A", { A: 100 })).toThrow("already used");
  });
  it("rejects the same input twice", () => {
    const inputs = [{ lotId: "A", kg: 60 }, { lotId: "A", kg: 60 }];
    expect(() => mill(logs(), "M", {}, { inputs, outputs: out(120) })).toThrow("listed twice");
  });
  it("rejects a process without inputs or outputs", () => {
    expect(() => mill(logs(), "M", {})).toThrow("at least one");
    expect(() => mill(logs(), "M", { A: 10 }, { outputs: [], wasteKg: 10 })).toThrow("at least one");
  });
  it("never changes the old ledger", () => {
    const l = logs();
    const before = structuredClone(l);
    removeSource(addToShipment(mill(l, "M", { A: 50 }), "X", 10), "X");
    expect(l).toEqual(before);
  });
  it("removes unprocessed wood, also from the shipment", () => {
    const l = removeSource(addToShipment(logs(), "X", 100), "X");
    expect(l.lots.X).toBeUndefined();
    expect(l.shipment).toEqual([]);
  });
  it("does not remove processed wood", () => {
    const l = mill(logs(), "M", { X: 1 });
    expect(() => removeSource(l, "X")).toThrow("Mixed wood can't be separated");
    expect(() => removeSource(l, "M")).toThrow(LedgerError);
  });
});

describe("origin", () => {
  it("finds every source once, through several steps", () => {
    let l = mill(logs(), "M1", { A: 50, B: 50 });
    l = mill(l, "M2", { M1: 50, A: 50 });
    expect(sourcesOf(l, "M2").map((s) => s.id).sort()).toEqual(["A", "B"]);
    expect(lotStatus(l, "M2", allClear).clearance).toBe("clear");
  });
  it("survives a damaged ledger with a loop, and blocks it", () => {
    const l = mill(mill(logs(), "M1", { A: 50 }), "M2", { M1: 50 });
    l.processes["p-M1"].inputs.push({ lotId: "M2", kg: 1 });
    expect(sourcesOf(l, "M2").map((s) => s.id)).toEqual(["A"]);
    expect(lotStatus(l, "M2", allClear).clearance).toBe("blocked");
  });
  it("blocks a lot when one of its records is missing", () => {
    const l = mill(logs(), "M", { A: 50, X: 50 });
    delete l.lots.X;
    expect(lotStatus(l, "M", allClear).clearance).toBe("blocked");
  });
  it("takes the worst result of all sources", () => {
    const l = mill(logs(), "M", { A: 50, B: 50 });
    const b = (status: FarmClearance) => lotStatus(l, "M", (id) => (id === "farmB" ? status : "clear"));
    expect(b("reviewed")).toEqual({ clearance: "reviewed", problems: [] });
    expect(b("blocked").clearance).toBe("blocked");
    expect(b("blocked").problems).toMatchObject([{ sourceLotId: "B", farmId: "farmB" }]);
  });
});

describe("farm clearance", () => {
  const review: Review = {
    landUse: "orchard", decision: "accept", evidence: "Photo 12", reason: "Mango orchard since 1995", reviewer: "Asha",
    reviewedAt: "2026-12-28", geometryKey: "outline-1",
  };
  const farm = (status: CheckStatus | null, r: Review | null = null): Farm => ({
    id: "f", name: "F", producer: "P", geometry: { type: "Polygon", coordinates: [] }, review: r, sample: false,
    check: status && { status, reasons: [], edgeOnly: false, farmHa: 1, forestHa: 0, lossHa: 0, earlyLossHa: 0, overlapHa: 0, geometryKey: "outline-1" },
  });
  it("clears a farm without alerts, and blocks an unchecked one", () => {
    expect(farmClearance(farm("clear"), "outline-1")).toBe("clear");
    expect(farmClearance(farm(null, review), "outline-1")).toBe("blocked");
  });
  it("needs a review for a warning", () => {
    expect(farmClearance(farm("review"), "outline-1")).toBe("blocked");
    expect(farmClearance(farm("review", review), "outline-1")).toBe("reviewed");
  });
  it("keeps wood blocked when the reviewer decides to hold it", () => {
    expect(farmClearance(farm("review", { ...review, decision: "hold" }), "outline-1")).toBe("blocked");
  });
  it("ignores a clear result that belongs to another outline", () => {
    expect(farmClearance(farm("clear"), "outline-2")).toBe("blocked");
  });
  it("ignores a review of an older outline", () => {
    expect(farmClearance(farm("review", review), "outline-2")).toBe("blocked");
  });
  it.each(["evidence", "reason", "reviewer"])("ignores a review with a blank %s", (field) => {
    expect(farmClearance(farm("review", { ...review, [field]: "  " }), "outline-1")).toBe("blocked");
  });
  it.each(["high", "nodata"] as const)("never clears a '%s' result by review", (status) => {
    expect(farmClearance(farm(status, review), "outline-1")).toBe("blocked");
  });
});

describe("shipment gate", () => {
  it("blocks a history that was changed so its weights no longer add up", () => {
    const l = addToShipment(mill(logs(), "M", { A: 80, X: 20 }), "M", 100);
    const step = l.processes["p-M"];
    const hidden = { ...l, processes: { "p-M": { ...step, inputs: step.inputs.filter((i) => i.lotId !== "X") } } };
    expect(gate(hidden, allClear).open).toBe(false);
    expect(gate({ ...l, shipment: [{ lotId: "A", kg: 500 }] }, allClear).open).toBe(false);
  });
  it("is closed for an empty shipment", () => {
    expect(gate(logs(), allClear)).toMatchObject({ open: false, netKg: 0, farmIds: [] });
  });
  it("allows a mix of several clean farms", () => {
    const l = addToShipment(addToShipment(mill(logs(), "M", { A: 50, B: 50 }), "M", 100), "A", 20);
    expect(gate(l, allClear)).toMatchObject({ open: true, netKg: 120, farmIds: ["farmA", "farmB"] });
  });
  it("blocks unknown raw wood, which can be taken out", () => {
    const l = addToShipment(addToShipment(logs(), "A", 100), "X", 100);
    const g = gate(l, allClear);
    expect(g.open).toBe(false);
    expect(g.items.map((i) => i.fixable)).toEqual([false, true]);
    expect(g.items[1].problems[0]).toMatchObject({ farmId: null, message: expect.stringContaining("No farm is recorded") });
    expect(gate(removeFromShipment(l, "X"), allClear).open).toBe(true);
  });
  it("keeps a batch blocked once unknown wood is milled into it, however little", () => {
    const l = addToShipment(mill(mill(logs(), "M1", { A: 99, X: 1 }), "M2", { M1: 100 }), "M2", 100);
    const g = gate(l, allClear);
    expect(g.open).toBe(false);
    expect(g.items[0].fixable).toBe(false);
    expect(g.reason).toContain("Remove the whole batch");
    expect(() => removeSource(l, "X")).toThrow(LedgerError);
  });
});
