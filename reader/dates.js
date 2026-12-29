// Finds names, made dates and expiry dates in the text lines that worker.js reads.
// Rule for everything here: when it isn't certain, say so. Never pick a date by guessing.
"use strict";
const Dates = (() => {
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const MONTHS = "JAN|FEB|MAR|APR|MAY|JUN|JUL|JU1|AUG|AU6|SEP|5EP|OCT|0CT|NOV|N0V|DEC|0EC";
  const monthOf = t => MON.indexOf({ JU1: "JUL", AU6: "AUG", "5EP": "SEP", "0CT": "OCT", N0V: "NOV", "0EC": "DEC" }[t] || t) + 1;
  const two = n => String(n).padStart(2, "0");
  const text = v => v.y + "-" + two(v.m) + (v.d ? "-" + two(v.d) : "");
  const first = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1);
  const tooLate = v => first(v) > Date.now() + 40 * 864e5;
  // Is a before b? Month-only dates in the same month are not "before" each other.
  const before = (a, b) => a.length === b.length ? a < b : a.slice(0, 7) < b.slice(0, 7);
  const nice = v => (v.length > 7 ? +v.slice(8) + " " : "") + MON[v.slice(5, 7) - 1].replace(/(.)(.*)/, (m, a, b) => a + b.toLowerCase()) + " " + v.slice(0, 4);

  function valid(y, m, d) {
    if (y < 100) y += 2000;
    const now = new Date().getFullYear();
    if (y < now - 12 || y > now + 15 || m < 1 || m > 12) return null;
    if (d !== undefined && (d < 1 || d > new Date(y, m, 0).getDate())) return null;
    return { y, m, d };
  }
  // Every date in one line, with how sure the reader was of its weakest digit. The day always comes before the month.
  function inLine(line, no = []) {
    let s = line.chars.map(c => c.c).join("").toUpperCase();
    if (s.length !== line.chars.length) return [];
    s = s.replace(/(?<=[\d\/.\-])O(?![A-Z])|(?<![A-Z])O(?=[\d\/])/g, "0").replace(/(?<=[\d\/])[IL|](?=[\d\/])/g, "1");
    const found = [], used = new Uint8Array(s.length);
    const add = (m, v, more) => {
      const a = m.index, b = a + m[0].length;
      if (used.slice(a, b).some(Boolean)) return;
      used.fill(1, a, b);
      if (!v) { no.push([m[0].trim(), "not a real day-first date"]); return; }
      const part = line.chars.slice(a, b), digits = part.filter(c => /[0-9A-Za-z]/.test(c.c));
      found.push({ value: text(v), sure: Math.min(...digits.map(c => c.p)), mean: digits.reduce((t, c) => t + c.p, 0) / digits.length, a, b, line, raw: m[0].trim(),
        x0: part[0].x, x1: part.at(-1).x2 ?? part.at(-1).x, ...more });
    };
    const S = s.trim().length <= 14 || /[A-Z]{2,}[ .:\-]*\d{1,2} \d{1,2} \d{2,4}\s*$/.test(s) ? "[\\/.\\- ]" : "[\\/.\\-]";
    for (const m of s.matchAll(/(?<!\d)(20\d\d)([\/.\-])(\d{2})\2(\d{2})(?!\d)/g)) add(m, valid(+m[1], +m[3], +m[4]));
    for (const m of s.matchAll(new RegExp(`(?<![\\d\\/])(\\d{1,2}) ?${S} ?(\\d{1,2}) ?${S} ?(20\\d\\d|\\d\\d)(?![\\d\\/])`, "g"))) add(m, valid(+m[3], +m[2], +m[1]));
    for (const m of s.matchAll(new RegExp(`(?<![A-Z])(${MONTHS})[A-Z]{0,6}[ .\\-]*(\\d{1,2})(?:ST|ND|RD|TH)?[ ,.\\-]+(20\\d\\d)(?!\\d)`, "g"))) add(m, valid(+m[3], monthOf(m[1]), +m[2]));
    for (const m of s.matchAll(new RegExp(`(?<!\\d)(?:(\\d{1,2})(?:ST|ND|RD|TH)? ?[\\/.\\- ]? ?)?(?<![A-Z])(${MONTHS})[A-Z]{0,6} ?[\\/.\\-', ]{0,2} ?(20\\d\\d|\\d\\d)(?!\\d)`, "g"))) add(m, valid(+m[3], monthOf(m[2]), m[1] ? +m[1] : undefined));
    for (const m of s.matchAll(/(?<![\d\/.\-])(\d{1,2}) ?[\/.\-] ?(20\d\d)(?![\d\/])/g)) add(m, valid(+m[2], +m[1]));
    // A dotted "/" is often misread. These only support the same date read properly in another look.
    for (const m of s.matchAll(/(?<!\d)(0[1-9]|1[0-2])[71X×>:](20[2-4]\d)(?!\d)/g)) { const v = valid(+m[2], +m[1]); if (v) add(m, v, { odd: true }); }
    for (const m of s.matchAll(/(?<![\d\/.\-])(\d{1,2}) ?([\/\-]) ?(\d{2})(?![\d\/.\-])/g)) { const v = valid(+m[3], +m[1]); if (v) add(m, v, { short: true }); else if (+m[1] <= 31 && +m[3] <= 12) no.push([m[0], "no year"]); }
    // "0626" is June 2026 only when a made or expiry label says so (checked later, like "06/26").
    for (const m of s.matchAll(/(?<![\d\/.\-A-Z])(0[1-9]|1[0-2])([2-4]\d)(?![\d\/.\-A-Z])/g)) { const v = valid(+m[2], +m[1]); if (v) add(m, v, { short: true, compact: true }); }
    return found.sort((x, y) => x.a - y.a);
  }

  // What the words say a date is. The label nearest to the date wins.
  const MADE = /\bM[FEI][GQB6]\b|\bMF[GD]|MFD|\bMRD\b|MANUFACTUR|\bPKD|PACKED|(PAC|AC|C)?[KH]?(AG|K)[I1]NG ?DATE|PAC[KH][I1]NG ?DATE|\bPKG|PCKG|DATE OF (PACK|MANUF)|\bD\.?O\.?M\b/g;
  const EXP = /\bEXP|EXPI?RY|EXP(?=[. :]*D(A?TE?|T)?[. :]*\d)|\bE[X×][P?7DFTO]?(?=[ .:]*(\d|$))|USE ?BY|(?:^|\b[UJ]?S?E )BY ?DATE(?=[ .:]*(\d|$))|USE ?BEF|BEST ?BEF|BESTBY|BEST BY|\bB\.?B\.?[ED]?\b(?=[ .:\-]*(\d|$|[A-Z]{3}[ \-]?\d))|CONSUME (BEFORE|BY)/g;
  const OTHER = /BATCH|\bB\.? ?N[O0]\b|\bLOT\b|M\.?R\.?P|\bRS\b|₹|PRICE|U\.?S\.?P\b|\bLIC|FSSAI|PHONE|\bTEL|REGN|\bNO\b/g;
  const AFTER_MADE = /^[A-Z.]*[ .:]*(&[A-Z .]*)?(BY|LIC|ADD|UNIT|FOR|AT|IN)\b/;
  function kinds(t) {
    const all = [];
    for (const [kind, re] of [["made", MADE], ["expiry", EXP], ["other", OTHER]]) for (const m of t.matchAll(re)) {
      const end = m.index + m[0].length;
      if (kind === "made" && AFTER_MADE.test(t.slice(end))) continue;
      if (kind === "expiry" && /^(OSE|ORT|ERT|RESS|LICIT|LODE)/.test(t.slice(m.index + 3))) continue;
      all.push({ kind, end });
    }
    return all.sort((a, b) => a.end - b.end);
  }
  // The made and expiry labels in printed order: "MFD. USE BEFORE" gives made, expiry. "EXP DATE: EXPIRY" counts once.
  function order(t) {
    const seq = [];
    for (const k of kinds(t.toUpperCase())) if (k.kind !== "other" && seq.at(-1) !== k.kind) seq.push(k.kind);
    return seq;
  }
  function label(t) {
    t = t.toUpperCase();
    if (/WHICHEVER|\bFROM\b|\bTROM\b/.test(t)) return null;
    const k = new Set(kinds(t).map(x => x.kind));
    if (k.has("made") && k.has("expiry")) return "both";
    return k.has("expiry") ? "expiry" : k.has("made") && !k.has("other") ? "made" : k.has("other") && !k.has("made") ? "other" : null;
  }
  // "Best before 6 months from packaging". Rules about after opening are not the expiry.
  const NUM = { SIX: 6, TWELVE: 12, EIGHTEEN: 18, NINE: 9, THREE: 3, TWO: 2, ONE: 1, "TWENTY FOUR": 24, "THIRTY SIX": 36 };
  const LENGTH = /(\d{1,3}|TWENTY FOUR|THIRTY SIX|SIX|TWELVE|EIGHTEEN|NINE|THREE|TWO|ONE) ?(MONTH|DAY|Y[EO]AR|YR|WEEK)S?/;
  function period(line, labelled) {
    const t = line.text.toUpperCase();
    if (/OPEN|THAW|WHICHEVER|LEAST/.test(t)) return null;
    const m = t.match(LENGTH);
    if (!m || !(labelled || /BEST|BEFORE|EXP|SHELF|USE|BB/.test(t.slice(0, m.index)) || /FROM|TROM|OF (M|P)|AFTER (M|P)/.test(t.slice(m.index)))) return null;
    const n = NUM[m[1]] || +m[1], unit = /^Y/.test(m[2]) ? "YEAR" : m[2];
    const at = t.indexOf(m[1], m.index), sure = Math.min(...line.chars.slice(at, at + m[1].length).map(c => c.p));
    if (!n || n > (unit === "DAY" ? 999 : unit === "YEAR" ? 10 : 120) || sure < .8) return null;
    // A lone "0 days" or "8 days" is often the end of a smudged longer number.
    if (/^\d$/.test(m[1]) && unit !== "YEAR" && !labelled && !/(BEFORE|WITHIN|LIFE|EXP[A-Z. ]*(DATE)?)[ :.\-]*$/.test(t.slice(0, m.index))) return null;
    return { n, unit, line };
  }
  function plus(made, p) {
    let [y, m, d] = made.split("-").map(Number);
    d ||= 1;  // only a month printed: count from its first day
    if (p.unit === "DAY" || p.unit === "WEEK") return new Date(Date.UTC(y, m - 1, d + p.n * (p.unit === "WEEK" ? 7 : 1))).toISOString().slice(0, 10);
    m += p.n * (p.unit === "YEAR" ? 12 : 1); y += Math.floor((m - 1) / 12); m = (m - 1) % 12 + 1;
    return text({ y, m, d: Math.min(d, new Date(y, m, 0).getDate()) });
  }
  const spanOf = p => p.n + " " + p.unit.toLowerCase() + (p.n === 1 ? "" : "s");
  function workOut(made, p) {
    const expiry = plus(made, p);
    return { expiry, working: `Made ${nice(made)}${made.length > 7 ? "" : ", so counting from 1 " + nice(made)} + ${spanOf(p)} = ${nice(expiry)}` };
  }
  // "For Mfg. date see crimp": where to look next.
  const PLACES = { CAP: "cap", LID: "lid", NECK: "neck", RIM: "rim", BOTTOM: "bottom", BASE: "bottom", CRIMP: "crimp", SEAL: "seal", TOP: "top", BACK: "back", SIDE: "side", FLAP: "flap", BOX: "box", CARTON: "box", CAN: "can" };
  function placeIn(t) {
    t = t.toUpperCase();
    const m = t.match(/\b(?:SEE|REFER|CHECK|PRINTED|STAMPED|EMBOSSED|MENTIONED|MARKED|ON|AT)\b(?: (?:TO|ON|AT|THE|OF|UNDER|SIDE|BELOW))* ?(CAP|LID|NECK|RIM|BOTTOM|BASE|CRIMP|SEAL|TOP|BACK|SIDE|FLAP|BOX|CARTON|CAN)\b/);
    if (!m || !/SEE|REFER|CHECK|PRINT|STAMP|EMBOSS|MENTION|MARKED|DATE|MFG|EXP|BATCH|MRP|TAX|PRICE/.test(t)) return null;
    return PLACES[m[1]];
  }
  const ROUND = ["cap", "lid", "neck", "rim", "bottom", "can"];
  const turnGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // Where b sits compared with a, along and across a's reading direction.
  function rel(a, b) { const dx = b.cx - a.cx, dy = b.cy - a.cy, c = Math.cos(a.a), s = Math.sin(a.a); return [dx * c + dy * s, dy * c - dx * s]; }
  function spot(t) {
    const l = t.line, u = ((t.x0 + t.x1) / 2 - .5) * l.w, w = Math.max(l.h, (t.x1 - t.x0) * l.w + l.h * .5);
    return { cx: l.cx + u * Math.cos(l.a), cy: l.cy + u * Math.sin(l.a), w, h: l.h, a: l.a };
  }

  // One look at one photo. "no" collects everything date-like that was turned down, and why.
  function look(lines) {
    const labels = [], all = [], no = [], periods = lines.map(l => period(l)).filter(Boolean), places = lines.map(l => placeIn(l.text)).filter(Boolean);
    let both = false;
    for (const line of lines) {
      const up = line.text.toUpperCase(), found = inLine(line, no).filter(t => { const ok = t.mean >= .8 && t.sure >= .55; if (!ok) no.push([t.raw, "too blurry to trust"]); return ok; });
      // "MFD. USE BEFORE 06/26 06/29": all labels first, then the same number of dates, matched in printed order.
      const seq = found.length >= 2 ? order(up.slice(0, found[0].a)) : [];
      if (found.length >= 2 && seq.length === found.length && found.slice(1).every((t, i) => !kinds(up.slice(found[i].b, t.a)).length)) {
        for (const [i, t] of found.entries()) { t.kind = seq[i]; t.paired = line; t.spot = spot(t); all.push(t); }
        continue;
      }
      let from = 0;
      for (const t of found) {
        const words = up.slice(from, t.a), near = kinds(words).at(-1), k = new Set(kinds(words).map(x => x.kind));
        if (near && (near.kind !== "other" || /^[^A-Z0-9]{0,4}$/.test(words.slice(near.end)))) t.kind = near.kind;
        if (k.has("made") && k.has("expiry") && !(near.kind === "made" && period(line))) { both = true; t.kind = null; }
        t.spot = spot(t); from = t.b; all.push(t);
      }
      if (!found.length && line.text.length <= 32 && line.conf > .6 && !period(line)) {
        const k = label(line.text);
        if (k === "both") { both = true; const seq = order(line.text); if (seq.length >= 2) labels.push({ kind: "both", seq, line }); }
        else if (k) labels.push({ kind: k, line });
      }
    }
    // "Mfd., Use before" on one line and "06/26, 06/29" beside or below it: matched in printed order.
    const near = (l, s, rows = 1) => {
      const [x, y] = rel(l.line, s), h = Math.max(l.line.h, s.h);
      if (x > 0 && Math.abs(y) < h * (rows > 1 ? rows * 1.8 : .6) && x < l.line.w * 6 + h * 10) return Math.abs(y) / h + x / h * .01;
      if (y > h * .5 && y < h * (1.5 + rows * 1.8) && Math.abs(x) < (l.line.w + s.w) * .6) return 2 + y / h;
      return null;
    };
    for (const l of labels) if (l.kind === "both") {
      let best = null;
      for (const line of new Set(all.map(t => t.line))) {
        const ds = all.filter(t => t.line === line);
        if (ds.length !== l.seq.length || ds.some(t => t.kind) || turnGap(l.line.a, line.a) > .35) continue;
        const s = { cx: ds.reduce((n, t) => n + t.spot.cx, 0) / ds.length, cy: ds.reduce((n, t) => n + t.spot.cy, 0) / ds.length, w: ds.reduce((n, t) => n + t.spot.w, 0), h: ds[0].spot.h };
        const score = near(l, s);
        if (score !== null && (!best || score < best[0])) best = [score, ds];
      }
      // Or one date per line, stacked beside or under the label: matched top to bottom.
      if (!best) {
        const ds = all.filter(t => !t.kind && turnGap(l.line.a, t.line.a) <= .35 && near(l, t.spot, l.seq.length) !== null);
        if (ds.length === l.seq.length && new Set(ds.map(t => t.line)).size === ds.length) best = [0, ds.sort((p, q) => rel(l.line, p.spot)[1] - rel(l.line, q.spot)[1])];
      }
      if (best) { best[1].forEach((t, i) => { t.kind = l.seq[i]; t.paired = l.line; }); l.used = true; }
    }
    // Labels printed beside or above their dates.
    const pairs = [];
    for (const l of labels) for (const t of all) {
      if (l.kind === "both" || t.kind || turnGap(l.line.a, t.line.a) > .35) continue;
      const [x, y] = rel(l.line, t.spot), h = Math.max(l.line.h, t.spot.h);
      if (x > 0 && Math.abs(y) < h * (l.kind === "other" ? .35 : .6) && x < l.line.w * 6 + h * 10) pairs.push([Math.abs(y) / h + x / h * .01, l, t]);
      else if (l.kind !== "other" && y > h * .5 && y < h * 3 && Math.abs(x) < (l.line.w + t.spot.w) * .6) pairs.push([2 + y / h, l, t]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    for (const [, l, t] of pairs) if (!t.kind && !l.used) { t.kind = l.kind; l.used = true; }
    // "Best before" on one line and "6 months" on the next.
    for (const line of lines) if (!period(line) && LENGTH.test(line.text.toUpperCase()) && line.text.length < 24) for (const l of labels) if (l.kind === "expiry" && !l.used) {
      const [x, y] = rel(l.line, line), h = Math.max(l.line.h, line.h), p = (Math.abs(y) < h * .6 && x > 0 || y > h * .5 && y < h * 2) && period(line, true);
      if (p) { periods.push(p); l.used = true; }
    }
    // Dates matched by printed order must make sense: made before expiry. If not, the order is unclear, so ask.
    for (const p of new Set(all.map(t => t.paired).filter(Boolean))) {
      const ds = all.filter(t => t.paired === p), m = ds.find(t => t.kind === "made"), e = ds.find(t => t.kind === "expiry");
      if (m && e && !before(m.value, e.value)) for (const t of ds) { t.unsure = true; t.kind = null; no.push([t.raw, "the order of the dates is unclear"]); }
    }
    for (const t of all) {
      if (t.kind === "other") no.push([t.raw, "beside a batch number or price"]);
      if (t.kind === "made" && tooLate(t.value)) { t.kind = null; no.push([t.raw, "too far ahead to be a made date"]); }
    }
    // "07/26" is only a date when a label says so.
    const dates = all.filter(t => { if (t.kind === "other") return false; if (t.short && !t.kind) { no.push([t.raw, "no label beside it"]); return false; } return true; });
    const real = dates.filter(t => !t.odd), values = [...new Set(real.map(t => t.value))].sort((a, b) => first(a) - first(b));
    const has = k => both || labels.some(l => l.kind === k) || dates.some(t => t.kind === k);
    if (values.length === 2 && before(values[0], values[1])) {
      const [a, b] = values;
      if (["made", "expiry"].some(k => values.every(v => real.some(t => t.value === v && t.kind === k)))) for (const t of real) { t.unsure = true; no.push([t.raw, "several dates have the same label"]); }
      else if (has("made") && has("expiry") && !tooLate(a)) for (const t of real) t.kind = t.value === a ? "made" : "expiry";  // an item can't expire before it is made
      else for (const t of real) if ((t.kind === "expiry" && t.value === a) || (t.kind === "made" && t.value === b)) t.kind = null;
    } else if (values.length > 2) for (const t of real) if (t.kind && real.some(o => o.kind === t.kind && o.value !== t.value)) { t.unsure = true; no.push([t.raw, "several dates have the same label"]); }
    return { dates: dates.filter(t => !t.unsure), periods, labels, lines, kinds: ["made", "expiry"].filter(has), no, places };
  }

  // Several looks at the same packet, from one or more photos. Each look is { side, dates, periods }.
  function decide(looks) {
    looks = looks.map(k => ({ ...k, dates: k.dates.map(t => ({ ...t })) }));
    const no = looks.flatMap(k => k.no || []);
    for (const side of new Set(looks.map(k => k.side))) {
      const same = looks.filter(k => k.side === side);
      // Dates with a misread "/" count only when another look read the same date properly.
      const proper = new Set(same.flatMap(k => k.dates.filter(t => !t.odd).map(t => t.value)));
      for (const k of same) k.dates = k.dates.filter(t => !t.odd || proper.has(t.value));
      const count = new Map(); for (const k of same) for (const v of new Set(k.dates.map(t => t.value))) count.set(v, (count.get(v) || 0) + 1);
      const most = Math.max(0, ...count.values());
      // With many looks, a reading seen only now and then is a slip of the reader.
      if (most >= 6) for (const k of same) k.dates = k.dates.filter(t => { const ok = count.get(t.value) * 5 >= most; if (!ok) no.push([t.raw || t.value, "seen only now and then"]); return ok; });
      // Put this side's looks together: a date one look missed can settle which date is which.
      const all = same.flatMap(k => k.dates), kinds = new Set(same.flatMap(k => k.kinds)), v = [...new Set(all.map(t => t.value))].sort((a, b) => first(a) - first(b));
      if (v.length !== 2 || !before(v[0], v[1])) continue;
      const together = same.some(k => v.every(x => k.dates.some(t => t.value === x)));
      for (const t of all) if (kinds.size === 2 && together && !tooLate(v[0])) t.kind = t.value === v[0] ? "made" : "expiry";
        else if (t.kind === "made" && t.value === v[1]) t.kind = null;
    }
    const votes = { made: new Map(), expiry: new Map(), loose: new Map() };
    looks.forEach((k, i) => { for (const t of k.dates) {
      const m = votes[t.kind || "loose"], v = m.get(t.value) || { value: t.value, looks: new Set(), views: new Set(), sure: 0, best: null };
      v.looks.add(i); v.views.add(k.way ? k.side + k.way.split("@")[1] : i); if (t.sure >= v.sure) { v.sure = t.sure; v.best = { ...t.spot, side: k.side }; } m.set(t.value, v);
    } });
    // The same date called "made" in one look and "expiry" in another can't be trusted as either.
    for (const [value, e] of votes.expiry) { const m = votes.made.get(value); if (!m) continue;
      if (m.looks.size > e.looks.size * 4) votes.expiry.delete(value); else if (e.looks.size > m.looks.size * 4) votes.made.delete(value);
      else { votes.expiry.delete(value); votes.made.delete(value); votes.loose.set(value, e); no.push([nice(value), "I can't tell if it is the made or expiry date"]); } }
    const good = v => v.looks.size >= 2 && v.views.size >= 2 && v.sure >= .8;
    const pick = kind => {
      const v = [...votes[kind].values()].sort((a, b) => b.looks.size - a.looks.size);
      if (!v.length) return { state: "none" };
      if (v.length > 1 && !(v[0].looks.size >= 8 && v[0].looks.size >= v[1].looks.size * 5)) return { state: "disagree", values: v.map(x => x.value).sort() };
      return { state: good(v[0]) ? "ok" : "weak", ...v[0] };
    };
    const made = pick("made"), expiry = pick("expiry"), out = { made: null, expiry: null, how: "", box: null, loose: [], reason: "", working: "", place: null };
    if (made.state === "ok" && !tooLate(made.value)) { out.made = made.value; out.madeBox = made.best; }
    const periodVotes = new Map();
    for (const k of looks) for (const id of new Set(k.periods.map(p => p.n + p.unit))) { const v = periodVotes.get(id) || { ...k.periods.find(p => p.n + p.unit === id), looks: 0 }; v.looks++; periodVotes.set(id, v); }
    const most = Math.max(0, ...[...periodVotes.values()].map(p => p.looks)), seen = [...periodVotes.values()].filter(p => most < 6 || p.looks * 5 >= most), periods = seen.length === 1 && seen[0].looks < 2 ? [] : seen;
    if (periods.length === 1) { out.period = { n: periods[0].n, unit: periods[0].unit }; out.span = spanOf(periods[0]); }
    const places = looks.flatMap(k => k.places || []); out.place = places.sort((a, b) => places.filter(p => p === b).length - places.filter(p => p === a).length)[0] || null;

    if (expiry.state === "ok" && !(out.made && !before(out.made, expiry.value))) { out.expiry = expiry.value; out.box = expiry.best; out.how = "printed"; }
    else if (expiry.state === "ok") out.reason = "The made and expiry dates I read don't fit together.";
    else if (expiry.state === "disagree") out.reason = "I read the expiry date in different ways, so I'm not sure.";
    else if (expiry.state === "weak") out.reason = "The expiry date isn't clear enough.";
    else if (out.period && out.made) { const w = workOut(out.made, out.period); out.expiry = w.expiry; out.working = w.working; out.how = "worked"; out.box = made.best; }
    else if (out.period) out.reason = `It says ${out.span} from when it was made or packed, but I can't read that date clearly.`;
    else if (periods.length > 1) out.reason = "I found more than one shelf life.";
    if (!out.expiry) {
      if (expiry.state === "none") out.loose = [...votes.loose.values()].filter(good).sort((a, b) => first(a.value) - first(b.value)).map(v => ({ value: v.value, box: v.best }));
      if (!out.reason) out.reason = out.loose.length ? "I found a date, but nothing says what it is for." : out.made ? `I found the made date, ${nice(out.made)}, but no expiry date or shelf life.` : "I couldn't find the expiry date.";
    }
    for (const kind of ["made", "expiry"]) { const p = kind === "made" ? made : expiry; if (p.state === "weak") no.push([nice(p.value) + " (" + kind + ")", `seen in ${p.looks.size} of ${looks.length} looks, not enough`]); if (p.state === "disagree") no.push([p.values.map(nice).join(" / ") + " (" + kind + ")", "the looks disagree"]); }
    out.no = [...new Map(no.map(n => [n.join("|"), n])).values()];
    return out;
  }

  // Print around a rim is cut off in each photo. Joins two photos where at least four characters overlap.
  // The result is only ever offered as a question, never as an answer.
  function rim(sides) {
    const clean = l => l.text.toUpperCase().replace(/\s+/g, " ").trim(), out = [];
    for (let i = 0; i < sides.length; i++) for (let j = 0; j < sides.length; j++) if (i !== j) for (const a of sides[i]) for (const b of sides[j]) {
      const A = clean(a), B = clean(b);
      for (let n = Math.min(A.length, B.length) - 1; n >= 4; n--) if (A.endsWith(B.slice(0, n)) && /\d/.test(B.slice(0, n))) {
        const t = A + B.slice(n), k = look([{ text: t, conf: 1, chars: [...t].map((c, q) => ({ c, p: 1, x: q / t.length })), cx: 0, cy: 0, w: t.length * 10, h: 20, a: 0 }]);
        for (const d of k.dates) if (d.a < A.length && d.b > A.length && d.kind !== "made") out.push({ value: d.value, box: null, joined: t });
        break;
      }
    }
    return [...new Map(out.map(o => [o.value, o])).values()];
  }

  // Lines that could be the product name, biggest first. Only suggestions: the person always chooses.
  function names(lines, size) {
    const bad = /\b(USP|M\.?R\.?P|B\.? ?NO|NET|WEIGHT|MRP|BATCH|LIC|DATE|FSSAI|ESSAT|PACK|MFG|INGREDIENT|NUTRITION|MARKETED|MANUFACTURED|CUSTOMER|WWW|DIRECTION|STOR|MADE IN|DISCOVER|SHUTTERSTOCK|DREAMSTIME|RETAIL|PRICE|TAXES|PVT|LTD|ROAD|WARD|TOTAL|FAT|SUGAR|PROTEIN|CARBO|ENERGY|USE|KEEP|SUITABLE|BEST)|@/i;
    const ok = lines.filter(l => l.conf > .9 && l.text.trim().length > 3 && l.text.length < 40 && /[a-z]{4}/i.test(l.text) && (l.text.match(/[a-z]/gi) || []).length > l.text.length * .7 && !bad.test(l.text) && !["made", "expiry", "both"].includes(label(l.text)) && !period(l));
    ok.sort((a, b) => b.h - a.h);
    if (!ok.length) return [];
    const top = ok.filter(l => l.h > ok[0].h * .7 && turnGap(l.a, ok[0].a) < .3 && Math.abs(rel(ok[0], l)[1]) < ok[0].h * 2.6 && Math.abs(rel(ok[0], l)[0]) < ok[0].w).slice(0, 3)
      .sort((a, b) => rel(ok[0], a)[1] - rel(ok[0], b)[1]);
    const rest = ok.filter(l => !top.includes(l)), scale = Math.max(...size);
    return [{ text: top.map(l => l.text.trim()).join(" ").slice(0, 80), h: ok[0].h / scale, clear: ok[0].h > (rest[0] ? rest[0].h : 0) * 1.4 },
      ...rest.slice(0, 3).map(l => ({ text: l.text.trim(), h: l.h / scale, clear: false }))];
  }
  return { look, decide, names, label, plus, workOut, rim, placeIn, ROUND, turnGap, rel, before, nice, spanOf };
})();
