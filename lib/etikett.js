// Findet in einem Flaschenfoto Umriss und Etikett (Verfahren aus der Shakerei, js/foto.js). Läuft nur auf dem Gerät, das Bild wird nirgends hingeschickt.
// Braucht eine einzelne, aufrechte Flasche vor einfarbigem Hintergrund (z. B. freigestellt); sonst null, dann zeigt die App das Foto oder man wählt das Etikett von Hand.
const STEPS = 40, canvas = () => typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
const med = a => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
const dim = i => [i.naturalWidth || i.width, i.naturalHeight || i.height]; // width wäre im Dokument die Anzeigegrösse
const hex = c => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');

/** Umriss der Flasche und Etikett als Rechteck; img: Bild oder Canvas. */
export function analyse(img) { const a = bottle(img); return a && a.fit(a.q); }
/** Wie analyse, dazu die freie Form des Etiketts (out). Rechnet in Häppchen, damit die Seite bedienbar bleibt. */
export async function detect(img) { const a = bottle(img); return a && a.fit(a.q, await outline(img, a.q, a.b)); }
/** Ganze Flasche: wie detect, dazu weitere Etikettteile (Halsetikett, Jahrgangsstreifen, Medaille) als parts mit Lage auf der Flasche:
    u halbe Breite und x Abstand von der Mitte in Anteilen des grössten Radius, low Höhe über dem Boden in Anteilen der Flasche */
export async function scan(img) {
  const a = bottle(img); if (!a) return null; const free = await outline(img, a.q, a.b), r = a.fit(a.q, free), { b } = a, H = b.end - b.y0, out = [];
  const place = spot(b);
  for (const [top, end] of [[b.cap + H * .012, r.box[1] - H * .008], [r.box[1] + r.box[3] + H * .008, b.end]]) { let from = top;
    for (let n = 0; n < 2 && end - from > H * .05; n++) { const o = await piece(img, { ...b, top: from, end }); if (!o) break; const box = around(o); out.push({ box, out: o, ...place(box) }); from = box[1] + box[3] + H * .008; } }
  return { ...r, ...place(r.box), parts: out };
}
const level = x => Math.abs(x) < .13 ? 0 : x; // kleine Abweichungen kommen vom Foto: Das Etikett sitzt mittig
const spot = b => box => ({ u: box[2] / 2 / b.r, x: level((box[0] + box[2] / 2 - b.mid) / b.r), low: Math.max(0, (b.end - box[1] - box[3]) / (b.end - b.y0)) });
/** Lage eines Rahmens auf der Flasche im Bild, null ohne erkennbare Flasche */
export function place(img, box) { const a = bottle(img); return a && spot(a.b)(box); }
/** Ein weiteres Etikett in einem Abschnitt der Flasche: verschiedene Höhen als Annahme, das klarste gewinnt und wird genau nachgezogen. Ist es klein klar und gross zu unruhig, gilt die kleine Fassung */
async function piece(img, b) {
  const [iw, ih] = dim(img), N = 5, h = (b.end - b.top) / 3, wide = k => Math.max(k, Math.ceil(k * .3 / ((b.end - b.top) * ih) * 2 * b.r * iw)); let best = null; if (wide(140) > 600) return null;
  const at = (i, w) => { const y = b.top + (b.end - b.top - h) * i / (N - 1), f = plane(img, { p: [[b.mid - b.r, y], [b.mid + b.r, y], [b.mid + b.r, y + h], [b.mid - b.r, y + h]], s: [0, 0] }, b, w, 36); if (f) f.foot = f.H - 1; return f; };
  const test = (f, o, s = 0) => { const m = cutout(f, o, .004), t = m && rate(f, m); if (!t) return null; const [, , w, h] = around(t.P); if (h > w * .95 && w > f.W * .6) return null; const disc = t.size / (w * h || 1), coin = disc > .735 && disc < .82 && w / h > .7 && w / h < 1.4 && w > f.W * .2 && t.solid > .93; return (t.near || coin && t.inner > t.P.length * .8) && t.sup >= (coin ? .84 : .88) - s && t.out >= .82 - s && t.solid >= .82 && t.top >= 2 && t.bottom <= f.H - 3 && t.inner >= t.P.length * .3 ? { t, m, v: t.score + t.size / (f.W * f.H) * .3 } : null; };
  for (let i = 0; i < N; i++) { await new Promise(r => setTimeout(r, 0)); const f = at(i, wide(140)); if (!f) return null; for (const thr of [55, 90]) for (const ref of [3, 1, 2]) { const o = { near: 2, thr, ref }, x = test(f, o); if (x && (!best || x.v > best.v)) best = { v: x.v, i, o, x, f }; } }
  if (!best) return null; let f = at(best.i, Math.min(700, wide(320))), x = f && test(f, best.o, .08); if (!x) { if (best.x.t.sup < .93 || best.x.t.out < .85) return null; f = best.f; x = best.x; } const g = regular(f, x.m, x.t) || x.t; return g.P.map(([u, v]) => [f.X + u / f.W * f.bw, f.Y + v / f.H * f.bh]);
}
function bottle(img) {
  const [iw, ih] = dim(img), k = Math.min(1, 520 / Math.max(iw, ih)), W = Math.max(8, Math.round(iw * k)), H = Math.max(8, Math.round(ih * k));
  const cv = canvas(); cv.width = W; cv.height = H; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H), at = i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
  let clear = 0; for (let i = 0; i < W * H; i++) if (d[i * 4 + 3] < 40) clear++;
  if (clear > W * H * .08) for (let i = 0; i < W * H; i++) mask[i] = d[i * 4 + 3] > 90 ? 1 : 0;
  else { // einfarbigen Hintergrund vom Rand her fluten
    const rim = []; for (let x = 0; x < W; x++) rim.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) rim.push(y * W, y * W + W - 1);
    const bg = [0, 1, 2].map(c => med(rim.map(i => d[i * 4 + c]))), near = (i, t) => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < t;
    if (rim.filter(i => near(i, 40)).length < rim.length * .8) return null;
    mask.fill(1); const st = rim.filter(i => near(i, 24)); st.forEach(i => { mask[i] = 0; });
    while (st.length) { const i = st.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && mask[j] && near(j, 24)) { mask[j] = 0; st.push(j); } }
  }
  // grösstes zusammenhängendes Stück
  const lab = new Int32Array(W * H); let best = 0, bn = 0, id = 0;
  for (let s = 0; s < W * H; s++) if (mask[s] && !lab[s]) { id++; let n = 0; const st = [s]; lab[s] = id; while (st.length) { const i = st.pop(), x = i % W; n++; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && mask[j] && !lab[j]) { lab[j] = id; st.push(j); } } if (n > bn) { bn = n; best = id; } }
  const L = [], Rr = []; let y0 = -1, y1 = -1; for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (lab[y * W + x] === best) { if (a < 0) a = x; b = x; } L[y] = a; Rr[y] = b; if (a >= 0) { if (y0 < 0) y0 = y; y1 = y; } }
  const h = y1 - y0 + 1; if (h < 60) return null; const shape = () => {
    const mids = []; for (let y = y0; y <= y1; y++) mids.push((L[y] + Rr[y]) / 2); const mid = med(mids);
    const wide = Math.max(...Array.from({ length: h }, (_, i) => Rr[y0 + i] - L[y0 + i] + 1)), skew = med(mids.map(m => Math.abs(m - mid))) / wide, off = mids.filter(m => Math.abs(m - mid) > wide * .07).length / h;
    return h / wide < 1.35 || h / wide > 7 || skew > .035 || off > .12 ? null : mid; // null: keine einzelne, aufrecht stehende Flasche
  };
  let mid = shape();
  if (mid == null) { // Karton links neben der Flasche: rechte Kante an der Achse des Halses spiegeln
    const neck = []; for (let y = y0 + Math.round(h * .015); y < y0 + h * .05; y++) neck.push((L[y] + Rr[y]) / 2, Rr[y] - L[y]); const ax = med(neck.filter((_, i) => i % 2 === 0)), nw = med(neck.filter((_, i) => i % 2));
    if (nw > h * .16) return null; for (let y = y0; y <= y1; y++) L[y] = Math.max(L[y], Math.round(2 * ax - Rr[y]));
    mid = shape(); if (mid == null || Math.abs(mid - ax) > h * .02) return null;
  }
  const half = y => { const v = []; for (let j = -1; j <= 1; j++) { const r = Math.min(y1, Math.max(y0, Math.round(y) + j)); const l = mid - L[r] + .5, w = Rr[r] - mid + .5; v.push(Math.abs(l - w) > .15 * Math.max(l, w) ? Math.min(l, w) : (l + w) / 2); } return med(v); };
  const px = (fy, from, to) => { const y = Math.round(y0 + fy * (h - 1)), r = half(y), o = []; for (let x = Math.round(mid + r * from); x <= mid + r * to; x++) if (x >= 0 && x < W) o.push(at(y * W + x)); return o; };
  const zone = (a, b, u = .55) => { const o = []; for (let f = a; f <= b; f += 1.5 / h) o.push(...px(f, -u, u)); return [0, 1, 2].map(c => med(o.map(p => p[c]))); };
  const dist = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
  // Profil von unten nach oben, in Anteilen der Höhe
  const p = []; for (let i = 0; i < STEPS; i++) p.push(half(y1 - i / (STEPS - 1) * (h - 1)) / h);
  const body = Math.max(...p), neckTop = p.findIndex((r, i) => i > STEPS * .3 && r < body * .62), neckY = neckTop < 0 ? .72 : neckTop / (STEPS - 1);
  // Verschluss: gleiche Farbe wie ganz oben
  const top = zone(.015, .045), w0 = half(y0 + .035 * h); let cap = .05; for (let f = .05; f < Math.min(.22, 1 - neckY + .02); f += .008) { const wf = half(y0 + f * h); if (wf > w0 * 1.25 || wf < w0 * .8) break; if (dist(zone(f, f + .006), top) < 85) cap = f; else if (f - cap > .025) break; } cap = Math.min(.22, Math.max(.05, cap + .008));
  // Farbe von Glas und Wein: Bereich über dem Boden und an der Schulter, der farbigere zählt
  const low = zone(.93, .965, .6), sh = zone(1 - neckY + .015, 1 - neckY + .05, .6), chroma = c => Math.max(...c) - Math.min(...c), raw = chroma(sh) > chroma(low) || dist(sh, low) > 260 ? sh : low; // reicht das Etikett bis zum Boden, zählt die Schulter
  // Etikett: bestes Rechteck auf dem Bauch der Flasche, danach Kanten, Neigung und Wölbung genau bestimmen
  const dark = [0, .05, .09].map(v => v ? zone(1 - neckY + v, 1 - neckY + v + .03, .6) : sh).find(c => c[0] + c[1] + c[2] < 200); // dunkle Schulter: sicher Glas, unten kann schon das Etikett sein
  let yShould = y0 + (1 - neckY) * h; while (yShould < y0 + h * .6 && half(yShould) < body * h * .93) yShould++;
  const found = search(cx.getImageData(0, 0, W, H).data, W, H, { x0: mid - body * h, x1: mid + body * h, y0: yShould, y1: y1 - h * .015, edge: true, glass: dark || raw, base: y1 - h * .05, tall: h });
  if (!found) return null; // kein Etikett gefunden: lieber das Foto zeigen
  const q0 = fine(img, [found[0] / W, found[1] / H, found[2] / W, found[3] / H]);
  const fit = (q, free) => { if (free && free.q) q = free.q; const out = free && free.out; let box = bounds(q);
    if (out && Math.abs(around(out)[0] + around(out)[2] / 2 - mid / W) * W < body * h * .08) box = around(out); else if (out) { const o = around(out), r = Math.min(mid / W, 1 - mid / W, Math.max(mid / W - o[0], o[0] + o[2] - mid / W)); box = [mid / W - r, o[1], 2 * r, o[3]]; } // Rahmen mittig zur Achse, so bleibt das Etikett auf der 3D-Flasche am selben Ort
    const r = half((box[1] + box[3] / 2) * H), u = Math.max(.45, Math.min(.96, box[2] * W / 2 / r)), base = y1 / H;
    return { form: p.map(x => Math.round(x / body * 100) / 100), slim: Math.round(body * 2000) / 1000, box, q, ...(out ? { out } : {}), ...(free && free.kind ? { kind: free.kind } : {}), u, low: Math.max(0, (base - box[1] - box[3]) / (h / H)), cap: hex(top), glass: hex(raw) }; };
  return { q: q0, fit, b: { mid: mid / W, r: body * h / W, top: yShould / H, end: y1 / H, y0: y0 / H, cap: y0 / H + cap * h / H, half: y => half(y * H) / W } };
}

/** Sucht das Etikett in der Nähe eines Rahmens [x, y, b, h] (Anteile), auch vor unruhigem Hintergrund. Liefert { box, q } oder null. sure: nur bei deutlichen Kanten */
export function snap(img, [x, y, w, h], sure = false) {
  const [iw, ih] = dim(img), a = Math.max(0, x - w * .3), b = Math.max(0, y - h * .3), a1 = Math.min(1, x + w * 1.3), b1 = Math.min(1, y + h * 1.3), k = Math.min(1, 150 / (w * iw), 320 / (h * ih));
  const W = Math.round((a1 - a) * iw * k), H = Math.round((b1 - b) * ih * k); if (W < 40 || H < 40) return null;
  const c = canvas(); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, a * iw, b * ih, (a1 - a) * iw, (b1 - b) * ih, 0, 0, W, H);
  const X = v => (v - a) / (a1 - a) * W, Y = v => (v - b) / (b1 - b) * H, f = search(g.getImageData(0, 0, W, H).data, W, H, { x0: 1, x1: W - 2, y0: 1, y1: H - 2, near: [X(x), Y(y), X(x + w), Y(y + h)], min: sure ? .62 : .42, flat: sure ? .6 : .4 });
  if (!f) return null; const q = fine(img, [a + f[0] / W * (a1 - a), b + f[1] / H * (b1 - b), a + f[2] / W * (a1 - a), b + f[3] / H * (b1 - b)]); return { q, box: bounds(q) };
}

/** Etikett in der Nähe eines Rahmens samt freier Form: zuerst über die ganze Flasche, sonst nur in der Umgebung des Rahmens. */
export async function seek(img, box, sure = false) {
  const a = await detect(img); if (a) { const [x, y, w, h] = a.box, i = Math.max(0, Math.min(x + w, box[0] + box[2]) - Math.max(x, box[0])) * Math.max(0, Math.min(y + h, box[1] + box[3]) - Math.max(y, box[1])); if (sure || i > .4 * Math.max(w * h, box[2] * box[3])) return { box: a.box, q: a.q, ...(a.out ? { out: a.out } : {}) }; }
  const f = snap(img, box, sure); if (!f && sure) return null; const [x, y, w, h] = f ? f.box : box, r = Math.min(w * .6, x + w / 2, 1 - x - w / 2);
  const o = await outline(img, f ? f.q : { p: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], s: [0, 0] }, { mid: x + w / 2, r, top: Math.max(0, y - h * .3), end: Math.min(1, y + h * 1.35), half: () => r, wild: true });
  if (o && o.q) return { q: o.q, box: bounds(o.q) }; if (o) return { q: f ? f.q : null, out: o.out, box: around(o.out) }; return f;
}

const T = 64; // ab diesem Farbsprung zählt eine Kante voll
/** Kantenstärke 0–1: waagrechte (Ey) und senkrechte (Ex) Kanten */
function edges(d, W, H) {
  const Ey = new Float32Array(W * H), Ex = new Float32Array(W * H), df = (i, j) => Math.min(1, (Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2])) / T);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; Ey[i] = df(i - W, i + W); Ex[i] = df(i - 1, i + 1); }
  return { Ey, Ex };
}
/** Bestes Etikett-Rechteck [x0, y0, x1, y1] in Pixeln. o: Suchbereich; edge: Rand des Bereichs ist die Flaschenkante; near: erwarteter Rahmen; glass: Farbe neben dem Etikett */
function search(d, W, H, o) {
  const { Ey, Ex } = edges(d, W, H), X0 = Math.max(1, Math.round(o.x0)), X1 = Math.min(W - 2, Math.round(o.x1)), Y0 = Math.max(2, Math.round(o.y0)), Y1 = Math.min(H - 3, Math.round(o.y1)), bw = X1 - X0, bh = Y1 - Y0; if (bw < 16 || bh < 24) return null;
  const mid = (X0 + X1) / 2, R = bw / 2, bend = [-.1, -.05, 0, .05, .1], n = X1 - X0 + 2;
  // Zeilen mit leichter Wölbung (Blick von oben oder unten): Summen von links, je Wölbung
  const sums = bend.map(c => { const S = new Float32Array((Y1 - Y0 + 1) * n); for (let y = Y0; y <= Y1; y++) { let t = 0; const o1 = (y - Y0) * n; for (let x = X0; x <= X1; x++) { const s = (x - mid) / R, yy = Math.round(y + c * R * (Math.sqrt(Math.max(0, 1 - s * s)) - .6)); let v = 0; for (let j = -1; j <= 1; j++) if (yy + j > 0 && yy + j < H) v = Math.max(v, Ey[(yy + j) * W + x]); t += v; S[o1 + x - X0 + 1] = t; } } return S; });
  const row = (y, a, b) => { let m = 0; const o1 = (y - Y0) * n; for (const S of sums) m = Math.max(m, S[o1 + b - X0 + 1] - S[o1 + a - X0]); return m / (b - a + 1); };
  const col = new Float32Array(n * (Y1 - Y0 + 2)); for (let x = X0; x <= X1; x++) { let t = 0; const o1 = (x - X0) * (Y1 - Y0 + 2); for (let y = Y0; y <= Y1; y++) { let v = 0; for (let j = -1; j <= 1; j++) v = Math.max(v, Ex[y * W + x + j]); t += v; col[o1 + y - Y0 + 1] = t; } }
  const side = (x, a, b) => { const o1 = (x - X0) * (Y1 - Y0 + 2); return (col[o1 + b - Y0 + 1] - col[o1 + a - Y0]) / (b - a + 1); };
  const peaks = (from, to, f, max, gap) => { const v = []; for (let i = from; i <= to; i++) v.push([f(i), i]); v.sort((a, b) => b[0] - a[0]); const r = []; for (const c of v) { if (r.length >= max) break; if (r.every(q => Math.abs(q - c[1]) > gap)) r.push(c[1]); } return r; };
  const ys = peaks(Y0, Y1, y => Math.max(row(y, Math.round(mid - R * .5), Math.round(mid + R * .5)), row(y, X0 + Math.round(R * .15), X1 - Math.round(R * .15))), 26, 2);
  const m1 = Y0 + Math.round(bh * .3), m2 = Y1 - Math.round(bh * .2), xs = peaks(X0, X1, x => side(x, m1, m2), 16, 2), eL = X0 + Math.max(1, Math.round(R * .05)), eR = X1 - Math.max(1, Math.round(R * .05)); if (o.edge) xs.push(eL, eR); if (o.near) { ys.push(Math.round(o.near[1]), Math.round(o.near[3])); xs.push(Math.round(o.near[0]), Math.round(o.near[2])); }
  const like = (y, a, b) => { let k = 0, m = 0; for (let x = a; x <= b; x += 2) { const i = (y * W + x) * 4; m++; if (Math.abs(d[i] - o.glass[0]) + Math.abs(d[i + 1] - o.glass[1]) + Math.abs(d[i + 2] - o.glass[2]) < 95) k++; } return k / (m || 1); };
  const out = new Map(), glass = (y, a, b) => { const k = y * 1e6 + a * 1e3 + b; if (!out.has(k)) out.set(k, like(y, a, b)); return out.get(k); };
  // wie viel vom Bild neben der Glasfarbe liegt im Rechteck? Summentabelle über den Bauch
  const I = o.glass && new Float32Array(n * (Y1 - Y0 + 2)); if (I) for (let y = Y0; y <= Y1; y++) { let t = 0; const o1 = (y - Y0 + 1) * n; for (let x = X0; x <= X1; x++) { const i = (y * W + x) * 4, z = Math.abs(d[i] - o.glass[0]) + Math.abs(d[i + 1] - o.glass[1]) + Math.abs(d[i + 2] - o.glass[2]); t += Math.abs(x - mid) > R * .9 ? 0 : z < 45 ? 0 : Math.min(1, z / 130); I[o1 + x - X0 + 1] = I[o1 - n + x - X0 + 1] + t; } }
  const sum = (a, t, b, e) => { const A = a - X0, B = b - X0 + 1, C = (t - Y0) * n, D = (e - Y0 + 1) * n; return I[D + B] - I[D + A] - I[C + B] + I[C + A]; }, all = I ? sum(X0, Y0, X1, Y1) || 1 : 1;
  if (I) { // Anfang und Ende der längsten Zeilenfolge, die sich vom Glas abhebt: auch schräge oder runde Etiketten
    let run = null, cur = null; for (let y = Y0; y <= Y1; y++) { if (sum(X0, y, X1, y) > bw * .3) { cur ||= [y, y]; cur[1] = y; } else if (cur && y - cur[1] > bh * .05) { if (!run || cur[1] - cur[0] > run[1] - run[0]) run = cur; cur = null; } } if (cur && (!run || cur[1] - cur[0] > run[1] - run[0])) run = cur; if (run) ys.push(run[0], run[1]); }
  let best = null, bs = -1; xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  for (const l of xs) for (const r of xs) { const w = r - l; if (w < bw * (o.near ? .35 : .42)) continue; if (o.edge && Math.abs((l + r) / 2 - mid) > R * .16) continue;
    const atL = o.edge && l <= eL + 1, atR = o.edge && r >= eR - 1, pad = Math.round(w * .06), cov = ys.map(y => row(Math.max(Y0, Math.min(Y1, y)), l + pad, r - pad));
    for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length; j++) { const t = ys[i], b = ys[j], h = b - t, q = h / w; if (t < Y0 || b > Y1 || q < (o.flat || .4) || q > 2.6 || (o.edge && (h < bh * .22 || h > bh * .9))) continue;
      const sl = atL ? .62 : side(l, t, b), sr = atR ? .62 : side(r, t, b); let v = cov[i] * .28 + cov[j] * .28 + sl * .17 + sr * .17 + Math.min(cov[i], cov[j], sl, sr) * .2;
      if (o.glass) { const g = 5, a1 = l + pad, b1 = r - pad; v += .13 * ((t - g > 0 ? glass(t - g, a1, b1) : 1) - glass(Math.min(b, t + g), a1, b1)) + .1 * ((b + g < H ? glass(b + g, a1, b1) : 1) - glass(Math.max(t, b - g), a1, b1)); const e = Math.max(2, Math.round(h * .12)), c = sum(l, t, r, b); if (b > o.base) v -= .13; v += .56 * c / all + .16 * c / (w * h) + .16 * Math.min(sum(l, t, r, t + e), sum(l, b - e, r, b)) / (w * e); }
      if (o.near) { const [a, c, e, f] = o.near; v -= .55 * ((Math.abs(l - a) + Math.abs(r - e)) / (e - a) + (Math.abs(t - c) + Math.abs(b - f)) / (f - c)) / 2; }
      if (v > bs) { bs = v; best = [l, t, r, b]; } } }
  return bs > (o.min || .5) ? best : null;
}
/** Genaue Lage auf dem grossen Bild: vier Ecken (Anteile, im Uhrzeigersinn ab oben links) und Wölbung oben/unten */
function fine(img, [l, t, r, b]) {
  const [iw, ih] = dim(img), mx = (r - l) * .09, my = (b - t) * .09, X = Math.max(0, l - mx), Y = Math.max(0, t - my), w = Math.min(1, r + mx) - X, h = Math.min(1, b + my) - Y, k = Math.min(1, 420 / (w * iw), 640 / (h * ih));
  const W = Math.max(8, Math.round(w * iw * k)), H = Math.max(8, Math.round(h * ih * k)), c = canvas(); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, X * iw, Y * ih, w * iw, h * ih, 0, 0, W, H);
  const { Ey, Ex } = edges(g.getImageData(0, 0, W, H).data, W, H), px = v => (v - X) / w * W, py = v => (v - Y) / h * H, val = (E, x, y) => { x = Math.round(x); y = Math.round(y); return x < 1 || y < 1 || x > W - 2 || y > H - 2 ? 0 : E[y * W + x]; }, N = 48;
  const hor = ([a, c, s], x0, x1) => { let v = 0; for (let i = 1; i < N; i++) { const u = i / N; v += val(Ey, x0 + (x1 - x0) * u, a + (c - a) * u + s * 4 * u * (1 - u)); } return v / (N - 1); };
  const ver = ([a, c], y0, y1) => { let v = 0; for (let i = 1; i < N; i++) { const u = i / N; v += val(Ex, a + (c - a) * u, y0 + (y1 - y0) * u); } return v / (N - 1); };
  // jede Kante für sich: Grob über alle Neigungen und Wölbungen, dann fein
  const best = (p, f, spans, keep) => { let b0 = p, v0 = f(p) + keep; for (const [m, st] of spans) { const o = b0, tr = (i, q) => { if (i === q.length) { const pen = q.reduce((a, x, z) => a + Math.abs(x - p[z]), 0) * .0012, v = f(q) - pen; if (v > v0) { v0 = v; b0 = q; } return; } for (let e = -m; e <= m; e += st) { const n = [...q]; n[i] = o[i] + e; tr(i + 1, n); } }; tr(0, [...o]); } return b0; };
  const xl = px(l), xr = px(r), yt = py(t), yb = py(b), sp = Math.max(3, H * .035), sx = Math.max(3, W * .035);
  const L = best([xl, xl], p => ver(p, yt, yb), [[sx, sx / 3], [2, 1]], .02), Q = best([xr, xr], p => ver(p, yt, yb), [[sx, sx / 3], [2, 1]], .02);
  const A = best([yt, yt, 0], p => hor(p, L[0], Q[0]), [[sp, sp / 3], [2, 1]], .02), B = best([yb, yb, 0], p => hor(p, L[1], Q[1]), [[sp, sp / 3], [2, 1]], .02), n = (x, y) => [X + x / W * w, Y + y / H * h].map(v => Math.max(0, Math.min(1, v)));
  return { p: [n(L[0], A[0]), n(Q[0], A[1]), n(Q[1], B[1]), n(L[1], B[0])], s: [A[2] / H * h, B[2] / H * h] };
}
/** Umriss eines Etiketts, das kein Rechteck ist (schräg, rund, Trapez, freie Form): { out: Liste [x, y] in Anteilen des Bildes }, sonst null.
    Mehrere Annahmen (Abweichung vom Glas, Farbe des Papiers) werden klein durchgerechnet; die mit der klarsten Kante rundum gewinnt und wird genau nachgezogen.
    { q }: doch ein gewöhnliches Etikett, das die Suche nach dem Rechteck nicht richtig getroffen hat. */
async function outline(img, q, b) {
  const free = await shapeless(img, q, b); if (b.wild) return free;
  const f = plane(img, q, b, 300); if (!f) return free; const P0 = r => r.map(([x, y]) => [(x - f.X) / f.bw * f.W, (y - f.Y) / f.bh * f.H]);
  const cur = P0(free && free.out ? free.out : sample(free && free.q || q)), n = await norm(f, cur, !free); if (!n) return free;
  const X = x => f.X + x / f.W * f.bw, Y = y => f.Y + y / f.H * f.bh;
  return n.q ? { q: { p: n.q.p.map(([x, y]) => [X(x), Y(y)]), s: n.q.s.map(v => v / f.H * f.bh) }, kind: 'rect' } : { out: n.P.map(([x, y]) => [X(x), Y(y)]), kind: n.kind };
}
const sample = q => { const Q = [], side = (a, b, s) => { for (let i = 0; i <= 30; i++) { const u = i / 30; Q.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u) + s * 4 * u * (1 - u)]); } }; side(q.p[0], q.p[1], q.s[0]); side(q.p[2], q.p[3], q.s[1]); return Q; };
/** Gängige Etikettformen um die Achse c: h halbe Breite, t oben, b unten, k Formwert (Eckradius, Höhe des Bogens, Beginn der Spitze), u und v Wölbung oben und unten */
const FORM = {
  rect: { k: [0], p: ({ c, h, t, b }) => [[c - h, t], [c + h, t], [c + h, b], [c - h, b]] },
  round: { k: [.12, .25], p: ({ c, h, t, b, k }) => { const r = Math.min(k * h, (b - t) / 2), o = [], arc = (x, y, a) => { for (let i = 0; i <= 8; i++) { const w = a + i / 16 * Math.PI; o.push([x + r * Math.cos(w), y + r * Math.sin(w)]); } }; arc(c - h + r, t + r, Math.PI); arc(c + h - r, t + r, -Math.PI / 2); arc(c + h - r, b - r, 0); arc(c - h + r, b - r, Math.PI / 2); return o; } },
  bogen: { k: [.15, .3, .5], p: ({ c, h, t, b, k }) => { const o = [], r = k * (b - t); for (let i = 0; i <= 28; i++) { const w = Math.PI + i / 28 * Math.PI; o.push([c + h * Math.cos(w), t + r + r * Math.sin(w)]); } o.push([c + h, b], [c - h, b]); return o; } },
  oval: { k: [0], p: ({ c, h, t, b }) => Array.from({ length: 64 }, (_, i) => { const w = i / 32 * Math.PI; return [c + h * Math.cos(w), (t + b) / 2 + (b - t) / 2 * Math.sin(w)]; }) },
  wappen: { k: [.3, .5], p: ({ c, h, t, b, k }) => { const o = [[c - h, t], [c + h, t]], y = lerp(b, t, k); for (let i = 0; i <= 14; i++) { const w = i / 14, e = 1 - w; o.push([c + e * e * h + 2 * e * w * h, e * e * y + 2 * e * w * lerp(y, b, .6) + w * w * b]); } for (let i = 14; i >= 0; i--) { const w = i / 14, e = 1 - w; o.push([c - e * e * h - 2 * e * w * h, e * e * y + 2 * e * w * lerp(y, b, .6) + w * w * b]); } return o; } },
};
/** Standardform in einem Rahmen [x, y, b, h] (Anteile) für ein Bild mit iw × ih Pixeln, als Liste von Punkten in Anteilen */
export function standard(kind, [x, y, w, h], iw, ih) {
  const a = { c: (x + w / 2) * iw, h: w / 2 * iw, t: y * ih, b: (y + h) * ih, k: { round: .16, bogen: .3, wappen: .42 }[kind] || 0 }, m = (a.t + a.b) / 2, d = Math.min(a.h, (a.b - a.t) / 2) * .42;
  const P = kind === 'raute' ? [[a.c, a.t], [a.c + a.h, m], [a.c, a.b], [a.c - a.h, m]] : kind === 'achteck' ? [[a.c - a.h + d, a.t], [a.c + a.h - d, a.t], [a.c + a.h, a.t + d], [a.c + a.h, a.b - d], [a.c + a.h - d, a.b], [a.c - a.h + d, a.b], [a.c - a.h, a.b - d], [a.c - a.h, a.t + d]] : (FORM[kind] || FORM.rect).p(a);
  return P.map(([u, v]) => [u / iw, v / ih]);
}
/** Punkte einer Standardform, dicht gesetzt und der Rundung der Flasche folgend */
function mould(kind, a) { const m = (a.t + a.b) / 2; return spread(FORM[kind].p(a)).map(([x, y]) => { const e = 1 - Math.min(1, ((x - a.c) / a.h) ** 2), w = (y - a.t) / (a.b - a.t || 1); return [x, y + e * lerp(a.u, a.v, w)]; }); }
/** Vergleicht den gefundenen Umriss P mit den Standardformen: Eine gewinnt, wenn sie deutlich besser sitzt oder fast gleich liegt. plain: P ist schon ein Rechteck */
async function norm(f, P, plain) {
  const { W, H, L, R, foot } = f, box = Q => { const [x, y, w, h] = around(Q); return { c: Math.abs(x + w / 2 - W / 2) < W * .05 ? W / 2 : x + w / 2, h: w / 2, t: y, b: y + h, u: 0, v: 0 }; };
  const m0 = fill(P, W, H), b0 = box(P), ref = { ...f, lo: Math.min(b0.t, f.lo) - H * .01, hi: Math.max(b0.b, f.hi) + H * .01 }, sym = mirror(m0, W, H), g = (sym < .9 && glassOf(ref, null, 3)) || glassOf(f, grow(m0, Math.round(W * .03), 1, W, H), 3) || glassOf(ref, null, 3); if (!g) return null; // schiefer Umriss: Glas nur über und unter dem Etikett messen, sonst zählt als Glas, was er verpasst hat
  // Abweichung vom Glas als Summentabelle je Zeile
  const D = new Float32Array((W + 1) * H); let all = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; if (y < foot && x >= L[y] && x <= R[y]) { const e = far(f, g, x, y, 2); v = e > 1e5 ? 0 : Math.max(0, Math.min(1, (e - 30) / 60)); } D[y * (W + 1) + x + 1] = D[y * (W + 1) + x] + v; all += v; }
  if (all < W * H * .03) return null; const memo = new Map();
  const value = Q => { const r = rimOf(f, Q, g); if (r.inner < Q.length * .22) return null; let on = 0, n = 0; const lo = new Float32Array(H).fill(1e9), hi = new Float32Array(H).fill(-1); for (let i = 0; i < Q.length; i++) { const a = Q[i], z = Q[(i + 1) % Q.length], k = Math.max(1, Math.ceil(Math.abs(a[1] - z[1]))); for (let j = 0; j <= k; j++) { const y = Math.round(lerp(a[1], z[1], j / k)), x = lerp(a[0], z[0], j / k); if (y >= 0 && y < H) { lo[y] = Math.min(lo[y], x); hi[y] = Math.max(hi[y], x); } } }
    for (let y = 0; y < H; y++) if (hi[y] >= 0) { const a = Math.max(L[y], Math.round(lo[y])), z = Math.min(R[y], Math.round(hi[y])); if (z > a) { on += D[y * (W + 1) + z + 1] - D[y * (W + 1) + a]; n += z - a + 1; } }
    return { ...r, v: .4 * r.sup + .22 * r.out + .23 * on / all + .15 * on / (n || 1) }; };
  const now = value(spread(P)); if (now) { now.sym = sym; now.v -= .25 * Math.max(0, .93 - sym); } // Etiketten sind meist gespiegelt gleich
  let best = null, t0 = performance.now(); const seeds = [b0], S = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[y * W + x] = D[y * (W + 1) + x + 1] - D[y * (W + 1) + x] > .5 ? 1 : 0; const big = solid(S, W, H); if (big) seeds.push(box(trace(big, W, H))); const round = !now || now.v < .85 ? [.3, .5, .7].flatMap(y => [.2, .34].map(r => ({ c: W / 2, h: r * W, t: y * H - r * W, b: y * H + r * W, u: 0, v: 0 }))) : []; // nichts Klares gefunden: auch kleine runde Etiketten an mehreren Stellen versuchen
  const lim = a => a.h > W * .16 && a.h < W * .53 && a.b - a.t > W * .25 && a.t > -2 && a.b < H + 2 && Math.abs(a.c - W / 2) < W * .06;
  for (const kind of Object.keys(FORM)) for (const k of FORM[kind].k) { if (performance.now() - t0 > 24) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
    for (const seed of kind === 'oval' ? [...seeds, ...round] : seeds) { let a = { ...seed, k }, s = value(mould(kind, a)); for (const st of [.07, .03, .012]) for (let again = 0, moved = true; moved && again < 5; again++) { moved = false; for (const key of ['t', 'b', 'h', ...(FORM[kind].k.length > 1 ? ['k'] : []), 'v', 'u', 'c']) for (const sg of [-1, 1]) for (let run = 0; run < 6; run++) { const z = { ...a, [key]: a[key] + sg * st * (key === 'k' ? 1.2 : key === 'u' || key === 'v' ? W * .4 : key === 'c' ? W * .3 : W) }; if (!lim(z) || (z.k && z.k < (kind === 'round' ? .04 : kind === 'wappen' ? .22 : .1)) || Math.abs(z.u) > W * .09 || Math.abs(z.v) > W * .09 || (kind !== 'rect' && kind !== 'oval' && z.k > (kind === 'round' ? .5 : .75))) { if (kind !== 'rect' && kind !== 'oval' || !lim(z) || Math.abs(z.u) > W * .09 || Math.abs(z.v) > W * .09) break; } const e = value(mould(kind, z)); if (!e || (s && e.v <= s.v + .0015)) break; a = z; s = e; moved = true; } }
    if (s) { const v = s.v - (kind === 'rect' ? 0 : kind === 'wappen' ? .02 : .012); if (!best || v > best.w) best = { ...s, w: v, kind, a }; } } }
  if (!best) return null; const Q = mould(best.kind, best.a), m1 = fill(Q, W, H); let i = 0, o = 0; for (let k = 0; k < W * H; k++) { if (m0[k] && m1[k]) i++; if (m0[k] || m1[k]) o++; } const same = i / (o || 1);
  const gain = best.w - (now ? now.v : 0); if (!(best.sup > .8 && best.out > .8 && gain > (same < .7 ? .1 : .03) && (same > .7 || best.sup > .96 && best.out > .92) || !plain && same > .955 && gain > -.02)) return null;
  if (best.kind !== 'rect') return { P: Q, kind: best.kind }; if (plain && gain < .03) return null; const { c, h, t, b, u, v } = best.a; return { q: { p: [[c - h, t], [c + h, t], [c + h, b], [c - h, b]], s: [u, v] } };
}
/** Wie gleich sind linke und rechte Hälfte */
function mirror(m, W, H) { let i = 0, o = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = m[y * W + x], z = m[y * W + W - 1 - x]; if (a && z) i++; if (a || z) o++; } return i / (o || 1); }
function fill(P, W, H) { const c = canvas(); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); const d = g.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) o[i] = d[i * 4 + 3] > 127 ? 1 : 0; return o; }
/** Freie Form über die Abweichung vom Glas */
async function shapeless(img, q, b) {
  let t0 = performance.now(); const breathe = () => performance.now() - t0 < 24 ? null : new Promise(r => setTimeout(r, 0)).then(() => { t0 = performance.now(); });
  const small = plane(img, q, b, 130); if (!small) return null;
  const r0 = rate(small, small.rect); if (r0 && r0.sup > .92 && r0.out > .92 && r0.inner > r0.P.length * .2) return null; // Rechteck sitzt schon rundum
  const all = []; for (const o of TRY) { await breathe(); const m = cutout(small, o), t = m && rate(small, m); if (t && t.score > .8 && t.mid && !all.some(x => Math.abs(x.score - t.score) < .004 && Math.abs(x.size / t.size - 1) < .015)) all.push({ ...t, o }); }
  all.sort((x, y) => y.score - x.score); const big = all.length && plane(img, q, b, 300); if (!big) return null; let best = null;
  for (const { o } of all.slice(0, 3)) { await breathe(); const m0 = cutout(big, o); for (const m of m0 ? [m0, trim(m0, big.W, big.H, .16)] : []) { await breathe(); const t = m && rate(big, m); if (!t) continue; const f = regular(big, m, t);
    for (const x of f ? [f, t] : [t]) if (x.mid && x.sup > .85 && x.out > .85 && x.solid > .8 && x.score > .89 && (!best || x.score > best.score + (m === m0 ? 0 : .01))) best = { ...x, m, o, tail: m === m0 ? streak(m0, big.W, big.H) : 0 }; } }
  if (b.wild && best && (best.same > .8 || best.solid < .93 || best.sup < .93 || best.out < .93)) return null; // unruhiger Hintergrund: nur eindeutige Formen
  if (!best || best.same > .93 || (best.same > .8 && best.tail > .03)) return null; // unsicher, ohnehin ein Rechteck oder Rechteck mit Lichtstreifen
  const part = best.size / sumOf(big.rect); if ((best.inside > .85 && part < .6 || best.inside > .95 && part < .9) && rest(big, best) > REST) return null; // nur ein Bild oder Feld auf dem Etikett
  const X = x => big.X + x / big.W * big.bw, Y = y => big.Y + y / big.H * big.bh;
  if (best.quad) return { q: { p: best.quad.p.map(([x, y]) => [X(x), Y(y)]), s: best.quad.s.map(v => v / big.H * big.bh) } };
  const k = big.W * .004, n = best.P.length, P = best.P.map((a, i) => { const u = best.P[(i + n - 1) % n], v = best.P[(i + 1) % n], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [a[0] - (v[1] - u[1]) / l * k, a[1] + (v[0] - u[0]) / l * k]; }); // eine Spur nach innen, damit kein Glas am Rand bleibt
  return { out: P.map(([x, y]) => [X(x), Y(y)]) };
}
/** Ist der Umriss fast eine Ellipse oder ein Vieleck mit geraden oder gleichmässig gebogenen Seiten, gilt diese Form: Lichtflecken am Rand fallen so weg.
    Sie muss ebenso klare Kanten haben wie der Umriss selbst. quad: gewöhnliches, nur leicht geneigtes oder gewölbtes Rechteck */
function regular(f, mask, t) {
  const P = t.P, tol = f.W * .012, n = P.length, C = convex(P), fits = [], share = Q => P.filter(p => Q.some((a, i) => seg(p, a, Q[(i + 1) % Q.length]) < tol)).length / n;
  let use = P; for (let k = 0; k < 8; k++) { const e = ellipse(use); if (!e) break; fits.push({ share: share(e.pts), pts: e.pts }); const near = P.filter(p => Math.abs(e.off(p)) < tol * (k < 3 ? 4 : k < 5 ? 2 : 1.2)); if (near.length < n * .45) break; use = near; }
  const g = glassOf(f, mask, 3); for (const m of [3, 4, 5, 6]) { const G = reduce(C, m), x = G && sides(f, P, G, tol, g); if (x) fits.push({ share: share(x.pts) - (m - 4) * .03, ...x }); }
  let best = null; for (const x of fits.filter(x => x.share > .55).sort((a, b) => b.share - a.share).slice(0, 4)) { const pts = spread(x.pts), e = rimOf(f, pts, g), A = area(pts); if (e.sup < Math.min(.93, t.sup * .97) || e.out < .85 || A < t.size * .72 || A > t.size * 1.2) continue;
    const solid = A / area(convex(pts)), score = .45 * e.sup + .3 * e.out + .25 * Math.min(1, solid + .03) + Math.min(.04, A / (f.W * f.H) * .08); if (!best || x.share + e.sup > best.v) best = { ...t, ...e, P: pts, solid, score: Math.max(score, t.score), v: x.share + e.sup, quad: x.quad }; }
  return best;
}
/** Seiten eines Vielecks als Parabeln an den Umriss legen (ohne Ausreisser), Ecken als Schnittpunkte; runde Ecken nach der Glasfarbe abrunden */
function sides(f, P, G, tol, g) {
  const m = G.length, C = G.map((a, i) => { const z = G[(i + 1) % m], l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, u = [(z[0] - a[0]) / l, (z[1] - a[1]) / l]; const on = []; for (const p of P) { const t = ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / l, e = -(p[0] - a[0]) * u[1] + (p[1] - a[1]) * u[0]; if (t > .06 && t < .94 && Math.abs(e) < f.W * .1) on.push([t, e]); }
    if (on.length < 6) return null; const L = on.filter(p => p[0] < .36), M = on.filter(p => p[0] >= .36 && p[0] < .66), N = on.filter(p => p[0] >= .66), pick = l => l.filter((_, i) => i % Math.max(1, Math.floor(l.length / 5)) === 0); let best = null, bn = 0;
    for (const x of pick(L)) for (const y of pick(M)) for (const z of pick(N)) { const c = para(x, y, z); if (Math.abs(c[0]) * l > f.W) continue; const k = on.filter(p => Math.abs(at2(c, p[0]) - p[1]) < tol * .8).length - Math.abs(c[0]) / f.W; if (k > bn) { bn = k; best = c; } }
    if (!best) return null; return { a, u, l, c: best, at: t => { const e = at2(best, t); return [a[0] + u[0] * t * l - u[1] * e, a[1] + u[1] * t * l + u[0] * e]; }, t: p => ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / l }; });
  if (C.includes(null)) return null; const E = [];
  for (let i = 0; i < m; i++) { const A = C[(i + m - 1) % m], B = C[i]; let v = G[i]; for (let k = 0; k < 6 && v; k++) { const ta = A.t(v), tb = B.t(v); v = cross([A.at(ta - .02), A.at(ta + .02)], [B.at(tb - .02), B.at(tb + .02)]); } if (!v || Math.hypot(v[0] - G[i][0], v[1] - G[i][1]) > f.W * .2) return null; E.push(v); }
  const mid = [E.reduce((t, p) => t + p[0], 0) / m, E.reduce((t, p) => t + p[1], 0) / m], pts = [];
  const cut = E.map(v => { const l = Math.hypot(mid[0] - v[0], mid[1] - v[1]) || 1; let r = 0; while (r < f.W * .12) { const x = Math.round(v[0] + (mid[0] - v[0]) / l * (r * .4 + 2)), y = Math.round(v[1] + (mid[1] - v[1]) / l * (r * .4 + 2)); if (x < 0 || y < 0 || x >= f.W || y >= f.H || far(f, g, x, y, 2) > 60) break; r += f.W * .01; } return r; });
  C.forEach((c, i) => { const t0 = c.t(E[i]) + cut[i] / c.l, t1 = c.t(E[(i + 1) % m]) - cut[(i + 1) % m] / c.l; if (cut[i]) { const o = C[(i + m - 1) % m], a = o.at(o.t(E[i]) - cut[i] / o.l), b = c.at(t0); for (let k = 1; k < 6; k++) { const t = k / 6, w = 1 - t; pts.push([w * w * a[0] + 2 * w * t * E[i][0] + t * t * b[0], w * w * a[1] + 2 * w * t * E[i][1] + t * t * b[1]]); } } for (let k = 0; k <= 16; k++) pts.push(c.at(lerp(t0, t1, k / 16))); });
  const r = { pts }; if (m === 4) { // Reihenfolge oben links, oben rechts, unten rechts, unten links
    const k = E.map((p, i) => [p[0] + p[1], i]).sort((a, b) => a[0] - b[0])[0][1], q = [0, 1, 2, 3].map(i => E[(k + i) % 4]), S = [0, 1, 2, 3].map(i => C[(k + i) % 4]), bow = (c, a, b) => { const h = c.at((c.t(a) + c.t(b)) / 2); return h[1] - (a[1] + b[1]) / 2; }, side = (c, a, b) => { const h = c.at((c.t(a) + c.t(b)) / 2); return Math.abs(h[0] - (a[0] + b[0]) / 2); };
    const tilt = (a, b) => Math.abs((b[1] - a[1]) / (b[0] - a[0] || 1e-6)), lean = (a, b) => Math.abs((b[0] - a[0]) / (b[1] - a[1] || 1e-6)); if (tilt(q[0], q[1]) < .06 && tilt(q[3], q[2]) < .06 && lean(q[0], q[3]) < .05 && lean(q[1], q[2]) < .05 && side(S[1], q[1], q[2]) < f.W * .02 && side(S[3], q[3], q[0]) < f.W * .02 && Math.max(...cut) < f.W * .04) r.quad = { p: q, s: [bow(S[0], q[0], q[1]), bow(S[2], q[3], q[2])] }; }
  return r;
}
const at2 = (c, t) => (c[0] * t + c[1]) * t + c[2];
function para([a, x], [b, y], [c, z]) { const k = ((z - x) / (c - a) - (y - x) / (b - a)) / (c - b), l = (y - x) / (b - a) - k * (a + b); return [k, l, x - a * (k * a + l)]; }
function ellipse(P) {
  // kleinste Quadrate: a x² + b xy + c y² + d x + e y = 1, um den Schwerpunkt und auf 1 skaliert
  const n = P.length, mx = P.reduce((t, p) => t + p[0], 0) / n, my = P.reduce((t, p) => t + p[1], 0) / n, s = Math.sqrt(P.reduce((t, p) => t + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / n) || 1, M = Array.from({ length: 5 }, () => new Array(6).fill(0));
  for (const p of P) { const x = (p[0] - mx) / s, y = (p[1] - my) / s, v = [x * x, x * y, y * y, x, y, 1]; for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) M[i][j] += v[i] * v[j]; }
  for (let i = 0; i < 5; i++) { let k = i; for (let r = i; r < 5; r++) if (Math.abs(M[r][i]) > Math.abs(M[k][i])) k = r; [M[i], M[k]] = [M[k], M[i]]; if (Math.abs(M[i][i]) < 1e-9) return null; for (let r = 0; r < 5; r++) if (r !== i) { const t = M[r][i] / M[i][i]; for (let c = i; c < 6; c++) M[r][c] -= t * M[i][c]; } }
  const [a, b, c, d, e] = M.map((r, i) => r[5] / r[i]), D = 4 * a * c - b * b; if (D <= 0) return null;
  const x0 = (b * e - 2 * c * d) / D, y0 = (b * d - 2 * a * e) / D, F = 1 + a * x0 * x0 + b * x0 * y0 + c * y0 * y0, rad = t => { const v = (a * Math.cos(t) ** 2 + b * Math.cos(t) * Math.sin(t) + c * Math.sin(t) ** 2) / F; return v > 0 ? s / Math.sqrt(v) : 0; }, cx = mx + x0 * s, cy = my + y0 * s; if (!rad(0) || !rad(1.57)) return null;
  return { off: p => Math.hypot(p[0] - cx, p[1] - cy) - rad(Math.atan2(p[1] - cy, p[0] - cx)), pts: Array.from({ length: 120 }, (_, i) => { const t = i / 60 * Math.PI, r = rad(t); return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }) };
}
/** Konvexes Vieleck auf m Ecken bringen: immer die Seite weglassen, die am wenigsten Fläche dazugibt */
function reduce(C, m) { let G = C.slice(); if (G.length < m) return null; while (G.length > m) { let bi = -1, bv = 1e9, bp; const n = G.length; for (let i = 0; i < n; i++) { const a = G[(i + n - 1) % n], b = G[i], c = G[(i + 1) % n], e = G[(i + 2) % n], x = cross([a, b], [c, e], true); if (!x) continue; const v = area([b, x, c]); if (v < bv) { bv = v; bi = i; bp = x; } } if (bi < 0) return null; const k = (bi + 1) % n; G[bi] = bp; G.splice(k, 1); } return G; }
/** Schnittpunkt zweier Geraden; ahead: nur jenseits der gemeinsamen Seite */
function cross([a, b], [c, e], ahead) { const r = [b[0] - a[0], b[1] - a[1]], s = [e[0] - c[0], e[1] - c[1]], D = r[0] * s[1] - r[1] * s[0]; if (Math.abs(D) < 1e-6) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / D; if (ahead && (t < 1 || ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / D > 0)) return null; return [a[0] + r[0] * t, a[1] + r[1] * t]; }
const seg = (p, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); };
const TRY = []; for (const near of [0, 2]) for (const thr of [45, 70, 105]) for (const ref of [3, 1, 2]) TRY.push({ near, thr, ref }); for (const thr of [40, 65, 95]) TRY.push({ paper: true, thr, near: 2, ref: 3 });
/** Bauch der Flasche als Pixelfeld; L, R: Kanten der Flasche je Zeile; rect: das gefundene Rechteck als Maske */
function plane(img, q, b, w, min = 90) {
  const [iw, ih] = dim(img), bw = 2 * b.r, bh = b.end - b.top, k = Math.min(1, w / (bw * iw)), X = b.mid - b.r, Y = b.top, W = Math.round(bw * iw * k), H = Math.round(bh * ih * k); if (W < 90 || H < min) return null;
  const c = canvas(); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(img, X * iw, Y * ih, bw * iw, bh * ih, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, S = new Float32Array(H), L = new Int16Array(H), R = new Int16Array(H), rim = Math.max(2, Math.round(W * .02));
  for (let y = 0; y < H; y++) { const h = S[y] = b.half(Y + (y + .5) / H * bh) / b.r * W / 2; L[y] = Math.max(0, Math.ceil(W / 2 - h) + rim); R[y] = Math.min(W - 1, Math.floor(W / 2 + h) - rim); }
  const Q = [], n = 24, side = (p0, p1, s) => { for (let i = 0; i <= n; i++) { const u = i / n; Q.push([(lerp(p0[0], p1[0], u) - X) / bw * W, (lerp(p0[1], p1[1], u) + s * 4 * u * (1 - u) - Y) / bh * H]); } }; side(q.p[0], q.p[1], q.s[0]); side(q.p[2], q.p[3], q.s[1]);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.beginPath(); Q.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); const r = g.getImageData(0, 0, W, H).data, rect = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) rect[i] = r[i * 4] > 127 ? 1 : 0;
  const ys = Q.map(p => p[1]), bins = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bins[y * W + x] = Math.max(0, Math.min(BINS - 1, Math.floor(((x - W / 2) / S[y] + 1) / 2 * BINS)));
  return { d, bins, W, H, X, Y, bw, bh, L, R, rect, lo: Math.min(...ys) - H * .03, hi: Math.max(...ys) + H * .03, foot: Math.floor(H * .955) };
}
const BINS = 80;
/** Glasfarbe je Streifen neben der Achse, über und unter dem Etikett: Lichtstreifen laufen auf der Flasche von oben nach unten durch */
function glassOf(f, mask, ref) {
  const { d, W, L, R, lo, hi, foot, bins } = f, cut = (lo + hi) / 2, o = [], h = new Uint16Array(BINS * 768), n = new Uint32Array(BINS);
  for (const part of [0, 1]) { if (!(ref & (part + 1))) continue; h.fill(0); n.fill(0);
    for (let y = part ? Math.max(0, Math.ceil(cut)) : 0; y < (part ? foot : Math.min(foot, cut)); y += 2) for (let x = L[y], i = y * W + x; x <= R[y]; x++, i++) if (mask ? !mask[i] : y < lo || y > hi) { const b = bins[i], k = b * 768, j = i * 4; n[b]++; h[k + d[j]]++; h[k + 256 + d[j + 1]]++; h[k + 512 + d[j + 2]]++; }
    const g = new Float32Array(BINS * 3).fill(1e6); let k = 0; for (let b = 0; b < BINS; b++) if (n[b] > 5) { k++; for (let m = 0; m < 3; m++) { let c = 0, v = -1; const t = (n[b] >> 1) + 1; while (c < t) c += h[b * 768 + m * 256 + ++v]; g[b * 3 + m] = v; } } // Median je Streifen
    if (k > BINS * .4) o.push(g); }
  return o.length ? o : null;
}
const far = (f, g, x, y, near) => { const p = y * f.W + x, i = p * 4, d = f.d, n = f.bins[p], a = Math.max(0, n - near) * 3, z = Math.min(BINS - 1, n + near) * 3; let e = 1e9; for (const r of g) for (let j = a; j <= z; j += 3) { const t = Math.abs(d[i] - r[j]) + Math.abs(d[i + 1] - r[j + 1]) + Math.abs(d[i + 2] - r[j + 2]); if (t < e) e = t; } return e; };
/** Maske des Etiketts nach einer Annahme, sonst null */
function cutout(f, o, least) {
  const { d, W, H, L, R, foot } = f; let mask = null;
  if (o.paper) { // häufigste Farbe im Rechteck
    const n = new Map(); for (let i = 0; i < W * H; i++) if (f.rect[i]) { const k = (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | d[i * 4 + 2] >> 4; n.set(k, (n.get(k) || 0) + 1); }
    let k = 0, m = 0; n.forEach((v, c) => { if (v > m) { m = v; k = c; } }); const c = [(k >> 8) * 16 + 8, (k >> 4 & 15) * 16 + 8, (k & 15) * 16 + 8], a = new Uint8Array(W * H);
    for (let y = 0; y < foot; y++) for (let x = L[y]; x <= R[y]; x++) { const i = y * W + x; a[i] = Math.abs(d[i * 4] - c[0]) + Math.abs(d[i * 4 + 1] - c[1]) + Math.abs(d[i * 4 + 2] - c[2]) < o.thr ? 1 : 0; }
    return solid(a, W, H);
  }
  for (let round = 0; round < 3; round++) { const g = glassOf(f, mask, o.ref); if (!g) return null; const a = new Uint8Array(W * H);
    for (let y = 0; y < foot; y++) for (let x = L[y]; x <= R[y]; x++) { const e = far(f, g, x, y, o.near); a[y * W + x] = e < 1e5 && e > o.thr ? 1 : 0; }
    mask = solid(a, W, H, least); if (!mask) return null; }
  return mask;
}
/** Rand eines Umrisses prüfen: sup Anteil mit klarer Kante, out Anteil mit Glas gleich daneben, beides ohne den Flaschenrand; inner: Punkte, die zählen */
function rimOf(f, P, g) {
  const { d, W, H, L, R, foot } = f, n = P.length, cl = (v, m) => Math.max(0, Math.min(m - 1, Math.round(v))), s = W / 300; let good = 0, clear = 0, inner = 0;
  P.forEach((a, i) => { const u = P[(i + n - 2) % n], v = P[(i + 2) % n], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, nx = (v[1] - u[1]) / l, ny = -(v[0] - u[0]) / l, y = cl(a[1], H);
    if (a[0] < L[y] + 2.5 || a[0] > R[y] - 2.5) return; inner++; if (a[1] > foot - 1) return;
    let e = 0; for (const r of [1.5 + s, 1.5 + 2.5 * s]) { const i0 = (cl(a[1] + ny * r, H) * W + cl(a[0] + nx * r, W)) * 4, i1 = (cl(a[1] - ny * r, H) * W + cl(a[0] - nx * r, W)) * 4; e = Math.max(e, Math.abs(d[i0] - d[i1]) + Math.abs(d[i0 + 1] - d[i1 + 1]) + Math.abs(d[i0 + 2] - d[i1 + 2])); } if (e > 55) good++;
    const r = 2 + 4 * s; if (far(f, g, cl(a[0] + nx * r, W), cl(a[1] + ny * r, H), 3) < 75) clear++; });
  return { sup: inner ? good / inner : 1, out: inner ? clear / inner : 1, inner };
}
/** Punkte gleichmässig auf dem Umriss verteilen, im Uhrzeigersinn */
function spread(P) { const o = [], n = P.length, t = P.reduce((s, a, i) => { const z = P[(i + 1) % n]; return s + a[0] * z[1] - z[0] * a[1]; }, 0); const Q = t < 0 ? [...P].reverse() : P, len = Q.reduce((s, a, i) => { const z = Q[(i + 1) % n]; return s + Math.hypot(a[0] - z[0], a[1] - z[1]); }, 0) / 160; Q.forEach((a, i) => { const z = Q[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(a[0] - z[0], a[1] - z[1]) / len)); for (let j = 0; j < k; j++) o.push([lerp(a[0], z[0], j / k), lerp(a[1], z[1], j / k)]); }); return o; }
/** Güte einer Maske: sup Anteil des Randes mit klarer Kante, out Anteil mit Glas gleich daneben, solid Fläche zur konvexen Hülle, same Deckung mit dem Rechteck */
function rate(f, mask) {
  const { W, H } = f, P = smooth(trace(mask, W, H), W), n = P.length, g = glassOf(f, mask, 3); if (n < 20 || !g) return null;
  const { sup, out, inner } = rimOf(f, P, g);
  let both = 0, any = 0; for (let i = 0; i < W * H; i++) { if (f.rect[i] && mask[i]) both++; if (f.rect[i] || mask[i]) any++; }
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), C = convex(P), len = Q => Q.reduce((t, a, i) => { const z = Q[(i + 1) % Q.length]; return t + Math.hypot(a[0] - z[0], a[1] - z[1]); }, 0), rough = Math.max(0, len(P) / len(C) - 1.02), A = area(P), solid = A / area(C); return { P, sup, out, inner, solid, size: A, top: Math.min(...ys), bottom: Math.max(...ys), near: Math.abs((a0 + a1) / 2 - W / 2) < W * .12 && a1 - a0 > W * .12 && Math.max(...ys) - Math.min(...ys) < (a1 - a0) * 2.2, mid: Math.abs((a0 + a1) / 2 - W / 2) < W * .14 && a1 - a0 > W * .24, same: both / any, inside: both / (mask.reduce((a, b) => a + b, 0) || 1), score: .45 * sup + .3 * out + .25 * Math.min(1, solid + .03) + Math.min(.04, A / (W * H) * .08) - Math.min(.12, rough * .6) };
}
const around = P => { const x = P.map(p => p[0]), y = P.map(p => p[1]), a = Math.min(...x), b = Math.min(...y); return [a, b, Math.max(...x) - a, Math.max(...y) - b]; };
const lerp = (a, b, t) => a + (b - a) * t;
const area = P => Math.abs(P.reduce((t, a, i) => { const z = P[(i + 1) % P.length]; return t + a[0] * z[1] - z[0] * a[1]; }, 0)) / 2;
function convex(P) { const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } return o.slice(0, -1); }; return [...half(s), ...half(s.reverse())]; }
/** Äussere Kante der Maske im Uhrzeigersinn als Folge von Pixelecken */
function trace(m, W, H) {
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]; let s = m.indexOf(1); const x0 = s % W, y0 = (s / W) | 0, P = []; let x = x0, y = y0, k = 0; const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  // Ecke (x, y), Richtung k: rechts der Kante liegt das Etikett
  const inR = (x, y, k) => [on(x, y), on(x - 1, y), on(x - 1, y - 1), on(x, y - 1)][k], inL = (x, y, k) => [on(x, y - 1), on(x, y), on(x - 1, y), on(x - 1, y - 1)][k];
  do { P.push([x, y]); x += D[k][0]; y += D[k][1]; if (inL(x, y, k)) k = (k + 3) % 4; else if (!inR(x, y, k)) k = (k + 1) % 4; } while ((x !== x0 || y !== y0 || k !== 0) && P.length < 4 * W * H); return P;
}
/** Treppenstufen glätten, Ecken behalten, auf rund 160 Punkte verteilen */
function smooth(P, W) {
  const n = P.length, r = Math.max(2, Math.round(W * .012)), at = i => P[(i + n) % n], o = P.map((p, i) => { let x = 0, y = 0; for (let j = -r; j <= r; j++) { const a = at(i + j); x += a[0]; y += a[1]; } return [x / (2 * r + 1), y / (2 * r + 1)]; });
  const s = Math.max(1, n / 160), out = []; for (let i = 0; i < n; i += s) out.push(o[Math.floor(i)]); return out;
}
const grow = (a, r, v, W, H) => { const pass = (s, dx) => { const o = new Uint8Array(W * H), step = dx ? 1 : W, len = dx ? W : H, lines = dx ? H : W; for (let l = 0; l < lines; l++) { let n = 0; const at = j => s[dx ? l * W + j : j * W + l] === v ? 1 : 0; for (let j = 0; j < Math.min(r, len); j++) n += at(j); for (let j = 0; j < len; j++) { if (j + r < len) n += at(j + r); if (j - r - 1 >= 0) n -= at(j - r - 1); o[(dx ? l * W : l) + j * step] = n ? v : 1 - v; } } return o; }; return pass(pass(a, true), false); };
const part = (f, W, H, all) => { const id = new Int32Array(W * H); let best = 0, bn = 0, n = 0; for (let s = 0; s < W * H; s++) if (f(s) && !id[s]) { n++; let c = 0, edge = false; const st = [s]; id[s] = n; while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; c++; if (!x || !y || x === W - 1 || y === H - 1) edge = true; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && f(j) && !id[j]) { id[j] = n; st.push(j); } } if (all) all.push(edge); else if (c > bn) { bn = c; best = n; } } return [id, best, bn]; };
const largest = (a, W, H, least = .03) => { const [id, best, n] = part(i => a[i], W, H); return n < W * H * least ? null : a.map((_, i) => id[i] === best ? 1 : 0); };
const sumOf = a => { let n = 0; for (const v of a) n += v; return n; }, REST = .065;
/** Anteil eines schmalen Ausläufers neben der Mitte (Lichtstreifen); Aufsätze in der Mitte gehören zum Etikett */
function streak(m, W, H) { const t = trim(m, W, H, .16); if (!t) return 0; let n = 0, x = 0; for (let i = 0; i < m.length; i++) if (m[i] && !t[i]) { n++; x += i % W; } return n && Math.abs(x / n - W / 2) > W * .12 ? n / sumOf(m) : 0; }
/** Anteil im Rechteck neben der Maske, der nicht nach Glas aussieht (Schrift, Ränder) */
function rest(f, { m }) { const g = glassOf(f, m, 3), a = grow(m, Math.round(f.W * .03), 1, f.W, f.H); let n = 0, k = 0; if (!g) return 0; for (let y = 0; y < f.foot; y++) for (let x = f.L[y] + 3; x <= f.R[y] - 3; x++) { const i = y * f.W + x; if (!f.rect[i] || a[i]) continue; n++; if (far(f, g, x, y, 3) > 90) k++; } return n ? k / n : 0; }
/** Teile schmaler als 2 × share der Breite abtrennen, Ecken bleiben */
function trim(a, W, H, share, least) { const o = Math.round(W * share), core = largest(grow(a, o, 0, W, H), W, H, least && .001); if (!core) return null; const back = grow(core, o + Math.max(2, Math.round(W * .02)), 1, W, H); return largest(a.map((v, i) => v && back[i] ? 1 : 0), W, H, least); }
/** Grösstes Stück, Löcher (Schrift, Bilder) gefüllt, Lücken geschlossen, dünne Ausläufer (Lichtstreifen) entfernt */
function solid(m, W, H, least) {
  const r = Math.max(1, Math.round(W * .01)); let a = largest(grow(grow(m, r, 1, W, H), r, 0, W, H), W, H, least); if (!a) return null;
  const e = [true], [ids] = part(i => !a[i], W, H, e); a = a.map((v, i) => v || !e[ids[i]] ? 1 : 0);
return trim(a, W, H, .035, least);
}
const bounds = q => { const x = q.p.map(a => a[0]), y = q.p.map(a => a[1]), a = Math.min(...x), t = Math.min(...y, (y[0] + y[1]) / 2 + q.s[0]), b = Math.max(...y, (y[2] + y[3]) / 2 + q.s[1]); return [a, Math.max(0, t), Math.max(...x) - a, Math.min(1, b) - Math.max(0, t)]; };
const SIZE = 960; // grösste Kantenlänge des ausgeschnittenen Etiketts

/** Schneidet das Etikett entlang seiner Kanten aus und zieht es gerade (Neigung und Wölbung ausgeglichen). */
export function flat(img, q) {
  const [iw, ih] = dim(img), P = q.p.map(([x, y]) => [x * iw, y * ih]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w = (len(P[0], P[1]) + len(P[3], P[2])) / 2, h = (len(P[0], P[3]) + len(P[1], P[2])) / 2, k = Math.min(1, SIZE / Math.max(w, h));
  const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)), [bx, by, bw, bh] = bounds(q), sw = Math.max(2, Math.ceil(bw * iw * k) + 2), sh = Math.max(2, Math.ceil(bh * ih * k) + 2);
  const c = canvas(); c.width = sw; c.height = sh; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, sw, sh); g.imageSmoothingQuality = 'high'; g.drawImage(img, bx * iw, by * ih, sw / k, sh / k, 0, 0, sw, sh);
  const d = g.getImageData(0, 0, sw, sh).data, o = new ImageData(W, H), S = q.s.map(v => v * ih);
  for (let x = 0; x < W; x++) { const u = (x + .5) / W, e = 4 * u * (1 - u), ax = P[0][0] + (P[1][0] - P[0][0]) * u, ay = P[0][1] + (P[1][1] - P[0][1]) * u + S[0] * e, zx = P[3][0] + (P[2][0] - P[3][0]) * u, zy = P[3][1] + (P[2][1] - P[3][1]) * u + S[1] * e;
    for (let y = 0; y < H; y++) { const v = (y + .5) / H, fx = Math.max(0, Math.min(sw - 1.001, (ax + (zx - ax) * v - bx * iw) * k - .5)), fy = Math.max(0, Math.min(sh - 1.001, (ay + (zy - ay) * v - by * ih) * k - .5)), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i = (y0 * sw + x0) * 4, j = (y * W + x) * 4;
      for (let m = 0; m < 3; m++) o.data[j + m] = (d[i + m] * (1 - tx) + d[i + 4 + m] * tx) * (1 - ty) + (d[i + sw * 4 + m] * (1 - tx) + d[i + sw * 4 + 4 + m] * tx) * ty; o.data[j + 3] = 255; } }
  const r = canvas(); r.width = W; r.height = H; r.getContext('2d').putImageData(o, 0, 0); return r;
}

/** Schneidet einen Ausschnitt [x, y, b, h] in Anteilen aus und liefert ein Canvas. */
export function crop(img, [x, y, w, h]) {
  const [iw, ih] = dim(img), sw = Math.max(1, iw * w), sh = Math.max(1, ih * h), k = Math.min(1, SIZE / Math.max(sw, sh)), c = canvas();
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, iw * x, ih * y, sw, sh, 0, 0, c.width, c.height); return c;
}
