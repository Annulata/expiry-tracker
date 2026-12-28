// Turns one spoken sentence into a name, date, board, reminder and note. Nothing is saved from here: the person checks it all first.
"use strict";
var Voice = (() => {
  const WORDS = { a: 1, an: 1, the: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
  const N = "(\\d{1,3}|" + Object.keys(WORDS).join("|") + ")", UNIT = "(day|week|month|year)s?", num = t => WORDS[t] || Number(t);
  const unit = (n, u) => u === "year" ? [n * 12, "m"] : [n, u[0]];
  const EXPIRY = /\b(?:(?:which|that|and|it|its|is|will|with|has|an|the)\s+)*(?:expir(?:es|e|y|ing|ed)|exp|best before|use before|use by|valid (?:till|until|up ?to)|good (?:till|until))\b(?:\s+(?:date|on|is|by|at|of|the)\b)*/;
  const MADE = /\b(?:made|manufactured|manufacturing|packed|packaged|mfg|mfd)\b(?:\s+(?:date|on|is|in)\b)*/;
  const MONTH = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/;
  const two = n => String(n).padStart(2, "0"), iso = d => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  const addMonths = (d, n) => { const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate(); return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)); };
  const add = (d, n, u) => u === "m" ? addMonths(d, n) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + n * (u === "w" ? 7 : 1));
  const lastOf = t => { const [y, m, d] = t.split("-").map(Number); return d ? new Date(y, m - 1, d) : new Date(y, m, 0); };

  // spoken(text) reads a full date with its year, or gives null.
  function read(words, { boards, time, spoken, now = new Date() }) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), out = { words, name: "", date: null, years: null, near: null, board: null, reminder: null, missed: false, note: "", made: null, extra: "" };
    // Same length as what was said, so any part can be copied from the original. "|" marks a gap.
    let t = words.toLowerCase().replace(/\ba\.\s?m\.?/g, m => "am".padEnd(m.length)).replace(/\bp\.\s?m\.?/g, m => "pm".padEnd(m.length)).replace(/,(?=\s*20\d\d\b)/g, " ").replace(/[,;!?]|\.(?!\d)/g, "|"); if (t.length !== words.length) words = t;
    const cut = (a, b) => { t = t.slice(0, a) + "|".repeat(b - a) + t.slice(b); };
    let m;

    // Note: everything after the word, up to the next part.
    const e0 = t.search(EXPIRY); m = /\b(?:(?:and|with|add|a|the)\s+)*notes?\b(?:\s+(?:that|is|says?|saying)\b)?[\s:|]*/.exec(t);
    if (m && /[a-z]/.test(t.slice(0, m.index))) {
      const from = m.index + m[0].length, rest = t.slice(from), stop = [/\b(?:and\s+|please\s+)*(?:remind|no reminder|don't remind|do not remind)/, ...(e0 < 0 || e0 > m.index ? [EXPIRY] : [])].map(r => rest.search(r)).filter(n => n >= 0), to = from + (stop.length ? Math.min(...stop) : rest.length);
      out.note = words.slice(from, to).replace(/^[\s,.]+|[\s,.]+$/g, "").slice(0, 200); cut(m.index, to);
    }

    // Reminder.
    let on = null; m = /\b(?:(?:and|with|please)\s+)*(?:no reminders?|without (?:a )?reminders?|(?:don't|dont|do not) remind(?: me)?)\b/.exec(t);
    if (m) { out.reminder = { none: true }; cut(m.index, m.index + m[0].length); }
    else if ((m = /\b(?:(?:and|also|please|set|with|a)\s+)*remind(?:er|ers)?\b(?:\s+(?:me|is|for|about|it)\b)*/.exec(t))) {
      let at = m.index + m[0].length, hit, r = { n: null, u: "d", time: null, every: null }, any = false;
      const end = "(?:\\s+(?:it\\s+)?(?:expir(?:es|y|ing)|the expiry(?: date)?))?", next = p => { hit = new RegExp("^[\\s|]*(?:(?:and|then|also|starting|starts|from|again)\\s+)*" + p).exec(t.slice(at)); if (hit) { at += hit[0].length; any = true; } return hit; };
      for (let go = true; go;) {
        go = false;
        if (r.n === null && next(N + "\\s+" + UNIT + "\\s+(?:before|earlier|prior|ahead|in advance)\\b" + end)) { [r.n, r.u] = unit(num(hit[1]), hit[2]); go = true; }
        else if (r.n === null && next("on (?:the|that) (?:same |expiry )?(?:day|date)\\b" + end)) { r.n = 0; go = true; }
        else if (!r.every && next("(?:every\\s+(?:" + N + "\\s+)?(day|week|month|year)s?|(daily|weekly|monthly))\\b(?:\\s+(?:until|till)" + end + ")?")) { r.every = hit[3] ? [1, { daily: "d", weekly: "w", monthly: "m" }[hit[3]]] : unit(hit[1] ? num(hit[1]) : 1, hit[2]); go = true; }
        else if (!r.time && next("at\\s+(\\d{1,2})(?:[:.](\\d\\d))?\\s*(am|pm|o'?clock)?\\b(?:\\s+(?:in the |at )?(morning|afternoon|evening|night)\\b)?")) {
          let h = Number(hit[1]); const pm = hit[3] === "pm" || hit[4] && hit[4] !== "morning", am = hit[3] === "am" || hit[4] === "morning";
          if (h <= 12) { if (am) h %= 12; else if (pm || h < 7) h = h % 12 + 12; } if (h < 24 && Number(hit[2] || 0) < 60) r.time = two(h) + ":" + (hit[2] || "00"); go = true;
        }
        // "Remind me on 3 January": counted back from the expiry date below.
        else if (r.n === null && !on) { const d = MONTH.test(t.slice(at, at + 30)) && find(at, true); if (d && /^[\s|]*(?:on)?\s*$/.test(t.slice(at, d.from))) { on = d; at = d.to; any = go = true; } }
      }
      if (any) out.reminder = r; else { out.missed = true; const rest = t.slice(at), stop = rest.search(/\||\bexpir|\bbest before|\buse by/); at += stop < 0 ? rest.length : stop; }
      cut(m.index, at);
    }

    // Looks for a date in what is left, longest first. Without its year it isn't a date yet: the person picks the year. "near" only helps count the reminder.
    function find(from, near) {
      const all = [...t.matchAll(/[^\s|]+/g)].filter(x => x.index >= from).map(x => ({ w: x[0], at: x.index, to: x.index + x[0].length })), some = near ? all.slice(0, 7) : all;
      const windows = work => { for (let n = Math.min(9, some.length); n > 0; n--) for (let i = 0; i + n <= some.length; i++) { const a = some[i].at, b = some[i + n - 1].to; if (t.slice(a, b).includes("|")) continue; const got = work(t.slice(a, b), i); if (got) return { ...got, from: a, to: b }; } return null; };
      const day = /^(\d{1,2}(st|nd|rd|th)?|first|second|third|\w+teenth|\w+ieth)$/;
      return windows((w, i) => { const d = spoken(w); if (!d) return null; return d.length === 7 && i && day.test(some[i - 1].w) && MONTH.test(w) ? null : { date: d }; })
        || windows(w => {
          if (w === "today") return { date: iso(today) }; if (w === "tomorrow") return { date: iso(add(today, 1, "d")) }; if (w === "day after tomorrow") return { date: iso(add(today, 2, "d")) }; if (w === "yesterday") return { date: iso(add(today, -1, "d")) };
          const r = new RegExp("^(?:in|after|within)\\s+" + N + "\\s+" + UNIT + "$").exec(w); return r ? { date: iso(add(today, ...unit(num(r[1]), r[2]))) } : null; })
        || windows((w, i) => {
          if (!MONTH.test(w)) return null; const years = []; for (let y = today.getFullYear() - 1; y < today.getFullYear() + 9 && years.length < 4; y++) { const d = spoken(w + " " + y); if (d && (d.length === 10 || near)) years.push(d); }
          return years.length && !(years[0].length === 7 && i && day.test(some[i - 1].w)) ? { years } : null; });
    }

    // Made date first, so it can never be taken for the expiry.
    if ((m = MADE.exec(t))) { const d = find(m.index + m[0].length, true); if (d && /^\s*$/.test(t.slice(m.index + m[0].length, d.from))) { out.made = d.date || d.years[0]; cut(m.index, d.to); } }
    m = EXPIRY.exec(t); let past = false;
    let got = m && find(m.index + m[0].length, true); if (!got) got = find(0);
    if (m) { past = /expired/.test(m[0]); cut(m.index, m.index + m[0].length); }
    if (got) {
      cut(got.from, got.to);
      if (got.date) out.date = got.date;
      else { const before = got.years.filter(d => lastOf(d) < today), after = got.years.filter(d => lastOf(d) >= today); out.near = past && before.length ? before.at(-1) : after[0]; out.years = [...before.slice(-1), ...after.slice(0, 2)]; }
    }
    if (on) {
      const end = (out.date || out.near) && lastOf(out.date || out.near), days = (on.date ? [on.date] : on.years).map(lastOf).filter(d => end && d <= end).at(-1);
      if (days) out.reminder.n = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(days.getFullYear(), days.getMonth(), days.getDate())) / 864e5); else { out.reminder = null; out.missed = true; }
    }
    if (out.reminder && !out.reminder.none) out.reminder.time ||= time;

    // Board: "grocery board" anywhere, or a board's name said by itself.
    const escape = n => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), forms = n => n.toLowerCase().endsWith("y") ? escape(n.slice(0, -1)) + "(?:y|ies)" : escape(n) + "s?";
    const known = [...boards, { id: "secret", name: "Secret" }].sort((a, b) => b.name.length - a.name.length), lead = "(?:(?:and|put|save|keep|it|in|at|into|to|on|under|the|my)\\s+)*";
    for (const b of known) if ((m = new RegExp("(?:^|[\\s|])" + lead + "(?:" + forms(b.name) + "\\s+board|board\\s+(?:is\\s+)?" + forms(b.name) + ")(?=$|[\\s|])").exec(t))) { out.board = b.id; cut(m.index, m.index + m[0].length); break; }
    const chunks = [...t.matchAll(/[^|]+/g)].filter(c => c[0].trim()).map(c => ({ at: c.index, to: c.index + c[0].length, text: c[0].trim() }));
    if (out.board === null && chunks.length > 1) for (const c of [...chunks.slice(1), chunks[0]]) { const b = known.find(b => new RegExp("^" + lead + forms(b.name) + "$").test(c.text)); if (b) { out.board = b.id; chunks.splice(chunks.indexOf(c), 1); break; } }

    const tidy = c => { let s = words.slice(c.at, c.to).replace(/^[\s,.]+|[\s,.]+$/g, ""), was; do { was = s; s = s.replace(/^(?:add|save|new|item|please|i have|i bought|bought|put|my|name is|name|called|the|a|an|some|and|it|is|in|on)\s+/i, "").replace(/\s+(?:and|is|it|in|on|to|the|with|which|that|has|will|for|date)$/i, ""); } while (s !== was); return /^(?:and|is|it|in|on|to|the|with|for|date|add|save|please)$/i.test(s) ? "" : s; };
    const left = chunks.map(tidy).filter(Boolean); if (left.length) { out.name = (left[0][0].toUpperCase() + left[0].slice(1)).slice(0, 80); out.extra = left.slice(1).join(", "); }
    return out;
  }
  return { read };
})();
