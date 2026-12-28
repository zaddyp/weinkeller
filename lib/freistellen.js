// Nimmt einem Flaschenbild den Hintergrund und eine Weinkiste neben der Flasche weg. Läuft nur auf dem Gerät, das Bild wird nirgends hingeschickt.
// Braucht einen durchsichtigen oder hellen einfarbigen Hintergrund; sonst null (z. B. ein Foto aus dem Keller), dann bleibt das Bild, wie es ist.
const MAX = 720, med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** img: geladenes Bild (gleiche Herkunft oder mit CORS). Liefert einen Canvas mit der Flasche, eng beschnitten, oder null. */
export function free(img) {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.min(1, MAX / Math.max(iw, ih)), W = Math.round(iw * k), H = Math.round(ih * k); if (W < 20 || H < 60) return null;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data, o = outline(d, W, H); if (!o) return null;
  const { L, R, y0, y1 } = o; let x0 = W, x1 = 0; for (let y = y0; y <= y1; y++) if (L[y] <= R[y]) { x0 = Math.min(x0, L[y]); x1 = Math.max(x1, R[y] + 1); }
  x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W, Math.ceil(x1));
  const out = document.createElement('canvas'); out.width = x1 - x0; out.height = y1 - y0 + 1; const g = out.getContext('2d');
  g.beginPath(); for (let y = y0; y <= y1; y++) g.lineTo(L[y] - x0, y - y0 + .5); for (let y = y1; y >= y0; y--) g.lineTo(R[y] + 1 - x0, y - y0 + .5); g.closePath(); g.clip();
  g.drawImage(cv, -x0, -y0); return out;
}

/** Linker und rechter Rand der Flasche je Zeile; d: RGBA */
export function outline(d, W, H) {
  const N = W * H; let mask = new Uint8Array(N), clear = 0; for (let i = 0; i < N; i++) if (d[i * 4 + 3] < 40) { clear++; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; }
  const see = clear > N * .03;
  if (see) for (let i = 0; i < N; i++) mask[i] = d[i * 4 + 3] > 60 ? 1 : 0; else mask.fill(1);
  let box = [0, 0, W - 1, H - 1], flood = !see;
  if (see) { // durchsichtiger Rand, darin nochmals ein weisses Rechteck
    let n = 0, a = W, b = H, c = 0, e = 0; for (let i = 0; i < N; i++) if (mask[i]) { n++; const x = i % W, y = (i / W) | 0; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); e = Math.max(e, y); }
    if (n > (c - a + 1) * (e - b + 1) * .985) { box = [a + 1, b + 1, c - 1, e - 1]; flood = true; }
  }
  if (flood) { // hellen Hintergrund vom Rand her fluten; die Flasche darf den Rand berühren, die oberen Ecken müssen frei sein
    const [a, b, c, e] = box, rim = [], top = []; for (let x = a; x <= c; x++) rim.push(b * W + x, e * W + x); for (let y = b; y <= e; y++) { rim.push(y * W + a, y * W + c); if (y < b + (e - b) * .12) top.push(y * W + a, y * W + c); }
    const bg = [0, 1, 2].map(k => med(top.map(i => d[i * 4 + k]))), near = i => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < 30;
    if (Math.min(...bg) < 225 || top.filter(near).length < top.length * .9) { if (!see) return null; } else {
      if (see) for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (x < a || x > c || y < b || y > e) mask[i] = 0; }
      const st = [...new Set(rim)].filter(near); st.forEach(i => { mask[i] = 0; });
      while (st.length) { const i = st.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && mask[j] && near(j)) { mask[j] = 0; st.push(j); } }
    }
  }
  mask = largest(mask, W, H); if (!mask) return null;
  let L = new Array(H).fill(W), R = new Array(H).fill(-1), y0 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) if (mask[y * W + x]) { if (x < L[y]) L[y] = x; R[y] = x; } if (R[y] >= 0) { if (y0 < 0) y0 = y; y1 = y; } }
  const h = y1 - y0 + 1; if (h < 50) return null;
  if (flood) { L = calm(L, y0, y1, h, Math.min); R = calm(R, y0, y1, h, Math.max); const cut = h * .0025; for (let y = y0; y <= y1; y++) if (R[y] - L[y] > 4 * cut) { L[y] += cut; R[y] -= cut; } } // heller Saum
  if (upright(L, R, y0, y1)) return { L, R, y0, y1 };
  const at = flip => beside(d, W, H, L, R, y0, y1, flip, true) || beside(d, W, H, L, R, y0, y1, flip, false), a = at(false), b = at(true), c = !b || (a && a.v >= b.v) ? a : b; if (c) return c;
  return { L, R, y0, y1 }; // Geschenkset oder Ähnliches: ganz lassen, nur ohne Hintergrund
}

/** Lücken im Rand (weisses Etikett vor weissem Grund) schliessen */
function calm(a, y0, y1, h, out) { const r = Math.max(2, Math.round(h * .035)), o = a.slice(); for (let y = y0; y <= y1; y++) { const up = [], dn = []; for (let j = 1; j <= r; j++) { if (y - j >= y0) up.push(a[y - j]); if (y + j <= y1) dn.push(a[y + j]); } if (up.length && dn.length) { const u = out(...up), v = out(...dn), w = out === Math.min ? Math.max(u, v) : Math.min(u, v); if (Math.abs(w - a[y]) > h * .006) o[y] = out(a[y], w); } } return o; }
/** Eine einzelne Flasche ist um ihre Achse gespiegelt gleich */
function upright(L, R, y0, y1) { const m = [], h = y1 - y0 + 1; let wide = 0; for (let y = y0; y <= y1; y++) { m.push((L[y] + R[y]) / 2); wide = Math.max(wide, R[y] - L[y] + 1); } const c = med(m); return h / wide > 1.7 && m.filter(v => Math.abs(v - c) > wide * .05).length < h * .1; }

/** Flasche vor einer Kiste: Eine Seite steht frei, die andere ergibt sich aus der Spiegelung an der Achse. Die Achse zeigt der Hals über der Kiste, sonst die deutlichsten Kanten. */
function beside(d, W, H, L, R, y0, y1, flip, byNeck) {
  const h = y1 - y0 + 1, E = flip ? L.map(x => W - 1 - x) : R, far = flip ? R.map(x => W - 1 - x) : L, px = (x, y) => (y * W + (flip ? W - 1 - x : x)) * 4;
  const edge = Math.max(...E.slice(y0, y1 + 1)), diff = (x, y) => { let m = 0; for (let s = -1; s <= 1; s++) { const a = Math.round(x) + s - 2, b = a + 4; if (a < 0 || b >= W) continue; const p = px(a, y), q = px(b, y); m = Math.max(m, Math.abs(d[p] - d[q]) + Math.abs(d[p + 1] - d[q + 1]) + Math.abs(d[p + 2] - d[q + 2]) + Math.abs(d[p + 3] - d[q + 3])); } return Math.min(1, m / 90); };
  const neck = []; for (let y = y0 + Math.round(h * .006); y < y0 + h * .3; y++) { if (E[y] - far[y] > h * .13) break; neck.push((E[y] + far[y]) / 2); }
  const rate = c => { let s = 0, n = 0; for (let y = y0 + 2; y < y1 - h * .03; y++) { const r = E[y] - c; if (r < h * .02) continue; s += diff(2 * c - E[y], y); n++; } return n > h * .75 ? s / n : 0; };
  const all = []; for (let c = edge - h * .24; c <= edge - h * .09; c += .5) all.push([c, rate(c)]);
  const sure = byNeck && neck.length >= Math.max(4, h * .008) && med(neck); if (byNeck && !sure) return null; const pick = sure ? all.filter(([c]) => Math.abs(c - sure) <= Math.max(1.5, h * .006)) : all; if (!pick.length) return null;
  const [c, v] = pick.reduce((a, b) => b[1] > a[1] ? b : a); if (v < (sure ? .3 : .5) || (!sure && v < 1.25 * med(all.map(a => a[1])))) return null;
  const l = new Array(H).fill(W), r = new Array(H).fill(-1); let a = -1, b = -1, wide = 0;
  for (let y = y0; y <= y1; y++) { if (E[y] - c < h * .012) { if (a < 0) continue; if (y < y1 - h * .03) return null; break; } if (a < 0) a = y; b = y; const x = Math.max(far[y], 2 * c - E[y]); l[y] = flip ? W - 1 - E[y] : x; r[y] = flip ? W - 1 - x : E[y]; wide = Math.max(wide, r[y] - l[y] + 1); }
  const q = (b - a + 1) / wide, top = E[Math.round(a + (b - a) * .08)] - c; // Hals schmal, Bauch breit
  return a < 0 || b - a < h * .75 || q < 1.9 || q > 6 || top > wide * .36 ? null : { L: l, R: r, y0: a, y1: b, v };
}

function largest(m, W, H) {
  const id = new Int32Array(W * H); let best = 0, bn = 0, n = 0;
  for (let s = 0; s < W * H; s++) if (m[s] && !id[s]) { n++; let c = 0; const st = [s]; id[s] = n; while (st.length) { const i = st.pop(), x = i % W; c++; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && m[j] && !id[j]) { id[j] = n; st.push(j); } } if (c > bn) { bn = c; best = n; } }
  return bn < W * H * .02 ? null : m.map((_, i) => id[i] === best ? 1 : 0);
}
