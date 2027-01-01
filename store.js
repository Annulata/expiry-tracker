// Saves items and photos inside this browser. Nothing is sent from here. Items put in a group are sent by groups.js.
"use strict";
const photoUrls = new Map();  // photo name -> address the page can show
const Store = (() => {
  const TYPES = ["", "food", "masala", "medicine", "other"], MAX = 5;
  // "Preview onboarding" uses its own list, so it can never touch real items.
  const TEST = "expiry-tracker-test", PREVIEW = new URLSearchParams(location.search).has("preview"), NAME = PREVIEW ? TEST : "expiry-tracker";
  const BOARDS = [["medicine", "Medicine"], ["food", "Food"], ["masala", "Masala"], ["cosmetics", "Cosmetics"], ["grocery", "Grocery"]];
  const blank = () => ({ rev: 0, items: [] });
  // Lists from version 2 have a type but no boards. Nothing is removed: the type stays, and the board is added beside it.
  function upgrade(state) {
    state.boards ||= BOARDS.map(([id, name]) => ({ id, name }));
    state.settings = { who: "", first: false, reminders: [{ days: 5, time: "09:00" }], ...state.settings };
    for (const i of state.items) if (i.board === undefined) i.board = state.boards.some(b => b.id === i.type) ? i.type : "";
    return state;
  }
  let opening = null;
  const open = () => opening ||= new Promise((yes, no) => {
    const r = indexedDB.open(NAME, 1);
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
  const goodReminders = v => Array.isArray(v) && v.length <= 5 && v.every(x => Number.isInteger(x.days) && x.days >= 0 && x.days <= 4000 && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)
    && (x.unit === undefined || ["d", "w", "m"].includes(x.unit) && Number.isInteger(x.n) && x.n >= 0 && x.n <= 4000)
    && (!x.every || Array.isArray(x.every) && Number.isInteger(x.every[0]) && x.every[0] >= 1 && x.every[0] <= 999 && (["d", "w", "m"].includes(x.every[1]) || x.every[1] === "h" && Number.isInteger(x.from) && typeof x.night === "boolean"))
    // Version 7.1: v 2 marks the new choices; h is "hours before the end of the last day"; y shows months as years.
    && (x.v === undefined || x.v === 2) && (x.h === undefined || Number.isInteger(x.h) && x.h >= 1 && x.h <= 9999) && (x.y === undefined || Number.isInteger(x.y) && x.y >= 1 && x.y <= 99));
  const GOOD = {
    name: v => typeof v === "string" && v.length <= 80, type: v => TYPES.includes(v), date: v => v === null || validDate(v),
    checked: v => typeof v === "boolean", cant: v => typeof v === "boolean", gone: v => [null, "used", "thrown", "deleted"].includes(v),
    // What the person said after removing an item. null means no answer.
    answer: v => [null, "yes", "no", "expired", "early", "other", "skip"].includes(v), goneAt: v => v === null || !isNaN(Date.parse(v)),
    // The person's own note. "note" is what was read on the photo.
    memo: v => typeof v === "string" && v.length <= 200,
    board: v => typeof v === "string" && v.length <= 20,
    // "" means "For me". Otherwise the group's code, and whether everyone there is reminded.
    group: v => typeof v === "string" && /^([0-9a-f]{32})?$/.test(v), shared: v => typeof v === "boolean", estimated: v => typeof v === "boolean",
    // null means the person's usual reminders.
    reminders: v => v === null || goodReminders(v)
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
        try { state = upgrade(get.result || blank()); extra = work(state, t.objectStore("photos")); state.rev++; list.put(state, "state"); }
        catch (e) { wrong = e; t.abort(); }
      };
      t.oncomplete = () => yes({ ...state, ...extra });
      t.onabort = t.onerror = () => no(wrong || new Error(t.error && t.error.name === "QuotaExceededError" ? "There's no space left here, so that wasn't saved." : "That could not be saved. Please try again."));
    });
  }
  async function all() {
    const db = await open();
    return new Promise((yes, no) => {
      const t = db.transaction(["list", "photos"]), s = t.objectStore("list").get("state"), cur = t.objectStore("photos").openCursor();
      cur.onsuccess = () => { const c = cur.result; if (!c) return; if (!photoUrls.has(c.key)) photoUrls.set(c.key, URL.createObjectURL(new Blob([c.value], { type: "image/jpeg" }))); c.continue(); };
      t.oncomplete = () => yes(upgrade(s.result || blank()));
      t.onabort = t.onerror = () => no(new Error("Your list could not be opened. Please reload the page."));
    });
  }
  const find = (state, key) => { const i = state.items.find(x => x.id === key); if (!i) throw new Error("That item was not found."); return i; };

  const known = (state, v) => { if (v.board && !state.boards.some(b => b.id === v.board)) v.board = ""; return v; };
  // Version 7, part B: "My usual" is going away, so every item on it gets its own copy of it, once.
  // The list from before is kept as it was under "state-before-part-B". Only items with no list of their own change.
  const copyUsual = () => open().then(db => new Promise((yes, no) => {
    const t = db.transaction("list", "readwrite"), list = t.objectStore("list"), get = list.get("state"), old = list.get("state-before-part-B"); let out = { changed: 0, total: 0 };
    old.onsuccess = () => {
      const raw = get.result; if (!raw) return;
      const state = upgrade(structuredClone(raw)); out.total = state.items.length; if (state.usualCopied) { out.done = true; return; }
      if (!old.result) list.put(raw, "state-before-part-B");
      for (const i of state.items) if (i.reminders == null) { i.reminders = structuredClone(state.settings.reminders); out.changed++; }
      state.usualCopied = new Date().toISOString(); state.rev++; list.put(state, "state");
    };
    t.oncomplete = () => yes(out); t.onabort = t.onerror = () => no(t.error);
  }));
  const add = values => edit(state => {
    const item = { id: "own-" + id(), name: "", type: "", date: null, checked: false, cant: false, gone: null, note: "", photos: [], needsReading: false, reading: null, added: new Date().toISOString(), board: "", group: "", shared: false, ...known(state, clean(values)) };
    state.items.push(item);
    return { id: item.id };
  });
  const change = (key, values) => edit(state => { Object.assign(find(state, key), known(state, clean(values))); });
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

  // The onboarding sample: one pretend item that goes away after its reminder. It can't be marked used, so it is never counted.
  // Since Version 7 the person types the sample's name and date themselves, guided one box at a time.
  const sample = ({ on, name, date, board }) => edit(state => {
    state.items = state.items.filter(i => !i.sample); if (!on) return;
    const d = new Date(); d.setDate(d.getDate() + 2);
    name = typeof name === "string" && name.trim() ? name.trim().slice(0, 80) : "Sample biscuit";
    if (date !== undefined && !validDate(date)) throw new Error("Could not save: date is not valid.");
    state.items.push({ id: "sample", name, type: "food", date: date || [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"), checked: true, cant: false, gone: null, note: "", photos: [], needsReading: false, reading: null,
      added: new Date().toISOString(), board: typeof board === "string" && state.boards.some(b => b.id === board) ? board : board === "" ? "" : state.boards.some(b => b.id === "food") ? "food" : "", reminders: [], sample: Date.now() });
  });

  // An item that moved to the Secret board leaves this list at once, with its photos.
  const take = key => edit((state, photos) => { const i = find(state, key); for (const p of i.photos) photos.delete(p); state.items = state.items.filter(x => x !== i); });

  // Items deleted as mistakes stay hidden for a while so Undo works, then they and their photos go for good.
  const purge = () => edit((state, photos) => {
    const old = state.items.filter(i => i.gone === "deleted" && Date.now() - Date.parse(i.goneAt) > 60000);
    for (const i of old) for (const p of i.photos) photos.delete(p);
    state.items = state.items.filter(i => !old.includes(i));
  });

  const SETTINGS = { who: v => ["", "PG", "Flatmates", "Family", "Colleagues", "Just me"].includes(v), first: v => typeof v === "boolean", name: v => typeof v === "string" && v.length <= 40,
    picture: v => v === "" || typeof v === "string" && v.length < 90000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v), animal: v => typeof v === "string" && /^[a-z]{0,12}$/.test(v), reminders: goodReminders,
    // Version 8.1: each person's usual reminder for a board, e.g. { grocery: { mode: "repeat", n: 1, u: "w" } }. New items on that board start with it.
    weekly: v => typeof v === "boolean",
    boardRem: v => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length <= 60 && Object.entries(v).every(([k, c]) => /^[a-z0-9-]{1,40}$/.test(k) && c && ["repeat", "once"].includes(c.mode) && Number.isInteger(c.n) && c.n >= 1 && c.n <= 999 && ["h", "d", "w", "m", "y"].includes(c.u) && Object.keys(c).length === 3) };
  const settings = values => edit(state => { for (const [k, v] of Object.entries(values)) { if (!SETTINGS[k] || !SETTINGS[k](v)) throw new Error("That setting could not be saved."); state.settings[k] = v; } });
  // Deleting a board never deletes items: they move to Unsorted. Undo sends back "restore" with the same board, items and cover.
  // A cover is its own copy of a photo, so deleting an item never breaks it. The cover just replaced is kept one more change, so Undo can bring it back.
  const isCover = v => typeof v === "string" && /^cover\/[a-z0-9-]{1,40}\.jpg$/.test(v);
  const board = ({ op, id: key, name, at, items: ids, cover, bytes }) => edit((state, photos) => {
    if (op === "cover") {
      const b = state.boards.find(b => b.id === key); if (!b) throw new Error("That board was not found.");
      const before = b.cover || "";
      if (bytes) { cover = `cover/${key}-${id()}.jpg`; photos.put(bytes, cover); }
      else if (cover && !(isCover(cover) && (state.coverTrash || []).includes(cover))) throw new Error("That cover photo could not be used.");
      if (cover) b.cover = cover; else delete b.cover;
      const inUse = new Set(state.boards.map(b => b.cover).filter(Boolean));
      for (const r of state.coverTrash || []) if (!inUse.has(r) && r !== before) photos.delete(r);
      state.coverTrash = before && !inUse.has(before) ? [before] : [];
      return { cover: cover || "", before };
    }
    name = (name || "").trim().slice(0, 30);
    if (op === "add" || op === "rename" || op === "restore") {
      if (!name) throw new Error("Type a name for the board.");
      if (name.toLowerCase() === "unsorted" || state.boards.some(b => b.id !== key && b.name.toLowerCase() === name.toLowerCase())) throw new Error("You already have a board with that name.");
    }
    if (op === "add") { const b = { id: "b-" + id(), name }; state.boards.push(b); return { board: b.id }; }
    if (op === "restore") { const b = { id: key, name }; if (isCover(cover) && (state.coverTrash || []).includes(cover)) { b.cover = cover; state.coverTrash = state.coverTrash.filter(r => r !== cover); } state.boards.splice(at, 0, b); for (const i of state.items) if (ids.includes(i.id) && !i.board) i.board = key; return; }
    const n = state.boards.findIndex(b => b.id === key); if (n < 0) throw new Error("That board was not found.");
    if (op === "rename") { state.boards[n].name = name; return; }
    const moved = state.items.filter(i => i.board === key), gone = state.boards[n].cover || ""; for (const i of moved) i.board = "";
    if (gone) { for (const r of state.coverTrash || []) photos.delete(r); state.coverTrash = [gone]; }
    state.boards.splice(n, 1); return { at: n, moved: moved.map(i => i.id), cover: gone };
  });
  // Only ever empties the test list.
  async function wipeTest() {
    if (PREVIEW && opening) { (await opening).close(); opening = null; }
    await new Promise(done => { const d = indexedDB.deleteDatabase(TEST); d.onsuccess = d.onerror = d.onblocked = done; });
  }

  async function call(path, body) {
    if (path === "/api/settings") return settings(body);
    if (path === "/api/board") { const r = await board(body); if (body.op === "cover" && body.blob && r.cover) photoUrls.set(r.cover, URL.createObjectURL(body.blob)); return r; }
    if (path === "/api/take") return take(body.id);
    if (path === "/api/sample") return sample(body);
    if (path === "/api/purge") return purge();
    if (path === "/api/items") return all();
    if (path === "/api/add") return add(body.values);
    if (path === "/api/change") return change(body.id, body.values);
    if (path === "/api/reading") return reading(body.id, body.reading);
    if (path.startsWith("/api/photo?item=")) return photo(decodeURIComponent(path.slice(16)), body);
    throw new Error("Not found.");
  }
  return { call, wipeTest, copyUsual, PREVIEW };
})();
