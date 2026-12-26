// Keeps a copy of the page on the phone, so it opens without internet.
// Change VERSION whenever a file below changes. The big reader files have their own copy, so they are downloaded only once.
"use strict";
const VERSION = "app-1", READER = "reader-1";
const APP = ["./", "store.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "reader/dates.js", "reader/worker.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^(app|reader)-\d+$/.test(k) && k !== VERSION && k !== READER) await caches.delete(k);
  await self.clients.claim();
})()));
// These two headers let the text reader use several processor cores.
function safe(r) {
  if (!r || r.status !== 200) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  e.respondWith((async () => {
    const key = e.request.mode === "navigate" ? scope.href : url.origin + url.pathname;
    for (const name of [VERSION, READER]) { const hit = await (await caches.open(name)).match(key); if (hit) return safe(hit); }
    return safe(await fetch(e.request));
  })());
});
