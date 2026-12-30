import type { Farm, FarmClearance, Ledger, Lot, Process, SourceLot } from "../types";

/** A rule was broken. The message is shown to the user as it is. */
export class LedgerError extends Error {
  override name = "LedgerError";
}

export interface NewSource { id: string; name: string; kg: number; farmId: string | null }
export interface NewProcess {
  id: string;
  name: string;
  inputs: { lotId: string; kg: number }[];
  outputs: { id: string; name: string; kg: number }[];
  wasteKg: number;
}
export interface Problem { sourceLotId: string; farmId: string | null; message: string }
export interface LotStatus { clearance: FarmClearance; problems: Problem[] }
export interface GateItem extends LotStatus {
  lotId: string;
  kg: number;
  /** True when the blocked wood is still raw, so taking it out solves the problem. */
  fixable: boolean;
}
export interface Gate { open: boolean; reason: string; items: GateItem[]; netKg: number; farmIds: string[] }
type ClearanceOf = (farmId: string) => FarmClearance;

/** Weights that differ by no more than this count as equal. */
const BALANCE_KG = 0.01;
/** Hides computer rounding, such as 0.1 + 0.2 not being exactly 0.3. */
const ROUNDING_KG = 1e-6;

const sum = (items: { kg: number }[]) => items.reduce((total, item) => total + item.kg, 0);
const show = (kg: number) => `${Number(kg.toFixed(3))} kg`;

function getLot(ledger: Ledger, id: string): Lot {
  if (!Object.hasOwn(ledger.lots, id)) throw new LedgerError(`Batch "${id}" does not exist. Choose one from the list.`);
  return ledger.lots[id];
}

function checkWeight(kg: number, name: string) {
  if (!Number.isFinite(kg) || kg <= 0) throw new LedgerError(`Enter a weight above 0 kg for "${name}".`);
}

function checkNewIds(ledger: Ledger, ids: string[]) {
  ids.forEach((id, i) => {
    if (Object.hasOwn(ledger.lots, id) || ids.indexOf(id) !== i) {
      throw new LedgerError(`Batch ID "${id}" is already used. Choose a different ID.`);
    }
  });
}

function checkEnoughLeft(ledger: Ledger, lotId: string, kg: number) {
  const { name } = getLot(ledger, lotId);
  checkWeight(kg, name);
  const left = remainingKg(ledger, lotId);
  if (kg > left + ROUNDING_KG) {
    throw new LedgerError(`Only ${show(Math.max(0, left))} of "${name}" is left, so ${show(kg)} cannot be used.`);
  }
}

export function emptyLedger(): Ledger {
  return { lots: {}, processes: {}, shipment: [] };
}

export function addSource(ledger: Ledger, { id, name, kg, farmId }: NewSource): Ledger {
  checkNewIds(ledger, [id]);
  checkWeight(kg, name);
  return { ...ledger, lots: { ...ledger.lots, [id]: { type: "source", id, name, kg, farmId } } };
}

/** Weight of a lot minus everything already taken from it, by any process or by the shipment. */
export function remainingKg(ledger: Ledger, lotId: string): number {
  const uses = [...Object.values(ledger.processes).flatMap((p) => p.inputs), ...ledger.shipment];
  return getLot(ledger, lotId).kg - sum(uses.filter((use) => use.lotId === lotId));
}

/** Turns some lots into new lots. What goes in must equal what comes out plus waste. */
export function runProcess(ledger: Ledger, { id, name, inputs, outputs, wasteKg }: NewProcess): Ledger {
  if (Object.hasOwn(ledger.processes, id)) throw new LedgerError(`Step ID "${id}" is already used. Choose a different ID.`);
  if (inputs.length === 0) throw new LedgerError("Choose at least one batch to process.");
  if (outputs.length === 0) throw new LedgerError("Add at least one batch made in this step.");
  if (new Set(inputs.map((i) => i.lotId)).size < inputs.length) {
    throw new LedgerError("The same batch is listed twice. List it once with the total weight.");
  }
  inputs.forEach((i) => checkEnoughLeft(ledger, i.lotId, i.kg));
  checkNewIds(ledger, outputs.map((o) => o.id));
  outputs.forEach((o) => checkWeight(o.kg, o.name));
  if (!Number.isFinite(wasteKg) || wasteKg < 0) throw new LedgerError("Waste must be 0 kg or more.");

  const extra = sum(outputs) + wasteKg - sum(inputs);
  if (extra > BALANCE_KG + ROUNDING_KG) {
    throw new LedgerError(`Output plus waste is ${show(extra)} more than the wood put in. Correct the weights.`);
  }
  if (extra < -BALANCE_KG - ROUNDING_KG) {
    throw new LedgerError(`${show(-extra)} is not accounted for. Record the difference as waste.`);
  }

  const lots = { ...ledger.lots };
  for (const o of outputs) lots[o.id] = { type: "made", id: o.id, name: o.name, kg: o.kg, processId: id };
  const process = { id, name, inputs: inputs.map((i) => ({ ...i })), outputs: outputs.map((o) => o.id), wasteKg };
  return { ...ledger, lots, processes: { ...ledger.processes, [id]: process } };
}

/** Adding the same lot again increases its weight in the shipment. */
export function addToShipment(ledger: Ledger, lotId: string, kg: number): Ledger {
  checkEnoughLeft(ledger, lotId, kg);
  const already = sum(ledger.shipment.filter((s) => s.lotId === lotId));
  const others = ledger.shipment.filter((s) => s.lotId !== lotId);
  return { ...ledger, shipment: [...others, { lotId, kg: already + kg }] };
}

export function removeFromShipment(ledger: Ledger, lotId: string): Ledger {
  if (!ledger.shipment.some((s) => s.lotId === lotId)) throw new LedgerError("This batch is not in the shipment.");
  return { ...ledger, shipment: ledger.shipment.filter((s) => s.lotId !== lotId) };
}

/** Raw wood that no process has used yet. Only this wood can still be corrected or deleted. */
export const isUntouched = (ledger: Ledger, lotId: string): boolean =>
  ledger.lots[lotId]?.type === "source" && !Object.values(ledger.processes).some((p) => p.inputs.some((i) => i.lotId === lotId));

/** Corrects raw wood. Impossible once any of it has been processed, because later batches depend on it. */
export function editSource(ledger: Ledger, lotId: string, { name, kg, farmId }: Omit<NewSource, "id">): Ledger {
  const lot = getLot(ledger, lotId);
  if (!isUntouched(ledger, lotId)) throw new LedgerError(`"${lot.name}" has already been used in a batch, so its record must stay as it is.`);
  checkWeight(kg, name);
  const shipped = sum(ledger.shipment.filter((s) => s.lotId === lotId));
  if (shipped > kg + ROUNDING_KG) throw new LedgerError(`${show(shipped)} of "${lot.name}" is in the shipment. Take it out first, or enter a higher weight.`);
  return { ...ledger, lots: { ...ledger.lots, [lotId]: { type: "source", id: lotId, name, kg, farmId } } };
}

/** Corrects the name of a finished batch. Its weights and sources never change. */
export function renameLot(ledger: Ledger, lotId: string, name: string): Ledger {
  return { ...ledger, lots: { ...ledger.lots, [lotId]: { ...getLot(ledger, lotId), name } } };
}

/** Deletes raw wood, also from the shipment. Impossible once any of it has been processed. */
export function removeSource(ledger: Ledger, lotId: string): Ledger {
  const lot = getLot(ledger, lotId);
  if (lot.type !== "source") throw new LedgerError(`"${lot.name}" was made by processing, so it cannot be deleted as raw wood.`);
  if (!isUntouched(ledger, lotId)) {
    throw new LedgerError(`"${lot.name}" has already been processed. Mixed wood can't be separated, so its record must stay.`);
  }
  const { [lotId]: _removed, ...lots } = ledger.lots;
  return { ...ledger, lots, shipment: ledger.shipment.filter((s) => s.lotId !== lotId) };
}

/** False when a stored step makes more wood than went in, or uses more of a lot than there was. */
function weightsAddUp(ledger: Ledger, { inputs, outputs, wasteKg }: Process): boolean {
  const made = outputs.map((id) => ledger.lots[id]);
  if (made.some((lot) => !lot) || inputs.some(({ lotId, kg }) => !(kg > 0) || !ledger.lots[lotId] || remainingKg(ledger, lotId) < -ROUNDING_KG)) return false;
  return wasteKg >= 0 && Math.abs(sum(made) + wasteKg - sum(inputs)) <= BALANCE_KG + ROUNDING_KG;
}

/** Walks back to the raw wood. `broken` means a record is missing or a lot leads back to itself. */
function trace(ledger: Ledger, lotId: string): { sources: SourceLot[]; broken: boolean } {
  const sources: SourceLot[] = [];
  const state = new Map<string, "open" | "done">();
  let broken = false;

  const visit = (id: string) => {
    if (state.has(id)) {
      if (state.get(id) === "open") broken = true; // we are still inside this lot: a loop
      return;
    }
    state.set(id, "open");
    const lot = Object.hasOwn(ledger.lots, id) ? ledger.lots[id] : undefined;
    if (lot?.type === "source") sources.push(lot);
    else {
      const process = lot && ledger.processes[lot.processId];
      const inputs = process?.inputs;
      if (!process || !inputs?.length || !process.outputs.includes(id) || !weightsAddUp(ledger, process)) broken = true;
      inputs?.forEach((i) => visit(i.lotId));
    }
    state.set(id, "done");
  };

  visit(lotId);
  return { sources, broken };
}

/** All raw wood that went into a lot, each listed once. */
export function sourcesOf(ledger: Ledger, lotId: string): SourceLot[] {
  getLot(ledger, lotId);
  return trace(ledger, lotId).sources;
}

/** A review counts only for a "review" result and for the exact outline that was reviewed. */
export function farmClearance(farm: Farm, geometryKey: string): FarmClearance {
  const { check, review } = farm;
  if (check?.geometryKey !== geometryKey) return "blocked";
  if (check.status === "clear") return "clear";
  const complete = review && [review.evidence, review.reason, review.reviewer].every((text) => text?.trim());
  if (check.status === "review" && complete && review.decision === "accept" && review.geometryKey === geometryKey) return "reviewed";
  return "blocked";
}

/** A lot is only as good as its worst source. */
export function lotStatus(ledger: Ledger, lotId: string, clearanceOf: ClearanceOf): LotStatus {
  const { sources, broken } = trace(ledger, lotId);
  const problems: Problem[] = [];
  let reviewed = false;
  if (broken) problems.push({ sourceLotId: lotId, farmId: null, message: "The history of this batch is incomplete, so its origin is unknown." });

  for (const { id, name, farmId } of sources) {
    const clearance = farmId === null ? "blocked" : clearanceOf(farmId);
    if (clearance === "reviewed") reviewed = true;
    else if (clearance !== "clear") {
      const message = farmId === null
        ? `We don't know where "${name}" grew. No farm is recorded for it.`
        : `"${name}" comes from a farm that still has a warning. Open the farm to see why.`;
      problems.push({ sourceLotId: id, farmId, message });
    }
  }
  return { clearance: problems.length ? "blocked" : reviewed ? "reviewed" : "clear", problems };
}

/** Decides whether the location file and the passport may be made. */
export function gate(ledger: Ledger, clearanceOf: ClearanceOf): Gate {
  const items = ledger.shipment.map(({ lotId, kg }): GateItem => {
    const status = lotStatus(ledger, lotId, clearanceOf);
    return { lotId, kg, ...status, fixable: status.clearance === "blocked" && ledger.lots[lotId]?.type === "source" };
  });
  if (ledger.shipment.some(({ lotId, kg }) => !(kg > 0) || !ledger.lots[lotId] || remainingKg(ledger, lotId) < -ROUNDING_KG))
    return { open: false, reason: "The weights in this shipment do not add up. Take the batches out and add them again.", items, netKg: sum(items), farmIds: [] };
  const farmIds = items.flatMap((i) => trace(ledger, i.lotId).sources).flatMap((s) => s.farmId ?? []);
  const blocked = items.filter((i) => i.clearance === "blocked");
  const names = (list: GateItem[]) => list.map((i) => `"${ledger.lots[i.lotId]?.name ?? i.lotId}"`).join(", ");
  const raw = blocked.filter((i) => i.fixable);
  const milled = blocked.filter((i) => !i.fixable);

  const reasons: string[] = [];
  if (items.length === 0) reasons.push("Add wood to get started.");
  if (raw.length) reasons.push(`Blocked raw wood: ${names(raw)}. Take it out of the shipment.`);
  if (milled.length) {
    reasons.push(`Blocked wood is already mixed into ${names(milled)} and can't be separated. Remove the whole batch from the shipment.`);
  }
  return {
    open: reasons.length === 0,
    reason: reasons.join(" ") || "We know where all of this wood grew.",
    items,
    netKg: sum(items),
    farmIds: [...new Set(farmIds)],
  };
}
