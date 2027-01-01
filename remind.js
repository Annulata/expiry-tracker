// Works out which reminders are due, and asks the reminder service to wake this phone at those times.
// This file sends only the phone's notification address, a random code, the time zone and the reminder times.
// The wake-up signal is empty, and the item's name is filled in here, on the phone. (Groups have their own file: groups.js.)
"use strict";
// A reminder is {days, time}: that many days before the last day. unit "m" with n means whole months before instead.
// every: [2, "w"] repeats it every 2 weeks (d, w or m) until the last day. Days are counted in UTC so clock changes can't move them.
var Steps = (() => {
  const D = 86400000, last = t => { const [y, m, d] = t.split("-").map(Number); return d ? Date.UTC(y, m - 1, d) : Date.UTC(y, m, 0); };
  // The 31st becomes the 30th, 29th or 28th in shorter months.
  const months = (t, n) => { const a = new Date(t), y = a.getUTCFullYear(), m = a.getUTCMonth() + n; return Date.UTC(y, m, Math.min(a.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())); };
  const first = (x, date) => x.unit === "m" ? Math.round((last(date) - months(last(date), -x.n)) / D) : x.days;
  // Every day it falls on, as days before the last day, from "from" days before onwards.
  function all(x, date, from = Infinity, most = 60) {
    const end = last(date), start = end - first(x, date) * D, out = []; if (!x.every) return [first(x, date)];
    const [n, u] = x.every;
    for (let k = 0; k < 5000 && out.length < most; k++) { const at = u === "m" ? months(start, k * n) : start + k * n * (u === "w" ? 7 : 1) * D; if (at > end) break; const before = Math.round((end - at) / D); if (before <= from) out.push(before); }
    return out;
  }
  return { all, first, last };
})();
var Remind = (() => {
  const SERVER = "https://reminders.expiry-nudge.workers.dev/v1", KEY = "BJmZfDwoylUKcYM8KCshRSurE5DmrIyGxVC7QWkTM814wg_RIXUaXFGXwcLWK57xlb7iKcaae8sSaUgvyogbg5I";
  const DAY = 864e5, EARLY = 120000, USUAL = [{ days: 5, time: "09:00" }];
  const inPage = typeof window !== "undefined";

  // ---- The same storage the list uses ----
  const open = () => new Promise((yes, no) => {
    const r = indexedDB.open("expiry-tracker", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("list"); r.result.createObjectStore("photos"); };
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
  });
  // Reads the list, and changes only the "push" record beside it. The one exception is taking the onboarding sample away.
  async function edit(work) {
    const db = await open();
    try {
      return await new Promise((yes, no) => {
        const t = db.transaction("list", "readwrite"), s = t.objectStore("list"), a = s.get("state"), b = s.get("push"), c = s.get("groups"), d = s.get("secret"); let out;
        d.onsuccess = () => { try { const p = { on: false, token: "", plan: [], done: {}, ...b.result }; const list = a.result || { items: [] }; list.groups = (c.result && c.result.list) || []; list.secret = (d.result && d.result.items) || []; out = work(p, list); delete list.groups; delete list.secret;
          if (p.touched) { delete p.touched; list.rev++; s.put(list, "state"); } s.put(p, "push"); } catch (e) { t.abort(); no(e); } };
        t.oncomplete = () => yes(out); t.onabort = t.onerror = () => no(t.error || new Error("storage"));
      });
    } finally { db.close(); }
  }
  const info = () => edit(p => ({ ...p }));

  // ---- What is due, and when ----
  // A month-only date lasts to the end of that month.
  function lastDay(date) { const [y, m, d] = date.split("-").map(Number); return d ? new Date(y, m - 1, d) : new Date(y, m, 0); }
  // Version 7.1: a repeat every few hours: {every: [n, "h"], from, night}. It counts from "from" (when it was saved) and stops at the end of
  // the last day. With "night" on, the hours from 10 PM to 8 AM don't count: the clock stops at 10 PM and starts again at 8 AM.
  const NIGHT = 22, MORNING = 8;
  const wake = t => { const d = new Date(t), h = d.getHours(); if (h >= NIGHT) { d.setDate(d.getDate() + 1); d.setHours(MORNING, 0, 0, 0); return d.getTime(); } if (h < MORNING) { d.setHours(MORNING, 0, 0, 0); return d.getTime(); } return t; };
  const awake = (t, ms) => { t = wake(t); for (let k = 0; k < 100000; k++) { const d = new Date(t); d.setHours(NIGHT, 0, 0, 0); const room = d.getTime() - t; if (ms < room) return t + ms; ms -= room; t = wake(d.getTime()); if (ms === 0) return t; } return Infinity; };
  const hourly = x => x.every && x.every[1] === "h";
  const endOf = date => { const e = lastDay(date); return new Date(e.getFullYear(), e.getMonth(), e.getDate() + 1).getTime(); };
  function hours(x, date, after = -Infinity, most = Infinity) {
    const end = endOf(date), step = x.every[0] * 3600000, out = []; let t = x.from;
    for (let k = 0; k < 100000 && out.length < most; k++) { t = x.night ? awake(t, step) : t + step; if (t > end) break; if (t > after) out.push(t); }
    return out;
  }
  // The moments a list of reminders falls on, on this phone's clock, from three days ago onwards. A long repeat gives its next 60
  // (every few hours: the next 200); more are added every time one arrives.
  function moments(list, date) {
    const e = lastDay(date), n = new Date(), left = Math.round((Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / DAY), out = [];
    for (const x of list) {
      if (hourly(x)) { for (const t of hours(x, date, Date.now() - 3 * DAY, 200)) out.push({ days: "h" + t, time: "", t }); continue; }
      const [h, m] = x.time.split(":").map(Number); for (const days of Steps.all(x, date, left + 3)) out.push({ days, time: x.time, t: new Date(e.getFullYear(), e.getMonth(), e.getDate() - days, h, m).getTime() });
    }
    return out;
  }
  // Every reminder still to come, with no limit: what the reminder map and its total show. It is the same list the notifications come from.
  function schedule(list, date, now = Date.now()) {
    const e = lastDay(date), out = [];
    for (const x of list) {
      if (hourly(x)) { out.push(...hours(x, date, now)); continue; }
      const [h, m] = x.time.split(":").map(Number); for (const days of Steps.all(x, date, Infinity, 100000)) { const t = new Date(e.getFullYear(), e.getMonth(), e.getDate() - days, h, m).getTime(); if (t > now) out.push(t); }
    }
    return out.sort((a, b) => a - b);
  }
  const next = (list, date, now = Date.now()) => { const t = moments(list, date).map(x => x.t).filter(t => t > now); return t.length ? Math.min(...t) : 0; };
  // What a group needs: whole days before, the time, and the repeat.
  const forGroup = (list, date) => list.filter(x => !hourly(x)).map(x => ({ days: Steps.first(x, date), time: x.time, ...(x.every ? { every: x.every } : {}) }));
  function entries(state) {
    const usual = (state.settings && state.settings.reminders) || USUAL, out = new Map();
    for (const i of state.items) {
      if (i.gone || i.sample || !i.checked || !i.date) continue;  // only dates the person has confirmed
      for (const { days, time, t } of moments(i.reminders || usual, i.date)) {
        const key = [i.id, i.date, days, time].join("|");
        const group = i.shared && state.groups.find(g => g.g === i.group);
        // Once a group has a shared item, the group's own times wake every phone, this one too.
        // A muted group no longer wakes this phone, so this phone reminds its own person about their own shared items.
        out.set(key, { key, id: i.id, via: !!(group && group.sent[i.id] && !group.mute), t });
      }
    }
    // The Secret board gives only a date and times. Its names are locked, and this file can't read them.
    for (const i of state.secret) if (i.date && !i.off) {
      for (const { days, time, t } of moments(i.reminders || usual, i.date)) { const key = ["s", i.id, i.date, days, time].join("|"); out.set(key, { key, id: "s|" + i.id, t }); }
    }
    // What others share with this person.
    for (const g of state.groups) if (!g.mute) for (const i of g.items || []) if (i.s && i.o !== g.me) {
      const id = ["g", g.g, i.id].join("|");
      for (const { days, time, t } of moments(i.r, i.d)) { const key = [id, i.d, days, time].join("|"); out.set(key, { key, id, via: true, t }); }
    }
    // Version 8.1: the weekly summary, Sundays at 6 PM, if the person turned it on. Only the time goes online; the names are filled in here.
    if (state.settings && state.settings.weekly) for (const t of sundays()) out.set("w|" + t, { key: "w|" + t, id: "weekly", t });
    return out;
  }
  function sundays(now = Date.now()) {
    const d = new Date(now), first = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (7 - d.getDay()) % 7, 18, 0).getTime(), a = first > now ? first : first + 7 * DAY;
    return [a, new Date(new Date(a).setDate(new Date(a).getDate() + 7)).getTime()];
  }
  // What expires in the next 7 days: own items, items others share (not muted groups), and secret items without their names.
  function weekList(state) {
    const left = date => { const e = lastDay(date), n = new Date(); return Math.round((Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / DAY); }, out = [];
    for (const i of state.items) if (!i.gone && !i.sample && i.checked && i.date) out.push({ name: i.name || "An item", date: i.date });
    for (const g of state.groups) if (!g.mute) for (const i of g.items || []) if (i.s && i.o !== g.me) out.push({ name: i.n, date: i.d });
    for (const i of state.secret) if (i.date && !i.off) out.push({ name: "A secret item", date: i.date });
    return out.filter(x => { const k = left(x.date); return k >= 0 && k <= 7; }).sort((a, b) => lastDay(a.date) - lastDay(b.date));
  }
  // An item of this person's, or one shared with them.
  function find(state, id) {
    if (id.startsWith("s|")) { const i = state.secret.find(x => "s|" + x.id === id); return i && { id, name: "A secret item", date: i.date }; }
    if (!id.startsWith("g|")) return state.items.find(i => i.id === id);
    const [, g, iid] = id.split("|"), group = state.groups.find(x => x.g === g), i = group && group.items.find(x => x.id === iid); return i && { id, name: i.n, date: i.d, group: group.name };
  }
  // Keeps reminders still to come, plus any that are due but haven't been shown yet.
  function plan(p, state, now) {
    const all = entries(state), keep = new Map();
    for (const [k, t] of Object.entries(p.done)) if (t < now - 3 * DAY) delete p.done[k];
    for (const e of p.plan) if (e.t <= now && e.t > now - 2 * DAY && all.has(e.key) && !p.done[e.key]) keep.set(e.key, e);
    for (const e of all.values()) if (e.t > now && !p.done[e.key]) keep.set(e.key, e);
    p.plan = [...keep.values()];
  }
  function words(item) {
    const e = lastDay(item.date), n = new Date(), days = Math.round((Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / DAY);
    const s = k => k + (k === 1 ? " day" : " days");
    return (item.name || "An item") + (item.estimated ? " (estimated date)" : "") + (days < 0 ? ` expired ${s(-days)} ago` : days === 0 ? " expires today" : days === 1 ? " expires tomorrow" : ` expires in ${s(days)}`);
  }
  // Called in the background when a signal arrives. Returns the notifications to show.
  const arrived = () => edit((p, state) => {
    const now = Date.now(), out = [], all = entries(state), open = p.plan.filter(e => all.has(e.key) && !p.done[e.key]);
    // Something shared since this phone last looked: it's in the group's list, but not in this phone's plan yet.
    for (const e of all.values()) if (e.via && e.t <= now + 3000 && e.t > now - 600000 && !p.done[e.key] && !open.some(o => o.key === e.key)) open.push(e);
    let due = open.filter(e => e.t <= now + 3000);
    // Each reminder waits for its own signal. Only if nothing at all is due yet is this phone's clock a little slow: then the next one is meant.
    if (!due.length && !(p.test && now >= p.test - 60000)) { const next = Math.min(...open.map(e => e.t)); if (next <= now + EARLY) due = open.filter(e => e.t === next); }
    p.got = now;
    for (const e of due) p.done[e.key] = e.t;
    p.plan = open.filter(e => !p.done[e.key]);
    if (due.some(e => e.id === "weekly")) { const w = weekList(state); out.push(w.length ? { title: `This week: ${w.length === 1 ? "1 item expires" : w.length + " items expire"}`, body: w.slice(0, 5).map(words).join("\n") + (w.length > 5 ? `\nand ${w.length - 5} more` : ""), tag: "weekly", item: "" } : { title: "Nothing expires this week", body: "Nice! I'll keep watching.", tag: "weekly", item: "" }); }
    const list = [...new Set(due.filter(e => e.id !== "weekly").map(e => e.id))].map(id => find(state, id)).filter(Boolean).sort((a, b) => lastDay(a.date) - lastDay(b.date));
    if (list.length === 1) out.push({ title: words(list[0]), body: list[0].group && list[0].id.startsWith("g|") ? `Shared in ${list[0].group}. Tap to see it.` : "Tap to see it.", tag: "item-" + list[0].id, item: list[0].id });
    else if (list.length) out.push({ title: `${list.length} items need a look`, body: list.slice(0, 5).map(words).join("\n") + (list.length > 5 ? `\nand ${list.length - 5} more` : ""), tag: "items-" + now, item: "" });
    // A real reminder that lands just before the test must not be mistaken for it.
    if (p.test && now >= p.test - (list.length ? 0 : 60000)) { p.test = 0; p.tested = now; const toy = p.sample && state.items.find(i => i.sample); 
      if (p.sample) { p.sample = false; p.sampled = true; state.items = state.items.filter(i => !i.sample); p.touched = true; out.push({ title: toy ? words(toy) : "Your dummy item", body: "This is how I'll remind you. Open NoExpiro to tell me it arrived.", tag: "sample", item: "" }); }
      else out.push({ title: "The test worked!", body: "Reminders can reach you here, even when the app is closed.", tag: "test", item: "" }); }
    // Browsers insist that every signal shows something.
    if (!out.length) out.push({ title: "Nothing to do", body: "A reminder was due, but it's no longer needed.", tag: "none", item: "" });
    return out;
  });

  // ---- Talking to the reminder service ----
  class Trouble extends Error { constructor(why) { super(why); this.why = why; } }
  async function ask(body) {
    let r;
    try { r = await fetch(SERVER, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true, credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }); }
    catch (e) { throw new Trouble("offline"); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Trouble(d.error === "unknown-push-service" ? "browser" : r.status === 429 ? "busy" : "server");
    return d;
  }
  const registration = () => inPage ? navigator.serviceWorker.ready : Promise.resolve(self.registration);
  async function address(fresh) {
    const push = (await registration()).pushManager; let sub = await push.getSubscription();
    if (sub && fresh) { await sub.unsubscribe(); sub = null; }
    if (!sub) try { sub = await Promise.race([push.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(KEY.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)) }), new Promise((_, no) => setTimeout(no, 45000, new Trouble("slow")))]); }
      catch (e) { throw e.why ? e : new Trouble(e.name === "NotAllowedError" ? "blocked" : inPage && !navigator.onLine ? "offline" : "address"); }
    return sub.endpoint;
  }
  async function send({ test = false, force = false, sample = false } = {}) {
    const now = Date.now(), p = await edit((p, state) => { plan(p, state, now); return { ...p }; });
    if (!p.on) return;
    try {
      if (Notification.permission !== "granted") throw new Trouble("blocked");
      const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } })();
      const times = [...new Set(p.plan.filter(e => !e.via).map(e => e.t))].filter(t => t > now - 50000).sort((a, b) => a - b).slice(0, 1000);
      let endpoint = await address(), sig = endpoint + tz + times.join();
      if (!test && !force && !p.error && sig === p.sent && now - p.sentAt < DAY) return;
      let r = await ask({ op: "sync", token: p.token, endpoint, times, test, tz });
      if (r.dead) { endpoint = await address(true); sig = endpoint + tz + times.join(); r = await ask({ op: "sync", token: p.token, endpoint, times, test, tz }); if (r.dead) throw new Trouble("address"); }
      await edit(q => { q.sent = sig; q.sentAt = now; q.error = ""; if (r.fresh) q.fresh = (q.fresh || 0) + 1; if (test) { q.test = r.test; q.tested = 0; q.sample = sample; } });
    } catch (e) { const why = e.why || "server"; await edit(q => { q.error = why; }); if (test || force) throw e; }
  }
  // One at a time, so an older list can never replace a newer one.
  let line = Promise.resolve();
  const sync = how => { const run = line.then(() => send(how)); line = run.catch(() => {}); return run; };

  async function turnOn() {
    await edit(p => { p.on = true; p.error = ""; p.token ||= [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join(""); });
    try { await sync({ force: true }); } catch (e) { await edit(p => { p.on = false; }); throw e; }
  }
  async function turnOff() {
    const p = await edit(p => { const old = { ...p }; Object.assign(p, { on: false, token: "", sent: "", test: 0, tested: 0, sample: false, error: "" }); return old; });
    await line;
    // Removing the address on the phone is enough by itself: the service then finds it gone and forgets it.
    const sub = await (await registration()).pushManager.getSubscription(); if (sub) await sub.unsubscribe();
    if (p.token) await ask({ op: "delete", token: p.token }).catch(() => {});
  }
  const status = async () => { const p = await info(); return p.on ? ask({ op: "status", token: p.token }) : null; };
  return { next, forGroup, arrived, sync, turnOn, turnOff, status, info, schedule, awake, wake, endOf, NIGHT, MORNING };
})();
