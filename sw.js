// Keeps a copy of the page on the phone, so it opens without internet.
// Change VERSION whenever a file below changes. The big reader files have their own copy, so they are downloaded only once.
"use strict";
importScripts("groups.js", "remind.js");
const VERSION = "app-33", READER = "reader-1";
const APP = ["./", "store.js", "art.js", "squirrel.js", "qr.js", "lottie.js", "moves.js", "remind.js", "voice.js", "recover.js", "groups.js", "secret.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "logo.svg", "reader/dates.js", "reader/worker.js"];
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
// ---- Reminders ----
self.addEventListener("push", e => e.waitUntil((async () => {
  // Shared items may have changed since the app was last open, so look first. Without an answer in 8 seconds, use what's here.
  await Promise.race([Groups.sync(), new Promise(r => setTimeout(r, 8000))]).catch(() => {});
  let list; try { list = await Remind.arrived(); } catch (x) { list = [{ title: "Check your dates", body: "Something may expire soon. Tap to see your list.", tag: "check", item: "" }]; }
  for (const n of list) await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: "icon-192.png", data: { item: n.item } });
  for (const p of await self.clients.matchAll({ type: "window" })) p.postMessage({ changed: true });
  await Remind.sync().catch(() => {});  // also puts the times right if the phone has moved to another time zone
})()));
self.addEventListener("pushsubscriptionchange", e => e.waitUntil(Remind.sync({ force: true }).catch(() => {})));
self.addEventListener("notificationclick", e => {
  e.notification.close(); const item = (e.notification.data || {}).item || "";
  e.waitUntil((async () => {
    const page = (await self.clients.matchAll({ type: "window" })).find(p => !p.url.includes("preview"));
    if (page) { await page.focus(); page.postMessage({ open: item }); } else await self.clients.openWindow(self.registration.scope + (item ? "?item=" + encodeURIComponent(item) : ""));
  })());
});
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
