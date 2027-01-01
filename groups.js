// Groups: Family, Flat, PG or any name. This is the only part that puts item names online, and only for items the person
// chose to put in a group. Their name, date, owner, "Mine" or "Shared", and shared reminder times are sent, plus the
// details the person typed when joining. Photos, boards and everything under "For me" are never sent.
"use strict";
var Groups = (() => {
  const SERVER = "https://reminders.expiry-nudge.workers.dev/v1/group";
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
  const open = () => new Promise((yes, no) => {
    const r = indexedDB.open("expiry-tracker", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("list"); r.result.createObjectStore("photos"); };
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
  });
  async function edit(work) {
    const db = await open();
    try {
      return await new Promise((yes, no) => {
        const t = db.transaction("list", "readwrite"), s = t.objectStore("list"), a = s.get("state"), b = s.get("push"), c = s.get("groups"); let out;
        c.onsuccess = () => { try {
          const gs = { list: [], me: {}, gone: [], ...c.result }, state = a.result || { rev: 0, items: [] }; out = work(gs, state, b.result || {});
          if (gs.touched) { delete gs.touched; state.rev++; s.put(state, "state"); } s.put(gs, "groups");
        } catch (e) { t.abort(); no(e); } };
        t.oncomplete = () => yes(out); t.onabort = t.onerror = () => no(t.error || new Error("storage"));
      });
    } finally { db.close(); }
  }
  class Trouble extends Error { constructor(why) { super(why); this.why = why; } }
  async function ask(body) {
    let r;
    try { r = await fetch(SERVER, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }); }
    catch (e) { throw new Trouble("offline"); }
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Trouble(d.error || "server"); return d;
  }
  // The reminder service knows this phone by a scrambled form of its random code.
  async function phoneName(p) { if (!p.on || !p.token) return ""; const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(p.token)); return btoa(String.fromCharCode(...new Uint8Array(h))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } };

  // Only checked dates are shown to a group.
  function wanted(state, rec) {
    const usual = (state.settings && state.settings.reminders) || [{ days: 5, time: "09:00" }], out = {};
    for (const i of state.items) if (i.group === rec.g && !i.gone && !i.sample && i.checked && i.date) out[i.id] = { id: i.id, n: i.estimated ? (i.name || "New item").slice(0, 62) + " (estimated date)" : (i.name || "New item").slice(0, 80), d: i.date, s: !!i.shared, r: i.shared ? Remind.forGroup(i.reminders || usual, i.date) : [] };
    return out;
  }
  const take = (rec, v) => { for (const k of ["rev", "name", "kind", "me", "creator", "people", "items", "mute"]) if (v[k] !== undefined) rec[k] = v[k]; rec.error = ""; };
  // When someone is no longer in a group, their own items stay on the phone, under "For me".
  const drop = (g, tell) => edit((gs, state) => {
    const rec = gs.list.find(r => r.g === g); if (!rec) return; gs.list = gs.list.filter(r => r !== rec); if (tell) gs.gone.push(rec.name);
    for (const i of state.items) if (i.group === g) { i.group = ""; i.shared = false; gs.touched = true; }
  });
  const update = (g, work) => edit(gs => { const rec = gs.list.find(r => r.g === g); if (rec) work(rec, gs); });

  async function one(g) {
    const { rec, want, p } = await edit((gs, state, p) => { const rec = gs.list.find(r => r.g === g); return { rec, want: rec && wanted(state, rec), p: { ...p } }; });
    if (!rec) return;
    try {
      const phone = await phoneName(p), tz = zone(), mark = [phone, tz, p.fresh || 0].join("|"), auth = { token: rec.token, g };
      if (rec.mark !== mark) { const v = await ask({ ...auth, op: "me", phone }); await update(g, r => { take(r, v); r.mark = mark; }); }
      const set = Object.values(want).filter(i => rec.sent[i.id] !== JSON.stringify(i)), del = Object.keys(rec.sent).filter(id => !want[id]);
      if (set.length || del.length) for (let k = 0; k === 0 || k < set.length; k += 100) {
        const part = set.slice(k, k + 100), d = k ? [] : del, v = await ask({ ...auth, op: "put", set: part, del: d });
        await update(g, r => { take(r, v); for (const i of part) r.sent[i.id] = JSON.stringify(i); for (const id of d) delete r.sent[id]; });
      } else { const v = await ask({ ...auth, op: "get", rev: rec.mark === mark ? rec.rev : -1 }); await update(g, r => { if (v.same) r.error = ""; else take(r, v); }); }
    } catch (e) {
      if (e.why === "not-member") await drop(g, true); else await update(g, r => { r.error = e.why || "server"; });
    }
  }
  // One thing at a time, so an older list never replaces a newer one.
  let last = Promise.resolve();
  const queue = work => { const run = last.then(work); last = run.catch(() => {}); return run; };
  const sync = () => queue(async () => { for (const r of (await info()).list) await one(r.g); });
  const info = () => edit(gs => structuredClone(gs));

  const start = (g, token, code, v, details) => edit(gs => { const rec = { g, token, code, sent: {}, mark: "" }; take(rec, v); gs.list = [...gs.list.filter(r => r.g !== g), rec]; gs.me = { ...gs.me, ...details }; });
  const create = (kind, name, details) => queue(async () => { const g = hex(16), token = hex(32), code = hex(16); await start(g, token, code, await ask({ op: "create", g, token, code, kind, name, details }), details); return g; });
  const parse = text => { const m = /join=([0-9a-f]{32})([0-9a-f]{32})(?:\.(pg|flat|family|colleagues|other))?(?![0-9a-f])/.exec(text || ""); return m && { g: m[1], code: m[2], kind: m[3] || "" }; };
  const peek = ({ g, code }) => ask({ op: "peek", g, code, token: hex(32) });
  const join = ({ g, code }, details) => queue(async () => { const token = hex(32); await start(g, token, "", await ask({ op: "join", g, code, token, details }), details); return g; });
  const act = (g, body, after) => queue(async () => {
    const rec = (await info()).list.find(r => r.g === g); if (!rec) throw new Trouble("not-member");
    const v = await ask({ token: rec.token, g, ...body }); await update(g, (r, gs) => { take(r, v); if (after) after(r, gs); });
  });
  const rename = (g, name) => act(g, { op: "rename", name });
  const removePerson = (g, person) => act(g, { op: "remove", person });
  const reset = g => { const code = hex(16); return act(g, { op: "reset", code }, r => { r.code = code; }); };
  const details = (g, d) => act(g, { op: "me", details: d }, (r, gs) => { gs.me = { ...gs.me, ...d }; });
  // Version 8.1: mute a group for this person only. The service then stops waking this phone for it.
  const mute = (g, on) => act(g, { op: "me", mute: !!on }, r => { r.mute = !!on; });
  const leave = g => queue(async () => {
    const rec = (await info()).list.find(r => r.g === g); if (!rec) return;
    try { await ask({ op: "leave", token: rec.token, g }); } catch (e) { if (e.why !== "not-member") throw e; }
    await drop(g, false);
  });
  const told = () => edit(gs => { gs.gone = []; });
  return { sync, info, create, parse, peek, join, rename, removePerson, reset, details, mute, leave, told };
})();
