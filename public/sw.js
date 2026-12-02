/* Reps service worker. The build replaces __BUILDID__. */
const CACHE = "reps-__BUILDID__";

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      let files = [];
      try {
        const response = await fetch("./precache.json", { cache: "no-store" });
        files = await response.json();
      } catch {
        files = ["./"];
      }
      await cache.addAll(files);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

function scopePath() {
  const scope = self.registration && self.registration.scope
    ? self.registration.scope
    : new URL("./", self.location).href;
  return new URL(scope).pathname;
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.method !== "GET") return;
  const scope = scopePath();
  const scopeRoot = scope.endsWith("/") ? scope.slice(0, -1) : scope;
  if (url.pathname !== scopeRoot && !url.pathname.startsWith(scope)) return;

  if (event.request.mode === "navigate") {
    event.respondWith(networkFirst(event.request));
    return;
  }

  event.respondWith(cacheFirst(event.request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const url = new URL(request.url);
    const withSlash = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
    const root = scopePath();
    return (await cache.match(withSlash)) || (await cache.match(`${withSlash}index.html`)) || (await cache.match(root));
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}
