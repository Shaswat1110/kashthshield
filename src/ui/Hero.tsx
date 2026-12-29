import { Icon } from "./bits";
import { FarmMark } from "./FarmPanel";

/** What the buyer receives, with the real numbers of the sample farm in the south. */
const PassportCard = () => (
  <section className="passport-card" aria-label="Example passport">
    <div><span><strong>Wood passport</strong><small>Example<span className="wide-only"> of what your buyer gets</span></small></span><FarmMark verdict="clear" /></div>
    <dl>
      <div><dt>Forest cleared</dt><dd>0%</dd></div>
      <div><dt>Farm size</dt><dd>4.0 ha</dd></div>
      <div><dt>Wood</dt><dd>100 kg</dd></div>
    </dl>
    <svg viewBox="0 0 300 40" aria-hidden="true"><path d="M8 28C70 28 80 10 150 10s80 18 142 18" /><circle cx="8" cy="28" r="6" /><circle cx="150" cy="10" r="6" /><circle cx="292" cy="28" r="6" /></svg>
  </section>
);

/** First screen of the real app: the idea in one sentence, two ways to start, and the three steps. */
export default function Hero({ onDraw, onDemo }: { onDraw: () => void; onDemo: () => void }) {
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
        <PassportCard />
      </section>
      <ol className="road">
        <li><Icon name="farm" size={24} /><span><strong>Check the farm</strong><span className="wide-only">Was forest cleared there?</span></span></li>
        <li><Icon name="wood" size={24} /><span><strong>Track the wood</strong><span className="wide-only">Which farm is in which batch?</span></span></li>
        <li><Icon name="truck" size={24} /><span><strong>Send it</strong><span className="wide-only">Give the buyer a passport.</span></span></li>
      </ol>
    </>
  );
}
