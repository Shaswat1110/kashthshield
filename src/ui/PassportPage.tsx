import { useEffect, useState } from "react";
import { decodeDraft, loadPassport, passportUrl, qrSvg, tamper, verifyPassport } from "../passport/passport";
import { BASE, siteAddress } from "../site";
import type { PassportPayload, SignedPassport } from "../types";
import { STATUS_WORDS, formatDate, formatHa, formatKg } from "./words";

const parse = (file: SignedPassport): PassportPayload => JSON.parse(file.payload);

export default function PassportPage({ id }: { id: string }) {
  const isDraft = id === "draft";
  const [original, setOriginal] = useState<SignedPassport | null>(null);
  const [changed, setChanged] = useState(false);
  const [draft] = useState(() => (isDraft ? decodeDraft(location.hash.replace(/^#draft=/, "")) : null));
  const [error, setError] = useState(isDraft && !draft ? "This draft link is damaged or incomplete. Ask the sender for a new one." : "");
  const [qr, setQr] = useState("");

  useEffect(() => {
    if (isDraft) return;
    loadPassport(id).then((file) => {
      const signedId = verifyPassport(file).payload?.id;
      if (signedId && signedId !== id) setError("This link opened a different passport. Ask the sender for the right one.");
      else setOriginal(file);
    }, (e: Error) => setError(e.message));
    qrSvg(passportUrl(siteAddress(), id)).then(setQr, () => setQr(""));
  }, [id, isDraft]);

  const file = original && (changed ? tamper(original) : original);
  const check = file && verifyPassport(file);
  // Facts are shown only if the signature was good before the demo button was pressed.
  const trusted = original && verifyPassport(original).ok;
  const passport = draft ?? (file && trusted ? parse(file) : null);

  return (
    <main className="passport">
      <a className="brand-line" href={BASE}><img src={`${BASE}icon.svg`} alt="" width="28" height="28" /> KashthShield</a>
      <h1>Wood passport</h1>
      {error && <div className="gate shut" role="alert"><strong>Passport not shown</strong><p>{error}</p></div>}
      {!error && !draft && !file && <p>Loading the passport.</p>}
      {draft && <div className="gate draft"><strong>Unsigned draft</strong><p>Anyone can make or change a draft like this. Don't rely on it.</p></div>}
      {check && (
        <div className={`gate ${check.ok ? "open" : "shut"}`} role="status">
          <strong>{check.ok ? "This passport was not changed" : "This passport was changed"}</strong>
          <p>{check.message}</p>
        </div>
      )}
      {passport && (
        <>
          {passport.sample && <p className="sample-line">Sample data. The growers and weights are made up. The map results are real.</p>}
          <section className="passport-main">
            <div>
              <h2>{passport.product.title}</h2>
              <dl className="facts">
                <div><dt>Wood</dt><dd>{passport.product.speciesCommon} (<i>{passport.product.speciesScientific}</i>)</dd></div>
                <div className={changed ? "was-changed" : undefined}><dt>Net weight</dt><dd>{formatKg(passport.netKg)}</dd></div>
                <div><dt>Harvested</dt><dd>{formatDate(passport.product.harvestFrom)} to {formatDate(passport.product.harvestTo)}</dd></div>
                <div><dt>Customs code</dt><dd>{passport.product.hsCode}</dd></div>
                <div><dt>Made on</dt><dd>{formatDate(passport.issuedAt)}</dd></div>
              </dl>
            </div>
            {qr && <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code for this passport" />}
          </section>
          {original && (
            <div className="tamper">
              <button type="button" className={changed ? "" : "primary"} onClick={() => setChanged(!changed)}>{changed ? "Put the real number back" : "Change one number"}</button>
              <p>{changed ? "We added a zero to the weight. The signature no longer matches." : "See what happens when someone edits this file."}</p>
            </div>
          )}
          <h2>Where the wood grew</h2>
          <ul className="lots">
            {passport.farms.map((f) => (
              <li key={`${f.name}-${f.lat}-${f.lon}`}>
                <div className="lot-head"><strong>{f.name}</strong>
                  <span className="marks">
                    <span className={`mark mark-${f.satelliteResult}`}>{STATUS_WORDS[f.satelliteResult]}</span>
                    {f.clearance === "reviewed" && <span className="mark mark-reviewed">Reviewed</span>}
                  </span>
                </div>
                <p>{f.producer}, {formatHa(f.areaHa)} ha, at {f.lat.toFixed(5)}, {f.lon.toFixed(5)}</p>
                {f.clearance === "reviewed" && <p>{f.reviewReason ? `Review: ${f.reviewReason}` : "The review reason isn't included in this short link."}</p>}
              </li>
            ))}
          </ul>
          <p className="quiet">Maps used: {passport.maps.forest} and {passport.maps.loss}. This is evidence for the buyer. It isn't an EU approval or proof that the wood is legal.</p>
        </>
      )}
    </main>
  );
}
