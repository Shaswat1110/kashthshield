import { useState } from "react";
import { MAP_DATES } from "../check/checkFarm";
import { CELL_COLOURS } from "../map/cellPicture";
import type { CheckResult, Farm, Review } from "../types";
import { LAND_USES, STATUS_WORDS, formatDate, formatHa } from "./words";

export function StatusMark({ status, reviewed }: { status: CheckResult["status"] | "none"; reviewed?: boolean }) {
  const words = status === "none" ? "Checking" : STATUS_WORDS[status];
  return (
    <span className="marks">
      <span className={`mark mark-${status}`}>{words}</span>
      {reviewed && <span className="mark mark-reviewed">Reviewed</span>}
    </span>
  );
}

/** One bar for the farm: how much is forest, later loss, or both. */
function AreaBars({ check }: { check: CheckResult }) {
  const rows = [
    ["Forest in 2020", check.forestHa, CELL_COLOURS.forest],
    ["Trees lost 2021 to 2025", check.lossHa, CELL_COLOURS.later],
    ["Both on the same land", check.overlapHa, CELL_COLOURS.both],
    ...(check.earlyLossHa > 0.0005 ? [["Trees lost before 2021", check.earlyLossHa, CELL_COLOURS.older]] : []),
  ] as [string, number, string][];
  return (
    <dl className="bars">
      {rows.map(([label, value, colour]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{formatHa(value)} ha</dd>
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (100 * value) / check.farmHa)}%`, background: colour }} />
          </span>
        </div>
      ))}
    </dl>
  );
}

export function CheckDetails({ check, preview }: { check: CheckResult; preview?: boolean }) {
  return (
    <>
      {check.status !== "nodata" && (
        <>
          <p className="farm-size">{preview ? "Square" : "Farm"} size: {formatHa(check.farmHa)} ha</p>
          <AreaBars check={check} />
        </>
      )}
      <ul className="reasons">{check.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      <p className="quiet">{MAP_DATES}</p>
    </>
  );
}

export function ReviewNote({ review }: { review: Review }) {
  return (
    <section className="review-note">
      <h4>{review.decision === "accept" ? "Reviewed and accepted" : "Reviewed and kept blocked"}</h4>
      <p><strong>{LAND_USES[review.landUse]}.</strong> {review.reason}</p>
      <p>Evidence: {review.evidence}</p>
      <p className="quiet">{review.reviewer} (self-declared), {formatDate(review.reviewedAt)}</p>
    </section>
  );
}

type Draft = Pick<Review, "landUse" | "evidence" | "reason" | "reviewer" | "decision">;

export function ReviewForm({ farm, onSave, onCancel }: { farm: Farm; onSave: (d: Draft) => void; onCancel: () => void }) {
  const old = farm.review;
  const [draft, setDraft] = useState<Draft>({
    landUse: old?.landUse ?? "orchard",
    evidence: old?.evidence ?? "",
    reason: old?.reason ?? "",
    reviewer: old?.reviewer ?? "",
    decision: old?.decision ?? "accept",
  });
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const example = () =>
    set({
      landUse: "orchard",
      evidence: "Sample land record and grower's photo of mango trees",
      reason: "Planted rows are visible before the cut-off date, and the trees are still there.",
      reviewer: "Sample reviewer",
    });
  return (
    <form
      className="review-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...draft, evidence: draft.evidence.trim(), reason: draft.reason.trim(), reviewer: draft.reviewer.trim() });
      }}
    >
      <h3>Review {farm.name}</h3>
      <p>Compare the two pictures. Rows of trees alone don't prove an orchard, so add other evidence too.</p>
      <label>What is this land?
        <select value={draft.landUse} onChange={(e) => set({ landUse: e.target.value as Draft["landUse"] })}>
          {Object.entries(LAND_USES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Evidence you have
        <input required pattern=".*\S.*" maxLength={200} value={draft.evidence} onChange={(e) => set({ evidence: e.target.value })} placeholder="Land record number, photo, letter" />
      </label>
      <label>Why this explains the warning
        <textarea required maxLength={400} rows={3} value={draft.reason} onChange={(e) => set({ reason: e.target.value })} />
      </label>
      <label>Your name
        <input required pattern=".*\S.*" maxLength={80} autoComplete="name" value={draft.reviewer} onChange={(e) => set({ reviewer: e.target.value })} />
      </label>
      <fieldset>
        <legend>Decision</legend>
        <label className="choice"><input type="radio" name="decision" checked={draft.decision === "accept"} onChange={() => set({ decision: "accept" })} /> Accept this wood</label>
        <label className="choice"><input type="radio" name="decision" checked={draft.decision === "hold"} onChange={() => set({ decision: "hold" })} /> Keep it blocked</label>
      </fieldset>
      <div className="actions">
        <button type="submit" className="primary">Save review</button>
        <button type="button" onClick={onCancel}>Cancel</button>
        {farm.sample && <button type="button" className="link" onClick={example}>Fill in the sample answer</button>}
      </div>
      <p className="quiet">The satellite warning stays on the record after you save.</p>
    </form>
  );
}
