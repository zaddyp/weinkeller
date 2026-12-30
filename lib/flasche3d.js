// 3D-Weinflaschen für Weine ohne Foto (Technik aus der Shakerei, js/bottle3d.js).
// Jede Form ist ein Profil (Radius, Höhe); Glas, Wein, Kapsel und Etikett entstehen daraus.
// Etiketten sind neutral gestaltet: nur Text aus den Weinangaben, keine Originaletiketten oder Logos.
import * as THREE from './three.module.min.js';

// 1 Einheit = 10 cm. pts: [Radius, Höhe, Rundung]; label: [von, bis, halber Winkel in Grad]; caps: Länge der Kapsel; full: Füllhöhe;
// flat: Tiefe im Verhältnis zur Breite; stop: Griffkorken statt Kapsel; bast: Korbgeflecht bis zu dieser Höhe.
// Masse nach rund 7000 Flaschenumrissen aus den Verzeichnissen; Spezialformen, die dort fehlen, nach üblichen Flaschenmassen.
const S = {
  bordeaux: { pts: [[.375, 0, .04], [.383, 1.92, .22], [.155, 2.28, .13], [.145, 3, 0]], label: [.42, 1.56, 64], caps: .6, full: 2.5 },
  konisch: { pts: [[.345, 0, .04], [.405, 1.94, .2], [.16, 2.28, .12], [.15, 3.02, 0]], label: [.42, 1.6, 62], caps: .62, full: 2.5 },
  hoch: { pts: [[.352, 0, .04], [.36, 2.06, .22], [.15, 2.42, .13], [.14, 3.2, 0]], label: [.45, 1.7, 65], caps: .62, full: 2.65 },
  schmal: { pts: [[.325, 0, .04], [.332, 2.1, .26], [.15, 2.5, .14], [.14, 3.22, 0]], label: [.45, 1.72, 68], caps: .58, full: 2.7 },
  breit: { pts: [[.455, 0, .05], [.468, 1.72, .28], [.18, 2.16, .14], [.165, 2.95, 0]], label: [.38, 1.42, 60], caps: .62, full: 2.4 },
  niedrig: { pts: [[.54, 0, .08], [.55, 1.55, .42], [.2, 2.02, .12], [.185, 2.7, 0]], label: [.34, 1.26, 56], caps: .5, full: 2.15 },
  burgund: { pts: [[.4, 0, .05], [.406, 1.36, .6], [.165, 2.3, .35], [.15, 2.98, 0]], label: [.36, 1.28, 64], caps: .6, full: 2.48 },
  burgundb: { pts: [[.445, 0, .05], [.452, 1.32, .55], [.172, 2.25, .32], [.155, 2.98, 0]], label: [.36, 1.24, 62], caps: .6, full: 2.44 },
  rhone: { pts: [[.405, 0, .05], [.412, 1.64, .34], [.165, 2.22, .24], [.15, 2.98, 0]], label: [.38, 1.44, 63], caps: .6, full: 2.48 },
  floete: { pts: [[.365, 0, .04], [.373, 1.45, .9], [.15, 2.75, .5], [.14, 3.32, 0]], label: [.36, 1.36, 66], caps: .5, full: 2.8 },
  schaum: { pts: [[.43, 0, .06], [.438, 1.4, .6], [.175, 2.35, .35], [.165, 2.85, 0]], label: [.36, 1.24, 60], caps: .8, full: 2.35 },
  prestige: { pts: [[.45, 0, .07], [.475, 1.12, .6], [.18, 2.02, .4], [.165, 2.85, 0]], label: [.36, 1.12, 58], caps: .8, full: 2.2 },
  bauchig: { pts: [[.46, 0, .1], [.56, .98, .8], [.18, 1.9, .5], [.155, 2.9, 0]], label: [.36, 1.08, 54], caps: .55, full: 2.2 },
  bocks: { pts: [[.4, 0, .1], [.76, .42, .42], [.74, 1.2, .5], [.19, 1.74, .32], [.155, 2.25, 0]], label: [.32, 1.08, 46], caps: .4, full: 1.8, flat: .56 },
  clavelin: { pts: [[.42, 0, .05], [.432, 1.42, .17], [.185, 1.72, .13], [.16, 2.75, 0]], label: [.34, 1.18, 62], caps: .5, full: 2.05 },
  waadt: { pts: [[.36, 0, .04], [.378, 1.86, .1], [.175, 2.32, .12], [.148, 3.12, 0]], label: [.44, 1.6, 64], caps: .55, full: 2.6 },
  provence: { pts: [[.41, 0, .06], [.33, .95, .6], [.42, 1.78, .5], [.155, 2.42, .28], [.145, 3.08, 0]], label: [.4, 1.44, 62], caps: .55, full: 2.6 },
  keule: { pts: [[.455, 0, .07], [.435, .62, .5], [.165, 2.45, .5], [.15, 3.05, 0]], label: [.3, 1.1, 60], caps: .5, full: 2.5 },
  fiasco: { pts: [[.36, 0, .1], [.62, .42, .42], [.6, 1.26, .55], [.17, 1.98, .4], [.15, 3, 0]], label: [.46, 1.14, 50], caps: .5, full: 2.25, bast: 1.02 },
  karaffe: { pts: [[.56, 0, .12], [.62, .36, .36], [.17, 1.72, .6], [.15, 2.7, 0]], label: [.3, .92, 44], caps: .5, full: 1.95 },
  brand: { pts: [[.33, 0, .05], [.34, 1.66, .2], [.14, 1.96, .12], [.13, 2.66, 0]], label: [.38, 1.42, 64], caps: 0, full: 2.1, stop: true },
};
export const SHAPES = Object.keys(S);
const SEKT = ['schaum', 'prestige'];
const WALL = .035, BASE = .07, SEG = 96, OFF = .12;
const LOOK = { // Glas, Wein, Kapsel, Akzent auf dem Etikett
  rosso: ['#33421f', '#3d0a18', '#5c1428', '#7d2340'], bianco: ['#a9bb78', '#e6d27c', '#b89a4e', '#8a7430'],
  rosato: ['#f3e6e2', '#ee9f93', '#d98f90', '#b65b69'], spumante: ['#3d5426', '#d9c36a', '#c6a14c', '#8f6d1f'],
  dolce: ['#eee6d2', '#d08a2c', '#8a5a1c', '#93591a'], grappa: ['#e6efee', '#f4f6f5', '#a67c4e', '#5d564e'],
};
const PAPER = [['#f5efdf', '#1f1b17'], ['#fbfaf6', '#1d1d1f'], ['#ece2cb', '#2a2119'], ['#f3f1ea', '#22262b']];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };

/** Halbe Breite im Verhältnis zur Höhe an 40 Stellen von unten nach oben, wie im Foto samt Korken. */
const curves = {};
function curve(key) {
  if (curves[key]) return curves[key];
  const sh = shape(key), H = sh.top + (SEKT.includes(key) ? .24 : sh.def.stop ? .22 : 0);
  return curves[key] = Array.from({ length: 40 }, (_, i) => { const y = i / 39 * H; return (y > sh.top ? .19 : sh.at(y)) / H; });
}
/** Ähnlichste Form zum Umriss im Foto. form: Radien (1 = breiteste Stelle), slim: Breite geteilt durch Höhe */
export function matchShape(form, slim, type) {
  const [best, d] = near(form, slim, type)[0];
  return d < ({ karaffe: .014, bocks: .02, keule: .02 }[best] || .03) ? best : ''; // zu unähnlich: lieber nach Art und Herkunft
}
/** Vorlagen nach Ähnlichkeit zum Umriss: [Form, mittlere Abweichung], die beste zuerst */
function near(form, slim, type) {
  // Sekt und Burgunder haben fast den gleichen Umriss, ein Clavelin gleicht mancher Sektflasche: dort entscheidet die Art des Weins
  const at = a => form[Math.round(a * (form.length - 1))], waist = Math.min(at(.2), at(.28), at(.36)) < .92 * Math.min(Math.max(at(.05), at(.1)), Math.max(at(.5), at(.56)));
  const no = ['fiasco', ...(type === 'rosato' && waist ? [] : ['provence']), ...(type === 'spumante' ? ['brand', 'clavelin', 'burgund', 'burgundb', 'rhone', 'keule', 'floete'] : type === 'grappa' ? [...SEKT, 'clavelin'] : [...SEKT, 'clavelin', 'brand'])];
  return SHAPES.filter(k => !no.includes(k)).map(k => { const c = curve(k); let d = 0; for (let i = 1; i < 37; i++) d += (at(i / 39) * slim / 2 - c[i]) ** 2; return [k, Math.sqrt(d / 36)]; }).sort((a, b) => a[1] - b[1]);
}
/** Vorlage an den Umriss im Foto anpassen: Radien, Höhen und Rundungen, bis die Flasche die Masse der echten hat (Levenberg-Marquardt). So bleibt die Linie sauber, auch wenn das Foto rauscht */
function fitted(form, slim, key) {
  const d = S[key], P = d.pts, n = P.length, top = P.at(-1)[1], H = top + (SEKT.includes(key) ? .24 : d.stop ? .22 : 0), M = 36, at = a => form[Math.round(a * (form.length - 1))];
  const Y = Array.from({ length: M }, (_, i) => (i + 1) / 39 * H), T = Y.map((_, i) => at((i + 1) / 39) * slim / 2 * H), mid = P.slice(1, -1);
  const x0 = [...P.map(p => p[0]), ...mid.map(p => p[1]), ...mid.map(p => p[2])], w = [...P.map(() => .02), ...mid.map(() => .01), ...mid.map(() => .03)], N = x0.length; // w: Werte ohne Einfluss bleiben bei der Vorlage
  const make = x => P.map((p, i) => i && i < n - 1 ? [x[i], x[n + i - 1], x[2 * n - 3 + i]] : [x[i], p[1], p[2]]), sum = r => r.reduce((a, v) => a + v * v, 0);
  const miss = x => { const pr = profile(make(x)), o = []; let j = 1; for (let i = 0; i < M; i++) { const y = Y[i]; if (y > top) { o.push(0); continue; } while (j < pr.length - 1 && pr[j][1] < y) j++; const a = pr[j - 1], b = pr[j]; o.push((lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1] || 1), 0, 1)) - T[i]) * (y > top * .9 ? .4 : 1)); } x.forEach((v, i) => o.push((v - x0[i]) * w[i])); return o; };
  const sane = x => { const p = make(x); return p.every((q, i) => q.every(Number.isFinite) && q[0] > .1 && (!i || q[1] > p[i - 1][1] + .12) && (!i || i === n - 1 || (q[2] > .02 && q[2] < 1.4))); };
  let x = x0, r = miss(x), c = sum(r), lam = 1e-3;
  for (let it = 0; it < 25; it++) {
    const J = x.map((_, i) => { const z = [...x]; z[i] += 1e-3; return miss(z).map((q, k) => (q - r[k]) / 1e-3); }); let done = true;
    for (let t = 0; t < 6; t++, lam *= 5) {
      const A = J.map((a, i) => { const o = J.map(b => a.reduce((e, v, k) => e + v * b[k], 0)); o[i] = o[i] * (1 + lam) + 1e-6; o.push(-a.reduce((e, v, k) => e + v * r[k], 0)); return o; });
      for (let i = 0; i < N; i++) { let p = i; for (let k = i; k < N; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < N; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let m = i; m <= N; m++) A[k][m] -= f * A[i][m]; } }
      const z = x.map((v, i) => v + A[i][N] / A[i][i]); if (!sane(z)) continue; const q = miss(z), e = sum(q); if (e < c) { done = c - e < c * 1e-3; x = z; r = q; c = e; lam /= 4; break; }
    }
    if (done) break;
  }
  return { pts: make(x), off: Math.sqrt(sum(r.slice(0, M)) / M) / H, H };
}
const own = new Map();
/** Genaue Form aus dem Foto: aus dem Flaschen-Scan (look.scan) oder dem ausgewerteten Etikettfoto (lab); null, wenn der Umriss nicht nach einer Flasche aussieht */
function ownShape(b) {
  const m = b.look?.scan || b.lab; if (!(m?.form?.length > 8 && m.slim)) return null;
  const id = [b.type, m.slim, m.capl, m.form].join('|'); if (own.has(id)) return own.get(id); let best = null;
  for (const [key] of near(m.form, m.slim, b.type).slice(0, 3)) { const f = fitted(m.form, m.slim, key); if (!best || f.off < best.off) best = { ...f, key }; }
  let sh = null; if (best && best.off < .006 && best.pts.at(-1)[0] < .24 && best.pts.at(-2)[0] < .27 && Math.max(...best.pts.map(p => p[0])) < .8) { // Hals zu dick: mehrere Flaschen oder ein Karton
    const d = S[best.key], [, y0] = d.pts.at(-3), [, y1] = best.pts.at(-3), neck = best.pts.at(-2)[1] - d.pts.at(-2)[1], top = best.pts.at(-1)[1];
    sh = solid({ ...d, pts: best.pts, label: [d.label[0], Math.max(d.label[0] + .4, d.label[1] + y1 - y0), d.label[2]], full: Math.min(top - .3, d.full + neck), ...(d.caps && m.capl > .06 && (SEKT.includes(best.key) || m.capl < .27) ? { caps: clamp(m.capl * best.H - (best.H - top), .2, 1.1) } : {}) }, best.key);
  }
  if (own.size > 400) own.delete(own.keys().next().value); own.set(id, sh); return sh;
}
/** Die Form, mit der eine Flasche gebaut wird: selbst gewählt, sonst genau nach dem Foto, sonst die passende Vorlage */
const formFor = b => S[b.look?.form] ? shape(b.look.form) : ownShape(b) || shape(shapeOf(b));
/** Passende Form aus dem Umriss im Foto, sonst aus Art, Traube und Herkunft. */
export function shapeOf(b) {
  if (S[b.look?.form]) return b.look.form; // selbst gewählt
  const q = b.look?.scan || b.lab, f = q?.form, m = f?.length > 8 && q.slim ? matchShape(f, q.slim, b.type) : ''; if (m) return m;
  if (b.type === 'spumante') return 'schaum';
  if (b.type === 'grappa') return 'brand';
  const t = [b.name, b.grape, b.region, b.appellation].join(' ').toLowerCase();
  if (/bocksbeutel/.test(t)) return 'bocks';
  if (/\bfiasco\b/.test(t)) return 'fiasco';
  if (/vin jaune|ch(â|a)teau[- ]chalon/.test(t)) return 'clavelin';
  if (b.type === 'dolce' && /\b(port|porto|portwein|madeira|sherry|jerez)\b/.test(t)) return 'niedrig';
  if (b.type === 'dolce') return 'schmal';
  if (/waadt|vaud|lavaux|la c(ô|o)te|chablais|d(é|e)zaley|epesses|f(é|e)chy|yvorne|aigle|saint-saphorin/.test(t) && !/burgund|bourgogne/.test(t)) return 'waadt';
  if (b.type === 'rosato' && /provence|bandol/.test(t)) return 'provence';
  if (/riesling|gew(ü|u)rztraminer|sylvaner|silvaner|elsass|alsace|mosel|rheingau|kerner/.test(t) && b.type !== 'rosso') return 'floete';
  if (/rh(ô|o)ne|ch(â|a)teauneuf|gigondas|vacqueyras|syrah|shiraz/.test(t)) return 'rhone';
  if (/bordeaux|sauvignon|merlot|m(é|e)doc|rioja|chianti|toscana|toskana/.test(t)) return 'bordeaux';
  if (/amarone|ripasso|primitivo|negroamaro|appassimento/.test(t)) return 'konisch';
  if (/pinot|blauburgunder|sp(ä|a)tburgunder|chardonnay|burgund|bourgogne|gamay|d(ô|o)le|nebbiolo|barolo|barbaresco|langhe|chasselas|fendant|arvine|heida/.test(t)) return 'burgund';
  return 'bordeaux';
}
/** Stammt die Form genau aus dem Foto? */
export const fromPhoto = b => !S[b.look?.form] && !!ownShape(b);
/** Umriss als SVG-Pfad für die Auswahl (Feld 40 × 56) */
export function icon(key, b) {
  const sh = (b && ownShape(b)) || shape(key), k = 52 / 3.5, X = r => (20 + r * k).toFixed(1), Y = y => (54 - y * k).toFixed(1), p = sh.pr.filter((_, i) => i % 3 === 0 || i === sh.pr.length - 1);
  return 'M' + [...p.map(([r, y]) => X(r) + ' ' + Y(y)), ...[...p].reverse().map(([r, y]) => X(-r) + ' ' + Y(y))].join('L') + 'Z';
}
/** Name fürs Etikett: Jahrgang, Inhalt und Produzent stehen separat, müssen also nicht im Namen stehen. */
export function labelName(b) {
  let n = String(b.name || '').replace(/\s*\((bio|vegan)[^)]*\)/ig, '').replace(/\b\d+(?:[.,]\d+)?\s?(?:cl|ml|dl|l|liter)\b\.?/ig, ' ');
  if (b.vintage) n = n.replace(new RegExp(`(^|\\s)${String(b.vintage).replace(/\D/g, '')}(?=\\s|$)`), ' ');
  const p = String(b.producer || '').trim(); if (p.length > 3 && n.toLowerCase().trim().endsWith(' ' + p.toLowerCase())) n = n.trim().slice(0, -p.length);
  return n.replace(/\s+/g, ' ').replace(/[\s,;–-]+$/, '').trim() || String(b.name || '').trim();
}

function profile(p) { // Ecken abrunden
  const out = [[p[0][0] - p[0][2], 0]], all = [[0, 0, 0], ...p];
  for (let i = 1; i < all.length; i++) {
    const [r, y, f] = all[i], a = all[i - 1], b = all[i + 1];
    if (!b || !f) { out.push([r, y]); continue; }
    const la = Math.hypot(r - a[0], y - a[1]), lb = Math.hypot(b[0] - r, b[1] - y), k = Math.min(f, la * .5, lb * .5);
    const A = [r + (a[0] - r) * k / la, y + (a[1] - y) * k / la], B = [r + (b[0] - r) * k / lb, y + (b[1] - y) * k / lb];
    for (let j = 0; j <= 12; j++) { const t = j / 12, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * r + t * t * B[0], u * u * A[1] + 2 * u * t * y + t * t * B[1]]); }
  }
  return out;
}
const shapes = {};
function shape(key) {
  return shapes[key] ||= solid(S[key], key);
}
function solid(def, key) {
  const pr = profile(def.pts);
  const at = y => { for (let i = 1; i < pr.length; i++) if (pr[i][1] >= y) { const a = pr[i - 1], b = pr[i]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1] || 1), 0, 1)); } return pr.at(-1)[0]; };
  return { key, def, pr, at, top: pr.at(-1)[1] };
}
const scaleOf = b => clamp(Math.cbrt((+b.volume || .75) / .75), .8, 1.12); // halbe Flaschen kleiner, Magnum grösser

/** Drückt den Bauch flach (Bocksbeutel), der Hals bleibt rund. */
function squash(geo, sh) {
  const f = sh.def.flat; if (!f) return geo; const p = geo.attributes.position, n = geo.attributes.normal, [a, b] = [sh.def.pts.at(-3)[1], sh.def.pts.at(-2)[1] + .1];
  for (let i = 0; i < p.count; i++) { const t = clamp((p.getY(i) - a) / (b - a), 0, 1), k = lerp(f, 1, t * t * (3 - 2 * t)); p.setZ(i, p.getZ(i) * k); const x = n.getX(i), y = n.getY(i), z = n.getZ(i) / k, l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  return geo;
}
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), SEG);
/** Lage des Etiketts: [von, bis, halber Winkel]. Bei einem Foto nach dessen Seitenverhältnis und Höhe auf der Flasche. */
function labelArea(sh, lab) {
  const [a, b, deg] = sh.def.label; if (!lab) return [a, b, deg * Math.PI / 180];
  const R = Math.max(...sh.pr.map(p => p[0])), u = clamp(lab.u || .9, .4, .96); let top = sh.pr.find(p => p[0] > R - .001)[1]; while (top < sh.top && sh.at(top) > R * .93) top += .02; top = Math.max(top, b + .12);
  const h = Math.min(2 * R * u / (lab.ratio || .8), top - .1), y = clamp((lab.low ?? .12) * sh.top, .1, top - h); return [y, y + h, Math.asin(u)];
}
function labelGeo(sh, lab) {
  if (lab?.man) { const p = { ...lab, x: lab.x || 0 }, R = Math.max(...sh.pr.map(q => q[0])), [a, b] = partArea(sh, p, R); return { g: partGeo(sh, p, 0), ratio: 2 * R * lab.u / (b - a) }; } // Lage von Hand gesetzt
  const [a, b, A] = labelArea(sh, lab), U = 40, V = 14, pos = [], uv = [], idx = [];
  for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const y = lerp(a, b, i / V), r = sh.at(y) + .008, t = lerp(-A, A, j / U); pos.push(r * Math.sin(t), y, r * Math.cos(t)); uv.push(lab ? Math.sin(t) / Math.sin(A) / 2 + .5 : j / U, i / V); }
  for (let i = 0; i < V; i++) for (let j = 0; j < U; j++) { const p = i * (U + 1) + j; idx.push(p, p + 1, p + U + 2, p, p + U + 2, p + U + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); squash(g, sh);
  return { g, ratio: sh.at((a + b) / 2) * 2 * A / (b - a) };
}

/** Weiteres Etikett an seiner Stelle: u halbe Breite, x Abstand von der Mitte, beides in Anteilen des grössten Radius; low Höhe über dem Boden; side 'r' Rückseite. So gelegt, wie es von vorne im Foto aussieht. */
function partGeo(sh, p, n) {
  const R = Math.max(...sh.pr.map(q => q[0])), [a, b] = partArea(sh, p, R), U = 32, V = clamp(Math.ceil((b - a) / .05), 6, 30), pos = [], uv = [], idx = [], k = p.side === 'r' ? -1 : 1;
  for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const y = lerp(a, b, i / V), r = sh.at(y) + .009 + .002 * n, t = Math.asin(clamp(((p.x || 0) * R + lerp(-p.u, p.u, j / U) * R) / r, -.99, .99)); pos.push(k * r * Math.sin(t), y, k * r * Math.cos(t)); uv.push(j / U, i / V); }
  for (let i = 0; i < V; i++) for (let j = 0; j < U; j++) { const q = i * (U + 1) + j; idx.push(q, q + 1, q + U + 2, q, q + U + 2, q + U + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return squash(g, sh);
}
function partArea(sh, p, R) { const h = Math.min(2 * R * p.u / (p.ratio || 1), sh.top * .9), a = clamp(p.low * sh.top, .03, sh.top - h); return [a, a + h]; }

const VERT = 'varying vec3 n,v,o;varying float y;void main(){o=normal;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;y=position.y;gl_Position=projectionMatrix*p;}';
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
/** Lichtstreifen wie von einem Fenster: weich auslaufend, an der Schulter ausgeblendet. Sie haften an der Flasche (o: Normale der Flasche) und drehen mit. Reine Rechnung im Shader, keine Texturen */
const SHINE = `float bar(float p,float c,float w,float l,float r){float d=mod(p-c+3.14159,6.28318)-3.14159;return smoothstep(-w-l,-w,d)*(1.-smoothstep(w,w+r,d));}
      float shine(vec3 q,float h){vec3 M=normalize(q);float p=atan(M.x,M.z)+M.y*.35;
      float s=bar(p,-.74,.05,.1,.3)*.5+bar(p,-.8,.012,.03,.05)*.2+bar(p,.98,.02,.12,.05)*.3+bar(p,-.2,.2,.5,.6)*.05+bar(p,2.45,.05,.28,.1)*.44+bar(p,-2.3,.03,.08,.16)*.3;
      return s*smoothstep(-.4,.05,M.y)*(1.-smoothstep(.3,.8,M.y))*(.72+.28*smoothstep(.1,1.5,h));}`;
const srgb = c => new THREE.Color(c).convertLinearToSRGB();
const lum = c => { const k = srgb(c); return .3 * k.r + .59 * k.g + .11 * k.b; };
function glassMat(color, back) {
  const l = lum(color), clear = l > .8;
  return new THREE.ShaderMaterial({ ...blend, side: back ? THREE.BackSide : THREE.FrontSide,
    uniforms: { c: { value: srgb(color) }, a: { value: back ? (clear ? .1 : .5) : (clear ? .06 : l < .3 ? .52 : .34) }, hl: { value: back ? .12 : 1 } }, vertexShader: VERT,
    fragmentShader: `varying vec3 n,v,o;varying float y;uniform vec3 c;uniform float a,hl;
      ${SHINE}
      void main(){vec3 N=normalize(n),V=normalize(v);if(!gl_FrontFacing)N=-N;float f=pow(1.-abs(dot(N,V)),2.2),s=(shine(o,y)+f*f*.16)*hl;
      float al=clamp(a+f*.62,0.,.94);vec3 k=mix(c,c*.42,f);gl_FragColor=vec4(k*al+vec3(s),clamp(al+s,0.,1.));}` });
}
function wineMat(color) {
  return new THREE.ShaderMaterial({ ...blend, uniforms: { c: { value: srgb(color) }, a: { value: lum(color) > .93 ? .34 : .93 } }, vertexShader: VERT,
    fragmentShader: `varying vec3 n,v;varying float y;uniform vec3 c;uniform float a;
      void main(){vec3 N=normalize(n),V=normalize(v);float d=abs(dot(N,V));vec3 k=mix(c*.5,c*1.12,smoothstep(0.,.9,d));k+=c*.22*smoothstep(.7,0.,y);
      float top=smoothstep(.8,.98,N.y);k=mix(k,min(c*1.25+.14,1.),top);float al=mix(min(a+.25,.96),a,smoothstep(0.,.6,d));al=mix(al,min(1.,a+.3),top);gl_FragColor=vec4(clamp(k,0.,1.)*al,al);}` });
}

/** Papier: seitlich etwas dunkler, mit einem Hauch derselben Lichtstreifen */
function labelMat(tex, warm) {
  return new THREE.ShaderMaterial({ transparent: true, uniforms: { m: { value: tex }, w: { value: warm ? new THREE.Vector3(.86, .82, .76) : new THREE.Vector3(1, 1, 1) } }, vertexShader: 'varying vec2 t;' + VERT.replace('o=normal;', 'o=normal;t=uv;'),
    fragmentShader: `varying vec2 t;varying vec3 n,v,o;varying float y;uniform sampler2D m;uniform vec3 w;
      ${SHINE}
      void main(){vec4 k=texture2D(m,t);if(k.a<.02)discard;float d=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(k.rgb*w*mix(.62,1.,smoothstep(0.,.75,d))+shine(o,y)*.05,k.a);
      #include <colorspace_fragment>
      }` });
}
/** Wie stark die Rückseite des Etiketts durch Glas und Wein scheint: bei hellen gedämpft, bei dunklen gar nicht */
const seeThrough = look => { const t = clamp((lum(look[0]) - .3) / .6, 0, 1) * clamp((lum(look[1]) - .3) / .6, 0, 1); return .5 * t; };
/** Unbedruckte Rückseite, vom Wein gefärbt */
function backMat(tex, look, see) {
  return new THREE.ShaderMaterial({ ...blend, side: THREE.BackSide, uniforms: { m: { value: tex }, c: { value: srgb(look[1]).lerp(new THREE.Color(1, 1, 1), .3).multiplyScalar(.66) }, a: { value: see } },
    vertexShader: 'varying vec2 t;void main(){t=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 t;uniform sampler2D m;uniform vec3 c;uniform float a;void main(){float k=texture2D(m,t).a*a;gl_FragColor=vec4(c*k,k);}' });
}

function wrap(x, text, font, max, min, w, h, lh) { // grösste Schrift, bei der alles Platz hat
  const words = text.split(' '); let size = max, lines;
  for (; ; size -= 3) {
    x.font = font(size); lines = []; let l = '';
    for (const s of words) { const t = l ? l + ' ' + s : s; if (l && x.measureText(t).width > w) { lines.push(l); l = s; } else l = t; }
    lines.push(l); if (size <= min || (lines.length * size * lh <= h && lines.every(t => x.measureText(t).width <= w))) break;
  }
  const n = Math.max(1, Math.floor(h / (size * lh))); if (lines.length > n) { lines.length = n; lines[n - 1] = lines[n - 1].replace(/.{0,2}$/, '…'); }
  return { size, lines };
}
/** Umriss des Etiketts: rect, round, bogen, oval, kreis, raute, achteck oder wappen; hw: halbe Breite (0–1) auf der Höhe t (0 oben, 1 unten) */
function outline(x, W, H, kind, i = 0) {
  x.beginPath();
  if (kind === 'round') { const r = W * .14 - i * .6; x.moveTo(i + r, i); x.arcTo(W - i, i, W - i, H - i, r); x.arcTo(W - i, H - i, i, H - i, r); x.arcTo(i, H - i, i, i, r); x.arcTo(i, i, W - i, i, r); }
  else if (kind === 'kreis') x.ellipse(W / 2, H / 2, Math.min(W, H) / 2 - i, Math.min(W, H) / 2 - i, 0, 0, 7);
  else if (kind === 'raute' || kind === 'achteck') { const d = kind === 'raute' ? 0 : .27 * Math.min(W, H), a = W / 2, b = H / 2, k = i * (kind === 'raute' ? 1.5 : 1); (d ? [[k + d, k], [W - k - d, k], [W - k, k + d], [W - k, H - k - d], [W - k - d, H - k], [k + d, H - k], [k, H - k - d], [k, k + d]] : [[a, k], [W - k, b], [a, H - k], [k, b]]).forEach(([u, v], j) => x[j ? 'lineTo' : 'moveTo'](u, v)); }
  else if (kind === 'oval') x.ellipse(W / 2, H / 2, W / 2 - i, H / 2 - i, 0, 0, 7);
  else if (kind === 'bogen') { x.moveTo(i, H - i); x.lineTo(i, H * .32); x.ellipse(W / 2, H * .32, W / 2 - i, H * .32 - i, 0, Math.PI, 2 * Math.PI); x.lineTo(W - i, H - i); }
  else if (kind === 'wappen') { x.moveTo(i, i); x.lineTo(W - i, i); x.lineTo(W - i, H * .62); x.quadraticCurveTo(W - i, H * .84, W / 2, H - i); x.quadraticCurveTo(i, H * .84, i, H * .62); }
  else x.rect(i, i, W - 2 * i, H - 2 * i);
  x.closePath();
}
const hw = (kind, t) => kind === 'raute' ? Math.max(.1, 1 - Math.abs(t - .5) * 2) + .12 : kind === 'oval' || kind === 'kreis' ? Math.sqrt(Math.max(0, 1 - ((t - .5) / .5) ** 2)) : kind === 'bogen' && t < .32 ? Math.sqrt(1 - ((.32 - t) / .32) ** 2) : kind === 'wappen' && t > .62 ? 1 - ((t - .62) / .42) ** 2 : 1;
/** Bild fürs Etikett: Foto oder gezeichnet, bei Bedarf in der gewählten Form ausgeschnitten */
function partImage(p, pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (p.cut) { x.beginPath(); p.cut.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u * w, v * h)); x.clip(); } x.drawImage(pic, 0, 0, w, h); return c; }
function labelImage(b, pic, ratio) {
  const kind = b.look?.label || 'rect', cut = pic && kind === 'rect' && b.lab?.cut; let c = pic || drawLabel(b, ratio); if (kind === 'rect' && !cut) return c;
  if (pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height; c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(pic, 0, 0, w, h); }
  const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; if (cut) { x.beginPath(); cut.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u * c.width, v * c.height)); x.closePath(); } else outline(x, c.width, c.height, kind); x.fill(); return c;
}
const SERIF = 'Georgia,"Times New Roman",serif';
function drawLabel(b, ratio) {
  const W = 640, H = Math.round(W / ratio), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const h = hash(b.producer || b.name), own = b.look?.paper, dark = own && lum(own) < .45, kind = b.look?.label || 'rect';
  const [bg, ink] = own ? [own, dark ? '#f5efdf' : '#1f1b17'] : PAPER[h % PAPER.length], acc = dark ? '#d8bf8a' : (LOOK[b.type] || LOOK.rosso)[3], style = (h >>> 4) % 3;
  x.fillStyle = bg; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = x.fillStyle = acc;
  if (kind !== 'rect') { x.lineWidth = 6; outline(x, W, H, kind, 20); x.stroke(); x.lineWidth = 2; outline(x, W, H, kind, 32); x.stroke(); }
  else if (style === 0) { x.lineWidth = 6; x.strokeRect(20, 20, W - 40, H - 40); x.lineWidth = 2; x.strokeRect(32, 32, W - 64, H - 64); }
  else if (style === 1) { x.fillRect(0, 0, W, 30); x.fillRect(0, H - 30, W, 30); x.fillRect(0, 38, W, 3); x.fillRect(0, H - 41, W, 3); }
  else { x.fillRect(0, 26, W, 5); x.fillRect(0, H - 31, W, 5); }
  const line = (t, y, max, col, weight = '') => { if (!t) return; const r = wrap(x, t, s => `${weight} ${s}px ${SERIF}`, max, 20, Math.max(90, W * hw(kind, y / H) - 120), max * 1.2, 1.1); x.fillStyle = col; x.fillText(r.lines[0], W / 2, y); };
  const name = labelName(b), has = s => s && name.toLowerCase().includes(String(s).toLowerCase());
  line(has(b.producer) ? '' : String(b.producer || ''), H * .14, 38, ink, 'italic');
  const box = H * (b.vintage ? .44 : .52), mid = H * (b.vintage ? .42 : .47), r = wrap(x, name, s => `700 ${s}px ${SERIF}`, 104, 34, W * Math.min(hw(kind, (mid - box / 2) / H), hw(kind, (mid + box / 2) / H)) - 92, box, 1.08);
  x.fillStyle = ink; r.lines.forEach((t, i) => x.fillText(t, W / 2, mid + (i - (r.lines.length - 1) / 2) * r.size * 1.08));
  if (b.vintage) { x.font = `700 84px ${SERIF}`; x.fillStyle = acc; x.fillText(String(b.vintage), W / 2, H * .745); }
  const place = [b.appellation, b.region].find(s => s && !has(s)) || ''; line(String(place).split(',')[0], H * .885, 34, ink);
  return c;
}

/** Farben: selbst gewählte zuerst, sonst wie im Foto, sonst passend zur Art. */
function lookOf(b) {
  const l = photoLook(b), k = b.look || {}; if (k.cap && k.cap !== 'none') l[2] = k.cap;
  if (k.glass) { // der Wein scheint durchs Glas: je dunkler das Glas, desto stärker färbt es ihn
    const w = (LOOK[b.type] || LOOK.rosso)[1], g = lum(k.glass); l[0] = k.glass; l[1] = g < .14 ? '#1c0a0c' : g > .55 ? w : '#' + srgb(w).multiply(srgb(k.glass).multiplyScalar(1.7)).getHexString(THREE.LinearSRGBColorSpace);
  }
  return l;
}
/** Kapsel aus dem Foto; dunkles Glas bei hellem Wein ebenfalls. */
function photoLook(b) {
  const l = [...(LOOK[b.type] || LOOK.rosso)]; if (!b.lab) return l;
  if (b.lab.cap) l[2] = b.lab.cap; const g = b.lab.glass ? lum(b.lab.glass) : 1;
  if (b.type === 'rosso' ? g < .2 : g < .14) { l[0] = '#14160f'; l[1] = '#1c0a0c'; } else if (b.type !== 'rosso' && g < .35) { l[0] = '#33421f'; l[1] = '#4a3d1a'; } else if (b.type !== 'rosso' && g < .85) { const k = srgb(b.lab.glass); if (Math.max(k.r, k.g, k.b) - Math.min(k.r, k.g, k.b) > .2) l[1] = b.lab.glass; } return l;
}
const loadPic = src => src ? new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }) : Promise.resolve(null);
const loadPics = b => Promise.all([loadPic(b.lab?.img), ...(b.parts || []).map(p => loadPic(p.img))]);
function straw() { // Bastgeflecht für die Korbflasche
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#c79a55'; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 512; i += 8) { x.fillStyle = ['#d9b070', '#b98a45', '#cfa35e', '#a97c3b'][(i / 8 * 7) % 4]; x.fillRect(i, 0, 7, 256); x.fillStyle = 'rgba(70,45,15,.35)'; x.fillRect(i + 7, 0, 1, 256); }
  x.fillStyle = '#e0bd84'; for (const y of [20, 120, 220]) { x.fillRect(0, y, 512, 12); x.fillStyle = '#d7b076'; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1); return t;
}
/** Gezeichnete Extras: Grösse, Seitenverhältnis und Farben; Lage aus der Form der Flasche, ausser sie ist von Hand gesetzt */
const EXTRA = {
  medaille: { ratio: 1, u: .29, x: .3, col: '#c9a03d' }, siegel: { ratio: 1, u: .22, x: 0, col: '#8e1b26' }, bio: { ratio: 1, u: .22, x: -.35, col: '#4c7a34' },
  hals: { ratio: 1.5, x: 0, col: '#f5efdf' }, streifen: { ratio: 3.4, u: .78, x: 0, col: '#f5efdf' }, banderole: { ratio: 3.2, x: 0, col: '#e3b7b0' }, anhaenger: { ratio: .42, u: .3, x: .12, col: '#efe3c8' },
};
export const EXTRAS = Object.keys(EXTRA);
/** Extras einer Flasche als Etikettteile: Lage wie bei den Teilen, dazu das gezeichnete Bild */
export function extrasOf(b) {
  const sh = formFor(b), R = Math.max(...sh.pr.map(q => q[0])), H = sh.top, neck = H - (sh.def.caps || .3), wide = (sh.pr.find((q, i) => q[1] > H * .3 && sh.pr[i + 1] && q[0] < R * .97) || [0, H * .55])[1], lb = labelArea(sh, b.lab), free = b.look?.label === 'none' ? H * .3 : (b.lab?.man ? partArea(sh, b.lab, R)[1] : lb[1]);
  const band = (b.look?.extras || []).find(e => e.art === 'streifen' && e.low == null), up = band ? 2 * R * (band.u || EXTRA.streifen.u) / EXTRA.streifen.ratio + .04 : 0; // Medaille und Siegel sitzen über dem Streifen
  return (b.look?.extras || []).filter(e => EXTRA[e.art]).map(e => {
    const d = EXTRA[e.art], rn = sh.at(neck - .12) / R, u = e.u || (e.art === 'anhaenger' ? Math.min(d.u, (neck - free) * .85 * d.ratio / (2 * R)) : d.u) || Math.min(.6, rn * .985), h = 2 * R * u / d.ratio;
    const y = e.art === 'hals' ? neck - h - .05 : e.art === 'banderole' ? neck - h - .02 : e.art === 'anhaenger' ? neck - h - .02 : e.art === 'streifen' ? Math.min(Math.max(free + .05, wide - h * .6), neck - h - .1) : Math.min(Math.max(free + .06, wide - h * .5) + up, neck - h - .1);
    return { side: 'v', ratio: d.ratio, u, x: e.x ?? d.x, low: e.low ?? clamp(y / H, .02, .9), art: e.art, pic: drawExtra(e, b, d) };
  });
}
function drawExtra(e, b, d) {
  const W = d.ratio < 1 ? 220 : 360, H = Math.round(W / d.ratio), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), col = e.c || d.col, dark = lum(col) < .45, ink = dark ? '#f5efdf' : '#2a2119', cx = W / 2, cy = H / 2, r = W / 2 - 3;
  const text = (t, y, max, w, weight = 700, fill = ink) => { t = String(t || ''); if (!t) return; let z = max; do x.font = `${weight} ${z}px ${SERIF}`; while (x.measureText(t).width > w && (z -= 3) > 12); x.fillStyle = fill; x.fillText(t, cx, y); }; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (e.art === 'medaille') { const g = x.createLinearGradient(0, 0, W, H), hi = '#' + srgb(col).lerp(new THREE.Color(1, 1, 1), .55).getHexString(THREE.LinearSRGBColorSpace), lo = '#' + srgb(col).multiplyScalar(.62).getHexString(THREE.LinearSRGBColorSpace); g.addColorStop(0, hi); g.addColorStop(.45, col); g.addColorStop(.7, hi); g.addColorStop(1, lo);
    x.beginPath(); for (let i = 0; i < 96; i++) { const a = i / 48 * Math.PI, q = i % 2 ? r : r * .94; x[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a)); } x.closePath(); x.fillStyle = g; x.fill(); x.strokeStyle = lo; for (const [q, w] of [[.82, 5], [.76, 2]]) { x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r * q, 0, 7); x.stroke(); }
    const dk = '#' + srgb(col).multiplyScalar(.36).getHexString(THREE.LinearSRGBColorSpace); x.fillStyle = dk; for (let i = -2; i <= 2; i++) star(x, cx + i * r * .22, cy - r * .42 + Math.abs(i) * r * .05, r * .085); text(e.t || { '#b9bcc0': 'SILBER', '#b4672f': 'BRONZE' }[col] || 'GOLD', cy + r * .04, 92, r * 1.36, 700, dk); if (b.vintage) text(b.vintage, cy + r * .46, 46, r, 700, dk); }
  else if (e.art === 'siegel') { x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 30 * Math.PI, q = r * (.9 + .06 * Math.sin(a * 5 + 1) + .035 * Math.sin(a * 9)); x[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a)); } x.closePath(); const g = x.createRadialGradient(cx - r * .3, cy - r * .4, r * .1, cx, cy, r); g.addColorStop(0, '#' + srgb(col).lerp(new THREE.Color(1, 1, 1), .28).getHexString(THREE.LinearSRGBColorSpace)); g.addColorStop(.5, col); g.addColorStop(1, '#' + srgb(col).multiplyScalar(.6).getHexString(THREE.LinearSRGBColorSpace)); x.fillStyle = g; x.fill(); x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.arc(cx, cy, r * .66, 0, 7); x.stroke(); text(e.t || (labelName(b)[0] || 'W').toUpperCase(), cy + 6, 170, r * 1.1, 700, 'rgba(255,255,255,.72)'); }
  else if (e.art === 'bio') { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 7; x.strokeStyle = ink; x.beginPath(); x.arc(cx, cy, r * .87, 0, 7); x.stroke(); text(e.t || 'BIO', cy + 4, 130, r * 1.4); }
  else if (e.art === 'anhaenger') { const t = H * .4, rr = 14; x.strokeStyle = '#8a6a3c'; x.lineWidth = 5; x.beginPath(); x.moveTo(W * .2, 0); x.quadraticCurveTo(W * .3, t * .7, cx, t + 26); x.quadraticCurveTo(W * .7, t * .7, W * .8, 0); x.stroke(); x.beginPath(); x.moveTo(W * .26, t); x.lineTo(W * .74, t); x.lineTo(W - 6, t + 44); x.arcTo(W - 6, H - 4, 6, H - 4, rr); x.arcTo(6, H - 4, 6, t + 44, rr); x.lineTo(6, t + 44); x.closePath(); x.fillStyle = col; x.fill(); x.strokeStyle = ink; x.globalAlpha = .55; x.lineWidth = 3; x.stroke(); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(cx, t + 27, 9, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; const m = (t + 44 + H) / 2; text(e.t || b.vintage || labelName(b), m, 74, W - 34); }
  else { x.fillStyle = col; x.fillRect(0, 0, W, H); x.fillStyle = ink; x.globalAlpha = .7; const k = Math.max(3, H * .04); x.fillRect(0, k, W, k * .7); x.fillRect(0, H - 1.7 * k, W, k * .7); x.globalAlpha = 1; text(e.t || (e.art === 'banderole' ? 'N° ' + String(hash(b.name) % 900000 + 100000) : b.vintage || labelName(b)), cy + 3, H * .52, W * (e.art === 'streifen' ? .72 : .66)); }
  return c;
}
function star(x, cx, cy, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; x[i ? 'lineTo' : 'moveTo'](cx + q * Math.cos(a), cy + q * Math.sin(a)); } x.closePath(); x.fill(); }
/** Baut die Flasche als THREE.Group. */
function build(b, pics) {
  const pic = pics[0];
  const sh = formFor(b), key = sh.key, fizz = SEKT.includes(key) || (b.type === 'spumante' && !sh.def.stop), look = lookOf(b), g = new THREE.Group();
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; g.add(m); return m; };
  const body = pts => squash(lathe(pts), sh), glass = body([[0, 0], ...sh.pr]); add(glass, glassMat(look[0], true), 1);
  const wine = [[0, BASE]]; for (let i = 0; i <= 44; i++) { const y = lerp(BASE, sh.def.full, i / 44); wine.push([Math.max(.02, sh.at(y) - WALL), y]); }
  add(body([...wine, wine.at(-1), [0, sh.def.full]]), wineMat(look[1]), 2);
  add(glass, glassMat(look[0], false), 3);
  if (sh.def.bast) { const pts = []; for (let i = 0; i <= 30; i++) { const y = sh.def.bast * i / 30; pts.push([sh.at(y) + .006, y]); } add(lathe([[0, -.004], ...pts]), new THREE.MeshStandardMaterial({ map: straw(), roughness: .9 }), 3); }
  const see = seeThrough(look), paste = (geo, tex, n) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; add(geo, labelMat(tex, !n && !pic), 4 + n * .01); if (see > .02) add(geo, backMat(tex, look, see), 2.5); }; // Rückseite vor dem Wein, hinter dem vorderen Glas
  if (b.look?.label !== 'none') {
    const { g: lg, ratio } = labelGeo(sh, b.lab), tex = new THREE.CanvasTexture(labelImage(b, pic, ratio));
    paste(lg, tex, 0);
  }
  (b.parts || []).forEach((p, i) => { if (pics[i + 1]) paste(partGeo(sh, p, i + 1), new THREE.CanvasTexture(partImage(p, pics[i + 1])), i + 1); });
  extrasOf(b).forEach((p, i) => paste(partGeo(sh, p, i + 7), new THREE.CanvasTexture(p.pic), i + 7));
  const bare = b.look?.cap === 'none', foil = new THREE.MeshStandardMaterial(bare ? { color: '#d2b184', roughness: .9 } : { color: look[2], roughness: .38, metalness: .25 }), top = sh.top;
  if (bare && sh.def.caps) { // ohne Kapsel: der Korken ist sichtbar
    const r = sh.at(top) - .02, up = fizz ? [[r, top + .02], [r + .05, top + .08], [r + .04, top + .2], [r * .6, top + .24], [0, top + .25]] : [[r, top + .015], [0, top + .015]];
    add(lathe([[0, top - .42], [r, top - .42], ...up]), foil, 2);
  } else if (sh.def.caps) { // Kapsel folgt dem Hals, oben ein Wulst
    const pts = [], y0 = top - sh.def.caps; for (let i = 0; i <= 24; i++) { const y = lerp(y0, top - .16, i / 24); pts.push([sh.at(y) + .012, y]); }
    const r = pts.at(-1)[0], bulge = fizz ? .05 : .014;
    pts.push([r + bulge, top - .13], [r + bulge, top - .02]);
    if (fizz) pts.push([r + .03, top + .02], [r + .05, top + .1], [r + .035, top + .2], [r * .6, top + .25], [0, top + .26]); // Korken unter der Folie
    else pts.push([r - .005, top + .012], [0, top + .014]);
    add(lathe(pts), foil, 5);
    const ring = add(new THREE.CylinderGeometry(1, 1, .03, SEG, 1, true), new THREE.MeshStandardMaterial({ color: '#d8bf8a', roughness: .3, metalness: .35 }), 5), ry = y0 + .06; ring.scale.set(sh.at(ry) + .016, 1, sh.at(ry) + .016); ring.position.y = ry;
  } else { // Griffkorken
    add(lathe([[0, top - .2], [.1, top - .2], [.1, top]]), new THREE.MeshStandardMaterial({ color: '#d2b184', roughness: .9 }), 5);
    add(lathe([[0, top], [.185, top], [.19, top + .02], [.19, top + .2], [.17, top + .22], [0, top + .22]]), foil, 5);
  }
  g.scale.setScalar(scaleOf(b));
  g.userData.dispose = () => g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
  return g;
}
function world() {
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#8a7d70', 1.7)); const k = new THREE.DirectionalLight('#fff6e8', 2.1); k.position.set(-2.5, 3, 4);
  const l = new THREE.DirectionalLight('#fff6e8', 1.5), rig = new THREE.Group(); l.position.set(2.5, 3, -4); rig.add(k, k.target, l, l.target); s.add(rig); // Licht dreht mit der Flasche, so wandert auch der Glanz auf der Kapsel
  return { s, rig, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20) };
}
function frame(cam, w, h, viewH) { const half = viewH / 2, hw = half * w / h, t = .075, cy = half - OFF; Object.assign(cam, { left: -hw, right: hw, top: half, bottom: -half }); cam.position.set(0, cy + 8 * Math.sin(t), 8 * Math.cos(t)); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); }
const viewOf = b => { const sh = formFor(b), k = sh.key; return Math.max(3, Math.max(3.1, sh.top + (sh.def.stop || SEKT.includes(k) || b.type === 'spumante' ? .3 : .05)) * scaleOf(b) + .24); }; // kleine Flaschen wirken klein, grosse passen ganz ins Bild
function renderer(canvas) { const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: !canvas }); r.setClearColor(0, 0); return r; }

// ---------- Vorschaubilder ----------
const TH = 288, TW = 198, cache = new Map(), queue = []; let T3 = null, failed = false, busy = false;
const keyOf = b => JSON.stringify([b.name, b.type, b.vintage, b.producer, b.appellation, b.region, b.grape, b.volume, b.lab?.key, b.lab?.man && [b.lab.u, b.lab.low, b.lab.x], (b.parts || []).map(p => [p.key, p.u, p.low, p.x, p.side]), b.look]);
function draw(b, pics) {
  if (T3 && T3.r.getContext().isContextLost()) { T3.r.dispose(); T3 = null; } // iOS räumt im Hintergrund auf
  if (!failed && !T3) try { const r = renderer(); r.setSize(TW, TH, false); T3 = { r, ...world() }; } catch (e) { failed = true; }
  if (failed) return flat(b, pics);
  const g = build(b, pics); T3.s.add(g);
  try { frame(T3.cam, TW, TH, viewOf(b)); T3.r.render(T3.s, T3.cam); return T3.r.domElement.toDataURL('image/png'); } finally { T3.s.remove(g); if (T3.keep) g.userData.dispose(); else T3.keep = g; } // erste Flasche behalten, sonst übersetzt three.js die Shader jedes Mal neu
}
/** Lage des Hauptetiketts auf der Flasche, wie sie gerade gezeigt wird, dazu Höhe zu Radius der Flasche */
export function placeOf(b) { const sh = formFor(b), R = Math.max(...sh.pr.map(q => q[0])); if (b.lab?.man) return { low: b.lab.low, u: b.lab.u, x: b.lab.x || 0, tall: sh.top / R }; const [a, , A] = labelArea(sh, b.lab); return { low: a / sh.top, u: Math.sin(A), x: 0, tall: sh.top / R }; }
/** Füllt <img> mit dem 3D-Render; gerechnet wird häppchenweise, damit die Liste flüssig bleibt. */
export function thumb(img, b) {
  const k = keyOf(b); if (cache.has(k)) { img.src = cache.get(k); return; }
  queue.push([img, b, k]); if (!busy) { busy = true; requestAnimationFrame(work); }
}
async function work() {
  const t = performance.now();
  while (queue.length && performance.now() - t < 14) {
    const [img, b, k] = queue.shift(); if (!img.isConnected) continue; // Liste inzwischen neu gezeichnet
    try { if (!cache.has(k)) { const u = draw(b, await loadPics(b)); if (cache.size > 300) cache.delete(cache.keys().next().value); cache.set(k, u); } img.src = cache.get(k); } catch (e) { console.warn('3D-Flasche', e); }
  }
  if (queue.length) requestAnimationFrame(work); else busy = false;
}
/** Ersatzbild ohne WebGL: gleiche Silhouette, gleiches Etikett. */
function flat(b, pics) {
  const pic = pics[0];
  const sh = formFor(b), look = lookOf(b), k = scaleOf(b), v = viewOf(b), w = v * TW / TH, [a, z, A] = b.lab?.man ? [...partArea(sh, b.lab, Math.max(...sh.pr.map(q => q[0]))), Math.asin(clamp(b.lab.u, 0, .96))] : labelArea(sh, b.lab);
  const c = document.createElement('canvas'); c.width = TW * 2; c.height = TH * 2; const x = c.getContext('2d'), u = c.height / v; x.setTransform(u * k, 0, 0, -u * k, w / 2 * u, (v - OFF) * u);
  const body = (from, d, col) => { x.beginPath(); const p = sh.pr.filter(q => q[1] >= from); x.moveTo(0, from); for (const [r, y] of p) x.lineTo(r + d, y); for (const [r, y] of [...p].reverse()) x.lineTo(-r - d, y); x.closePath(); x.fillStyle = col; x.fill(); };
  body(0, 0, look[0]); x.globalAlpha = .55; body(0, -.03, look[1]); x.globalAlpha = 1; body(sh.top - (sh.def.caps || .3), .015, b.look?.cap === 'none' ? '#d2b184' : look[2]);
  if (b.look?.label !== 'none') { const lw = sh.at((a + z) / 2) * Math.sin(A); x.save(); x.translate(0, z); x.scale(1, -1); x.drawImage(labelImage(b, pic, sh.at(a) * 2 * A / (z - a)), -lw, 0, lw * 2, z - a); x.restore(); }
  (b.parts || []).forEach((p, i) => { if (p.side === 'r' || !pics[i + 1]) return; const R = Math.max(...sh.pr.map(q => q[0])), [y0, y1] = partArea(sh, p, R); x.save(); x.translate(((p.x || 0) - p.u) * R, y1); x.scale(1, -1); x.drawImage(partImage(p, pics[i + 1]), 0, 0, 2 * p.u * R, y1 - y0); x.restore(); });
  for (const p of extrasOf(b)) { const R = Math.max(...sh.pr.map(q => q[0])), [y0, y1] = partArea(sh, p, R); x.save(); x.translate((p.x - p.u) * R, y1); x.scale(1, -1); x.drawImage(p.pic, 0, 0, 2 * p.u * R, y1 - y0); x.restore(); }
  return c.toDataURL('image/png');
}

// ---------- Grosse, drehbare Flasche ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Stage {
  constructor(el, b, label) {
    this.el = el; this.b = b; this.aim = 0; this.rot = calm() ? this.aim : -1.1; this.vel = 0; this.raf = 0; this.dead = false; this.x = null;
    const cv = this.cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', label || b.name);
    try { this.r = renderer(cv); } catch (e) { const i = new Image(); i.alt = label || b.name; el.replaceChildren(i); loadPics(b).then(p => { i.src = flat(b, p); }); return; }
    el.replaceChildren(cv); Object.assign(this, world()); loadPics(b).then(p => { if (this.dead || this.n) return; this.s.add(this.g = build(b, p)); this.kick(); });
    cv.addEventListener('webglcontextrestored', () => this.kick());
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(el); this.size();
    cv.addEventListener('pointerdown', e => { this.x = e.clientX; this.aim = null; this.vel = 0; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', e => { if (this.x == null) return; const d = (e.clientX - this.x) * .011; this.x = e.clientX; this.rot += d; this.vel = d; this.kick(); });
    const up = () => { this.x = null; if (calm()) this.vel = 0; this.kick(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  /** Andere Gestaltung zeigen, Drehung bleibt */
  async set(b) {
    const n = this.n = (this.n || 0) + 1, p = await loadPics(b); if (this.dead && this.r || n !== this.n) return; this.b = b;
    if (!this.r) { const i = this.el.querySelector('img'); if (i) i.src = flat(b, p); return; }
    const old = this.g; this.s.add(this.g = build(b, p)); if (old) { this.s.remove(old); old.userData.dispose(); } this.size();
  }
  /** Auf eine Seite drehen: 'v' vorne, 'r' hinten */
  turn(side) { if (!this.r) return; const T = 2 * Math.PI, a = side === 'r' ? Math.PI : 0; this.vel = 0; this.aim = a + Math.round((this.rot - a) / T) * T; if (calm()) this.rot = this.aim; this.kick(); }
  size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); frame(this.cam, w, h, viewOf(this.b)); this.kick(); }
  kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => this.tick()); }
  tick() {
    this.raf = 0; if (this.dead || !this.g) return; if (!this.cv.isConnected) { this.dispose(); return; } let more = false;
    if (this.aim != null) { const d = this.aim - this.rot; if (Math.abs(d) > .002) { this.rot += d * .07; more = true; } }
    else if (this.x == null && Math.abs(this.vel) > .0006) { this.rot += this.vel; this.vel *= .94; more = true; }
    this.g.rotation.y = this.rot; this.rig.rotation.y = this.rot; this.r.render(this.s, this.cam); if (more) this.kick();
  }
  dispose() { if (this.dead) return; this.dead = true; if (!this.r) return; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.g?.userData.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
