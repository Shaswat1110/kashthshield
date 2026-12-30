import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const STEP = 1.35;
const MOST = 2.5;

/**
 * Zoom for a drawing inside a scrolling frame. Scale "fit" shows all of it.
 * Works with buttons, the keys + - 0, Ctrl and the mouse wheel, a trackpad or finger pinch, and dragging with the mouse.
 */
export function useZoom(fit: number, active: boolean) {
  const view = useRef<HTMLDivElement>(null);
  /** How much larger than "fit". It stays when the window changes size. */
  const [zoom, setZoom] = useState(1);
  const most = Math.max(1, MOST / fit);
  const now = useRef({ zoom, most });
  now.current = { zoom, most };
  /** The spot of the drawing that must stay where it is on the screen. */
  const hold = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null);
  const frame = useRef(0);

  const zoomTo = useCallback((next: number, at?: { x: number; y: number }) => {
    const box = view.current;
    const drawing = box?.querySelector("svg")?.getBoundingClientRect();
    if (!box || !drawing) return;
    const edge = box.getBoundingClientRect();
    const { x, y } = at ?? { x: edge.left + box.clientWidth / 2, y: edge.top + box.clientHeight / 2 };
    hold.current = { fx: (x - drawing.left) / drawing.width, fy: (y - drawing.top) / drawing.height, x, y };
    setZoom(Math.min(now.current.most, Math.max(1, next)));
  }, []);

  useLayoutEffect(() => {
    const box = view.current;
    const drawing = box?.querySelector("svg")?.getBoundingClientRect();
    if (!box || !drawing || !hold.current) return;
    const { fx, fy, x, y } = hold.current;
    box.scrollLeft += drawing.left + fx * drawing.width - x;
    box.scrollTop += drawing.top + fy * drawing.height - y;
    hold.current = null;
  }, [zoom]);

  /** Glides to the new size, for the buttons and keys. */
  const glide = useCallback((goal: number) => {
    cancelAnimationFrame(frame.current);
    const from = now.current.zoom;
    const to = Math.min(now.current.most, Math.max(1, goal));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return zoomTo(to);
    const start = performance.now();
    const move = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / 260));
      zoomTo(from * (to / from) ** (1 - (1 - t) ** 3));
      if (t < 1) frame.current = requestAnimationFrame(move);
    };
    frame.current = requestAnimationFrame(move);
  }, [zoomTo]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    const box = view.current;
    if (!box || !active) return;
    const stop = new AbortController();
    const on = { signal: stop.signal };
    const mustStop = { signal: stop.signal, passive: false };

    box.addEventListener("wheel", (e) => {
      if (!e.ctrlKey && !e.metaKey) return; // a plain wheel scrolls
      e.preventDefault();
      cancelAnimationFrame(frame.current);
      zoomTo(now.current.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 160), { x: e.clientX, y: e.clientY });
    }, mustStop);

    let pinch: { gap: number; zoom: number } | null = null;
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    box.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      cancelAnimationFrame(frame.current);
      pinch = { gap: spread(e.touches), zoom: now.current.zoom };
    }, mustStop);
    box.addEventListener("touchmove", (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      zoomTo((pinch.zoom * spread(e.touches)) / pinch.gap, { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
    }, mustStop);
    for (const end of ["touchend", "touchcancel"] as const) box.addEventListener(end, () => { pinch = null; }, on);

    // Drag with the mouse. A drag must not also count as a click on a box.
    let drag: { x: number; y: number; left: number; top: number; moved: boolean } | null = null;
    box.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button === 0 && now.current.zoom > 1.001) drag = { x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
    }, on);
    addEventListener("pointermove", (e) => {
      if (!drag) return;
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      box.classList.add("dragging");
      box.scrollTo(drag.left - dx, drag.top - dy);
    }, on);
    addEventListener("pointerup", () => {
      if (drag?.moved) {
        const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
        addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => removeEventListener("click", swallow, true));
      }
      drag = null;
      box.classList.remove("dragging");
    }, on);
    return () => stop.abort();
  }, [active, zoomTo]);

  const onKeyDown = (e: { key: string; ctrlKey: boolean; metaKey: boolean; preventDefault: () => void }) => {
    if (e.ctrlKey || e.metaKey) return; // the browser's own zoom
    const goal = e.key === "+" || e.key === "=" ? zoom * STEP : e.key === "-" ? zoom / STEP : e.key === "0" ? 1 : null;
    if (goal === null) return;
    e.preventDefault();
    glide(goal);
  };
  return {
    view, zoom, onKeyDown,
    canGrow: zoom < most - 0.001,
    canShrink: zoom > 1.001,
    grow: () => glide(zoom * STEP),
    shrink: () => glide(zoom / STEP),
    reset: () => glide(1),
  };
}
