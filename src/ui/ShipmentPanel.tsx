import { useEffect, useState } from "react";
import { removeFromShipment, type Gate } from "../batches/ledger";
import { buildLocationFile, locationFileText } from "../export/geojson";
import { centreOf } from "../map/MapStage";
import { draftUrl, qrSvg } from "../passport/passport";
import { BASE, siteAddress } from "../site";
import type { Farm, FarmClearance, Ledger, PassportPayload, Product } from "../types";
import { CLEARANCE_WORDS, formatKg } from "./words";

interface Props {
  farms: Farm[];
  ledger: Ledger;
  gate: Gate;
  product: Product;
  clearanceOf: (farmId: string) => FarmClearance;
  change: (next: (ledger: Ledger) => Ledger) => boolean;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/geo+json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ShipmentPanel({ farms, ledger, gate, product, clearanceOf, change }: Props) {
  const [draft, setDraft] = useState<{ url: string; svg: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setDraft(null); // a changed shipment needs a new passport
    setError("");
  }, [ledger, farms]);

  const supplying = farms.filter((f) => gate.farmIds.includes(f.id));

  const saveFile = () => {
    const { collection, problems } = buildLocationFile(
      supplying.map((f) => ({ name: f.name, producer: f.producer, geometry: f.geometry, areaHa: f.check!.farmHa })),
    );
    if (problems.length) return setError(problems.join(" "));
    download("kashthshield-locations.geojson", locationFileText(collection));
  };

  const makePassport = async () => {
    const payload: PassportPayload = {
      version: 1,
      id: "draft",
      sample: supplying.some((f) => f.sample),
      issuedAt: new Date().toISOString().slice(0, 10),
      product,
      netKg: gate.netKg,
      farms: supplying.map((f) => {
        const [lon, lat] = centreOf(f.geometry);
        const clearance = clearanceOf(f.id) === "reviewed" ? "reviewed" : "clear";
        return { name: f.name, producer: f.producer, areaHa: f.check!.farmHa, lat, lon, clearance, satelliteResult: f.check!.status, reviewReason: clearance === "reviewed" ? f.review?.reason : undefined };
      }),
      maps: { forest: "JRC GFC2020 V4", loss: "Hansen GFC v1.13 (2001-2025)" },
    };
    try {
      const url = draftUrl(siteAddress(), payload);
      setDraft({ url, svg: await qrSvg(url) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The passport couldn't be made.");
    }
  };

  return (
    <>
      <h2>Check the shipment</h2>
      <div className={`gate ${gate.open ? "open" : "shut"}`} role="status">
        <strong>{gate.open ? "Ready for the buyer" : "Shipment blocked"}</strong>
        <p>{gate.reason}</p>
      </div>
      <ul className="lots">
        {gate.items.map((item) => (
          <li key={item.lotId}>
            <div className="lot-head">
              <strong>{ledger.lots[item.lotId].name}</strong>
              <span className={`mark mark-${item.clearance}`}>{CLEARANCE_WORDS[item.clearance]}</span>
            </div>
            <p>{formatKg(item.kg)}</p>
            {item.problems.map((p) => <p key={p.sourceLotId} className="problem">{p.message}</p>)}
            {item.clearance === "blocked" && <p className="problem">{item.fixable ? "This wood is still separate, so you can take it out." : "This wood is already milled together. Only the whole batch can be taken out."}</p>}
            <div className="actions"><button type="button" onClick={() => change((l) => removeFromShipment(l, item.lotId))}>Take out of shipment</button></div>
          </li>
        ))}
      </ul>
      <section className="product">
        <h3>{product.title}</h3>
        <p>{product.speciesCommon} (<i>{product.speciesScientific}</i>), customs code {product.hsCode}, {formatKg(gate.netKg)} in total. Sample product details.</p>
      </section>
      <div className="actions">
        <button type="button" className="primary" disabled={!gate.open} onClick={saveFile}>Download location file</button>
        <button type="button" disabled={!gate.open} onClick={makePassport}>Make draft passport</button>
      </div>
      <p className="quiet">The location file follows the EU's published format. We can't test it inside the EU system.</p>
      {error && <p className="problem" role="alert">{error}</p>}
      {draft && (
        <figure className="qr">
          <div dangerouslySetInnerHTML={{ __html: draft.svg }} />
          <figcaption>Unsigned draft. <a href={draft.url} target="_blank" rel="noreferrer">Open the draft passport</a></figcaption>
        </figure>
      )}
      <section>
        <h3>Signed sample passports</h3>
        <p>We signed these before the demo. Open one and change a number to see the check fail.</p>
        <div className="actions">
          <a className="button" href={`${BASE}p/sample-reviewed`} target="_blank" rel="noreferrer">Open sample with a review</a>
          <a className="button" href={`${BASE}p/sample-clean`} target="_blank" rel="noreferrer">Open clean sample</a>
        </div>
      </section>
    </>
  );
}
