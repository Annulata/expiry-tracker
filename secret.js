// The Secret board. Names and photos are encrypted on this phone with a random key, and that key is itself locked with the PIN,
// the fingerprint, or both. The PIN is never stored. Only each item's date and reminder times stay readable, because reminders
// must work while the board is locked. The only thing that ever leaves this phone is one half of a spare key, and only if recovery is turned on.
"use strict";
var Secret = (() => {
  const ROUNDS = 600000, bytes = n => crypto.getRandomValues(new Uint8Array(n)), text = new TextEncoder(), plain = new TextDecoder();
  let raw = null, key = null, items = [];  // only while unlocked, and only in memory
  const urls = new Map();
  class Trouble extends Error { constructor(why, more) { super(why); this.why = why; Object.assign(this, more); } }

  const open = () => new Promise((yes, no) => { const r = indexedDB.open("expiry-tracker", 1); r.onupgradeneeded = () => { r.result.createObjectStore("list"); r.result.createObjectStore("photos"); }; r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
  async function store(mode, work) {
    const db = await open();
    try { return await new Promise((yes, no) => { const t = db.transaction("list", mode), s = t.objectStore("list"); let out; const r = work(s); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => yes(out); t.onabort = t.onerror = () => no(new Trouble(t.error && t.error.name === "QuotaExceededError" ? "space" : "storage")); }); } finally { db.close(); }
  }
  const load = () => store("readonly", s => s.get("secret"));
  // Version 7, part B: Secret items on "my usual" get their own copy of it, once. Dates and reminder times sit beside the lock, so no PIN is needed.
  // The record from before is kept as it was under "secret-before-part-B".
  const copyUsual = usual => store("readwrite", s => {
    const g = s.get("secret"), was = s.get("secret-before-part-B");
    was.onsuccess = () => {
      const r = g.result; if (!r || r.usualCopied) return;
      if (!was.result) s.put(structuredClone(r), "secret-before-part-B");
      let n = 0; for (const i of r.items) if (i.reminders == null) { i.reminders = structuredClone(usual); n++; }
      r.usualCopied = new Date().toISOString(); r.usualCount = n; s.put(r, "secret");
    };
  }).then(() => { for (const i of items) if (i.reminders == null) i.reminders = structuredClone(usual); });
  const keep = rec => store("readwrite", s => { s.put(rec, "secret"); });

  const aes = r => crypto.subtle.importKey("raw", r, "AES-GCM", false, ["encrypt", "decrypt"]);
  async function shut(k, data) { const iv = bytes(12); return { iv, ct: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, data) }; }
  const opened = (k, box) => crypto.subtle.decrypt({ name: "AES-GCM", iv: box.iv }, k, box.ct);
  async function pinKey(pin, salt, rounds) {
    const base = await crypto.subtle.importKey("raw", text.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function lockWithPin(pin) { const salt = bytes(16); return { salt, rounds: ROUNDS, box: await shut(await pinKey(pin, salt, ROUNDS), raw) }; }

  // What the phone answered at each step, kept so the real reason can be shown. No names, dates or keys are in it.
  const log = []; let hid = 0;
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) hid++; });
  async function step(what, work) {
    const t = performance.now(), h = hid, say = more => { log.push({ what, ms: Math.round(performance.now() - t), hidden: hid - h, ...more }); if (log.length > 12) log.shift(); return log.at(-1); };
    try { const out = await work(); say({ ok: true, note: out && out.note || "" }); return out; }
    catch (e) { const row = say({ ok: false, name: e.why && e.name === "Error" ? e.why : e.name || "Error", text: String(e.message || "").slice(0, 200) }); throw new Trouble("finger", { row }); }
  }
  // ---- Fingerprint: the phone does the check and never gives the app the fingerprint itself ----
  // Offered on every Android phone, also when Chrome shows the "desktop site" (it then calls itself Linux). iPhones and laptops might
  // use face unlock here, so they get a PIN. If the phone says no, the person can still try: only the real check shows the real reason.
  const offerFinger = () => !!window.PublicKeyCredential && (/Android/.test(navigator.userAgent) || /Linux/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  async function canFinger() { try { return offerFinger() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } }
  async function addFinger(prf = true, lock = raw) {
    const salt = bytes(32), c = await step("add", async () => {
      const c = await navigator.credentials.create({ publicKey: { challenge: bytes(32), rp: { name: "NoExpiro" }, user: { id: bytes(16), name: "Secret board", displayName: "Secret board" }, pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, timeout: 60000, attestation: "none", ...(prf ? { extensions: { prf: { eval: { first: salt } } } } : {}) } });
      const x = c.getClientExtensionResults().prf; c.note = x && x.results ? "secret given" : x && x.enabled ? "secret only later" : "no secret"; return c;
    });
    const got = c.getClientExtensionResults().prf, out = got && got.results && got.results.first;
    // If the phone can give a secret for this fingerprint check, it locks the key. If not, a key that can't be copied out of this browser does.
    const own = out ? null : await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return { id: new Uint8Array(c.rawId), salt, own, box: await shut(own || await aes(out), lock) };
  }
  async function useFinger(f) {
    const c = await step("use", async () => {
      const c = await navigator.credentials.get({ publicKey: { challenge: bytes(32), allowCredentials: [{ type: "public-key", id: f.id, transports: ["internal"] }], userVerification: "required", timeout: 60000, ...(f.own ? {} : { extensions: { prf: { eval: { first: f.salt } } } }) } });
      if (!(new Uint8Array(c.response.authenticatorData)[32] & 4)) throw new Trouble("The phone didn't say it checked the person.");  // it must
      const got = c.getClientExtensionResults().prf; if (!f.own && !(got && got.results)) throw new Trouble("The phone gave no secret this time."); return c;
    });
    return f.own || aes(c.getClientExtensionResults().prf.results.first);
  }

  // ---- Opening and locking ----
  async function info() { const r = await load(); return r ? { set: true, mode: r.mode, finger: !!r.finger, until: r.until || 0, spare: r.spare ? r.spare.id : "", ask: r.ask || null } : { set: false }; }
  async function start(mode, pin) {
    if (await load()) throw new Trouble("exists");
    raw = bytes(32); key = await aes(raw); items = [];
    try { const finger = mode === "pin" ? null : await addFinger(); await keep({ mode, pin: await lockWithPin(pin), finger, tries: 0, until: 0, items: [] }); } catch (e) { lock(); throw e; }
  }
  async function byPin(r, pin) {
    const now = Date.now(); if (r.until > now) throw new Trouble("wait", { until: r.until });
    try { const out = new Uint8Array(await opened(await pinKey(pin, r.pin.salt, r.pin.rounds), r.pin.box)); if (r.tries) await keep({ ...r, tries: 0, until: 0 }); return out; }
    catch (e) {
      // Five tries, then a wait that doubles each time, up to an hour. It is remembered even if the app is closed.
      const tries = (r.tries || 0) + 1, until = tries >= 5 ? now + Math.min(3600000, 30000 * 2 ** (tries - 5)) : 0; await keep({ ...r, tries, until });
      throw new Trouble(until ? "wait" : "pin", { until, left: 5 - tries });
    }
  }
  // "either": a PIN or a fingerprint. "both": a PIN and a fingerprint. "pin": a PIN.
  // With "both", the fingerprint comes first and counts for two minutes.
  let proved = 0;
  const openFinger = async r => { const k = await useFinger(r.finger); return step("open", () => opened(k, r.finger.box)); };
  async function prove() { proved = 0; await openFinger(await load()); proved = Date.now(); }
  async function unlock({ pin, finger }) {
    const r = await load(); if (!r) throw new Trouble("none"); let got;
    if (r.mode === "both") { if (Date.now() - proved > 120000) await prove(); got = await byPin(r, pin || ""); proved = 0; }
    else if (finger && r.finger) got = new Uint8Array(await openFinger(r)); else got = await byPin(r, pin || "");
    await enter(got); await stopAsk();
  }
  // Forgot PIN: the fingerprint alone is enough to choose a new one.
  async function rescue() { const r = await load(); if (!r || !r.finger) throw new Trouble("finger"); const got = new Uint8Array(await openFinger(r)); await enter(got); await keep({ ...await load(), tries: 0, until: 0 }); await stopAsk(); }
  async function enter(got) {
    raw = got; key = await aes(raw); const r = await load(), list = [];
    for (const i of r.items) list.push({ ...JSON.parse(plain.decode(await opened(key, i.box))), id: i.id, date: i.date, reminders: i.reminders });
    items = list; for (const i of items) for (const p of i.photos) await show(p);
  }
  function lock() { proved = 0; if (raw) raw.fill(0); raw = key = null; items = []; for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
  async function show(p) { if (urls.has(p)) return; const box = await store("readonly", s => s.get("secret-photo|" + p)); if (box) urls.set(p, URL.createObjectURL(new Blob([await opened(key, box)], { type: "image/jpeg" }))); }

  // ---- The spare key, for a forgotten PIN ----
  const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join(""), unhex = t => new Uint8Array(t.match(/../g).map(x => parseInt(x, 16)));
  async function joined(half, away) {
    const base = await crypto.subtle.importKey("raw", new Uint8Array([...half, ...away]), "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: text.encode("expiry-tracker spare key") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  // The new spare key waits as "next" until the service has its half. The half that goes away is never written down here.
  async function cutSpare(id = hex(bytes(32))) { must(); const half = bytes(32), away = bytes(32), next = { id, half, box: await shut(await joined(half, away), raw) }; await keep({ ...await load(), next }); return { id, away: hex(away) }; }
  async function useSpare(id) { const { next, ...r } = await load(); if (!next || next.id !== id) throw new Trouble("lost"); const old = r.spare && r.spare.id !== id ? r.spare.id : ""; await keep({ ...r, spare: next, ask: null }); return old; }
  async function dropSpare() { const { next, spare, ask, ...r } = await load(); await keep(r); }
  async function setAsk(ask) { const r = await load(); if (r) await keep({ ...r, ask }); }
  // Opening the board in the normal way stops a reset that someone else may have asked for.
  let stopped = false;
  async function stopAsk() { const r = await load(); if (!r.ask) return; stopped = true; await Recover.cancel(r.spare.id); }
  async function openSpare(away) {
    // If the last exchange of halves was cut off, the service may already hold the newer one.
    const r = await load(), fits = s => joined(s.half, unhex(away)).then(k => opened(k, s.box)); await enter(new Uint8Array(await fits(r.spare).catch(e => { if (r.next && r.next.id === r.spare.id) return fits(r.next); throw e; })));
    // If the fingerprint was needed as well, it may be what stopped working, so the new PIN opens it alone.
    const now = await load(); await keep({ ...now, tries: 0, until: 0, ...(now.mode === "both" ? { mode: "pin", finger: null } : {}) });
  }

  // ---- Items ----
  const must = () => { if (!key) throw new Trouble("locked"); };
  async function put(item) {
    must(); const { id, date, reminders, ...hidden } = item, box = await shut(key, text.encode(JSON.stringify(hidden)));
    const r = await load(), row = { id, date, reminders, off: !!item.gone, box }, at = r.items.findIndex(i => i.id === id); if (at < 0) r.items.push(row); else r.items[at] = row; await keep(r);
    const k = items.findIndex(i => i.id === id); if (k < 0) items.push(item); else items[k] = item;
  }
  const code = () => [...bytes(8)].map(b => b.toString(16).padStart(2, "0")).join("");
  async function add({ name, date, reminders, note, memo, estimated }, blobs) {
    must(); const photos = [];
    try { for (const b of blobs) { const p = code(), box = await shut(key, await b.arrayBuffer()); await store("readwrite", s => { s.put(box, "secret-photo|" + p); }); photos.push(p); await show(p); } }
    catch (e) { await store("readwrite", s => { for (const p of photos) s.delete("secret-photo|" + p); }).catch(() => {}); throw e; }
    const item = { id: code(), name, date, reminders, note: note || "", memo: memo || "", ...(estimated ? { estimated: true } : {}), photos, gone: null, added: new Date().toISOString() }; await put(item); return item.id;
  }
  const change = (id, values) => put({ ...items.find(i => i.id === id), ...values });
  async function remove(id) {
    must(); const item = items.find(i => i.id === id), r = await load(); r.items = r.items.filter(i => i.id !== id); await keep(r);
    await store("readwrite", s => { for (const p of item.photos) s.delete("secret-photo|" + p); }); items = items.filter(i => i !== item); for (const p of item.photos) { URL.revokeObjectURL(urls.get(p)); urls.delete(p); }
  }
  async function newPin(pin) { must(); const p = await lockWithPin(pin); await keep({ ...await load(), pin: p, tries: 0, until: 0 }); }
  async function newMode(mode) { must(); const r = await load(), finger = mode === "pin" ? null : r.finger || await addFinger(); await keep({ ...await load(), mode, finger }); }
  async function erase() { lock(); await store("readwrite", s => { s.delete("secret"); s.delete(IDBKeyRange.bound("secret-photo|", "secret-photo|\uffff")); }); }
  // The guided test uses a throwaway fingerprint key. It never touches the board, except "board", which only checks that it would open.
  let trial = null;
  async function test(part) {
    if (part === "add" || part === "simple") { trial = null; trial = await addFinger(part === "add", bytes(32)); }
    else if (part === "use") { const k = await useFinger(trial); await step("open", () => opened(k, trial.box)); }
    else { const r = await load(); await openFinger(r); }
  }
  return { copyUsual, cutSpare, useSpare, dropSpare, setAsk, openSpare, wasStopped: () => { const s = stopped; stopped = false; return s; }, log, test, prove, info, canFinger, offerFinger, start, unlock, rescue, lock, add, change, remove, newPin, newMode, erase, list: () => items, photo: p => urls.get(p) || "", isOpen: () => !!key };
})();
