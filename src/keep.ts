import { BASE } from "./site";

/** Turns on public/sw.js and hands it the files this first visit has already loaded. */
export function keepFiles() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const start = async () => {
    await navigator.serviceWorker.register(`${BASE}sw.js`);
    const store = await caches.open("kashthshield-files");
    const loaded = performance.getEntriesByType("resource").map((r) => r.name)
      .filter((name) => /^(assets|overlays|rasters)\//.test(name.slice((location.origin + BASE).length)) && name.startsWith(location.origin + BASE));
    for (const name of new Set(loaded)) if (!(await store.match(name))) await store.add(name).catch(() => {});
  };
  // After the page is done, so this never competes with the map.
  setTimeout(() => void start().catch(() => {}), 6000);
}
