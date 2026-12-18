const CACHE_NAME = "bgen-static-v1";
const APP_SHELL = [
  "./", "./index.html", "./manifest.json", "./css/style.css",
  "./js/app.js", "./js/map.js", "./js/storage.js", "./js/report.js",
  "./js/assess.js", "./js/graph.js", "./js/dashboard.js", "./js/security.js",
  "./data/sample-data.json", "./icons/icon.svg",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async path => {
      try {
        const response = await fetch(path, { cache: "reload" });
        if (response.ok || response.type === "opaque") await cache.put(path, response);
      } catch {
        // A network library may not be reachable; the app still opens without it.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("bgen-static-") && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.hostname.endsWith("tile.openstreetmap.org")) {
    event.respondWith((async () => {
      const cache = await caches.open("bgen-map-tiles-v1");
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) {
          try { await cache.put(request, response.clone()); }
          catch { /* Still return the tile if device cache space is exhausted. */ }
        }
        return response;
      } catch {
        return new Response("", { status: 503, statusText: "Tile unavailable offline" });
      }
    })());
    return;
  }
  if (url.origin !== self.location.origin && !url.hostname.includes("unpkg.com") && !url.hostname.includes("jsdelivr.net")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      if (request.mode === "navigate") return cache.match("./index.html");
      throw new Error("Resource unavailable offline");
    }
  })());
});
