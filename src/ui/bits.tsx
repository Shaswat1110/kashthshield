import type { CSSProperties, ReactNode } from "react";

/** Small line icons, drawn on a 24 x 24 grid. */
const PATHS = {
  home: "M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6",
  back: "M19 12H5M11 6l-6 6 6 6",
  next: "M5 12h14M13 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 4L2.8 19.5h18.4zM12 10v4M12 16.8v.2",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z",
  farm: "M12 21v-7M12 14c-4 0-6.5-2.4-6.5-5.500S8.200 3 12 3s6.500 2.400 6.500 5.500S16 14 12 14zM5 21h14",
  wood: "M7.500 6h10M7.500 18h10M7.500 6C5.600 6 4 8.700 4 12s1.600 6 3.500 6S11 15.300 11 12 9.400 6 7.500 6zM17.500 6c1.900 0 3.500 2.700 3.500 6s-1.600 6-3.500 6M7.500 10.500v3",
  truck: "M2.500 6.500h11v10h-11zM13.500 10h4l3.500 3.500v3h-7.500M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  play: "M8 5.500v13l10.500-6.500z",
  close: "M6 6l12 12M18 6L6 18",
  edit: "M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500",
  trash: "M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7",
  download: "M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500M20 14v6h-6v-1",
  help: "M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17zM9.500 9.500a2.500 2.500 0 1 1 3.600 2.300c-.8.4-1.100.9-1.100 1.700M12 16.300v.2",
  map: "M9 4L3.500 6.500V20L9 17.500l6 2.500 5.500-2.500V4L15 6.500zM9 4v13.500M15 6.500V20",
  carve: "M4 20l7-7M9.500 11.500L17 4l3 3-7.500 7.500zM4 20l1-3M4 20l3-1",
  undo: "M8.500 5L4 9.500 8.500 14M4 9.500h10a5.500 5.500 0 0 1 0 11h-3",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={PATHS[name]} /></svg>
);

/** The checkpoint gate at the end of the wood's road. The arm lifts when the shipment may go. */
export const Barrier = ({ open }: { open: boolean }) => (
  <svg className={open ? "barrier up" : "barrier"} viewBox="0 0 96 72" width="96" height="72" aria-hidden="true">
    <path className="barrier-road" d="M4 66h88" />
    <g className="barrier-arm">
      <rect x="18" y="33" width="72" height="9" rx="4.500" />
      <path d="M32 33l-6 9M46 33l-6 9M60 33l-6 9M74 33l-6 9M87 34l-5 8" />
    </g>
    <rect className="barrier-post" x="10" y="28" width="14" height="38" rx="4" />
    <circle className="barrier-light" cx="17" cy="37.500" r="3.500" />
  </svg>
);

/** Growing rings, shown while the maps are being read. */
export const Rings = ({ children }: { children: ReactNode }) => (
  <p className="rings" role="status">
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">{[6, 12, 18].map((r, i) => <circle key={r} cx="24" cy="24" r={r} style={{ "--i": i } as CSSProperties} />)}</svg>
    {children}
  </p>
);

/** How much of a lot is used, as a bar. */
export const UsedBar = ({ left, total }: { left: number; total: number }) => (
  <span className="used" aria-hidden="true"><span style={{ width: `${total > 0 ? (100 * left) / total : 0}%` }} /></span>
);
