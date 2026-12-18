// Offline support. Pages come from the network first, so a new version shows up on the next open,
// and fall back to the cache when offline. Other files are answered from the cache while a fresh copy is fetched.
const CACHE = "pc-multitool-v2";
const MAX_FILES = 80;  // old hashed files from earlier versions would otherwise pile up

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function remember(cache, request, response) {
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await cache.delete(key);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async cache => {
      if (request.mode === "navigate") {
        try {
          const res = await fetch(request);
          if (res.ok) event.waitUntil(remember(cache, request, res.clone()));
          return res;
        } catch {
          return (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match("./")) ?? Response.error();
        }
      }
      const cached = await cache.match(request);
      const fresh = fetch(request).then(res => { if (res.ok) event.waitUntil(remember(cache, request, res.clone())); return res; }).catch(() => undefined);
      if (cached) { event.waitUntil(fresh); return cached; }
      return (await fresh) ?? Response.error();
    }),
  );
});
