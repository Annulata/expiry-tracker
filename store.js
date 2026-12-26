// Saves items and photos inside this browser only. Nothing is sent anywhere.
"use strict";
const photoUrls = new Map();  // photo name -> address the page can show
const Store = (() => {
  const TYPES = ["", "food", "masala", "medicine", "other"], MAX = 5;
  let opening = null;
  const open = () => opening ||= new Promise((yes, no) => {
    const r = indexedDB.open("expiry-tracker", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("list"); r.result.createObjectStore("photos"); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; r.result.onclose = () => { opening = null; }; yes(r.result); };
    r.onerror = () => { opening = null; no(new Error("This browser won't let me save anything. If you're in a private window, open the link in a normal one.")); };
  });
  const id = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, "0")).join("");
  const validDate = t => {
    if (typeof t !== "string" || !/^\d{4}-\d\d(-\d\d)?$/.test(t)) return false;
    const [y, m, d] = t.split("-").map(Number);
    return m >= 1 && m <= 12 && (d === undefined || (d >= 1 && d <= new Date(y, m, 0).getDate()));
  };
  const GOOD = {
    name: v => typeof v === "string" && v.length <= 80, type: v => TYPES.includes(v), date: v => v === null || validDate(v),
    checked: v => typeof v === "boolean", cant: v => typeof v === "boolean", gone: v => [null, "used", "thrown", "deleted"].includes(v),
    // What the person said after removing an item. null means no answer.
    answer: v => [null, "yes", "no", "expired", "early", "other", "skip"].includes(v), goneAt: v => v === null || !isNaN(Date.parse(v))
  };
  function clean(values) {
    const out = {};
    for (const [k, v] of Object.entries(values)) { if (!GOOD[k] || !GOOD[k](v)) throw new Error(`Could not save: ${k} is not valid.`); out[k] = v; }
    return out;
  }
  // Runs one change from start to finish. If any part fails, none of it is saved.
  async function edit(work) {
    const db = await open();
    return new Promise((yes, no) => {
      const t = db.transaction(["list", "photos"], "readwrite"), list = t.objectStore("list");
      let state, extra, wrong = null;
      const get = list.get("state");
      get.onsuccess = () => {
        try { state = get.result || { rev: 0, items: [] }; extra = work(state, t.objectStore("photos")); state.rev++; list.put(state, "state"); }
        catch (e) { wrong = e; t.abort(); }
      };
      t.oncomplete = () => yes({ ...state, ...extra });
      t.onabort = t.onerror = () => no(wrong || new Error(t.error && t.error.name === "QuotaExceededError" ? "This phone is out of space, so that wasn't saved." : "That could not be saved. Please try again."));
    });
  }
  async function all() {
    const db = await open();
    return new Promise((yes, no) => {
      const t = db.transaction(["list", "photos"]), s = t.objectStore("list").get("state"), cur = t.objectStore("photos").openCursor();
      cur.onsuccess = () => { const c = cur.result; if (!c) return; if (!photoUrls.has(c.key)) photoUrls.set(c.key, URL.createObjectURL(new Blob([c.value], { type: "image/jpeg" }))); c.continue(); };
      t.oncomplete = () => yes(s.result || { rev: 0, items: [] });
      t.onabort = t.onerror = () => no(new Error("Your list could not be opened. Please reload the page."));
    });
  }
  const find = (state, key) => { const i = state.items.find(x => x.id === key); if (!i) throw new Error("That item was not found."); return i; };

  const add = values => edit(state => {
    const item = { id: "own-" + id(), name: "", type: "", date: null, checked: false, cant: false, gone: null, note: "", photos: [], needsReading: false, reading: null, added: new Date().toISOString(), ...clean(values) };
    state.items.push(item);
    return { id: item.id };
  });
  const change = (key, values) => edit(state => { Object.assign(find(state, key), clean(values)); });
  async function photo(key, blob) {
    const ref = `mine/${key}-${id()}.jpg`;
    const bytes = await blob.arrayBuffer();  // plain bytes: Safari sometimes refuses to save photo files directly
    const state = await edit((s, photos) => {
      const item = find(s, key);
      if (item.photos.length >= MAX) throw new Error(`This item already has ${MAX} photos.`);
      photos.put(bytes, ref); item.photos.push(ref); item.needsReading = true;
    });
    photoUrls.set(ref, URL.createObjectURL(blob));
    return state;
  }
  const reading = (key, r) => edit(state => {
    const item = find(state, key);
    if (r.status === "read" ? !validDate(r.expiry) : r.expiry || !r.reason) throw new Error("Could not save what I read.");
    if (r.box && !item.photos.includes(r.box.photo)) throw new Error("Could not save where the date is.");
    item.reading = { status: r.status, made: r.made, expiry: r.expiry, reason: r.reason, box: r.box, noBox: r.noBox };
    item.note = r.saw || item.note;
    // A date you have confirmed is never replaced here.
    if (!item.checked) { item.date = r.expiry; item.cant = false; }
    if (item.photos.every(p => r.looked.includes(p))) item.needsReading = false;
  });

  // Items deleted as mistakes stay hidden for a while so Undo works, then they and their photos go for good.
  const purge = () => edit((state, photos) => {
    const old = state.items.filter(i => i.gone === "deleted" && Date.now() - Date.parse(i.goneAt) > 60000);
    for (const i of old) for (const p of i.photos) photos.delete(p);
    state.items = state.items.filter(i => !old.includes(i));
  });

  async function call(path, body) {
    if (path === "/api/purge") return purge();
    if (path === "/api/items") return all();
    if (path === "/api/add") return add(body.values);
    if (path === "/api/change") return change(body.id, body.values);
    if (path === "/api/reading") return reading(body.id, body.reading);
    if (path.startsWith("/api/photo?item=")) return photo(decodeURIComponent(path.slice(16)), body);
    throw new Error("Not found.");
  }
  return { call };
})();
