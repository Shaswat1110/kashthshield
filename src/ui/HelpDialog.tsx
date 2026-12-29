import { useEffect, useRef } from "react";
import { PICTURE_CREDIT } from "../map/basemaps";
import { Icon } from "./bits";

const WORDS: [string, string][] = [
  ["31 December 2020", "The date in the EU rule. Wood can't come from land where forest was cleared after this day."],
  ["Hectare", "A square of land with sides of 100 metres. It is about 2.5 acres."],
  ["Forest in 2020", "A map made by the European Commission from satellite pictures. It can mistake an orchard for a forest."],
  ["Trees lost", "A map made by the University of Maryland. It shows the year when trees disappeared, up to the end of 2025."],
  ["Needs a review", "The maps found something. A person looks at dated pictures and papers, then decides."],
  ["High risk", "The land was forest in 2020, and its trees disappeared later. Only a visit to the land can settle this."],
  ["Wood passport", "A web page for the buyer. It shows which farms the wood came from."],
  ["Signature", "A digital seal. If anyone changes a signed passport, the check fails."],
  ["Location file", "The farm outlines in the format that the EU publishes. We haven't been able to test it inside the EU system."],
];

export default function HelpDialog({ onClose, onClear }: { onClose: () => void; onClear?: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
  }, []);
  return (
    <dialog ref={box} className="help" aria-labelledby="help-title" onClose={onClose} onClick={(e) => e.target === box.current && box.current.close()}>
      <div>
        <div className="lot-head">
          <h2 id="help-title">What the words mean</h2>
          <button type="button" className="round" aria-label="Close" onClick={() => box.current?.close()}><Icon name="close" /></button>
        </div>
        <dl>{WORDS.map(([word, meaning]) => <div key={word}><dt>{word}</dt><dd>{meaning}</dd></div>)}</dl>
        <p className="quiet">KashthShield organises evidence for the buyer. It doesn't approve wood or prove that it is legal. It covers the Saharanpur area only.</p>
        <p className="quiet">Maps: EC JRC GFC2020 V4 and Hansen/UMD/Google/USGS/NASA v1.13. {PICTURE_CREDIT}.</p>
        {onClear && (
          <div className="clear-work">
            <p>Your farms and wood are saved in this browser only.</p>
            <button type="button" className="danger" onClick={() => { onClear(); box.current?.close(); }}><Icon name="trash" />Delete my work</button>
          </div>
        )}
      </div>
    </dialog>
  );
}
