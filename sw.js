// Service worker: makes the page work offline and keeps updates clean.
// Network first: every file is asked fresh from the server (a cheap "has it changed?" check),
// so after an update the page never mixes new and old cached files. When there is no network,
// the last copy of each file is used instead. Only files of this site are handled; the weather
// and place-search requests go straight to their servers (the app keeps the last forecast itself).
const CACHE = "sufferometer";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req.url, { cache: "no-cache", credentials: "same-origin" });
      if (res.ok) (await caches.open(CACHE)).put(req.url, res.clone());
      return res;
    } catch (err) {
      const hit = await caches.match(req.url);
      if (hit) return hit;
      throw err;
    }
  })());
});
