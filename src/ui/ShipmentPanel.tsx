import Fold from "./Fold";
import { useEffect, useRef, useState } from "react";
import { addToShipment, lotStatus, remainingKg, removeFromShipment, type Gate } from "../batches/ledger";
import { shipmentDraftUrl, shipmentLocationFile } from "../export/shipment";
import { qrSvg } from "../passport/passport";
import { BASE, siteAddress } from "../site";
import type { Farm, FarmClearance, Ledger, Product } from "../types";
import { Barrier, Icon } from "./bits";
import { PRODUCTS, WOODS, productGaps } from "./store";
import type { Change } from "./WoodPanel";
import { CLEARANCE_WORDS, formatKg } from "./words";

interface Props {
  farms: Farm[];
  ledger: Ledger;
  gate: Gate;
  clearanceOf: (farmId: string) => FarmClearance;
  product: Product;
  /** Missing in the demo, where the product is fixed. */
  setProduct?: (p: Product) => void;
  change: Change;
  /** Clears the pop-up message, so it never covers the QR code. */
  onPassport: () => void;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/geo+json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ProductForm({ product, setProduct }: { product: Product; setProduct: (p: Product) => void }) {
  const set = (patch: Partial<Product>) => setProduct({ ...product, ...patch });
  return (
    <div className="sheet">
      <label>Product name<input maxLength={80} value={product.title} placeholder="Carved picture frame" onChange={(e) => set({ title: e.target.value })} /></label>
      <label>Kind of product
        <select value={product.hsCode} onChange={(e) => set({ hsCode: e.target.value })}>{PRODUCTS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
      </label>
      <label>Wood
        <select value={product.speciesCommon} onChange={(e) => { const [speciesCommon, speciesScientific] = WOODS.find(([c]) => c === e.target.value)!; set({ speciesCommon, speciesScientific }); }}>
          {WOODS.map(([common]) => <option key={common}>{common}</option>)}
        </select>
      </label>
      <div className="two">
        <label>Cut from<input type="date" value={product.harvestFrom} onChange={(e) => set({ harvestFrom: e.target.value })} /></label>
        <label>Cut until<input type="date" value={product.harvestTo} onChange={(e) => set({ harvestTo: e.target.value })} /></label>
      </div>
    </div>
  );
}

export default function ShipmentPanel({ farms, ledger, gate, clearanceOf, product, setProduct, change, onPassport }: Props) {
  const [draft, setDraft] = useState<{ url: string; svg: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setDraft(null); // a changed shipment needs a new passport
    setError("");
  }, [ledger, farms, product]);

  // The new passport pops up under its button, and the page glides there so both are in view.
  const buttons = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (draft) buttons.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [draft]);

  const attempt = async (work: () => void | Promise<void>) => {
    try {
      setError("");
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    }
  };
  const saveFile = () => attempt(() => download("kashthshield-locations.geojson", shipmentLocationFile(ledger, farms)));
  const makePassport = () =>
    attempt(async () => {
      const url = shipmentDraftUrl(siteAddress(), ledger, farms, product, !setProduct);
      setDraft({ url, svg: await qrSvg(url) });
      onPassport();
    });

  const empty = gate.items.length === 0;
  const gaps = setProduct ? productGaps(product) : [];
  const mixed = gate.items.some((i) => i.clearance === "blocked" && !i.fixable);
  const spare = Object.values(ledger.lots).map((lot) => ({ lot, left: remainingKg(ledger, lot.id) })).filter((x) => x.left > 0.001);
  return (
    <>
      <h2>Check the shipment</h2>
      <div className={`gate ${empty ? "empty-gate" : gate.open ? "open" : "shut"}`} role="status">
        <div>
          <strong>{empty ? "Nothing in it yet" : gate.open ? "Ready to go" : "Blocked"}</strong>
          <p>{empty ? "Add wood below." : gate.open ? gate.reason : mixed ? "A batch has blocked wood mixed into it. Take the whole batch out." : "Some wood can't be sent. Take it out."}</p>
        </div>
        <Barrier open={gate.open} />
      </div>

      {!empty && (
        <section>
          <div className="lot-head"><h3>In the shipment</h3><b>{formatKg(gate.netKg)}</b></div>
          <ul className="lots">
            {gate.items.map((item) => (
              <li key={item.lotId} className={`lot lot-${item.clearance}`}>
                <div className="ship-row">
                  <span><strong>{ledger.lots[item.lotId]?.name}</strong><span>{formatKg(item.kg)}</span></span>
                  <span className={`mark mark-${item.clearance}`}>{CLEARANCE_WORDS[item.clearance]}</span>
                  <button type="button" onClick={() => change((l) => removeFromShipment(l, item.lotId), "Taken out of the shipment")}>Take out</button>
                </div>
                {item.clearance === "blocked" && <p className="problem">{item.problems[0]?.message}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {spare.length > 0 && (
        <section>
          <h3 className="wide-only">Wood you can add</h3>
          <Fold title="Wood you can add" startOpen={empty}>
          <ul className="lots">
            {spare.map(({ lot, left }) => {
              const { clearance } = lotStatus(ledger, lot.id, clearanceOf);
              return (
                <li key={lot.id} className={`lot lot-${clearance}`}>
                  <div className="ship-row">
                    <span><strong>{lot.name}</strong><span>{formatKg(left)} left</span></span>
                    <span className={`mark mark-${clearance}`}>{CLEARANCE_WORDS[clearance]}</span>
                    <button type="button" aria-label={`Add ${formatKg(left)} of ${lot.name}`} onClick={() => change((l) => addToShipment(l, lot.id, left), `${formatKg(left)} added to the shipment`)}><Icon name="plus" />Add</button>
                  </div>
                </li>
              );
            })}
          </ul>
          </Fold>
        </section>
      )}
      {empty && !spare.length && <p className="empty">First record your wood in the Wood tab.</p>}

      {(!empty || !setProduct) && (
        <section>
          <h3>For the buyer</h3>
          {setProduct ? <ProductForm product={product} setProduct={setProduct} /> : <p className="wide-only">{product.title}, {product.speciesCommon.toLowerCase()} wood</p>}
          <div className="split buyer-buttons" ref={buttons}>
            <button type="button" className="primary" disabled={!gate.open || gaps.length > 0} onClick={makePassport}><Icon name="qr" />Make passport</button>
            <button type="button" disabled={!gate.open} onClick={saveFile}><Icon name="download" />Location file</button>
          </div>
          {gate.open && gaps.length > 0 && <p className="small">The passport still needs {gaps.join(" and ")}.</p>}
          {error && <p className="problem" role="alert">{error}</p>}
          {draft && (
            <figure className="qr card">
              <div dangerouslySetInnerHTML={{ __html: draft.svg }} />
              <figcaption>
                <strong>Scan it with a phone</strong>
                <p className="small">This is a draft. It isn't signed yet.</p>
                <a className="button" href={draft.url}>Open passport<Icon name="next" /></a>
              </figcaption>
            </figure>
          )}
        </section>
      )}

      {!setProduct && (
        <section className="card">
          <h3>Can someone fake a passport?</h3>
          <p>Open a signed one and try to change its weight.</p>
          <a className="button primary" href={`${BASE}p/sample-reviewed`}><Icon name="eye" />Open a signed passport</a>
        </section>
      )}
    </>
  );
}
