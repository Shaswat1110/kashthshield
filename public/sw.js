// Keeps the app's files on the device, so a second visit doesn't wait for the server.
const STORE = "kashthshield-files";
const root = new URL(self.registration.scope).pathname;
const MOST = 80;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function keep(request, response) {
  if (!response.ok) return;
  const store = await caches.open(STORE);
  await store.put(request, response);
  const all = await store.keys();
  for (const old of all.slice(0, Math.max(0, all.length - MOST))) await store.delete(old);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(root)) return;
  const path = url.pathname.slice(root.length);
  const fresh = () => fetch(e.request).then((response) => {
    e.waitUntil(keep(url.href, response.clone()));
    return response;
  });
  // These names change whenever the content changes, so a kept file is always right.
  if (path.startsWith("assets/")) e.respondWith(caches.match(url.href).then((kept) => kept ?? fresh()));
  // These rarely change: use the kept file now and refresh it for next time.
  else if (/^(overlays|rasters)\/|\.svg$/.test(path))
    e.respondWith(caches.match(url.href).then((kept) => {
      const next = fresh();
      if (!kept) return next;
      e.waitUntil(next.catch(() => {}));
      return kept;
    }));
  // Pages and passports always come from the server.
});
