import type { Polygon, Position } from "geojson";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { LedgerError, gate as checkGate } from "../batches/ledger";
import { checkFarm, geometryKey, shapeProblems, squareAround } from "../check/checkFarm";
import { loadMaps } from "../check/maps";
import type { CellImage } from "../check/measure";
import { clearanceIn } from "../export/shipment";
import { SHOW_ESRI_PICTURES, loadStreets } from "../map/basemaps";
import { CELL_COLOURS } from "../map/cellPicture";
import type { Layers } from "../map/MapStage";
import type { PictureDates } from "../review/ReviewStage";
import { KNOWN_PICTURE_DATES, SAMPLE_PRODUCT, sampleFarms, sampleLedger } from "../sample";
import type { CheckResult, Farm, Ledger, Product, Review } from "../types";
import { BASE } from "../site";
import { Icon, Rings, type IconName } from "./bits";
import ChainStage from "./ChainStage";
import { DEMO } from "./demo";
import { CheckDetails, FarmMark, ReviewForm, SAMPLE_REVIEW, verdictOf } from "./FarmPanel";
import { isPhone } from "./phone";
import FarmNames, { type FarmWords } from "./FarmNames";
import HelpDialog from "./HelpDialog";
import Hero, { Backdrop } from "./Hero";
import ShipmentPanel from "./ShipmentPanel";
import { emptyWork, loadWork, saveWork } from "./store";
import ToastNote, { type Toast } from "./ToastNote";
import WoodPanel, { type Change } from "./WoodPanel";

// The map library is large. Loading it on the side lets the page itself appear first.
const mapStage = import("../map/MapStage");
const MapStage = lazy(() => mapStage);
const ReviewStage = lazy(() => import("../review/ReviewStage"));
loadStreets().catch(() => {});
/** The page is there: now fetch what the map will ask for in a moment (listed by vite.config.ts). */
const fetchMapFiles = () => {
  const list = document.querySelector<HTMLMetaElement>('meta[name="map-files"]')?.content.split(" ") ?? [];
  for (const file of list) fetch(file).catch(() => {});
};

export type View = "home" | "farms" | "wood" | "shipment";
const HOME: [View, string, IconName] = ["home", "Home", "home"];
const VIEWS: [View, string, IconName][] = [["farms", "Farms", "farm"], ["wood", "Wood", "wood"], ["shipment", "Shipment", "truck"]];

interface Preview {
  geometry: Polygon;
  check: CheckResult | null;
}

/** "#demo=3" opens the demo at step 3. Anything else opens the real app. */
const demoStep = (): number | null => {
  const step = location.hash.match(/^#demo(?:=(\d+))?$/);
  return step ? Math.min(DEMO.length, Math.max(1, Number(step[1] ?? 1))) - 1 : null;
};

/** The demo and the real app are the same screens with separate data. Neither can see the other's. */
export default function App() {
  const [demo, setDemo] = useState(() => demoStep() !== null);
  // Every farm check needs the two maps, so fetch them early, but let the map on the screen go first.
  useEffect(fetchMapFiles, []);
  useEffect(() => {
    const timer = setTimeout(() => void mapStage.then(loadMaps).catch(() => {}), 2500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const follow = () => setDemo(demoStep() !== null);
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);
  return <Workspace key={demo ? "demo" : "real"} demo={demo} />;
}

const setHash = (hash: string) => history.replaceState(null, "", hash || location.pathname);
const openDemo = () => { location.hash = "demo=1"; };
const closeDemo = () => { location.hash = "farms"; };
const goHome = () => { location.hash = ""; };
const viewInAddress = (): View => VIEWS.find(([id]) => `#${id}` === location.hash)?.[0] ?? "home";

const demoFarms = (step: number, old: Farm[]): Farm[] => [
  ...sampleFarms().map((f) => {
    const key = geometryKey(f.geometry);
    const review: Review | null = DEMO[step].orchardReviewed && f.id === "orchard"
      ? { ...SAMPLE_REVIEW, decision: "accept", reviewedAt: new Date().toISOString(), geometryKey: key } : null;
    return { ...f, check: old.find((x) => x.id === f.id && geometryKey(x.geometry) === key)?.check ?? null, review };
  }),
  ...old.filter((f) => !f.sample),
];
const demoLedger = (step: number): Ledger => DEMO[step].ledger?.(sampleLedger()) ?? sampleLedger();
const demoLayers = (step: number): Layers => {
  const satellite = Boolean(DEMO[step].satellite) && SHOW_ESRI_PICTURES;
  return { forest: !satellite, loss: !satellite, satellite };
};

function Workspace({ demo }: { demo: boolean }) {
  const [step, setStep] = useState(() => demoStep() ?? 0);
  const start = DEMO[step];
  const [saved] = useState(() => (demo ? null : loadWork()));
  const [view, setView] = useState<View>(() => (demo ? start.view : viewInAddress()));
  const [farms, setFarms] = useState<Farm[]>(() => saved?.farms ?? demoFarms(step, []));
  const [ledger, setLedger] = useState<Ledger>(() => saved?.ledger ?? demoLedger(step));
  const [product, setProduct] = useState<Product>(() => saved?.product ?? SAMPLE_PRODUCT);
  const [cells, setCells] = useState<Record<string, CellImage | null>>({});
  const [selectedId, setSelectedId] = useState<string | null>(demo ? (start.farmId ?? null) : null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewCells, setPreviewCells] = useState<CellImage | null>(null);
  const [drawing, setDrawing] = useState<Position[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [reviewing, setReviewing] = useState(demo && Boolean(start.reviewing));
  const [layers, setLayers] = useState<Layers>(() => (demo ? demoLayers(step) : { forest: true, loss: true, satellite: false }));
  const [message, setMessage] = useState("");
  const [toast, showToast] = useState<(Toast & { id: number }) | null>(null);
  const toastCount = useRef(0);
  /** Every message gets its own number, so the same words twice in a row still pop up twice. */
  const setToast = (next: Toast | null) => showToast(next && { ...next, id: ++toastCount.current });
  const [help, setHelp] = useState(false);
  /** On a phone the map list is folded, so it doesn't cover the farm. */
  const [legend, setLegend] = useState(false);
  /** The tap that closes the map list only closes it. It doesn't also pick a place on the map. */
  const closingTap = useRef(false);
  useEffect(() => {
    const press = (e: PointerEvent) => {
      const outside = legend && !(e.target as Element).closest?.(".layers, .layers-button");
      closingTap.current = outside;
      if (outside) setLegend(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setLegend(false); };
    addEventListener("pointerdown", press, true);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointerdown", press, true);
      removeEventListener("keydown", key);
    };
  }, [legend]);
  const [mapsFailed, setMapsFailed] = useState(false);
  /** What this demo step looked like at its start, to notice when the visitor changed something. */
  const [stepLedger, setStepLedger] = useState(ledger);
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
    if (!demo) saveWork({ farms, ledger, product });
  }, [demo, farms, ledger, product]);

  const clearanceOf = useMemo(() => clearanceIn(farms), [farms]);
  // Once wood has come from a farm, its outline is fixed. Otherwise the wood's origin could be rewritten.
  const locked = Object.values(ledger.lots).some((l) => l.type === "source" && l.farmId === selectedId);
  const gate = useMemo(() => checkGate(ledger, clearanceOf), [ledger, clearanceOf]);

  const change: Change = (next, done) => {
    try {
      setLedger(next(ledger));
      setMessage("");
      if (done) setToast({ text: done, undo: () => setLedger(ledger) });
      return true;
    } catch (e) {
      if (!(e instanceof LedgerError)) throw e;
      setToast(null);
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
  const show = (next: View) => {
    setView(next);
    setMessage("");
    setToast(null); // an old Undo must not bring back an old state later
    if (!demo && next !== view) history.pushState(null, "", next === "home" ? location.pathname : `#${next}`);
  };
  const tabs = demo ? VIEWS : [HOME, ...VIEWS];

  // The phone's back button moves between the sections.
  useEffect(() => {
    if (demo) return;
    const back = () => {
      if (demoStep() !== null) return; // the demo is about to open
      setDrawing(null);
      setMessage("");
      setToast(null);
      setView(viewInAddress());
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [demo]);

  const tap = async (lon: number, lat: number) => {
    if (closingTap.current) return;
    if (drawing) return setDrawing([...drawing, [lon, lat]]);
    if (editing) return;
    if (view !== "farms") show("farms");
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
    if (view !== "farms") show("farms");
    pick(null);
    setDrawing([]);
    setLayers({ ...layers, satellite: SHOW_ESRI_PICTURES }); // field edges are easier to see on a picture
  };
  const finishDrawing = () => {
    if (!drawing) return;
    const geometry: Polygon = { type: "Polygon", coordinates: [[...drawing, drawing[0]]] };
    const problem = shapeProblems(geometry)[0];
    if (problem) return setMessage(problem);
    const id = crypto.randomUUID();
    const names = new Set(farms.map((f) => f.name));
    let number = 1;
    while (names.has(`Farm ${number}`)) number++;
    setFarms([...farms, { id, name: `Farm ${number}`, producer: "", geometry, check: null, review: null, sample: false }]);
    setDrawing(null);
    pick(id);
  };
  const deleteFarm = (farm: Farm) => {
    setFarms(farms.filter((f) => f.id !== farm.id));
    pick(null);
    setToast({ text: `${farm.name} deleted`, undo: () => setFarms((all) => (all.some((f) => f.id === farm.id) ? all : [...all, farm])) });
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

  const rename = (id: string, words: FarmWords, asked: boolean) => {
    setFarms((all) => all.map((f) => (f.id === id ? { ...f, ...words } : f)));
    if (!asked) return;
    pick(null); // saving finishes this farm, so go back to the list
    setToast({ text: "Farm details saved" });
  };

  const saveReview = (draft: Pick<Review, "landUse" | "evidence" | "reason" | "reviewer" | "decision">) => {
    if (!selected) return;
    const { before, after } = pictureDates.current;
    const review: Review = { ...draft, reviewedAt: new Date().toISOString(), beforeImage: before, afterImage: after, geometryKey: geometryKey(selected.geometry) };
    setFarms(farms.map((f) => (f.id === selected.id ? { ...f, review } : f)));
    setReviewing(false);
    setToast({ text: "Review saved" });
  };
  const saveDates = useCallback((d: PictureDates) => {
    pictureDates.current = d;
  }, []);

  const goTo = (next: number) => {
    const s = DEMO[next];
    setStep(next);
    setHash(`#demo=${next + 1}`);
    setDrawing(null);
    setToast(null);
    // Sample places go back to their first state. Farms drawn by the visitor stay.
    setFarms(demoFarms(next, farms));
    const fresh = demoLedger(next);
    setLedger(fresh);
    setStepLedger(fresh);
    pick(s.farmId ?? null);
    setReviewing(Boolean(s.reviewing));
    setLayers(demoLayers(next));
    setView(s.view);
  };

  const clearWork = () => {
    const empty = emptyWork();
    setFarms(empty.farms);
    setLedger(empty.ledger);
    setProduct(empty.product);
    setDrawing(null);
    pick(null);
    const old = { farms, ledger, product };
    setToast({ text: "Your work was deleted", undo: () => { setFarms(old.farms); setLedger(old.ledger); setProduct(old.product); } });
  };

  const toggle = (key: keyof Layers) => setLayers({ ...layers, [key]: !layers[key] });
  const showReview = view === "farms" && reviewing && selected;
  const wandered = demo && (ledger !== stepLedger || view !== start.view);
  const canEdit = !locked && (editing || (selected?.check && selected.check.status !== "high"));
  const screen = view !== "farms" ? view : drawing ? "drawing" : preview ? "preview" : selected ? `${selected.id}${reviewing}` : "list";

  const home = view === "home";

  // A new screen starts at its top. On a phone the whole page scrolls, on a computer only the panel.
  useEffect(() => {
    if (isPhone()) scrollTo({ top: 0, behavior: "instant" });
    else panel.current?.scrollTo({ top: 0 });
  }, [screen, step, editing]);

  return (
    <div className={`app view-${view}${demo ? " in-demo" : ""}${home ? " home" : ""}${screen === "list" ? " at-list" : ""}`}>
      <header>
        {home && <Backdrop />}
        <a className="logo" href={BASE} title="Homepage" onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (demo) goHome(); else { setDrawing(null); pick(null); show("home"); if (home) scrollTo({ top: 0, behavior: "smooth" }); } }}>
        <img src={`${BASE}mark.svg`} alt="" width="54" height="54" />
        <div>
          <h1 translate="no">KashthShield</h1>
          <p>{demo ? "Demo with sample data" : "Know where it grew"}</p>
        </div>
        </a>
        <button type="button" className="round glass" aria-label="What the words mean" title="What the words mean" onClick={() => setHelp(true)}><Icon name="help" size={22} /></button>
        <button type="button" className="gold demo-button" onClick={demo ? closeDemo : openDemo}><Icon name={demo ? "close" : "play"} size={18} />{demo ? "Exit demo" : "Demo"}</button>
      </header>

      {home && <Hero onDraw={startDrawing} onDemo={openDemo} onGo={show} />}

      <main className="stage">
        <div className="stage-map" hidden={view === "wood" || view === "shipment" || Boolean(showReview)}>
          <Suspense fallback={<div className="map map-wait" />}>
          <MapStage
            farms={farms}
            selected={selected}
            cells={previewCells ?? (selected ? (cells[selected.id] ?? null) : null)}
            preview={preview?.geometry ?? null}
            layers={layers}
            inPage={home}
            drawing={drawing}
            editing={editing}
            onTap={tap}
            onPickFarm={(id) => { if (closingTap.current) return; if (view !== "farms") show("farms"); pick(id); }}
            onMoveCorner={moveCorner}
          />
          </Suspense>
          <button type="button" className="layers-button" aria-expanded={legend} aria-controls="layers" onClick={() => setLegend(!legend)}>
            <span className="swatches" aria-hidden="true"><i style={{ background: CELL_COLOURS.forest }} /><i style={{ background: CELL_COLOURS.later }} /><i style={{ background: CELL_COLOURS.both }} /></span>Map colours
          </button>
          <fieldset id="layers" className={legend ? "layers shown" : "layers"}>
            <legend className="hidden-text">Show on the map</legend>
            {SHOW_ESRI_PICTURES && <label><input type="checkbox" checked={layers.satellite} onChange={() => toggle("satellite")} /><i className="photo" />Satellite picture</label>}
            <label><input type="checkbox" checked={layers.forest} onChange={() => toggle("forest")} /><i style={{ background: CELL_COLOURS.forest }} />Forest in 2020</label>
            <label><input type="checkbox" checked={layers.loss} onChange={() => toggle("loss")} /><i style={{ background: CELL_COLOURS.later }} />Trees lost after 2020</label>
            <p><i style={{ background: CELL_COLOURS.both }} />Cleared forest</p>
          </fieldset>
          {home && <p className="map-hint">Tap the map for a quick look</p>}
        </div>
        {showReview && <Suspense fallback={null}><ReviewStage key={selected.id} farm={selected} knownDates={KNOWN_PICTURE_DATES[selected.id]} onDates={saveDates} /></Suspense>}
        {(view === "wood" || view === "shipment") && <ChainStage farms={farms} ledger={ledger} clearanceOf={clearanceOf} shipmentOpen={gate.open} />}
      </main>

      {demo && (
        <section className="demo" aria-label="Demo guide">
          <div className="demo-steps" role="group" aria-label="Demo steps">
            {DEMO.map((s, i) => <button key={s.title} type="button" aria-label={`Step ${i + 1}: ${s.title}`} aria-current={i === step ? "step" : undefined} className={i < step ? "flat done" : "flat"} onClick={() => goTo(i)} />)}
          </div>
          <div className="demo-words" aria-live="polite" key={step}>
            <h2>{start.title}</h2>
            <p className="wide-only">{wandered ? "You're exploring on your own. Go back to this step at any time." : start.text}</p>
          </div>
          <div className="actions">
            {wandered && <button type="button" aria-label="Reset step" onClick={() => goTo(step)}><Icon name="undo" /><span>Reset<span className="wide-only"> step</span></span></button>}
            {step > 0 && !wandered && <button type="button" className="round" aria-label="Previous step" onClick={() => goTo(step - 1)}><Icon name="back" /></button>}
            {step < DEMO.length - 1 ? <button type="button" className="gold" onClick={() => goTo(step + 1)}>Next<Icon name="next" /></button> : <button type="button" className="gold" onClick={closeDemo}>Use the real app</button>}
          </div>
        </section>
      )}

      <aside>
        <nav aria-label="Steps" style={{ "--at": tabs.findIndex(([id]) => id === view), "--tabs": tabs.length } as CSSProperties}>
          {tabs.map(([id, label, icon]) => (
            <button key={id} type="button" className="flat" aria-current={view === id ? "page" : undefined} onClick={() => show(id)}>
              <Icon name={icon} />{label}
              {id === "shipment" && gate.items.length > 0 && <span className={gate.open ? "dot open" : "dot shut"} aria-label={gate.open ? "ready" : "blocked"} />}
            </button>
          ))}
        </nav>
        <div className="panel" ref={panel}>
          <div className="screen" key={screen}>
            {mapsFailed && (
              <div className="banner" role="alert">
                <p>The satellite maps didn't load. Check your connection.</p>
                <button type="button" onClick={() => setMapsFailed(false)}>Try again</button>
              </div>
            )}
            {message && <p className="banner" role="alert"><Icon name="alert" />{message}</p>}

            {view === "farms" && drawing && (
              <>
                <h2>Draw the farm</h2>
                <p>{drawing.length === 0 ? "Zoom in until you see the field. Then tap each corner." : drawing.length < 3 ? "Good. Tap the next corner." : "Add more corners, or check it now."}</p>
                <div className="corners" aria-label={`${drawing.length} corners placed`}>{Array.from({ length: Math.max(3, drawing.length) }, (_, i) => <i key={i} className={i < drawing.length ? "on" : ""} />)}</div>
                <button type="button" className="primary wide" disabled={drawing.length < 3} onClick={finishDrawing}><Icon name="check" />Check this farm</button>
                <div className="split">
                  <button type="button" disabled={!drawing.length} onClick={() => setDrawing(drawing.slice(0, -1))}><Icon name="undo" />Undo</button>
                  <button type="button" onClick={() => { setDrawing(null); setMessage(""); }}><Icon name="close" />Cancel</button>
                </div>
              </>
            )}

            {view === "farms" && !drawing && preview && (
              <>
                <button type="button" className="back" onClick={() => pick(null)}><Icon name="back" />All farms</button>
                <h2>Quick look</h2>
                <p className="wide-only">Only the land inside the dashed square. Draw a farm to save a result.</p>
                {preview.check ? <CheckDetails check={preview.check} preview /> : <Rings>Checking the maps</Rings>}
                {preview.check?.status !== "nodata" && <button type="button" className="primary wide" onClick={startDrawing}><Icon name="edit" />Draw a farm here</button>}
              </>
            )}

            {view === "farms" && !drawing && !preview && selected && (reviewing ? (
              <ReviewForm key={selected.id} farm={selected} onSave={saveReview} onCancel={() => setReviewing(false)} />
            ) : (
              <>
                <button type="button" className="back" onClick={() => pick(null)}><Icon name="back" />All farms</button>
                <div><h2>{selected.name}</h2>{selected.sample && <p className="quiet">{selected.producer}</p>}</div>
                {!selected.sample && <FarmNames key={`names-${selected.id}`} farm={selected} onSave={(words, asked) => rename(selected.id, words, asked)} />}
                {selected.check ? (
                  <CheckDetails check={selected.check} review={selected.review}>
                    {selected.check.status === "review" && <button type="button" className={selected.review ? "" : "primary"} onClick={() => setReviewing(true)}><Icon name="eye" />{selected.review ? "Change the review" : "Look at the pictures"}</button>}
                  </CheckDetails>
                ) : <Rings>Checking the maps</Rings>}
                <div className="actions">
                  {canEdit && <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}><Icon name={editing ? "check" : "edit"} />{editing ? "Finish" : "Edit outline"}</button>}
                  {!selected.sample && !locked && <button type="button" className="danger" onClick={() => deleteFarm(selected)}><Icon name="trash" />Delete farm</button>}
                </div>
                {editing && <p className="quiet">Drag a corner on the map. We check the farm again each time.</p>}
                {!editing && locked && <p className="quiet wide-only"><Icon name="lock" size={16} /> The outline is locked, because wood from this farm is already recorded.</p>}
                {!editing && !locked && selected.check?.status === "high" && <p className="quiet wide-only"><Icon name="lock" size={16} /> The outline is locked, so nobody can move it away from the cleared land.</p>}
              </>
            ))}

            {view === "farms" && !drawing && !preview && !selected && (
              <>
                <h2>Where did the wood grow?</h2>
                {farms.length === 0 && <p className="empty">No farms yet. Draw the land where your wood grew, and we check it.</p>}
                <ul className="farm-list" hidden={farms.length === 0}>
                  {farms.map((f) => (
                    <li key={f.id}>
                      <button type="button" onClick={() => pick(f.id)}>
                        <span><strong>{f.name || "Farm"}</strong><span className="wide-only">{f.producer || "Grower not recorded"}</span></span>
                        <FarmMark verdict={verdictOf(f)} />
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className="primary wide" onClick={startDrawing}><Icon name="plus" />{farms.length ? "Draw a farm" : "Draw your first farm"}</button>
                <p className="quiet wide-only">Or tap anywhere on the map for a quick look.</p>
              </>
            )}

            {view === "wood" && <WoodPanel farms={farms} ledger={ledger} clearanceOf={clearanceOf} change={change} />}
            {view === "shipment" && <ShipmentPanel farms={farms} ledger={ledger} gate={gate} clearanceOf={clearanceOf} product={product} setProduct={demo ? undefined : setProduct} change={change} onPassport={() => setToast(null)} />}
          </div>
        </div>
        {toast && <ToastNote key={toast.id} toast={toast} onGone={() => showToast((now) => (now?.id === toast.id ? null : now))} />}
      </aside>
      {help && <HelpDialog onClose={() => setHelp(false)} onClear={!demo && (farms.length > 0 || Object.keys(ledger.lots).length > 0) ? clearWork : undefined} />}
    </div>
  );
}
