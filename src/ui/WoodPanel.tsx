import Fold from "./Fold";
import { isPhone } from "./phone";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { addSource, addToShipment, editSource, isUntouched, lotStatus, remainingKg, removeSource, renameLot, runProcess } from "../batches/ledger";
import type { Farm, FarmClearance, Ledger, Lot } from "../types";
import { Icon, UsedBar } from "./bits";
import { CLEARANCE_WORDS, formatKg } from "./words";

/** Runs a ledger change and shows the message if a rule is broken. Returns true when it worked. */
export type Change = (next: (ledger: Ledger) => Ledger, done?: string) => boolean;

interface Props {
  farms: Farm[];
  ledger: Ledger;
  clearanceOf: (farmId: string) => FarmClearance;
  change: Change;
}

const newId = () => crypto.randomUUID().slice(0, 8);
const UNKNOWN = "unknown";

/** Where a lot's wood went, in a few words: "120 kg in Frames, 10 kg left". */
export function whereabouts(ledger: Ledger, lot: Lot): string {
  const left = Math.max(0, remainingKg(ledger, lot.id));
  const used = Object.values(ledger.processes).flatMap((p) =>
    p.inputs.filter((i) => i.lotId === lot.id).map((i) => `${formatKg(i.kg)} went into ${p.outputs.map((id) => ledger.lots[id]?.name).join(", ")}`),
  );
  const shipped = ledger.shipment.find((s) => s.lotId === lot.id)?.kg;
  if (shipped) used.push(`${formatKg(shipped)} is in the shipment`);
  return used.length ? `${used.join(". ")}.${left > 0.001 ? "" : " Nothing is left."}` : "Not used yet.";
}

function RawFields({ farms, lot }: { farms: Farm[]; lot?: Extract<Lot, { type: "source" }> }) {
  return (
    <>
      <label>Name<input name="name" required pattern=".*\S.*" maxLength={60} defaultValue={lot?.name} placeholder="Mango logs" autoFocus={!isPhone()} /></label>
      <div className="two">
        <label>Weight in kg<input name="kg" type="number" inputMode="decimal" min="0.01" step="0.01" required defaultValue={lot?.kg} /></label>
        <label>Which farm?
          <select name="farm" required defaultValue={lot ? (lot.farmId ?? UNKNOWN) : ""}>
            <option value="" disabled>Choose</option>
            {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            <option value={UNKNOWN}>I don't know</option>
          </select>
        </label>
      </div>
    </>
  );
}

const readRaw = (form: HTMLFormElement) => {
  const f = new FormData(form);
  const farm = String(f.get("farm"));
  return { name: String(f.get("name")).trim(), kg: Number(f.get("kg")), farmId: farm === UNKNOWN ? null : farm };
};

export default function WoodPanel({ farms, ledger, clearanceOf, change }: Props) {
  const lots = Object.values(ledger.lots);
  const [open, setOpen] = useState<"add" | "make" | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [made, setMade] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const available = lots.filter((l) => remainingKg(ledger, l.id) > 0.001);

  // Show where the new wood landed in the list.
  useEffect(() => {
    if (fresh) list.current?.querySelector(".fresh")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [fresh]);

  const chosen = Object.entries(inputs).filter(([id, kg]) => Number(kg) > 0 && ledger.lots[id]).map(([lotId, kg]) => ({ lotId, kg: Number(kg) }));
  const waste = Number((chosen.reduce((n, i) => n + i.kg, 0) - Number(made)).toFixed(3));

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const id = newId();
    const raw = readRaw(e.currentTarget);
    if (change((l) => addSource(l, { id, ...raw }), `${raw.name} added`)) {
      setOpen(null);
      setFresh(id);
    }
  };
  const make = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const id = newId();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    // What went in and didn't come out is waste. If more came out than went in, the ledger refuses it.
    if (change((l) => runProcess(l, { id: newId(), name, inputs: chosen, outputs: [{ id, name, kg: Number(made) }], wasteKg: Math.max(0, waste) }), `${name} recorded`)) {
      setInputs({});
      setMade("");
      setOpen(null);
      setFresh(id);
    }
  };
  const edit = (lot: Lot) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get("name")).trim();
    if (change((l) => (lot.type === "source" && isUntouched(l, lot.id) ? editSource(l, lot.id, readRaw(form)) : renameLot(l, lot.id, name)), "Saved")) setEditing(null);
  };

  const row = (lot: Lot) => {
    const left = Math.max(0, remainingKg(ledger, lot.id));
    const { clearance, problems } = lotStatus(ledger, lot.id, clearanceOf);
    const untouched = isUntouched(ledger, lot.id);
    if (editing === lot.id)
      return (
        <li key={lot.id}>
          <form className="sheet" onSubmit={edit(lot)}>
            {lot.type === "source" && untouched ? <RawFields farms={farms} lot={lot} /> : (
              <>
                <label>Name<input name="name" required pattern=".*\S.*" maxLength={60} defaultValue={lot.name} autoFocus={!isPhone()} /></label>
                <p className="quiet">This wood is already part of a record, so only its name can change.</p>
              </>
            )}
            <div className="actions"><button type="submit" className="primary">Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div>
          </form>
        </li>
      );
    return (
      <li key={lot.id} className={`lot lot-${clearance}${fresh === lot.id ? " fresh" : ""}`}>
        <div className="lot-head">
          <strong>{lot.name}</strong>
          <span className={`mark mark-${clearance}`}>{CLEARANCE_WORDS[clearance]}</span>
        </div>
        <UsedBar left={left} total={lot.kg} />
        <p><b>{formatKg(left)} left</b> of {formatKg(lot.kg)}</p>
        <p className="small wide-only">{whereabouts(ledger, lot)}</p>
        {clearance === "blocked" && <p className="problem">{lot.type === "made" ? "Blocked wood is mixed in. It can't be separated." : problems[0]?.message}</p>}
        <div className="actions">
          {left > 0.001 && <button type="button" className="soft" onClick={() => change((l) => addToShipment(l, lot.id, left), `${formatKg(left)} added to the shipment`)}><Icon name="truck" />Add {formatKg(left)} to shipment</button>}
          <button type="button" className="round" aria-label={`Edit ${lot.name}`} title="Edit" onClick={() => setEditing(lot.id)}><Icon name="edit" /></button>
          {untouched && <button type="button" className="round" aria-label={`Delete ${lot.name}`} title="Delete" onClick={() => change((l) => removeSource(l, lot.id), `${lot.name} deleted`)}><Icon name="trash" /></button>}
        </div>
      </li>
    );
  };

  const raw = lots.filter((l) => l.type === "source");
  const batches = lots.filter((l) => l.type === "made");
  // On a phone a long list starts folded, but wood that was just added is always in view.
  const group = (title: string, some: Lot[]) => {
    const isNew = some.some((l) => l.id === fresh);
    return <Fold key={isNew ? fresh : title} title={`${title} (${some.length})`} startOpen={isNew || lots.length < 4}><ul className="lots">{some.map(row)}</ul></Fold>;
  };
  return (
    <>
      <h2>Track the wood</h2>
      <div className="split">
        <button type="button" className={lots.length ? "" : "primary"} aria-expanded={open === "add"} onClick={() => setOpen(open === "add" ? null : "add")}><Icon name="plus" />Add raw wood</button>
        <button type="button" disabled={!available.length} aria-expanded={open === "make"} onClick={() => setOpen(open === "make" ? null : "make")}><Icon name="carve" />Make a batch</button>
      </div>
      {open === "add" && (
        <form className="sheet" onSubmit={add}>
          <RawFields farms={farms} />
          <button type="submit" className="primary wide">Add this wood</button>
        </form>
      )}
      {open === "make" && (
        <form className="sheet" onSubmit={make}>
          <fieldset>
            <legend>How much of each did you use?</legend>
            {available.map((l) => (
              <label key={l.id} className="inline"><span>{l.name}<small>{formatKg(remainingKg(ledger, l.id))} left</small></span>
                <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={inputs[l.id] ?? ""} onChange={(e) => setInputs({ ...inputs, [l.id]: e.target.value })} />
              </label>
            ))}
          </fieldset>
          <label>Name of the new batch<input name="name" required pattern=".*\S.*" maxLength={60} placeholder="Picture frames" /></label>
          <label>Finished weight in kg<input type="number" inputMode="decimal" min="0.01" step="0.01" required value={made} onChange={(e) => setMade(e.target.value)} /></label>
          {chosen.length > 0 && Number(made) > 0 && <p className={waste < 0 ? "problem" : "small"}>{waste < 0 ? `That is ${formatKg(-waste)} more than you put in.` : `${formatKg(waste)} is recorded as waste.`}</p>}
          <button type="submit" className="primary wide" disabled={!chosen.length || waste < 0}>Record this batch</button>
        </form>
      )}
      <div ref={list} className="lot-groups">
        {raw.length > 0 && <section><h3 className="wide-only">Raw wood</h3>{group("Raw wood", raw)}</section>}
        {batches.length > 0 && <section><h3 className="wide-only">Finished batches</h3>{group("Finished batches", batches)}</section>}
        {!lots.length && !open && <p className="empty">Add the wood you bought and say which farm it came from.</p>}
      </div>
    </>
  );
}
