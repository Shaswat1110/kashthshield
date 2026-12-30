import { useEffect, useState } from "react";
import { BASE } from "../site";
import { Icon, type IconName } from "./bits";

/** The numbers come from the signed sample passport that the button opens. */
const STOPS: { icon: IconName; place: string; fact: string; text: string }[] = [
  { icon: "farm", place: "Farm", fact: "0% cleared", text: "Satellite maps show that no forest was cut down on this farm after 2020." },
  { icon: "wood", place: "Workshop", fact: "120 kg", text: "We count every kilo, so unknown wood can't slip into the batch." },
  { icon: "qr", place: "Buyer", fact: "Verified", text: "The buyer scans a code and sees which farm the wood grew on." },
];

/** What KashthShield does, told with one product. It walks from the farm to the buyer once, then waits for a tap. */
export default function Journey() {
  const [at, setAt] = useState(() => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 2 : 0));
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched || at === STOPS.length - 1) return;
    const timer = setTimeout(() => setAt(at + 1), 1500);
    return () => clearTimeout(timer);
  }, [at, touched]);
  return (
    <section className="passport-card" aria-labelledby="journey-title">
      <div><strong id="journey-title">How a frame earns its passport</strong><small>Example</small></div>
      <div className="stops" role="group" aria-label="From farm to buyer">
        <span className="stops-line" aria-hidden="true"><i style={{ transform: `scaleX(${at / (STOPS.length - 1)})` }} /></span>
        {STOPS.map((s, i) => (
          <button key={s.place} type="button" className={i <= at ? "flat reached" : "flat"} aria-current={i === at ? "step" : undefined} onClick={() => { setTouched(true); setAt(i); }}>
            <span className="stop-icon"><Icon name={s.icon} size={22} /></span>
            <span>{s.place}</span>
            <b>{s.fact}</b>
          </button>
        ))}
      </div>
      <div className="stop-text">{STOPS.map((s, i) => <p key={s.place} hidden={i !== at}>{s.text}</p>)}</div>
      <a className="button glass" href={`${BASE}p/sample-clean`}>See its passport<Icon name="next" size={18} /></a>
    </section>
  );
}
