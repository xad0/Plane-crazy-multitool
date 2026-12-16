// Offline support: pages and assets are answered from the cache while a fresh copy is fetched in the background.
const CACHE = "pc-multitool-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
      const fresh = fetch(request).then(res => { if (res.ok) cache.put(request, res.clone()); return res; }).catch(() => undefined);
      if (cached) { event.waitUntil(fresh); return cached; }
      return (await fresh) ?? (request.mode === "navigate" ? cache.match("./") : Response.error());
    }),
  );
});
