import type { View } from "./App";
import { Icon, type IconName } from "./bits";
import Journey from "./Journey";

const STEPS: { to: View; icon: IconName; title: string; text: string }[] = [
  { to: "farms", icon: "farm", title: "Check the farm", text: "Was forest cleared there?" },
  { to: "wood", icon: "wood", title: "Track the wood", text: "Which farm is in which batch?" },
  { to: "shipment", icon: "truck", title: "Send it", text: "Give the buyer a passport." },
];

/** Homepage: the idea in one sentence, two ways to start, one product's journey, and the way into each section. */
export default function Hero({ onDraw, onDemo, onGo }: { onDraw: () => void; onDemo: () => void; onGo: (to: View) => void }) {
  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <h2>See where your wood really came from</h2>
          <p>Check if the source is authentic: from the farm, through the workshop, to your buyer.</p>
          <div className="actions">
            <button type="button" className="gold" onClick={onDraw}><Icon name="plus" />Draw your first farm</button>
            <button type="button" className="glass" onClick={onDemo}><Icon name="play" />See how it works</button>
          </div>
        </div>
        <Journey />
      </section>
      <ul className="road">
        {STEPS.map((s) => (
          <li key={s.to}><button type="button" onClick={() => onGo(s.to)}><Icon name={s.icon} size={24} /><span><strong>{s.title}</strong><span className="wide-only">{s.text}</span></span></button></li>
        ))}
      </ul>
    </>
  );
}
