import { lazy, Suspense, useEffect, useState } from "react";
import { decodeDraft, loadPassport, passportUrl, qrSvg, tamper, verifyPassport } from "../passport/passport";
import { BASE, siteAddress } from "../site";
import type { PassportFarm, PassportPayload, SignedPassport } from "../types";
import { Icon } from "./bits";
import { DEMO } from "./demo";
import Fold from "./Fold";
import { usePhone } from "./phone";
import { PRODUCTS } from "./store";
import { formatAcres, formatDate, formatHa, formatKg } from "./words";

const PlaceMap = lazy(() => import("./PlaceMap"));

const parse = (file: SignedPassport): PassportPayload => JSON.parse(file.payload);

function FarmCard({ farm }: { farm: PassportFarm }) {
  const [open, setOpen] = useState(false);
  const warned = farm.satelliteResult === "review";
  return (
    <li className="lot">
      <div className="lot-head"><strong>{farm.name}</strong><span className={`mark mark-${warned ? "reviewed" : "clear"}`}><Icon name="check" size={15} />{warned ? "Reviewed" : "No warning"}</span></div>
      <p>{farm.producer}, {formatHa(farm.areaHa)} ({formatAcres(farm.areaHa)})</p>
      {warned && <p className="small">The satellite map marked this land as forest. A person checked it. <span className="wide-only">{farm.reviewReason ?? "Ask the seller for the reason."}</span></p>}
      <div className="actions"><button type="button" className="soft" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="map" />{open ? "Hide the map" : "Show on map"}</button></div>
      {open && <Suspense fallback={<div className="place-map" />}><PlaceMap lat={farm.lat} lon={farm.lon} name={farm.name} /></Suspense>}
    </li>
  );
}

export default function PassportPage({ id }: { id: string }) {
  const isDraft = id === "draft";
  const [original, setOriginal] = useState<SignedPassport | null>(null);
  const [changed, setChanged] = useState(false);
  const [draft] = useState(() => (isDraft ? decodeDraft(location.hash.replace(/^#draft=/, "")) : null));
  const [error, setError] = useState(isDraft && !draft ? "This link is damaged or incomplete. Ask the sender for a new one." : "");
  const [qr, setQr] = useState("");

  useEffect(() => {
    if (isDraft) {
      if (draft) qrSvg(location.href).then(setQr, () => setQr(""));
      return;
    }
    loadPassport(id).then((file) => {
      const signedId = verifyPassport(file).payload?.id;
      if (signedId && signedId !== id) setError("This link opened a different passport. Ask the sender for the right one.");
      else setOriginal(file);
    }, (e: Error) => setError(e.message));
    qrSvg(passportUrl(siteAddress(), id)).then(setQr, () => setQr(""));
  }, [id, isDraft, draft]);

  const file = original && (changed ? tamper(original) : original);
  const check = file && verifyPassport(file);
  // Facts are shown only if the signature was good before the demo button was pressed.
  const trusted = original && verifyPassport(original).ok;
  const passport = draft ?? (file && trusted ? parse(file) : null);
  const realKg = original && trusted ? parse(original).netKg : 0;
  const home = `${BASE}${passport?.sample ? `#demo=${DEMO.length}` : isDraft ? "#shipment" : ""}`;
  const kind = PRODUCTS.find(([code]) => code === passport?.product.hsCode)?.[1];
  const phone = usePhone();
  const papers = passport && (
    <>
      <div><dt>Customs code</dt><dd>{passport.product.hsCode}{kind && <small>{kind}</small>}</dd></div>
      <div><dt>Made on</dt><dd>{formatDate(passport.issuedAt)}</dd></div>
    </>
  );

  return (
    <main className="passport">
      <div className="passport-top">
        <a className="button round-text" href={home}><Icon name="back" />Back to the app</a>
        <a className="brand-line" href={BASE} aria-label="KashthShield home"><img src={`${BASE}icon.svg`} alt="" width="44" height="44" /> KashthShield</a>
      </div>
      <h1>Wood passport</h1>
      {error && <div className="gate shut" role="alert"><div><strong>Can't show this passport</strong><p>{error}</p></div></div>}
      {!error && !draft && !file && <p>Loading the passport.</p>}
      {draft && <div className="gate draft"><div><strong>Not signed</strong><p>Anyone could have changed it. Ask the seller for a signed one.</p></div><Icon name="alert" size={40} /></div>}
      {check && (
        <div key={String(check.ok)} className={`gate ${check.ok ? "open" : "shut"}`} role="status">
          <div>
            <strong>{check.ok ? "Verified" : changed ? "Caught! It was changed" : "Not verified"}</strong>
            <p>{check.ok ? "Nothing was changed after it was signed." : changed ? "The signature doesn't match any more." : check.message}</p>
          </div>
          <span className="stamp" aria-hidden="true"><Icon name={check.ok ? "check" : "close"} size={34} /></span>
        </div>
      )}
      {passport && (
        <>
          <section className="passport-main">
            <div>
              <h2>{passport.product.title}{passport.sample && <a className="star" href="#notes" aria-label="Sample data, see the note below" onClick={(e) => { e.preventDefault(); document.getElementById("notes")?.scrollIntoView({ behavior: "smooth" }); }}>*</a>}</h2>
              <dl className="facts">
                <div><dt>Wood</dt><dd>{passport.product.speciesCommon}<small className="wide-only">{passport.product.speciesScientific}</small></dd></div>
                <div className={changed ? "was-changed" : undefined}><dt>Weight</dt><dd>{formatKg(passport.netKg)}{changed && <s>{formatKg(realKg)}</s>}</dd></div>
                <div><dt>Trees cut</dt><dd>{formatDate(passport.product.harvestFrom)} to {formatDate(passport.product.harvestTo)}</dd></div>
                {!phone && papers}
              </dl>
              {phone && <Fold title="More details"><dl className="facts"><div><dt>Botanical name</dt><dd>{passport.product.speciesScientific}</dd></div>{papers}</dl>{original && <p className="small">A signature shows that nothing was changed. It doesn't prove that the facts are true.</p>}<p className="small">Maps: {passport.maps.forest} and {passport.maps.loss}.</p></Fold>}
            </div>
            {qr && <Fold title="Show the QR code"><figure className="qr"><div dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code for this passport" /><figcaption className="small">Scan to open</figcaption></figure></Fold>}
          </section>
          {original && (
            <section className="card tamper">
              <div>
                <h3>{changed ? "The cheat failed" : "Can someone cheat with this?"}</h3>
                <p>{changed ? "One extra zero was enough to break the signature." : `Try it. Turn ${formatKg(realKg)} into ${formatKg(realKg * 10)}.`}</p>
              </div>
              <button type="button" className={changed ? "" : "primary"} onClick={() => setChanged(!changed)}><Icon name={changed ? "undo" : "edit"} />{changed ? "Put it back" : "Change the weight"}</button>
            </section>
          )}
          <section>
            <h2>Where the wood grew</h2>
            <ul className="lots">{passport.farms.map((f) => <FarmCard key={`${f.name}-${f.lat}-${f.lon}`} farm={f} />)}</ul>
          </section>
          <footer id="notes">
            {passport.sample && <p>* Sample data: the growers, weights, papers and dates are made up. The map results are real.</p>}
            <p>{original && <span className="wide-only">A signature shows that nothing was changed. It doesn't prove that the facts are true. </span>}This is evidence for the buyer. It isn't an EU approval or proof that the wood is legal.</p>
            <p className="wide-only">Maps: {passport.maps.forest} (forest in 2020) and {passport.maps.loss} (trees lost).</p>
          </footer>
        </>
      )}
    </main>
  );
}
