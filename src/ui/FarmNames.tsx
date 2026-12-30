import { useEffect, useRef, useState } from "react";
import type { Farm } from "../types";
import { Icon } from "./bits";

export type FarmWords = Pick<Farm, "name" | "producer">;

/** The farm's name and grower. Save confirms them; leaving the screen keeps them too, so typing is never lost. */
export default function FarmNames({ farm, onSave }: { farm: Farm; onSave: (words: FarmWords, asked: boolean) => void }) {
  const [draft, setDraft] = useState<FarmWords>({ name: farm.name, producer: farm.producer });
  const clean = { name: draft.name.trim() || farm.name, producer: draft.producer.trim() };
  const changed = clean.name !== farm.name || clean.producer !== farm.producer;
  const leave = useRef(() => {});
  leave.current = () => { if (changed) onSave(clean, false); };
  useEffect(() => () => leave.current(), []);
  return (
    <form className="farm-names" onSubmit={(e) => { e.preventDefault(); setDraft(clean); onSave(clean, true); }}>
      <div className="two">
        <label>Farm name<input name="farm-name" autoComplete="off" value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Grower<input name="grower" autoComplete="off" value={draft.producer} maxLength={60} placeholder="Who owns it?" onChange={(e) => setDraft({ ...draft, producer: e.target.value })} /></label>
      </div>
      <button type="submit" className={changed ? "primary" : ""}><Icon name="check" />Save details</button>
    </form>
  );
}
