// Finds names, made dates and expiry dates in the text lines that worker.js reads.
// Rule for everything here: when it isn't certain, say so. Never pick a date by guessing.
"use strict";
const Dates = (() => {
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const two = n => String(n).padStart(2, "0");
  const text = v => v.y + "-" + two(v.m) + (v.d ? "-" + two(v.d) : "");
  const first = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1);
  // Is a before b? Month-only dates in the same month are not "before" each other.
  const before = (a, b) => a.length === b.length ? a < b : a.slice(0, 7) < b.slice(0, 7);

  function valid(y, m, d) {
    if (y < 100) y += 2000;
    const now = new Date().getFullYear();
    if (y < now - 12 || y > now + 15 || m < 1 || m > 12) return null;
    if (d !== undefined && (d < 1 || d > new Date(y, m, 0).getDate())) return null;
    return { y, m, d };
  }
  // Every date in one line, with how sure the reader was of its weakest digit.
  function inLine(line) {
    let s = line.chars.map(c => c.c).join("").toUpperCase();
    if (s.length !== line.chars.length) return [];
    s = s.replace(/(?<=[\d\/.\-])[O]|[O](?=[\d\/])/g, "0").replace(/(?<=[\d\/])[IL|](?=[\d\/])/g, "1");
    const found = [], used = new Uint8Array(s.length);
    const add = (m, v) => {
      const a = m.index, b = a + m[0].length;
      if (used.slice(a, b).some(Boolean)) return;
      used.fill(1, a, b);
      if (!v) return;
      const part = line.chars.slice(a, b), digits = part.filter(c => /[0-9A-Za-z]/.test(c.c));
      found.push({ value: text(v), sure: Math.min(...digits.map(c => c.p)), mean: digits.reduce((t, c) => t + c.p, 0) / digits.length, a, b, line,
        x0: part[0].x, x1: part.at(-1).x2 ?? part.at(-1).x });
    };
    const whole = s.trim().length <= 12, S = whole ? "[\\/.\\- ]" : "[\\/.\\-]";
    for (const m of s.matchAll(new RegExp(`(?<![\\d\\/])(\\d{1,2}) ?${S} ?(\\d{1,2}) ?${S} ?(20\\d\\d|\\d\\d)(?![\\d\\/])`, "g"))) add(m, valid(+m[3], +m[2], +m[1]));
    for (const m of s.matchAll(new RegExp(`(?<![\\dA-Z])(?:(\\d{1,2}) ?[\\/.\\- ]? ?)?(${MON.join("|")})[A-Z]{0,6} ?[\\/.\\-', ]? ?(20\\d\\d|\\d\\d)(?!\\d)`, "g"))) add(m, valid(+m[3], MON.indexOf(m[2]) + 1, m[1] ? +m[1] : undefined));
    for (const m of s.matchAll(/(?<![\d\/.\-])(\d{1,2}) ?[\/.\-] ?(20\d\d)(?![\d\/])/g)) add(m, valid(+m[2], +m[1]));
    for (const m of s.matchAll(/(?<![\d\/.\-])(\d{2}) ?\/ ?(\d{2})(?![\d\/.])/g)) { const v = valid(+m[2], +m[1]); if (v) { add(m, v); found.at(-1).short = true; } }
    return found;
  }

  const MADE = /\bM[FEI][GQ]|MFD|MANUFACTUR|PKD|PACKED ?ON|PACK(AG)?(ING|ED) ?(DATE|ON)|PCKG|DATE OF (PACK|MANUF)|PACKED:/;
  const NOT_MADE = /(M[FEI][GQ]|MFD|MANUFACTURED|PACKED|PKD)\.? ?(&[A-Z ]*)?(BY|LIC|ADD|UNIT)|FROM|TROM|LIC|ADDRESS/;
  const EXP = /\bD?T? ?EXP\b|\bEXP[.:]|EXPI?RY?|EXP\.? ?D|^EXP|USE ?BY|USE ?BEFORE|BEST ?BEFORE|\bBB[: ]|CONSUME BEFORE/;
  function label(t) {
    t = t.toUpperCase();
    const e = EXP.test(t) && !/EXPOS|EXPORT|WHICHEVER/.test(t), m = MADE.test(t) && !NOT_MADE.test(t);
    return e && !m ? "expiry" : m && !e ? "made" : null;
  }
  // "Best before 6 months from packaging". Rules about after opening are not the expiry.
  const NUM = { SIX: 6, TWELVE: 12, EIGHTEEN: 18, NINE: 9, THREE: 3, TWO: 2, ONE: 1, "TWENTY FOUR": 24, "THIRTY SIX": 36 };
  function period(line) {
    const t = line.text.toUpperCase();
    if (/OPEN|THAW|WHICHEVER|LEAST/.test(t)) return null;
    const m = t.match(/(\d{1,3}|TWENTY FOUR|THIRTY SIX|SIX|TWELVE|EIGHTEEN|NINE|THREE|TWO|ONE) ?(MONTH|DAY|YEAR|YR|WEEK)S?/);
    if (!m || !(/BEST|BEFORE|EXP|SHELF|USE/.test(t.slice(0, m.index)) || /FROM|OF (M|P)/.test(t.slice(m.index)))) return null;
    const n = NUM[m[1]] || +m[1], unit = m[2] === "YR" ? "YEAR" : m[2];
    const at = t.indexOf(m[1], m.index), sure = Math.min(...line.chars.slice(at, at + m[1].length).map(c => c.p));
    if (!n || n > (unit === "DAY" ? 999 : unit === "YEAR" ? 10 : 120) || sure < .8) return null;
    // A lone "0 days" or "8 days" is often the end of a smudged longer number.
    if (/^\d$/.test(m[1]) && unit !== "YEAR" && !/(BEFORE|WITHIN|LIFE|EXP[A-Z. ]*(DATE)?)[ :.\-]*$/.test(t.slice(0, m.index))) return null;
    return { n, unit, line };
  }
  function plus(made, p) {
    let [y, m, d] = made.split("-").map(Number);
    if (p.unit === "DAY" || p.unit === "WEEK") {
      if (!d) return null;
      const t = new Date(Date.UTC(y, m - 1, d + p.n * (p.unit === "WEEK" ? 7 : 1)));
      return t.toISOString().slice(0, 10);
    }
    m += p.n * (p.unit === "YEAR" ? 12 : 1); y += Math.floor((m - 1) / 12); m = (m - 1) % 12 + 1;
    return text({ y, m, d: d ? Math.min(d, new Date(y, m, 0).getDate()) : undefined });
  }
  const turnGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // Where b sits compared with a, along and across a's reading direction.
  function rel(a, b) { const dx = b.cx - a.cx, dy = b.cy - a.cy, c = Math.cos(a.a), s = Math.sin(a.a); return [dx * c + dy * s, dy * c - dx * s]; }
  function spot(t) {
    const l = t.line, u = ((t.x0 + t.x1) / 2 - .5) * l.w, w = Math.max(l.h, (t.x1 - t.x0) * l.w + l.h * .5);
    return { cx: l.cx + u * Math.cos(l.a), cy: l.cy + u * Math.sin(l.a), w, h: l.h, a: l.a };
  }

  // One look at one photo.
  function look(lines) {
    const labels = [], all = [], periods = lines.map(period).filter(Boolean);
    for (const line of lines) {
      const found = inLine(line).filter(t => t.mean >= .8 && t.sure >= .55);
      let from = 0;
      for (const t of found) { t.kind = label(line.text.slice(from, t.a)); t.spot = spot(t); from = t.b; all.push(t); }
      if (!found.length && line.text.length <= 28 && line.conf > .6 && !period(line)) { const k = label(line.text); if (k) labels.push({ kind: k, line }); }
    }
    // Labels printed beside or above their dates.
    const pairs = [];
    for (const l of labels) for (const t of all) {
      if (t.kind || turnGap(l.line.a, t.line.a) > .35) continue;
      const [x, y] = rel(l.line, t.spot), h = Math.max(l.line.h, t.spot.h);
      if (x > 0 && Math.abs(y) < h * .6 && x < l.line.w * 6 + h * 10) pairs.push([Math.abs(y) / h + x / h * .01, l, t]);
      else if (y > h * .5 && y < h * 3 && Math.abs(x) < (l.line.w + t.spot.w) * .6) pairs.push([2 + y / h, l, t]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [, l, t] of pairs) if (!t.kind && !l.used) { t.kind = l.kind; l.used = true; }
    // "07/26" is only a date when a label says so.
    const dates = all.filter(t => !t.short || t.kind);
    const values = [...new Set(dates.map(t => t.value))].sort((a, b) => first(a) - first(b));
    const has = k => labels.some(l => l.kind === k) || dates.some(t => t.kind === k);
    if (values.length === 2 && before(values[0], values[1])) {
      const [a, b] = values;
      if (has("made") && has("expiry")) for (const t of dates) t.kind = t.value === a ? "made" : "expiry";  // an item can't expire before it is made
      else for (const t of dates) if ((t.kind === "expiry" && t.value === a) || (t.kind === "made" && t.value === b)) t.kind = null;
    } else if (values.length > 2) for (const t of dates) if (t.kind && dates.some(o => o.kind === t.kind && o.value !== t.value)) t.unsure = true;
    return { dates: dates.filter(t => !t.unsure), periods, labels, lines, kinds: ["made", "expiry"].filter(has) };
  }

  // Several looks at the same packet, from one or more photos. Each look is { side, dates, periods }.
  function decide(looks) {
    // Put each side's looks together first: a date one look missed can settle which date is which.
    looks = looks.map(k => ({ ...k, dates: k.dates.map(t => ({ ...t })) }));
    for (const side of new Set(looks.map(k => k.side))) {
      const same = looks.filter(k => k.side === side), all = same.flatMap(k => k.dates), kinds = new Set(same.flatMap(k => k.kinds));
      const v = [...new Set(all.map(t => t.value))].sort((a, b) => first(a) - first(b));
      if (v.length !== 2 || !before(v[0], v[1])) continue;
      for (const t of all) if (kinds.size === 2) t.kind = t.value === v[0] ? "made" : "expiry";
        else if ((t.kind === "expiry" && t.value === v[0]) || (t.kind === "made" && t.value === v[1])) t.kind = null;
    }
    const votes = { made: new Map(), expiry: new Map(), loose: new Map() };
    looks.forEach((k, i) => { for (const t of k.dates) {
      const m = votes[t.kind || "loose"], v = m.get(t.value) || { value: t.value, looks: new Set(), sure: 0, best: null };
      v.looks.add(i); if (t.sure >= v.sure) { v.sure = t.sure; v.best = { ...t.spot, side: k.side }; } m.set(t.value, v);
    } });
    const pick = kind => {
      const v = [...votes[kind].values()];
      if (!v.length) return { state: "none" };
      if (v.length > 1) return { state: "disagree", values: v.map(x => x.value).sort() };
      return v[0].looks.size >= 2 && v[0].sure >= .75 ? { state: "ok", ...v[0] } : { state: "weak", ...v[0] };
    };
    const made = pick("made"), expiry = pick("expiry"), out = { made: null, expiry: null, how: "", box: null, loose: [], reason: "" };
    if (made.state === "ok" && first(made.value) < Date.now() + 40 * 864e5) { out.made = made.value; out.madeBox = made.best; }
    const periodVotes = new Map();
    for (const k of looks) for (const id of new Set(k.periods.map(p => p.n + p.unit))) { const v = periodVotes.get(id) || { ...k.periods.find(p => p.n + p.unit === id), looks: 0 }; v.looks++; periodVotes.set(id, v); }
    const seen = [...periodVotes.values()], periods = seen.length === 1 && seen[0].looks < 2 ? [] : seen;
    if (expiry.state === "ok" && !(out.made && !before(out.made, expiry.value))) { out.expiry = expiry.value; out.box = expiry.best; out.how = "printed"; }
    else if (expiry.state === "ok") out.reason = "The made and expiry dates I read don't fit together.";
    else if (expiry.state === "disagree") out.reason = "I read the expiry date in different ways, so I'm not sure.";
    else if (expiry.state === "weak") out.reason = "The expiry date isn't clear enough.";
    else if (periods.length === 1) {
      const p = periods[0], span = p.n + " " + p.unit.toLowerCase() + (p.n === 1 ? "" : "s");
      out.period = p; out.span = span;
      if (out.made) { const e = plus(out.made, p); if (e) { out.expiry = e; out.how = "worked"; out.box = made.best; } else out.reason = "I need the exact day it was made to work out the expiry."; }
      else out.reason = `It says ${span}, but I can't read the made date clearly.`;
    } else if (periods.length > 1) out.reason = "I found more than one shelf life.";
    if (!out.expiry && !out.reason) {
      out.loose = [...votes.loose.values()].filter(v => v.looks.size >= 2).sort((a, b) => first(a.value) - first(b.value)).map(v => ({ value: v.value, box: v.best }));
      out.reason = out.loose.length ? "I found a date, but nothing says what it is for." : "I couldn't find the expiry date.";
    }
    return out;
  }

  // Lines that could be the product name, biggest first. Only suggestions: the person always chooses.
  function names(lines, size) {
    const bad = /\b(USP|M\.?R\.?P|B\.? ?NO|NET|WEIGHT|MRP|BATCH|LIC|DATE|FSSAI|ESSAT|PACK|MFG|INGREDIENT|NUTRITION|MARKETED|MANUFACTURED|CUSTOMER|WWW|DIRECTION|STOR|MADE IN|DISCOVER|SHUTTERSTOCK|DREAMSTIME|RETAIL|PRICE|TAXES|PVT|LTD|ROAD|WARD|TOTAL|FAT|SUGAR|PROTEIN|CARBO|ENERGY|USE|KEEP|SUITABLE|BEST)|@/i;
    const ok = lines.filter(l => l.conf > .9 && l.text.trim().length > 3 && l.text.length < 40 && /[a-z]{4}/i.test(l.text) && (l.text.match(/[a-z]/gi) || []).length > l.text.length * .7 && !bad.test(l.text) && !label(l.text) && !period(l));
    ok.sort((a, b) => b.h - a.h);
    if (!ok.length) return [];
    const top = ok.filter(l => l.h > ok[0].h * .7 && turnGap(l.a, ok[0].a) < .3 && Math.abs(rel(ok[0], l)[1]) < ok[0].h * 2.6 && Math.abs(rel(ok[0], l)[0]) < ok[0].w).slice(0, 3)
      .sort((a, b) => rel(ok[0], a)[1] - rel(ok[0], b)[1]);
    const rest = ok.filter(l => !top.includes(l)), scale = Math.max(...size);
    return [{ text: top.map(l => l.text.trim()).join(" ").slice(0, 80), h: ok[0].h / scale, clear: ok[0].h > (rest[0] ? rest[0].h : 0) * 1.4 },
      ...rest.slice(0, 3).map(l => ({ text: l.text.trim(), h: l.h / scale, clear: false }))];
  }
  return { look, decide, names, label, plus, turnGap, rel, before };
})();
