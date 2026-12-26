// Free text reader. Runs inside the browser; photos never leave this device.
// Models: PaddleOCR PP-OCRv5 mobile (Apache 2.0). Engine: ONNX Runtime Web (MIT).
"use strict";
importScripts("ort.wasm.min.js", "dates.js");
ort.env.wasm.wasmPaths = new URL("./", self.location.href).href;
const IPHONE = /iP(hone|ad|od)|Macintosh.*Safari(?!.*Chrome)/.test(navigator.userAgent);  // several threads can run out of memory there
ort.env.wasm.numThreads = self.crossOriginIsolated && !IPHONE ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;

const REC_H = 48;
let ready = null;
function load() {
  return ready ||= (async () => {
    const [det, rec, chars] = await Promise.all([
      ort.InferenceSession.create("det.onnx"), ort.InferenceSession.create("rec.onnx"), fetch("chars.json").then(r => r.json())]);
    return { det, rec, chars };
  })();
}
function pixels(bitmap, w, h) {
  const g = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high"; g.drawImage(bitmap, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
}
// The models expect blue, green, red order.
function tensor(data, w, h, mean, std) {
  const out = new Float32Array(3 * w * h), n = w * h;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (data[i * 4 + 2 - c] / 255 - mean[c]) / std[c];
  return new ort.Tensor("float32", out, [1, 3, h, w]);
}
function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = list => { const s = []; for (const q of list) {
    while (s.length > 1 && (s.at(-1)[0] - s.at(-2)[0]) * (q[1] - s.at(-2)[1]) - (s.at(-1)[1] - s.at(-2)[1]) * (q[0] - s.at(-2)[0]) <= 0) s.pop(); s.push(q); } s.pop(); return s; };
  return side(p).concat(side(p.slice().reverse()));
}
// Smallest tilted rectangle around the points: centre, long side, short side, angle of the long side.
function tilted(points) {
  const h = hull(points); let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of h) { const u = x * c + y * s, v = y * c - x * s; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const w = x1 - x0, hh = y1 - y0;
    if (!best || w * hh < best.area) { const u = (x0 + x1) / 2, v = (y0 + y1) / 2; best = { area: w * hh, cx: u * c - v * s, cy: u * s + v * c, w, h: hh, a: t }; }
  }
  if (!best) return null;
  if (best.h > best.w) { [best.w, best.h] = [best.h, best.w]; best.a += Math.PI / 2; }
  while (best.a > Math.PI * 3 / 4) best.a -= Math.PI;
  while (best.a <= -Math.PI / 4) best.a += Math.PI;
  return best;  // angle is from -45 to 135 degrees
}
async function find(m, bitmap, long) {
  const k = Math.min(long / Math.max(bitmap.width, bitmap.height), 2);
  const w = Math.max(32, Math.round(bitmap.width * k / 32) * 32), h = Math.max(32, Math.round(bitmap.height * k / 32) * 32);
  const out = await m.det.run({ [m.det.inputNames[0]]: tensor(pixels(bitmap, w, h), w, h, [.485, .456, .406], [.229, .224, .225]) });
  const p = out[m.det.outputNames[0]].data, seen = new Uint8Array(w * h), boxes = [], stack = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || p[i] < .3) continue;
    let sum = 0, n = 0; const edge = [];
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const q = stack.pop(), x = q % w, y = (q - x) / w; sum += p[q]; n++;
      let inside = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) { inside = false; continue; }
        const r = Y * w + X; if (p[r] < .3) inside = false; else if (!seen[r]) { seen[r] = 1; stack.push(r); }
      }
      if (!inside) edge.push([x, y]);
    }
    if (n < 12 || sum / n < .5) continue;
    const r = tilted(edge); if (!r || r.h < 2) continue;
    const grow = r.w * r.h * 1.6 / (2 * (r.w + r.h)) * 2;
    const sx = bitmap.width / w, sy = bitmap.height / h;
    boxes.push({ cx: (r.cx + .5) * sx, cy: (r.cy + .5) * sy, w: (r.w + 1 + grow) * sx, h: (r.h + 1 + grow) * sy, a: r.a });
  }
  return boxes;
}
async function read(m, bitmap, b, turned) {
  const a = b.a + (turned ? Math.PI : 0), w = Math.min(1600, Math.max(48, Math.round(b.w / b.h * REC_H)));
  const c = new OffscreenCanvas(w, REC_H), g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.translate(w / 2, REC_H / 2); g.scale(w / b.w, REC_H / b.h); g.rotate(-a); g.translate(-b.cx, -b.cy); g.drawImage(bitmap, 0, 0);
  const t = tensor(g.getImageData(0, 0, w, REC_H).data, w, REC_H, [.5, .5, .5], [.5, .5, .5]);
  const o = (await m.rec.run({ [m.rec.inputNames[0]]: t }))[m.rec.outputNames[0]], [, T, C] = o.dims, chars = [];
  let prev = 0;
  for (let i = 0; i < T; i++) {
    let k = 0, best = -1; for (let j = 0; j < C; j++) { const v = o.data[i * C + j]; if (v > best) { best = v; k = j; } }
    if (k && k !== prev) chars.push({ c: m.chars[k - 1] ?? "", p: best, x: (i + .5) / T });
    else if (k && k === prev) { const l = chars.at(-1); l.p = Math.max(l.p, best); l.x2 = (i + .5) / T; }
    prev = k;
  }
  return { text: chars.map(q => q.c).join(""), conf: chars.length ? chars.reduce((s, q) => s + q.p, 0) / chars.length : 0, chars, cx: b.cx, cy: b.cy, w: b.w, h: b.h, a };
}
// Safari can't blur a picture by itself, so this does the same thing by hand.
const CAN_BLUR = "filter" in OffscreenCanvasRenderingContext2D.prototype;
function blurByHand(c, sigma) {
  const g = c.getContext("2d"), w = c.width, h = c.height, img = g.getImageData(0, 0, w, h), d = img.data, r = Math.ceil(sigma * 2.5), k = [];
  let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); sum += v; }
  const t = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, b = 0, e = 0;
    for (let i = -r; i <= r; i++) { const p = (y * w + Math.min(w - 1, Math.max(0, x + i))) * 4, v = k[i + r]; a += d[p] * v; b += d[p + 1] * v; e += d[p + 2] * v; }
    const o = (y * w + x) * 3; t[o] = a / sum; t[o + 1] = b / sum; t[o + 2] = e / sum; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, b = 0, e = 0;
    for (let i = -r; i <= r; i++) { const p = (Math.min(h - 1, Math.max(0, y + i)) * w + x) * 3, v = k[i + r]; a += t[p] * v; b += t[p + 1] * v; e += t[p + 2] * v; }
    const o = (y * w + x) * 4; d[o] = a / sum; d[o + 1] = b / sum; d[o + 2] = e / sum; }
  g.putImageData(img, 0, 0);
}
// Printed dots are far apart up close. A slight blur joins them into letters.
function soften(bitmap, blur) {
  const long = Math.max(bitmap.width, bitmap.height), c = new OffscreenCanvas(bitmap.width, bitmap.height), g = c.getContext("2d");
  if (CAN_BLUR) { g.filter = `blur(${blur * long / 1000}px)`; g.drawImage(bitmap, 0, 0); return c; }
  const k = Math.min(1, 1600 / long), s = new OffscreenCanvas(Math.round(bitmap.width * k), Math.round(bitmap.height * k)), sg = s.getContext("2d");
  sg.imageSmoothingQuality = "high"; sg.drawImage(bitmap, 0, 0, s.width, s.height); blurByHand(s, blur * long * k / 1000);
  g.drawImage(s, 0, 0, c.width, c.height);
  return c;
}
async function readPhoto(bitmap, long = 1280, limit = 70, blur = 0) {
  const m = await load();
  if (blur) bitmap = soften(bitmap, blur);
  let boxes = await find(m, bitmap, long);
  boxes = boxes.filter(b => b.w > b.h * .6).sort((x, y) => y.w * y.h - x.w * x.h).slice(0, limit);
  const lines = [];
  // Text can run either way round. Try the clearest few both ways, separately for level and upright lines.
  for (const group of [boxes.filter(b => b.a <= Math.PI / 4), boxes.filter(b => b.a > Math.PI / 4)]) {
    if (!group.length) continue;
    const some = group.slice().sort((x, y) => y.w / y.h - x.w / x.h).slice(0, 5); let up = 0, down = 0;
    for (const b of some) { const p = await read(m, bitmap, b, false), q = await read(m, bitmap, b, true); up += p.conf * p.text.length; down += q.conf * q.text.length; }
    for (const b of group) { const l = await read(m, bitmap, b, down > up); if (l.text.trim() && l.conf > .4) lines.push(l); }
  }
  return lines;
}
// Cuts out the area around the date labels, straightens it and brings the print to a steady size.
async function closeUp(m, bitmap, anchors, blur, both) {
  const a = anchors[0].a, c = Math.cos(a), s = Math.sin(a), hs = anchors.map(l => l.h).sort((x, y) => x - y), h = hs[hs.length >> 1];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const l of anchors) { const u = l.cx * c + l.cy * s, v = l.cy * c - l.cx * s; x0 = Math.min(x0, u - l.w / 2); x1 = Math.max(x1, u + l.w / 2); y0 = Math.min(y0, v - l.h / 2); y1 = Math.max(y1, v + l.h / 2); }
  x0 -= h * (both ? 9 : 1); x1 += h * (both ? 9 : 13); y0 -= h * 2.5; y1 += h * 2.5;
  let k = Math.min(40 / h, 4); k = Math.min(k, 1500 / (x1 - x0), 1100 / (y1 - y0));
  const w = Math.max(32, Math.round((x1 - x0) * k)), hh = Math.max(32, Math.round((y1 - y0) * k)), cv = new OffscreenCanvas(w, hh), g = cv.getContext("2d");
  g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, w, hh);
  if (blur && CAN_BLUR) g.filter = `blur(${blur}px)`;
  g.scale(k, k); g.translate(-x0, -y0); g.rotate(-a); g.drawImage(bitmap, 0, 0);
  if (blur && !CAN_BLUR) blurByHand(cv, blur);
  const boxes = (await find(m, cv, Math.max(w, hh))).filter(b => b.w > b.h * .6 && b.a <= Math.PI / 4).slice(0, 40), out = [];
  for (const b of boxes) { const l = await read(m, cv, b, false); if (l.text.trim() && l.conf > .4) {
    const u = l.cx / k + x0, v = l.cy / k + y0;  // back to places on the photo
    out.push({ ...l, cx: u * c - v * s, cy: u * s + v * c, w: l.w / k, h: l.h / k, a: l.a + a }); } }
  return out;
}
// Looks at one photo in several ways. The date only counts when the looks agree.
async function readPacket(bitmap, side, quick) {
  const m = await load(), looks = [], add = lines => { const k = { ...Dates.look(lines), side }; looks.push(k); return k; };
  const base = add(await readPhoto(bitmap, quick ? 960 : 1280, quick ? 40 : 70));
  let anchors = base.labels.map(l => l.line).concat(base.dates.map(t => t.line), base.periods.map(p => p.line).filter(l => l.text.length < 45));
  if (!anchors.length) anchors = base.lines.filter(l => /BATCH|\bMRP|\bUSP|B\.? ?NO/i.test(l.text) && l.text.length < 30);
  const groups = [];
  for (const l of anchors) { const g = groups.find(g => Dates.turnGap(g[0].a, l.a) < .35); g ? g.push(l) : groups.push([l]); }
  for (const g of groups.slice(0, 2)) for (const blur of quick ? [1.2] : [0, 1.3, 2.2]) {
    add(await closeUp(m, bitmap, g, blur, !base.labels.length));
    if (!quick && looks.length >= 3 && Dates.decide(looks).expiry && looks.at(-1).dates.length) break;
  }
  // Small print, such as "24 months from Mfg. Date", needs a larger look.
  if (!quick && !Dates.decide(looks).expiry) for (const size of [1920, 2400]) add(await readPhoto(bitmap, size, 60));
  if (!quick && !looks.some(k => k.dates.length)) { add(await readPhoto(bitmap, 640, 40)); add(await readPhoto(bitmap, 1600, 40, 2)); }
  return { looks: looks.map(k => ({ side, kinds: k.kinds, dates: k.dates.map(({ line, ...t }) => t), periods: k.periods.map(({ line, ...p }) => p) })), names: Dates.names(base.lines, [bitmap.width, bitmap.height]),
    texts: base.lines.length, height: base.lines.map(l => l.h).sort((a, b) => a - b)[base.lines.length >> 1] || 0 };
}
self.onmessage = async e => {
  const { id, bitmap, long, limit, blur } = e.data;
  try {
    if (!bitmap) { await load(); postMessage({ id, ok: true }); return; }
    if (e.data.packet) {
      const t = performance.now(), size = [bitmap.width, bitmap.height], got = await readPacket(bitmap, e.data.side, e.data.quick);
      bitmap.close(); postMessage({ id, ok: true, size, ms: Math.round(performance.now() - t), ...got }); return;
    }
    const t = performance.now(), size = [bitmap.width, bitmap.height], lines = await readPhoto(bitmap, long, limit, blur);
    bitmap.close(); postMessage({ id, ok: true, lines, size, ms: Math.round(performance.now() - t) });
  } catch (err) { postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
