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
  // Etikett: längste Folge von Zeilen, die sich deutlich vom Inhalt abheben
  const rows = []; for (let f = 1 - neckY; f < .97; f += 1 / h) { const q = px(f, -.7, .7); rows.push([f, q.filter(c => dist(c, raw) > 95).length / q.length]); }
  let run = null, cur = null; for (const [f, s] of rows) { if (s > .42) { cur ||= [f, f]; cur[1] = f; } else if (cur && f - cur[1] > .045) { if (!run || cur[1] - cur[0] > run[1] - run[0]) run = cur; cur = null; } } if (cur && (!run || cur[1] - cur[0] > run[1] - run[0])) run = cur;
  if (!run || run[1] - run[0] < .1) return null; // kein Etikett gefunden: lieber das Foto zeigen
  let [a, b] = run;
  if (b - a > .46 || b > .945) { // zu gross: die waagrechten Kanten des Etiketts suchen
    const edge = f => { const p = px(f - .006, -.6, .6), q = px(f + .006, -.6, .6), n = Math.min(p.length, q.length); let k = 0; for (let i = 0; i < n; i++) if (dist(p[i], q[i]) > 80) k++; return k / (n || 1); };
    const hit = []; for (let f = Math.max(a, 1 - neckY + .04) + .01; f < .955; f += 1 / h) if (edge(f) > .6) hit.push(f);
    if (!hit.length) return null; if (b > .945) b = hit.at(-1); if (b - a > .42) a = hit[0]; if (b - a > .42 || b - a < .12) return null;
  }
  const cy = y0 + (a + b) / 2 * h, r = half(cy); let u = .5; for (let t = .95; t > .4; t -= .03) { let n = 0, m = 0; for (let f = a; f < b; f += 3 / h) { for (const s of [-1, 1]) { const q = px(f, Math.min(s * t, s * t - .001), Math.max(s * t, s * t + .02))[0]; if (q) { m++; if (dist(q, raw) > 95) n++; } } } if (m && n / m > .4) { u = t; break; } }
  u = Math.max(.45, Math.min(.96, u));
  const box = [(mid - r * u) / W, (y0 + a * h) / H, 2 * r * u / W, (b - a) * h / H].map(x => Math.max(0, Math.min(1, x)));
  return { form: p.map(x => Math.round(x / body * 100) / 100), box, u, low: 1 - b, cap: hex(top), glass: hex(raw) };
}

/** Schneidet einen Ausschnitt [x, y, b, h] in Anteilen aus und liefert ein Canvas mit höchstens 640 px Breite. */
export function crop(img, [x, y, w, h]) {
  const [iw, ih] = dim(img), sw = Math.max(1, iw * w), sh = Math.max(1, ih * h), k = Math.min(1, 640 / Math.max(sw, sh)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, iw * x, ih * y, sw, sh, 0, 0, c.width, c.height); return c;
}
