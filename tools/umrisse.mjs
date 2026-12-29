// Umriss einer Flasche aus Rohdaten, mit demselben Verfahren wie in der App. Wird von umrisse.py aufgerufen.
// Eingabe (stdin): Breite und Höhe als uint32 (little endian), danach RGBA. Ausgabe: JSON {"a","b","p"} oder null.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../lib/freistellen.js', import.meta.url), 'utf8');
const { outline } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const raw = readFileSync(0), W = raw.readUInt32LE(0), H = raw.readUInt32LE(4), o = outline(new Uint8ClampedArray(raw.subarray(8)), W, H);
/** Linie vereinfachen (Douglas-Peucker) */
const slim = (P, t) => { if (P.length < 3) return P; const [a, b] = [P[0], P.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let m = 0, k = 0; P.forEach((p, i) => { const d = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / l; if (d > m) { m = d; k = i; } }); return m > t ? [...slim(P.slice(0, k + 1), t).slice(0, -1), ...slim(P.slice(k), t)] : [a, b]; };
if (!o) console.log('null'); else {
  const { L, R, y0, y1 } = o, l = [], r = []; for (let y = y0; y <= y1; y++) { l.push([L[y], y + .5]); r.push([R[y] + 1, y + .5]); }
  const x0 = Math.min(...l.map(p => p[0])), x1 = Math.max(...r.map(p => p[0])), t = (y1 - y0) * .0015, n = v => Math.round(v * 1000) / 10;
  const P = [...slim(l, t), ...slim(r, t).reverse()];
  console.log(JSON.stringify({ a: Math.round((x1 - x0) / (y1 + 1 - y0) * 1000) / 1000, b: [n(x0 / W), n(y0 / H), n((x1 - x0) / W), n((y1 + 1 - y0) / H)], p: P.map(([x, y]) => n(x / W) + ' ' + n(y / H)).join() }));
}
