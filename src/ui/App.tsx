import type { Polygon, Position } from "geojson";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LedgerError, gate as checkGate } from "../batches/ledger";
import { checkFarm, geometryKey, shapeProblems, squareAround } from "../check/checkFarm";
import { loadMaps } from "../check/maps";
import type { CellImage } from "../check/measure";
import { clearanceIn } from "../export/shipment";
import { SHOW_ESRI_PICTURES } from "../map/basemaps";
import { CELL_COLOURS } from "../map/cellPicture";
import MapStage, { type Layers } from "../map/MapStage";
import ReviewStage, { type PictureDates } from "../review/ReviewStage";
import { KNOWN_PICTURE_DATES, SAMPLE_PRODUCT, sampleFarms, sampleLedger } from "../sample";
import type { CheckResult, Farm, Ledger, Review } from "../types";
import { BASE } from "../site";
import ChainStage from "./ChainStage";
import { DEMO } from "./demo";
import { CheckDetails, ReviewForm, ReviewNote, StatusMark } from "./FarmPanel";
import ShipmentPanel from "./ShipmentPanel";
import WoodPanel from "./WoodPanel";

export type View = "farms" | "wood" | "shipment";
const VIEWS: [View, string][] = [["farms", "Farms"], ["wood", "Wood"], ["shipment", "Shipment"]];

interface Preview {
  geometry: Polygon;
  check: CheckResult | null;
}

const sampleReview = (farm: Farm): Review => ({
  landUse: "orchard",
  decision: "accept",
  evidence: "Sample land record and grower's photo of mango trees",
  reason: "Planted rows are visible before the cut-off date, and the trees are still there.",
  reviewer: "Sample reviewer",
  reviewedAt: new Date().toISOString(),
  geometryKey: geometryKey(farm.geometry),
});

export default function App() {
  const [view, setView] = useState<View>("farms");
  const [farms, setFarms] = useState<Farm[]>(sampleFarms);
  const [ledger, setLedger] = useState<Ledger>(sampleLedger);
  const [cells, setCells] = useState<Record<string, CellImage | null>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewCells, setPreviewCells] = useState<CellImage | null>(null);
  const [drawing, setDrawing] = useState<Position[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [layers, setLayers] = useState<Layers>({ forest: true, loss: true, satellite: false });
  const [demo, setDemo] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [mapsFailed, setMapsFailed] = useState(false);
  const beforeDemo = useRef<{ farms: Farm[]; ledger: Ledger } | null>(null);
  const farmsNow = useRef(farms);
  farmsNow.current = farms;
  const pictureDates = useRef<PictureDates>({});
  const previewRun = useRef(0);
  const panel = useRef<HTMLDivElement>(null);

  const selected = farms.find((f) => f.id === selectedId) ?? null;
  const fail = (e: unknown) => setMessage(e instanceof Error ? e.message : "Something went wrong. Reload the page.");

  // Check every farm that has no result yet. A result is dropped if the outline changed meanwhile.
  useEffect(() => {
    if (mapsFailed) return;
    for (const farm of farms.filter((f) => !f.check)) {
      const key = geometryKey(farm.geometry);
      loadMaps()
        .then((maps) => checkFarm(farm.geometry, maps))
        .then(({ result, image }) => {
          const now = farmsNow.current.find((f) => f.id === farm.id);
          if (!now || geometryKey(now.geometry) !== key) return; // the outline changed while we were checking
          setCells((c) => ({ ...c, [farm.id]: image }));
          setFarms((all) => all.map((f) => (f.id === farm.id && !f.check && geometryKey(f.geometry) === key ? { ...f, check: result } : f)));
        })
        .catch(() => setMapsFailed(true));
    }
  }, [farms, mapsFailed]);

  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [view, selectedId, reviewing]);

  const clearanceOf = useMemo(() => clearanceIn(farms), [farms]);
  // Once wood has come from a farm, its outline is fixed. Otherwise the wood's origin could be rewritten.
  const locked = Object.values(ledger.lots).some((l) => l.type === "source" && l.farmId === selectedId);
  const gate = useMemo(() => checkGate(ledger, clearanceOf), [ledger, clearanceOf]);

  const change = (next: (l: Ledger) => Ledger) => {
    try {
      setLedger(next(ledger));
      setMessage("");
      return true;
    } catch (e) {
      if (!(e instanceof LedgerError)) throw e;
      setMessage(e.message);
      return false;
    }
  };

  const clearPreview = () => {
    previewRun.current++;
    setPreview(null);
    setPreviewCells(null);
  };
  const pick = (id: string | null) => {
    setSelectedId(id);
    setEditing(false);
    setReviewing(false);
    setMessage("");
    clearPreview();
  };

  const tap = async (lon: number, lat: number) => {
    if (drawing) return setDrawing([...drawing, [lon, lat]]);
    if (editing) return;
    const run = ++previewRun.current;
    const geometry = squareAround(lon, lat, 100);
    setSelectedId(null);
    setPreview({ geometry, check: null });
    setPreviewCells(null);
    try {
      const { result, image } = await checkFarm(geometry, await loadMaps());
      if (run !== previewRun.current) return;
      // The preview is always a 1 ha square, so rules about the farm's own shape don't matter here.
      setPreview({ geometry, check: result });
      setPreviewCells(image);
    } catch (e) {
      fail(e);
    }
  };

  const startDrawing = () => {
    pick(null);
    setDrawing([]);
  };
  const finishDrawing = () => {
    if (!drawing) return;
    const geometry: Polygon = { type: "Polygon", coordinates: [[...drawing, drawing[0]]] };
    const problem = shapeProblems(geometry)[0];
    if (problem) return setMessage(problem);
    const id = crypto.randomUUID();
    const number = farms.filter((f) => !f.sample).length + 1;
    setFarms([...farms, { id, name: `My farm ${number}`, producer: "Not recorded", geometry, check: null, review: null, sample: false }]);
    setDrawing(null);
    pick(id);
  };
  const moveCorner = (geometry: Polygon) => {
    const problem = shapeProblems(geometry)[0];
    if (problem) {
      setMessage(problem);
      setFarms([...farms.map((f) => (f.id === selectedId ? { ...f } : f))]); // put the corner back
      return;
    }
    setMessage(selected?.review ? "The outline changed, so the old review was cancelled." : "");
    setFarms(farms.map((f) => (f.id === selectedId ? { ...f, geometry, check: null, review: null } : f)));
  };

  const rename = (patch: Partial<Pick<Farm, "name" | "producer">>) => setFarms(farms.map((f) => (f.id === selectedId ? { ...f, ...patch } : f)));

  const saveReview = (draft: Pick<Review, "landUse" | "evidence" | "reason" | "reviewer" | "decision">) => {
    if (!selected) return;
    const { before, after } = pictureDates.current;
    const review: Review = { ...draft, reviewedAt: new Date().toISOString(), beforeImage: before, afterImage: after, geometryKey: geometryKey(selected.geometry) };
    setFarms(farms.map((f) => (f.id === selected.id ? { ...f, review } : f)));
    setReviewing(false);
  };
  const saveDates = useCallback((d: PictureDates) => {
    pictureDates.current = d;
  }, []);

  const goTo = (step: number | null) => {
    setDemo(step);
    setDrawing(null);
    if (step === null) {
      // Bring back the user's own work.
      if (beforeDemo.current) {
        setFarms(beforeDemo.current.farms);
        setLedger(beforeDemo.current.ledger);
        beforeDemo.current = null;
        pick(null);
      }
      return;
    }
    beforeDemo.current ??= { farms, ledger };
    const s = DEMO[step];
    // Sample places go back to their first state. Farms drawn by the user stay.
    const fresh = sampleFarms().map((f) => ({
      ...f,
      check: farms.find((x) => x.id === f.id && geometryKey(x.geometry) === geometryKey(f.geometry))?.check ?? null,
      review: s.orchardReviewed && f.id === "orchard" ? sampleReview(f) : null,
    }));
    setFarms([...fresh, ...farms.filter((f) => !f.sample)]);
    setLedger(s.ledger ? s.ledger(sampleLedger()) : sampleLedger());
    pick(s.farmId ?? null);
    setReviewing(Boolean(s.reviewing));
    setLayers({ forest: !s.satellite, loss: !s.satellite, satellite: Boolean(s.satellite) && SHOW_ESRI_PICTURES });
    setView(s.view);
  };

  const toggle = (key: keyof Layers) => setLayers({ ...layers, [key]: !layers[key] });
  const showReview = view === "farms" && reviewing && selected;

  return (
    <div className={`app view-${view}`}>
      <header>
        <img src={`${BASE}icon.svg`} alt="" width="34" height="34" />
        <div>
          <h1>KashthShield</h1>
          <p>Know where the wood came from</p>
        </div>
        <button type="button" className="demo-button" onClick={() => goTo(demo === null ? 0 : null)}>{demo === null ? "Start demo" : "End demo"}</button>
      </header>

      <main className="stage">
        <div className="stage-map" hidden={view !== "farms" || Boolean(showReview)}>
          <MapStage
            farms={farms}
            selected={selected}
            cells={previewCells ?? (selected ? (cells[selected.id] ?? null) : null)}
            preview={preview?.geometry ?? null}
            layers={layers}
            drawing={drawing}
            editing={editing}
            onTap={tap}
            onPickFarm={pick}
            onMoveCorner={moveCorner}
          />
          <fieldset className="layers">
            <legend>Show on map</legend>
            <label><input type="checkbox" checked={layers.forest} onChange={() => toggle("forest")} /><i style={{ background: CELL_COLOURS.forest }} />Forest in 2020</label>
            <label><input type="checkbox" checked={layers.loss} onChange={() => toggle("loss")} /><i style={{ background: CELL_COLOURS.later }} />Later tree loss</label>
            {SHOW_ESRI_PICTURES && <label><input type="checkbox" checked={layers.satellite} onChange={() => toggle("satellite")} />Satellite picture</label>}
          </fieldset>
        </div>
        {showReview && <ReviewStage key={selected.id} farm={selected} knownDates={KNOWN_PICTURE_DATES[selected.id]} onDates={saveDates} />}
        {view !== "farms" && <ChainStage farms={farms} ledger={ledger} clearanceOf={clearanceOf} shipmentOpen={gate.open} />}
      </main>

      <aside>
        <nav aria-label="Steps">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => { setView(id); setMessage(""); }}>
              {label}
              {id === "shipment" && <span className={gate.open ? "dot open" : "dot shut"} aria-label={gate.open ? "open" : "blocked"} />}
            </button>
          ))}
        </nav>
        <div className="panel" ref={panel}>
          {demo !== null && (
            <section className="demo" aria-live="polite">
              <p className="demo-count">Step {demo + 1} of {DEMO.length}</p>
              <h2>{DEMO[demo].title}</h2>
              <p>{DEMO[demo].text}</p>
              <div className="actions">
                {demo > 0 && <button type="button" onClick={() => goTo(demo - 1)}>Back</button>}
                {demo < DEMO.length - 1 ? <button type="button" className="primary" onClick={() => goTo(demo + 1)}>Next step</button> : <button type="button" className="primary" onClick={() => goTo(null)}>End demo</button>}
              </div>
            </section>
          )}
          {mapsFailed && (
            <div className="banner problem" role="alert">
              <p>The satellite maps didn't load. Check your connection.</p>
              <button type="button" onClick={() => setMapsFailed(false)}>Try again</button>
            </div>
          )}
          {message && <p className="problem banner" role="alert">{message}</p>}

          {view === "farms" && drawing && (
            <>
              <h2>Draw a farm</h2>
              <p>Tap the map at each corner of the farm. {drawing.length === 0 ? "Zoom in first so the edges are clear." : `${drawing.length} ${drawing.length === 1 ? "corner" : "corners"} placed.`}</p>
              <div className="actions">
                <button type="button" className="primary" disabled={drawing.length < 3} onClick={finishDrawing}>Check this farm</button>
                <button type="button" disabled={!drawing.length} onClick={() => setDrawing(drawing.slice(0, -1))}>Undo corner</button>
                <button type="button" onClick={() => setDrawing(null)}>Cancel</button>
              </div>
            </>
          )}

          {view === "farms" && !drawing && preview && (
            <>
              <div className="lot-head"><h2>Quick preview</h2><StatusMark status={preview.check?.status ?? "none"} /></div>
              <p className="sample-line">Preview of a 1 ha square, not a farm result. It can't be used in a batch.</p>
              {preview.check ? <CheckDetails check={preview.check} preview /> : <p>Checking the maps.</p>}
              <div className="actions"><button type="button" className="primary" onClick={startDrawing}>Draw a farm here</button><button type="button" onClick={() => pick(null)}>Back to farms</button></div>
            </>
          )}

          {view === "farms" && !drawing && !preview && selected && (reviewing ? (
            <ReviewForm key={selected.id} farm={selected} onSave={saveReview} onCancel={() => setReviewing(false)} />
          ) : (
            <>
              <button type="button" className="link back" onClick={() => pick(null)}>All farms</button>
              <div className="lot-head"><h2>{selected.name}</h2><StatusMark status={selected.check?.status ?? "none"} reviewed={selected.review?.decision === "accept"} /></div>
              {selected.sample ? <p className="sample-line">{selected.producer}. Sample grower, real map results.</p> : (
                <div className="sheet two">
                  <label>Farm name<input value={selected.name} maxLength={60} onChange={(e) => rename({ name: e.target.value })} /></label>
                  <label>Grower<input value={selected.producer} maxLength={60} onChange={(e) => rename({ producer: e.target.value })} /></label>
                </div>
              )}
              {selected.check ? <CheckDetails check={selected.check} /> : <p>Checking the maps.</p>}
              {selected.review && <ReviewNote review={selected.review} />}
              {selected.check?.status === "high" && <p className="gate shut"><strong>Blocked</strong> A review can't clear this land. It needs a field check, which is outside this app.</p>}
              <div className="actions">
                {selected.check?.status === "review" && <button type="button" className="primary" onClick={() => setReviewing(true)}>{selected.review ? "Change the review" : "Review this warning"}</button>}
                {!locked && <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Finish editing" : "Edit outline"}</button>}
              </div>
              {locked && <p className="quiet">Wood is recorded from this farm, so its outline is fixed.</p>}
              {editing && <p className="quiet">Drag a corner on the map. The farm is checked again each time.</p>}
            </>
          ))}

          {view === "farms" && !drawing && !preview && !selected && (
            <>
              <h2>Check where the wood grew</h2>
              <p>Pick a farm, draw your own, or tap anywhere on the map for a quick check against two satellite maps.</p>
              <ul className="farm-list">
                {farms.map((f) => (
                  <li key={f.id}>
                    <button type="button" onClick={() => pick(f.id)}>
                      <strong>{f.name}</strong>
                      <span>{f.producer}</span>
                      <StatusMark status={f.check?.status ?? "none"} reviewed={f.review?.decision === "accept"} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="actions"><button type="button" className="primary" onClick={startDrawing}>Draw a farm</button></div>
              <p className="quiet">The growers, weights and papers are sample data. The satellite maps are real.</p>
            </>
          )}

          {view === "wood" && <WoodPanel farms={farms} ledger={ledger} clearanceOf={clearanceOf} change={change} />}
          {view === "shipment" && <ShipmentPanel farms={farms} ledger={ledger} gate={gate} product={SAMPLE_PRODUCT} change={change} />}
        </div>
      </aside>
    </div>
  );
}
