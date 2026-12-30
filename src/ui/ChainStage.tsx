import { useEffect, useState } from "react";
import { lotStatus, remainingKg } from "../batches/ledger";
import type { Farm, FarmClearance, Ledger } from "../types";
import { Icon } from "./bits";
import { usePhone } from "./phone";
import { useZoom } from "./useZoom";
import { formatKg } from "./words";

interface Props {
  farms: Farm[];
  ledger: Ledger;
  clearanceOf: (farmId: string) => FarmClearance;
  shipmentOpen: boolean;
}

interface Node {
  id: string;
  column: number;
  title: string;
  lines: string[];
  clearance: FarmClearance | "empty";
  height: number;
  /** Part of the lot that is still unused, 0 to 1. */
  left?: number;
}
interface Link { from: string; to: string; kg: number; bad: boolean }

const COLUMN = 268;
const WIDTH = 188;
/** The shipment box lists what is inside, so it is wider. */
const LAST_WIDTH = 236;
const GAP = 34;
const TOP = 44;
/** Space under the boxes for lines that skip a column. */
const LANE = 30;
/** On a phone the path runs from top to bottom at full text size. Three boxes fit side by side. */
const ROW_GAP = 26;
const SIDE = 8;
const NARROWEST = 80;

interface Place { x: number; y: number; w: number; h: number }
interface Drawn extends Link { d: string; x: number; y: number }

/** On a phone a lot shows only what is left. The line above it already says how much came in. */
const shortLines = (n: Node) => (n.left === undefined ? n.lines : n.lines.slice(-1)).filter(Boolean);
/** About how wide a box must be to show its text on one line. */
const textWidth = (n: Node) => 22 + Math.max(n.title.length * 6.4, ...shortLines(n).map((line) => line.length * 5.8));

/** Phone version of the drawing: one row for each stage, with the boxes sharing the width. */
function stack(rows: Node[][], links: Link[], room: number) {
  const place = new Map<string, Place>();
  const rowOf = new Map(rows.flatMap((row, r) => row.map((n) => [n.id, r] as const)));
  const jumps = links.filter((l) => (rowOf.get(l.to) ?? 0) - (rowOf.get(l.from) ?? 0) > 1).length;
  const most = Math.max(...rows.map((r) => r.length));
  const inner = Math.max(room - 4, most * (NARROWEST + SIDE) - SIDE + (jumps ? 14 + jumps * 14 : 0));
  const usable = inner - (jumps ? 14 + jumps * 14 : 0);
  const rowTop: number[] = [];
  let y = 3;
  for (const row of rows) {
    // Short names get small boxes, so one farm doesn't stretch across the screen.
    const w = Math.min(Math.max(120, ...row.map(textWidth)), row.length > 1 ? 164 : 190, (usable - SIDE * (row.length - 1)) / Math.max(1, row.length));
    // One or two lines of name, one line of facts, and the bar for what is left.
    const h = Math.max(...row.map((n) => 9 + 14 * (n.title.length * 5.9 > w - 16 ? 2 : 1) + 14 * shortLines(n).length + (n.left === undefined ? 0 : 5)));
    const start = 2 + (usable - (w * row.length + SIDE * (row.length - 1))) / 2;
    rowTop.push(y);
    row.forEach((n, i) => place.set(n.id, { x: start + i * (w + SIDE), y, w, h }));
    y += h + ROW_GAP;
  }
  let lane = 0;
  const drawn = links.flatMap((l): Drawn[] => {
    const [a, b] = [place.get(l.from), place.get(l.to)];
    if (!a || !b) return [];
    // Lines from different boxes land side by side, so their weights don't cover each other.
    const into = links.filter((o) => o.to === l.to).sort((p, q) => (place.get(p.from)?.x ?? 0) - (place.get(q.from)?.x ?? 0));
    const out = links.filter((o) => o.from === l.from).sort((p, q) => (place.get(p.to)?.x ?? 0) - (place.get(q.to)?.x ?? 0));
    const x1 = a.x + (a.w * (out.indexOf(l) + 1)) / (out.length + 1);
    const x2 = b.x + (b.w * (into.indexOf(l) + 1)) / (into.length + 1);
    const [y1, y2, bend] = [a.y + a.h, b.y, ROW_GAP / 2];
    const jump = rowOf.get(l.to)! - rowOf.get(l.from)! > 1;
    if (!jump) return [{ ...l, d: `M${x1},${y1} C${x1},${y1 + bend} ${x2},${y2 - bend} ${x2},${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }];
    const x = inner - 8 - 14 * lane++;
    const [down, up] = [rowTop[rowOf.get(l.from)! + 1], y2 - ROW_GAP];
    return [{ ...l, d: `M${x1},${y1} C${x1},${y1 + bend} ${x},${y1 + bend} ${x},${down} L${x},${up} C${x},${y2 - bend} ${x2},${y2 - bend} ${x2},${y2}`, x: x - 20, y: up + 10 }];
  });
  return { place, drawn, width: inner + 4, height: y - ROW_GAP + 3 };
}

/** End of a cut log. One ring for each farm that supplied it, plus the bark. */
function LogEnd({ x, y, rings }: { x: number; y: number; rings: number }) {
  return (
    <g className="log-end" transform={`translate(${x} ${y})`} aria-hidden="true">
      <ellipse rx="15" ry="14" />
      {Array.from({ length: Math.min(rings, 4) }, (_, i) => <ellipse key={i} cx={-0.6 * i} cy={0.5 * i} rx={11 - i * 3} ry={10 - i * 2.8} />)}
    </g>
  );
}

function sourcesBehind(ledger: Ledger, id: string, seen = new Set<string>()): string[] {
  const lot = ledger.lots[id];
  if (!lot || seen.has(id)) return [];
  seen.add(id);
  if (lot.type === "source") return [lot.farmId ?? "unknown"];
  return (ledger.processes[lot.processId]?.inputs ?? []).flatMap((i) => sourcesBehind(ledger, i.lotId, seen));
}

/** Every box before and after this one, following the lines in both directions. */
function pathOf(start: string, links: Link[]): Set<string> {
  const found = new Set([start]);
  const walk = (id: string, from: "from" | "to", to: "from" | "to") =>
    links.filter((l) => l[from] === id).forEach((l) => {
      if (!found.has(l[to])) {
        found.add(l[to]);
        walk(l[to], from, to);
      }
    });
  walk(start, "from", "to");
  walk(start, "to", "from");
  return found;
}

/** The wood's whole path: farm, raw lot, made batch, shipment. Trouble travels down the lines. */
export default function ChainStage({ farms, ledger, clearanceOf, shipmentOpen }: Props) {
  const phone = usePhone();
  const [{ room, tall }, setRoom] = useState({ room: 350, tall: 400 });
  const [size, setSize] = useState({ width: 1, height: 1 });
  const drawing = Object.keys(ledger.lots).length > 0;
  // All of the drawing is visible at first. On a phone it is already made for the width of the screen.
  const fit = phone ? 1 : Math.max(0.45, Math.min(1.25, room / size.width, tall / size.height));
  const { view, zoom, onKeyDown, canGrow, canShrink, grow, shrink, reset } = useZoom(fit, drawing);
  useEffect(() => {
    const frame = view.current?.parentElement;
    if (!drawing || !frame) return;
    // Measures the space around the frame's scroll bars, so they can't change the result.
    const watch = new ResizeObserver(() => view.current && setRoom({ room: view.current.offsetWidth - 2, tall: view.current.offsetHeight - 2 }));
    watch.observe(frame);
    return () => watch.disconnect();
  }, [phone, drawing, view]);
  const [picked, setPicked] = useState<string | null>(null);
  const nodes: Node[] = [];
  const links: Link[] = [];
  const lots = Object.values(ledger.lots);
  const status = Object.fromEntries(lots.map((l) => [l.id, lotStatus(ledger, l.id, clearanceOf).clearance]));

  if (!lots.length)
    return (
      <div className="chain chain-empty">
        <svg viewBox="0 0 420 90" width="420" aria-hidden="true">
          <path className="flow" d="M70 45H350" strokeWidth="8" /><path className="flow-run" d="M70 45H350" />
          {[45, 210, 375].map((x) => <LogEnd key={x} x={x} y={45} rings={2} />)}
        </svg>
        <p>The path of your wood will appear here, from the farm to the buyer.</p>
      </div>
    );

  // How many processing steps lie behind a lot decides its column.
  const depth = (id: string, seen = new Set<string>()): number => {
    const lot = ledger.lots[id];
    if (!lot || lot.type === "source" || seen.has(id)) return 1;
    const next = new Set(seen).add(id);
    return 1 + Math.max(0, ...(ledger.processes[lot.processId]?.inputs.map((i) => depth(i.lotId, next)) ?? []));
  };
  const used = new Set(lots.flatMap((l) => (l.type === "source" ? [l.farmId ?? "unknown"] : [])));
  for (const farm of farms.filter((f) => used.has(f.id)))
    nodes.push({ id: `farm:${farm.id}`, column: 0, title: farm.name, lines: [farm.producer], clearance: clearanceOf(farm.id), height: 84 });
  if (used.has("unknown")) nodes.push({ id: "farm:unknown", column: 0, title: "Unknown farm", lines: ["No papers"], clearance: "blocked", height: 84 });

  let last = 1;
  for (const lot of lots) {
    const column = depth(lot.id);
    last = Math.max(last, column);
    const left = Math.max(0, remainingKg(ledger, lot.id));
    const waste = lot.type === "made" ? (ledger.processes[lot.processId]?.wasteKg ?? 0) : 0;
    nodes.push({
      id: lot.id, column, title: lot.name, clearance: status[lot.id], height: 84, left: left / lot.kg,
      lines: [formatKg(lot.kg) + (waste > 0 ? ` (${formatKg(waste)} waste)` : ""), left > 0.001 ? `${formatKg(left)} left` : "All used"],
    });
    if (lot.type === "source") links.push({ from: `farm:${lot.farmId ?? "unknown"}`, to: lot.id, kg: lot.kg, bad: status[lot.id] === "blocked" });
    else for (const i of ledger.processes[lot.processId]?.inputs ?? []) links.push({ from: i.lotId, to: lot.id, kg: i.kg, bad: status[i.lotId] === "blocked" });
  }
  const total = ledger.shipment.reduce((n, i) => n + i.kg, 0);
  nodes.push({
    id: "shipment", column: last + 1, title: total ? `Shipment, ${formatKg(total)}` : "Shipment",
    lines: total ? ledger.shipment.map((i) => `${formatKg(i.kg)} ${ledger.lots[i.lotId]?.name ?? ""}`) : ["Nothing in it yet"],
    clearance: total ? (shipmentOpen ? "clear" : "blocked") : "empty",
    height: 56 + 17 * Math.max(1, ledger.shipment.length),
  });
  for (const item of ledger.shipment) links.push({ from: item.lotId, to: "shipment", kg: item.kg, bad: status[item.lotId] === "blocked" });

  const columns = Array.from({ length: last + 2 }, (_, c) => nodes.filter((n) => n.column === c));
  const heights = columns.map((c) => c.reduce((h, n) => h + n.height + GAP, -GAP));
  const tallest = Math.max(...heights);
  let place = new Map<string, Place>();
  columns.forEach((column, c) => {
    let y = TOP + (tallest - heights[c]) / 2;
    for (const n of column) {
      place.set(n.id, { x: 12 + c * COLUMN, y, w: n.id === "shipment" ? LAST_WIDTH : WIDTH, h: n.height });
      y += n.height + GAP;
    }
  });

  // A line that skips a column runs under the boxes in between, so it never hides behind one.
  let lanes = 0;
  let drawn = links.flatMap((l): Drawn[] => {
    const [a, b] = [place.get(l.from), place.get(l.to)];
    if (!a || !b) return [];
    const [x1, y1, x2, y2] = [a.x + WIDTH, a.y + a.h / 2, b.x, b.y + b.h / 2];
    const bend = (COLUMN - WIDTH) / 2;
    if (x2 - x1 < COLUMN) return [{ ...l, d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }];
    const y = TOP + tallest + LANE * ++lanes - 6;
    const [from, to] = [x1 + bend * 2, x2 - bend * 2];
    return [{ ...l, d: `M${x1},${y1} C${x1 + bend},${y1} ${x1 + bend},${y} ${from},${y} L${to},${y} C${x2 - bend},${y} ${x2 - bend},${y2} ${x2},${y2}`, x: (from + to) / 2, y }];
  });
  let width = 24 + (last + 1) * COLUMN + LAST_WIDTH;
  let height = TOP + tallest + LANE * lanes + 14;
  if (phone) ({ place, drawn, width, height } = stack(columns.filter((c) => c.length), links, room));
  if (size.width !== width || size.height !== height) setSize({ width, height });
  const scale = fit * zoom;
  const lit = picked && place.has(picked) ? pathOf(picked, links) : null;
  const dim = (...ids: string[]) => (lit && !ids.every((id) => lit.has(id)) ? " dim" : "");
  const heads = ["Farm", "Raw wood", ...Array.from({ length: last - 1 }, () => "Finished batch"), "To the buyer"];

  return (
    <div className={phone ? "chain stacked" : "chain"}>
      <div className="chain-bar">
        {phone ? <h2>The path of the wood</h2> : <p className="quiet chain-key"><i className="key-run" />Brown: known farm <i className="key-stop" />Red: blocked wood <span>Click a box to follow its wood.</span></p>}
        <div className="zoom" role="group" aria-label="Size of the drawing">
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!canShrink} onClick={shrink}><Icon name="minus" /></button>
          <button type="button" aria-label="Show everything" title="Show everything" disabled={!canShrink} onClick={reset}><Icon name="fit" size={18} /></button>
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={!canGrow} onClick={grow}><Icon name="plus" /></button>
        </div>
      </div>
      <div ref={view} className={canShrink ? "chain-view zoomed" : "chain-view"} style={phone ? { height: height + 4 } : undefined} tabIndex={0} role="region" aria-label="Path of the wood from farm to shipment" onKeyDown={onKeyDown}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: width * scale, height: height * scale }} onClick={() => setPicked(null)}>
        {!phone && heads.map((h, c) => <text key={c} className="chain-head" x={12 + c * COLUMN} y="22">{h}</text>)}
        {drawn.map((l) => (
          <g key={`${l.from}-${l.to}`} className={`link${l.bad ? " bad" : ""}${dim(l.from, l.to)}`}>
            <path className="flow" d={l.d} strokeWidth={phone ? 2.5 + 4 * Math.min(1, l.kg / 150) : 4 + 10 * Math.min(1, l.kg / 150)} />
            {!l.bad && <path className="flow-run" d={l.d} />}
          </g>
        ))}
        {nodes.map((n) => {
          const { x, y, w, h } = place.get(n.id)!;
          const pad = phone ? 8 : 14;
          const rings = n.left === undefined ? 0 : new Set(sourcesBehind(ledger, n.id)).size;
          const pick = () => setPicked(picked === n.id ? null : n.id);
          return (
            <g
              key={n.id} className={`node ${n.clearance}${dim(n.id)}`} role="button" tabIndex={0} aria-pressed={picked === n.id}
              aria-label={`${n.title}. ${n.lines.join(". ")}. ${n.clearance === "blocked" ? "Blocked." : ""}`}
              onClick={(e) => { e.stopPropagation(); pick(); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}
            >
              <rect x={x} y={y} width={w} height={h} rx={phone ? 9 : 14} />
              {n.left !== undefined && (
                <>
                  {!phone && <LogEnd x={x + w - 25} y={y + h - 31} rings={rings} />}
                  <rect className="stock" x={x + pad} y={y + h - (phone ? 7 : 11)} width={w - 2 * pad} height={phone ? 3 : 4} rx="2" />
                  <rect className="stock-left" x={x + pad} y={y + h - (phone ? 7 : 11)} width={(w - 2 * pad) * n.left} height={phone ? 3 : 4} rx="2" />
                </>
              )}
              <foreignObject x={x + pad} y={y + (phone ? 4 : 9)} width={w - 2 * pad + 2} height={h - (phone ? 7 : 12)}>
                <div className="node-text"><strong>{n.title}</strong>{(phone ? shortLines(n) : n.lines).map((line, i) => <span key={i} className={n.left === undefined ? "" : "short"}>{line}</span>)}</div>
              </foreignObject>
            </g>
          );
        })}
        {drawn.map((l) => (
          <g key={`${l.from}-${l.to}`} className={`flow-kg${l.bad ? " bad" : ""}${dim(l.from, l.to)}`} transform={`translate(${l.x} ${l.y})`}>
            {phone ? <rect x="-20" y="-8" width="40" height="16" rx="8" /> : <rect x="-26" y="-11" width="52" height="22" rx="11" />}<text y={phone ? 3.9 : 4.5}>{formatKg(l.kg)}</text>
          </g>
        ))}
      </svg>
      </div>
    </div>
  );
}
