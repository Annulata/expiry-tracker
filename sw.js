// Keeps a copy of the page on the phone, so it opens without internet.
// Change VERSION whenever a file below changes. The big reader files have their own copy, so they are downloaded only once.
"use strict";
const VERSION = "app-3", READER = "reader-1";
const APP = ["./", "store.js", "squirrel.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "reader/dates.js", "reader/worker.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  let old = false;
  for (const k of await caches.keys()) if (/^(app|reader)-\d+$/.test(k) && k !== VERSION && k !== READER) { old = true; await caches.delete(k); }
  await self.clients.claim();
  if (!old) return;
  // Pages from version 2 on ask before reloading. Version 1 doesn't know how, so it is reloaded. Saved items are not touched.
  const pages = await self.clients.matchAll({ type: "window" }), heard = new Set(), listen = m => { if (m.data === "will-ask" && m.source) heard.add(m.source.id); };
  self.addEventListener("message", listen);
  for (const p of pages) p.postMessage("new-version");
  setTimeout(() => { for (const p of pages) if (!heard.has(p.id)) p.navigate(p.url).catch(() => {}); }, 1500);
  await new Promise(r => setTimeout(r, 1800));
})()));
self.addEventListener("message", () => {});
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
