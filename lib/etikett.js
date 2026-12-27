// Findet in einem Flaschenfoto Umriss und Etikett (Verfahren aus der Shakerei, js/foto.js). Läuft nur auf dem Gerät, das Bild wird nirgends hingeschickt.
// Braucht eine einzelne, aufrechte Flasche vor einfarbigem Hintergrund (z. B. freigestellt); sonst null, dann zeigt die App das Foto oder man wählt das Etikett von Hand.
const STEPS = 40;
const med = a => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
const dim = i => [i.naturalWidth || i.width, i.naturalHeight || i.height]; // width wäre im Dokument die Anzeigegrösse
const hex = c => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');

/** img: Bild oder Canvas. hint: übliche Farbe des Inhalts, falls das Glas sie verdeckt. */
export function analyse(img) {
  const [iw, ih] = dim(img), k = Math.min(1, 520 / Math.max(iw, ih)), W = Math.max(8, Math.round(iw * k)), H = Math.max(8, Math.round(ih * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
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
  const half = y => { const v = []; for (let j = -1; j <= 1; j++) { const r = Math.min(y1, Math.max(y0, Math.round(y) + j)); v.push((Rr[r] - L[r] + 1) / 2); } return med(v); };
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
  const q = fine(img, [found[0] / W, found[1] / H, found[2] / W, found[3] / H]), box = bounds(q), cy = (box[1] + box[3] / 2) * H, r = half(cy);
  const u = Math.max(.45, Math.min(.96, box[2] * W / 2 / r)), base = y1 / H;
  return { form: p.map(x => Math.round(x / body * 100) / 100), slim: Math.round(body * 2000) / 1000, box, q, u, low: Math.max(0, (base - box[1] - box[3]) / (h / H)), cap: hex(top), glass: hex(raw) };
}

/** Sucht das Etikett in der Nähe eines Rahmens [x, y, b, h] (Anteile), auch vor unruhigem Hintergrund. Liefert { box, q } oder null. sure: nur bei deutlichen Kanten */
export function snap(img, [x, y, w, h], sure = false) {
  const [iw, ih] = dim(img), a = Math.max(0, x - w * .3), b = Math.max(0, y - h * .3), a1 = Math.min(1, x + w * 1.3), b1 = Math.min(1, y + h * 1.3), k = Math.min(1, 150 / (w * iw), 320 / (h * ih));
  const W = Math.round((a1 - a) * iw * k), H = Math.round((b1 - b) * ih * k); if (W < 40 || H < 40) return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, a * iw, b * ih, (a1 - a) * iw, (b1 - b) * ih, 0, 0, W, H);
  const X = v => (v - a) / (a1 - a) * W, Y = v => (v - b) / (b1 - b) * H, f = search(g.getImageData(0, 0, W, H).data, W, H, { x0: 1, x1: W - 2, y0: 1, y1: H - 2, near: [X(x), Y(y), X(x + w), Y(y + h)], min: sure ? .62 : .42, flat: sure ? .6 : .4 });
  if (!f) return null; const q = fine(img, [a + f[0] / W * (a1 - a), b + f[1] / H * (b1 - b), a + f[2] / W * (a1 - a), b + f[3] / H * (b1 - b)]); return { q, box: bounds(q) };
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
  const W = Math.max(8, Math.round(w * iw * k)), H = Math.max(8, Math.round(h * ih * k)), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, X * iw, Y * ih, w * iw, h * ih, 0, 0, W, H);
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
const bounds = q => { const x = q.p.map(a => a[0]), y = q.p.map(a => a[1]), a = Math.min(...x), t = Math.min(...y, (y[0] + y[1]) / 2 + q.s[0]), b = Math.max(...y, (y[2] + y[3]) / 2 + q.s[1]); return [a, Math.max(0, t), Math.max(...x) - a, Math.min(1, b) - Math.max(0, t)]; };
const SIZE = 960; // grösste Kantenlänge des ausgeschnittenen Etiketts

/** Schneidet das Etikett entlang seiner Kanten aus und zieht es gerade (Neigung und Wölbung ausgeglichen). */
export function flat(img, q) {
  const [iw, ih] = dim(img), P = q.p.map(([x, y]) => [x * iw, y * ih]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w = (len(P[0], P[1]) + len(P[3], P[2])) / 2, h = (len(P[0], P[3]) + len(P[1], P[2])) / 2, k = Math.min(1, SIZE / Math.max(w, h));
  const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)), [bx, by, bw, bh] = bounds(q), sw = Math.max(2, Math.ceil(bw * iw * k) + 2), sh = Math.max(2, Math.ceil(bh * ih * k) + 2);
  const c = document.createElement('canvas'); c.width = sw; c.height = sh; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, sw, sh); g.imageSmoothingQuality = 'high'; g.drawImage(img, bx * iw, by * ih, sw / k, sh / k, 0, 0, sw, sh);
  const d = g.getImageData(0, 0, sw, sh).data, o = new ImageData(W, H), S = q.s.map(v => v * ih);
  for (let x = 0; x < W; x++) { const u = (x + .5) / W, e = 4 * u * (1 - u), ax = P[0][0] + (P[1][0] - P[0][0]) * u, ay = P[0][1] + (P[1][1] - P[0][1]) * u + S[0] * e, zx = P[3][0] + (P[2][0] - P[3][0]) * u, zy = P[3][1] + (P[2][1] - P[3][1]) * u + S[1] * e;
    for (let y = 0; y < H; y++) { const v = (y + .5) / H, fx = Math.max(0, Math.min(sw - 1.001, (ax + (zx - ax) * v - bx * iw) * k - .5)), fy = Math.max(0, Math.min(sh - 1.001, (ay + (zy - ay) * v - by * ih) * k - .5)), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i = (y0 * sw + x0) * 4, j = (y * W + x) * 4;
      for (let m = 0; m < 3; m++) o.data[j + m] = (d[i + m] * (1 - tx) + d[i + 4 + m] * tx) * (1 - ty) + (d[i + sw * 4 + m] * (1 - tx) + d[i + sw * 4 + 4 + m] * tx) * ty; o.data[j + 3] = 255; } }
  const r = document.createElement('canvas'); r.width = W; r.height = H; r.getContext('2d').putImageData(o, 0, 0); return r;
}

/** Schneidet einen Ausschnitt [x, y, b, h] in Anteilen aus und liefert ein Canvas. */
export function crop(img, [x, y, w, h]) {
  const [iw, ih] = dim(img), sw = Math.max(1, iw * w), sh = Math.max(1, ih * h), k = Math.min(1, SIZE / Math.max(sw, sh)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, iw * x, ih * y, sw, sh, 0, 0, c.width, c.height); return c;
}
