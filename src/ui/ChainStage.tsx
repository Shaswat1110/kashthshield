import { lotStatus, remainingKg } from "../batches/ledger";
import type { Farm, FarmClearance, Ledger } from "../types";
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
  detail: string;
  clearance: FarmClearance;
}

const COLUMN = 236;
const ROW = 112;
const WIDTH = 176;
const HEIGHT = 74;

/** End of a cut log. One ring for each farm that supplied it, plus the bark. */
function LogEnd({ x, y, rings }: { x: number; y: number; rings: number }) {
  return (
    <g className="log-end" transform={`translate(${x} ${y})`} aria-hidden="true">
      <ellipse rx="15" ry="14" />
      {Array.from({ length: Math.min(rings, 4) }, (_, i) => (
        <ellipse key={i} cx={-0.6 * i} cy={0.5 * i} rx={11 - i * 3} ry={10 - i * 2.8} />
      ))}
    </g>
  );
}

/** The wood's whole path: farm, raw lot, made batch, shipment. Trouble travels down the lines. */
export default function ChainStage({ farms, ledger, clearanceOf, shipmentOpen }: Props) {
  const nodes: Node[] = [];
  const links: { from: string; to: string; kg: number; bad: boolean }[] = [];
  const lots = Object.values(ledger.lots);
  const status = Object.fromEntries(lots.map((l) => [l.id, lotStatus(ledger, l.id, clearanceOf).clearance]));

  // How many processing steps lie behind a lot decides its column.
  const depth = (id: string, seen = new Set<string>()): number => {
    const lot = ledger.lots[id];
    if (!lot || lot.type === "source" || seen.has(id)) return 1;
    const next = new Set(seen).add(id);
    return 1 + Math.max(0, ...(ledger.processes[lot.processId]?.inputs.map((i) => depth(i.lotId, next)) ?? []));
  };
  const used = new Set(lots.flatMap((l) => (l.type === "source" ? [l.farmId ?? "unknown"] : [])));
  for (const farm of farms.filter((f) => used.has(f.id)))
    nodes.push({ id: `farm:${farm.id}`, column: 0, title: farm.name, detail: farm.producer, clearance: clearanceOf(farm.id) });
  if (used.has("unknown")) nodes.push({ id: "farm:unknown", column: 0, title: "Unknown origin", detail: "No farm recorded", clearance: "blocked" });

  let last = 1;
  for (const lot of lots) {
    const column = depth(lot.id);
    last = Math.max(last, column);
    nodes.push({ id: lot.id, column, title: lot.name, detail: `${formatKg(lot.kg)}, ${formatKg(Math.max(0, remainingKg(ledger, lot.id)))} left`, clearance: status[lot.id] });
    if (lot.type === "source") links.push({ from: `farm:${lot.farmId ?? "unknown"}`, to: lot.id, kg: lot.kg, bad: status[lot.id] === "blocked" });
    else for (const i of ledger.processes[lot.processId]?.inputs ?? []) links.push({ from: i.lotId, to: lot.id, kg: i.kg, bad: status[i.lotId] === "blocked" });
  }
  const total = ledger.shipment.reduce((n, i) => n + i.kg, 0);
  nodes.push({ id: "shipment", column: last + 1, title: "Shipment", detail: total ? formatKg(total) : "Empty", clearance: shipmentOpen ? "clear" : "blocked" });
  for (const item of ledger.shipment) links.push({ from: item.lotId, to: "shipment", kg: item.kg, bad: status[item.lotId] === "blocked" });

  const place = new Map<string, { x: number; y: number }>();
  const counts: number[] = [];
  for (const n of nodes) counts[n.column] = (counts[n.column] ?? 0) + 1;
  const rows = Math.max(...counts.map((c) => c ?? 0));
  const seen: number[] = [];
  for (const n of nodes) {
    const i = (seen[n.column] = (seen[n.column] ?? 0) + 1) - 1;
    place.set(n.id, { x: 12 + n.column * COLUMN, y: 40 + (i + (rows - counts[n.column]) / 2) * ROW });
  }
  const width = 24 + (last + 1) * COLUMN + WIDTH;
  const height = 40 + rows * ROW;
  const ringsOf = (id: string): number => (id.startsWith("farm:") ? 1 : id === "shipment" ? 0 : new Set(collect(ledger, id)).size);

  return (
    <div className="chain" tabIndex={0} role="region" aria-label="Path of the wood from farm to shipment">
      <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: width * 0.8, maxWidth: width * 1.25 }} role="img" aria-label={`${nodes.length} steps. The shipment is ${shipmentOpen ? "open" : "blocked"}.`}>
        <text className="chain-head" x="12" y="20">Farm</text>
        <text className="chain-head" x={12 + COLUMN} y="20">Raw wood</text>
        {last > 1 && <text className="chain-head" x={12 + 2 * COLUMN} y="20">Made from it</text>}
        <text className="chain-head" x={12 + (last + 1) * COLUMN} y="20">Going to the buyer</text>
        {links.map((l) => {
          const a = place.get(l.from);
          const b = place.get(l.to);
          if (!a || !b) return null;
          const [x1, y1, x2, y2] = [a.x + WIDTH, a.y + HEIGHT / 2, b.x, b.y + HEIGHT / 2];
          const bend = (x2 - x1) / 2;
          return (
            <path
              key={`${l.from}-${l.to}`}
              className={l.bad ? "flow bad" : "flow"}
              d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
              strokeWidth={3 + 11 * Math.min(1, l.kg / 150)}
            />
          );
        })}
        {nodes.map((n) => {
          const { x, y } = place.get(n.id)!;
          const rings = ringsOf(n.id);
          return (
            <g key={n.id} className={`node ${n.clearance}`}>
              <rect x={x} y={y} width={WIDTH} height={HEIGHT} rx={n.id === "shipment" ? 2 : 10} />
              {rings > 0 && !n.id.startsWith("farm:") && <LogEnd x={x + WIDTH - 24} y={y + HEIGHT - 22} rings={rings} />}
              <foreignObject x={x + 11} y={y + 7} width={WIDTH - 22} height={HEIGHT - 10}>
                <div className="node-text"><strong>{n.title}</strong><span>{n.detail}</span></div>
              </foreignObject>
            </g>
          );
        })}
      </svg>
      <p className="quiet chain-key">Each ring in a log end is one source of wood. A red line carries unexplained wood into everything after it.</p>
    </div>
  );
}

function collect(ledger: Ledger, id: string, seen = new Set<string>()): string[] {
  const lot = ledger.lots[id];
  if (!lot || seen.has(id)) return [];
  seen.add(id);
  if (lot.type === "source") return [lot.farmId ?? "unknown"];
  return (ledger.processes[lot.processId]?.inputs ?? []).flatMap((i) => collect(ledger, i.lotId, seen));
}
