import { useState, type ReactNode } from "react";
import { MAP_DATES } from "../check/checkFarm";
import { CELL_COLOURS } from "../map/cellPicture";
import type { CheckResult, Farm, Review } from "../types";
import { Icon, type IconName } from "./bits";
import Fold from "./Fold";
import { LAND_USES, STATUS_WORDS, formatAcres, formatDate, formatHa, formatShare } from "./words";

/** The one status that matters now. A finished review replaces "Needs a review" here; the warning itself stays in the details. */
type Verdict = CheckResult["status"] | "reviewed" | "held" | "none";

export function verdictOf({ check, review }: Pick<Farm, "check" | "review">): Verdict {
  if (!check) return "none";
  if (check.status === "review" && review?.geometryKey === check.geometryKey) return review.decision === "accept" ? "reviewed" : "held";
  return check.status;
}

const VERDICT_WORDS: Record<Verdict, string> = { ...STATUS_WORDS, reviewed: "Reviewed", held: "Kept blocked", none: "Checking" };
const VERDICT_ICONS: Record<Verdict, IconName> = { clear: "check", review: "eye", reviewed: "check", high: "lock", held: "lock", nodata: "map", none: "map" };

export const FarmMark = ({ verdict }: { verdict: Verdict }) => (
  <span className={`mark mark-${verdict}`}><Icon name={VERDICT_ICONS[verdict]} size={15} />{VERDICT_WORDS[verdict]}</span>
);

function AreaBars({ check }: { check: CheckResult }) {
  const rows = [
    ["Forest in 2020", check.forestHa, CELL_COLOURS.forest],
    ["Trees lost after 2020", check.lossHa, CELL_COLOURS.later],
    ["Forest that was cleared", check.overlapHa, CELL_COLOURS.both],
    ...(check.earlyLossHa > 0.0005 ? [["Trees lost before 2021", check.earlyLossHa, CELL_COLOURS.older]] : []),
  ] as [string, number, string][];
  return (
    <dl className="bars">
      {rows.map(([label, value, colour]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd title={`${formatHa(value)} of ${formatHa(check.farmHa)}`}>{formatShare(value, check.farmHa)}</dd>
          <span className="bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (100 * value) / check.farmHa)}%`, background: colour }} /></span>
        </div>
      ))}
    </dl>
  );
}

/** The answer first, then how much of the land it is about. */
export function CheckDetails({ check, review = null, preview, children }: { check: CheckResult; review?: Review | null; preview?: boolean; children?: ReactNode }) {
  const verdict = verdictOf({ check, review });
  const [first, ...more] = check.reasons;
  return (
    <>
      <section className={`verdict verdict-${verdict}`}>
        <span className="verdict-icon"><Icon name={VERDICT_ICONS[verdict]} size={26} /></span>
        <div>
          <h3>{VERDICT_WORDS[verdict]}</h3>
          {verdict === "reviewed" || verdict === "held" ? <ReviewNote review={review!} /> : <p>{first}</p>}
          {verdict === "high" && !preview && <p className="wide-only">Its wood is blocked. Only a visit to the land can settle this.</p>}
          {children}
        </div>
      </section>
      {check.status !== "nodata" && (
        <Fold title="Details">
          <AreaBars check={check} />
          <p className="quiet">{preview ? "Square" : "Farm"} size: {formatHa(check.farmHa)} ({formatAcres(check.farmHa)}). {MAP_DATES}</p>
          {(verdict === "reviewed" || verdict === "held") && (
            <>
              <p className="quiet">The satellite warning stays on the record: {first}</p>
              <p className="quiet phone-only">Evidence: {review!.evidence}. {review!.reviewer}, {formatDate(review!.reviewedAt)}</p>
            </>
          )}
        </Fold>
      )}
      {more.length > 0 && <ul className="reasons">{more.map((r) => <li key={r}>{r}</li>)}</ul>}
    </>
  );
}

const ReviewNote = ({ review }: { review: Review }) => (
  <>
    <p><strong>{LAND_USES[review.landUse]}.</strong> {review.reason}</p>
    <p className="small wide-only">Evidence: {review.evidence}</p>
    <p className="small wide-only">{review.reviewer}, {formatDate(review.reviewedAt)}</p>
  </>
);

type Draft = Pick<Review, "landUse" | "evidence" | "reason" | "reviewer" | "decision">;

export const SAMPLE_REVIEW: Omit<Draft, "decision"> = {
  landUse: "orchard",
  evidence: "Land record and the grower's photo of mango trees",
  reason: "Tree rows are already there in the 2019 picture, and the same trees are still standing.",
  reviewer: "R. Verma",
};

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
  // In the demo nobody has to type: saving an unfinished form uses the example for the empty fields.
  const blank = farm.sample && !(draft.evidence.trim() && draft.reason.trim() && draft.reviewer.trim());
  const saveExample = () => onSave({
    ...draft,
    evidence: draft.evidence.trim() || SAMPLE_REVIEW.evidence,
    reason: draft.reason.trim() || SAMPLE_REVIEW.reason,
    reviewer: draft.reviewer.trim() || SAMPLE_REVIEW.reviewer,
  });
  return (
    <form
      className="review-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...draft, evidence: draft.evidence.trim(), reason: draft.reason.trim(), reviewer: draft.reviewer.trim() });
      }}
    >
      <button type="button" className="back" onClick={onCancel}><Icon name="back" />{farm.name}</button>
      <h2>Is it really a forest?</h2>
      <button type={blank ? "button" : "submit"} key={blank ? "example" : "own"} className="primary quick-save phone-only" onClick={blank ? saveExample : undefined}><Icon name="check" />{blank ? "Save example" : "Save"}</button>
      <p className="wide-only">Compare the two pictures. Tree rows are a clue, but add other evidence too.</p>
      {farm.sample && <button type="button" className="soft" onClick={() => set(SAMPLE_REVIEW)}><Icon name="edit" />Fill in the example</button>}
      <label>This land is a
        <select value={draft.landUse} onChange={(e) => set({ landUse: e.target.value as Draft["landUse"] })}>
          {Object.entries(LAND_USES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Evidence
        <input required pattern=".*\S.*" maxLength={200} value={draft.evidence} onChange={(e) => set({ evidence: e.target.value })} placeholder="Land record, photo, letter" />
      </label>
      <label>What do the pictures show?
        <textarea required maxLength={400} rows={3} value={draft.reason} onChange={(e) => set({ reason: e.target.value })} />
      </label>
      <label>Your name
        <input required pattern=".*\S.*" maxLength={80} autoComplete="name" value={draft.reviewer} onChange={(e) => set({ reviewer: e.target.value })} />
      </label>
      <fieldset className="choices">
        <legend>Decision</legend>
        <label><input type="radio" name="decision" checked={draft.decision === "accept"} onChange={() => set({ decision: "accept" })} />Accept this wood</label>
        <label><input type="radio" name="decision" checked={draft.decision === "hold"} onChange={() => set({ decision: "hold" })} />Keep it blocked</label>
      </fieldset>
      <button type="submit" className="primary wide"><Icon name="check" />Save review</button>
    </form>
  );
}
