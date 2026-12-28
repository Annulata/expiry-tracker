// "Forgot PIN" for the Secret board. The board's key is locked with a spare key cut in two: one half stays on this phone beside the
// locked board, the other goes to the reminder service, which gives it back only to the same Google account, a day after it is asked.
// Google never sees the board or either half. The service never sees the board, the PIN, an email address or this phone's half.
"use strict";
var Recover = (() => {
  // The app's public name at Google. It is not a secret.
  const GOOGLE_ID = "";
  const SERVER = "https://reminders.expiry-nudge.workers.dev/v1/spare", SIGN_IN = "https://accounts.google.com/o/oauth2/v2/auth", TRIP = "expiry-tracker-google";
  class Trouble extends Error { constructor(why) { super(why); this.why = why; } }
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
  async function ask(id, op, more) {
    let r; try { r = await fetch(SERVER, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: id, op, ...more }), credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined }); } catch (e) { throw new Trouble("offline"); }
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Trouble(d.error || "server"); return d;
  }
  // Leaves for Google's own page, which comes back here with a signed note saying which account it was. Only "openid" is asked for: no name, no email.
  function leave(kind, id, nonce) {
    const state = hex(16); localStorage.setItem(TRIP, JSON.stringify({ kind, id, state, at: Date.now() }));
    location.assign(SIGN_IN + "?" + new URLSearchParams({ client_id: GOOGLE_ID, redirect_uri: new URL("./", location.href).href, response_type: "id_token", scope: "openid", prompt: "select_account", nonce, state }));
  }
  // While the board is open: cut a new spare key and send off one half. It counts only once Google has answered.
  async function turnOn() { const s = await Secret.cutSpare(), r = await ask(s.id, "start", { half: s.away }); leave("on", s.id, r.nonce); }
  async function forgot() { const s = (await Secret.info()).spare; if (!s) throw new Trouble("off"); const r = await ask(s, "start"); leave("ask", s, r.nonce); }
  // Finishes the trip. Gives { kind } or throws the reason.
  async function back(got) {
    let trip = null; try { trip = JSON.parse(localStorage.getItem(TRIP)); localStorage.removeItem(TRIP); } catch (e) {}
    if (!trip || trip.state !== got.get("state") || Date.now() - trip.at > 900000) throw new Trouble("lost");
    if (!got.get("id_token")) throw new Trouble("stopped");
    if (trip.kind === "on") { await ask(trip.id, "bind", { proof: got.get("id_token") }); const old = await Secret.useSpare(trip.id); if (old) ask(old, "off").catch(() => {}); return { kind: "on" }; }
    const ticket = hex(32), r = await ask(trip.id, "ask", { proof: got.get("id_token"), ticket }); await Secret.setAsk({ ticket, at: r.at }); return { kind: "ask", at: r.at };
  }
  const status = async () => { const s = (await Secret.info()).spare; return s ? ask(s, "status") : { on: false }; };
  async function turnOff() { const s = (await Secret.info()).spare; await Secret.dropSpare(); if (s) await ask(s, "off").catch(() => {}); }
  // After the wait: fetch the other half and open the board, so a new PIN can be chosen.
  async function open() { const i = await Secret.info(); if (!i.ask) throw new Trouble("expired"); const r = await ask(i.spare, "take", { ticket: i.ask.ticket }); try { await Secret.openSpare(r.half); } catch (e) { throw new Trouble("broken"); } }
  // Once the new PIN is saved, both halves are replaced, so the ones just used are worthless.
  async function done() { const i = await Secret.info(); if (!i.ask) return; const s = await Secret.cutSpare(i.spare); try { await ask(i.spare, "renew", { ticket: i.ask.ticket, half: s.away }); await Secret.useSpare(i.spare); } catch (e) {} await Secret.setAsk(null); }
  const cancel = async id => { await Secret.setAsk(null); await ask(id, "cancel").catch(() => {}); };
  return { ready: () => !!GOOGLE_ID, turnOn, forgot, back, status, turnOff, open, done, cancel };
})();
