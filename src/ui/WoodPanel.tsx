import { useState, type FormEvent } from "react";
import { addSource, addToShipment, lotStatus, remainingKg, removeSource, runProcess } from "../batches/ledger";
import type { Farm, FarmClearance, Ledger } from "../types";
import { CLEARANCE_WORDS, formatKg } from "./words";

interface Props {
  farms: Farm[];
  ledger: Ledger;
  clearanceOf: (farmId: string) => FarmClearance;
  /** Runs a ledger change and shows the message if a rule is broken. Returns true when it worked. */
  change: (next: (ledger: Ledger) => Ledger) => boolean;
}

const newId = () => crypto.randomUUID().slice(0, 8);

export default function WoodPanel({ farms, ledger, clearanceOf, change }: Props) {
  const lots = Object.values(ledger.lots);
  const [open, setOpen] = useState<"add" | "make" | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const available = lots.filter((l) => remainingKg(ledger, l.id) > 0.001);

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const farm = String(f.get("farm"));
    if (change((l) => addSource(l, { id: newId(), name: String(f.get("name")).trim(), kg: Number(f.get("kg")), farmId: farm || null }))) setOpen(null);
  };

  const make = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const chosen = Object.entries(inputs).filter(([, kg]) => kg !== "").map(([lotId, kg]) => ({ lotId, kg: Number(kg) }));
    const name = String(f.get("name")).trim();
    const ok = change((l) =>
      runProcess(l, { id: newId(), name, inputs: chosen, outputs: [{ id: newId(), name, kg: Number(f.get("kg")) }], wasteKg: Number(f.get("waste") || 0) }),
    );
    if (ok) {
      setInputs({});
      setOpen(null);
    }
  };

  return (
    <>
      <h2>Track the wood</h2>
      <p>Every batch remembers the farms it came from. Once unknown wood is milled in, it can't be taken out again.</p>
      <ul className="lots">
        {lots.map((lot) => {
          const left = Math.max(0, remainingKg(ledger, lot.id));
          const { clearance, problems } = lotStatus(ledger, lot.id, clearanceOf);
          const untouched = lot.type === "source" && !Object.values(ledger.processes).some((p) => p.inputs.some((i) => i.lotId === lot.id));
          return (
            <li key={lot.id}>
              <div className="lot-head">
                <strong>{lot.name}</strong>
                <span className={`mark mark-${clearance}`}>{CLEARANCE_WORDS[clearance]}</span>
              </div>
              <p>{formatKg(left)} left of {formatKg(lot.kg)}</p>
              {problems.map((p) => <p key={p.sourceLotId} className="problem">{p.message}</p>)}
              {clearance === "blocked" && lot.type === "made" && <p className="problem">Already milled in, so this batch stays blocked until every source is explained.</p>}
              <div className="actions">
                {left > 0.001 && <button type="button" onClick={() => change((l) => addToShipment(l, lot.id, left))}>Add {formatKg(left)} to shipment</button>}
                {untouched && <button type="button" className="link" onClick={() => change((l) => removeSource(l, lot.id))}>Delete</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" aria-expanded={open === "add"} onClick={() => setOpen(open === "add" ? null : "add")}>Add raw wood</button>
        <button type="button" aria-expanded={open === "make"} onClick={() => setOpen(open === "make" ? null : "make")}>Record milling or carving</button>
      </div>
      {open === "add" && (
        <form className="sheet" onSubmit={add}>
          <label>Name<input name="name" required pattern=".*\S.*" maxLength={60} placeholder="Mango logs, lot 3" /></label>
          <label>Weight in kg<input name="kg" type="number" min="0.01" step="0.01" required /></label>
          <label>Farm
            <select name="farm" defaultValue="">
              <option value="">Unknown, no papers</option>
              {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <button type="submit" className="primary">Add raw wood</button>
        </form>
      )}
      {open === "make" && (
        <form className="sheet" onSubmit={make}>
          <fieldset>
            <legend>Wood used, in kg</legend>
            {available.map((l) => (
              <label key={l.id} className="inline">{l.name} ({formatKg(remainingKg(ledger, l.id))} left)
                <input type="number" min="0" step="0.01" value={inputs[l.id] ?? ""} onChange={(e) => setInputs({ ...inputs, [l.id]: e.target.value })} />
              </label>
            ))}
          </fieldset>
          <label>New batch name<input name="name" required pattern=".*\S.*" maxLength={60} placeholder="Picture frames, batch 3" /></label>
          <label>Finished weight in kg<input name="kg" type="number" min="0.01" step="0.01" required /></label>
          <label>Waste in kg<input name="waste" type="number" min="0" step="0.01" defaultValue="0" required /></label>
          <button type="submit" className="primary">Record this step</button>
        </form>
      )}
    </>
  );
}
