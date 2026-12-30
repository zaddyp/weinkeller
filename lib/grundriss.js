/* Grundriss des 3D-Kellers: reine Geometrie ohne DOM. Punkte {x, z} von oben gesehen, z zeigt nach vorne, 1 Einheit = 10 cm.
   Ein Regal steht bei {x, z, r}: Mitte seiner Rückseite und Drehung. Seine Grösse ist die Breite oder {w: Breite, t: Tiefe, ok(platz): passt es dort unter die Decke?, y0 und y1: Unter- und Oberkante, wand: muss an einer Wand hängen}. Tests: node --test tools/grundriss.test.mjs */
export const TIEFE = 3.55;
const br = m => m.w ?? m, ti = m => m.t ?? TIEFE;
const E = .05, rnd = (v, s = .1) => Math.round(v / s) * s, klar = v => Math.round(v * 1000) / 1000;
export const flaeche = P => P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p.x * q.z - q.x * p.z; }, 0) / 2;
export const ordne = P => flaeche(P) < 0 ? [...P].reverse() : P; // Umlaufsinn so, dass die Normalen nach innen zeigen
export function rahmen(P) { const x = P.map(p => p.x), z = P.map(p => p.z), a = Math.min(...x), b = Math.max(...x), c = Math.min(...z), d = Math.max(...z); return { x: a, z: c, w: b - a, h: d - c, mx: (a + b) / 2, mz: (c + d) / 2 }; }
export function waende(P) { return P.map((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { a, b, l, dx, dz, nx: -dz, nz: dx }; }); }
export function kreuzt(p, q, a, b) { const o = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x), s = o(p, q, a) * o(p, q, b), t = o(a, b, p) * o(a, b, q); return s < 0 && t < 0; }
/** Brauchbarer Raum: mindestens 1 m², keine sich kreuzenden Wände, keine Wand unter 20 cm */
export function gueltig(P) { const n = P.length; if (n < 3 || Math.abs(flaeche(P)) < 100) return false; const W = waende(P); if (W.some(w => w.l < 2)) return false;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if ((j + 1) % n !== i && kreuzt(W[i].a, W[i].b, W[j].a, W[j].b)) return false; return true; }
export function drin(P, p) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].z > p.z) !== (P[j].z > p.z) && p.x < (P[j].x - P[i].x) * (p.z - P[i].z) / (P[j].z - P[i].z) + P[i].x) c = !c; return c; }
/** Ecken eines Regals: hinten links, hinten rechts, vorne rechts, vorne links. e: so viel kleiner */
export function ecken(o, w, e = 0) { const u = [Math.cos(o.r), -Math.sin(o.r)], f = [Math.sin(o.r), Math.cos(o.r)], h = br(w) / 2 - e, T = ti(w); return [[-h, e], [h, e], [h, T - e], [-h, T - e]].map(([a, b]) => ({ x: o.x + u[0] * a + f[0] * b, z: o.z + u[1] * a + f[1] * b })); }
function trennt(A, B) { return A.some((a, i) => { const b = A[(i + 1) % 4], n = [-(b.z - a.z), b.x - a.x], p = A.map(q => q.x * n[0] + q.z * n[1]), q = B.map(k => k.x * n[0] + k.z * n[1]); return Math.max(...p) <= Math.min(...q) || Math.max(...q) <= Math.min(...p); }); }
/** Steht ein Regal ausserhalb des Raums oder in einem anderen? L: [{pos, w}] */
export function stoert(P, L, o, w) { const K = ecken(o, w, E); if (K.some(p => !drin(P, p))) return true; if (w.ok && !w.ok(o) || w.wand && !steht(P, o, w)) return true;
  if (waende(P).some(v => K.some((p, i) => kreuzt(p, K[(i + 1) % 4], v.a, v.b)))) return true;
  return L.some(q => { if (!q.pos || w.y1 <= q.w.y0 || q.w.y1 <= w.y0) return false; const B = ecken(q.pos, q.w, E); return !trennt(K, B) && !trennt(B, K); }); }
export const anWand = (v, t, w) => { const s = Math.min(Math.max(t, br(w) / 2), Math.max(br(w) / 2, v.l - br(w) / 2)); return { x: klar(v.a.x + v.dx * s), z: klar(v.a.z + v.dz * s), r: Math.atan2(v.nx, v.nz) }; };
/** Nächste Wand für ein Regal mit der Mitte c: {i, t} oder null, wenn es frei im Raum steht */
export function naechste(P, c, w, weit) { let best = null, m = weit; waende(P).forEach((v, i) => { if (v.l < br(w) - .01) return; const x = c.x - v.a.x, z = c.z - v.a.z, t = x * v.dx + z * v.dz, d = Math.abs(x * v.nx + z * v.nz - ti(w) / 2); if (t < -3 || t > v.l + 3 || d >= m) return; m = d; best = { i, t }; }); return best; }
export const mitte = (o, w = 0) => ({ x: o.x + Math.sin(o.r) * ti(w) / 2, z: o.z + Math.cos(o.r) * ti(w) / 2 });
export const ausMitte = (c, r, w = 0) => ({ x: klar(c.x - Math.sin(r) * ti(w) / 2), z: klar(c.z - Math.cos(r) * ti(w) / 2), r });
/** Wand, an der ein Regal genau steht */
export function steht(P, o, w) { const n = naechste(P, mitte(o, w), w, .3); return n && Math.abs(Math.sin((anWand(waende(P)[n.i], n.t, w).r - o.r) / 2)) < .02 ? n : null; }
/** Gezogenes Regal: rastet an Wänden ein, sonst steht es frei */
export function setze(P, c, r, w) { const n = naechste(P, c, w, w.wand ? 1e9 : 6); return n ? anWand(waende(P)[n.i], rnd(n.t, .5), w) : ausMitte({ x: rnd(c.x, 1), z: rnd(c.z, 1) }, r, w); }
/** Freier Platz an einer Wand, sonst frei im Raum, sonst null */
export function suche(P, L, w) { for (const v of waende(P)) for (let t = br(w) / 2; t <= v.l - br(w) / 2 + .01; t += .5) { const o = anWand(v, t, w); if (!stoert(P, L, o, w)) return o; } if (w.wand) return null;
  const b = rahmen(P); for (const r of [0, Math.PI / 2]) for (let z = b.z; z < b.z + b.h; z += 2) for (let x = b.x; x < b.x + b.w; x += 2) { const o = { x, z, r }; if (!stoert(P, L, o, w)) return o; } return null; }
/** Regal, das nicht mehr passt, an seiner Wand verschieben, sonst neu suchen */
export function richte(P, L, o, w) { if (o && !stoert(P, L, o, w)) return o; const n = o && naechste(P, mitte(o, w), w, 1); if (n) { const v = waende(P)[n.i]; for (let d = .5; d < v.l; d += .5) for (const s of [-1, 1]) { const q = anWand(v, n.t + s * d, w); if (!stoert(P, L, q, w)) return q; } } return suche(P, L, w) || o || { x: rahmen(P).mx, z: rahmen(P).mz, r: 0 }; }
export const wandLaenge = (P, i, l) => { const v = waende(P)[i], k = l - v.l, n = P.length; return P.map((p, j) => j === (i + 1) % n || j === (i + 2) % n ? { x: klar(p.x + v.dx * k), z: klar(p.z + v.dz * k) } : p); };
export const wandSchieben = (P, i, k) => { const v = waende(P)[i], n = P.length; return P.map((p, j) => j === i || j === (i + 1) % n ? { x: klar(p.x + v.nx * k), z: klar(p.z + v.nz * k) } : p); };
/** Regale folgen ihrer Wand, wenn sich der Raum ändert. R: [{pos, w}], gibt die neuen Plätze zurück */
export function folge(P0, P1, R) { const W = waende(P1), da = []; R.forEach(q => { const n = q.pos && steht(P0, q.pos, q.w), o = !n ? q.pos : P0.length === P1.length ? W[n.i].l >= br(q.w) ? anWand(W[n.i], n.t, q.w) : q.pos : steht(P1, q.pos, q.w) ? q.pos : null; da.push({ pos: richte(P1, da, o, q.w), w: q.w }); }); return da.map(q => q.pos); }
/** Linienende beim Zeichnen: 10-cm-Raster, fast gerade Linien werden gerade. s: erster Punkt, zum bündigen Schliessen */
export function linie(a, p, s, nah = 0) { let x = Math.round(p.x), z = Math.round(p.z); if (a) { const dx = Math.abs(p.x - a.x), dz = Math.abs(p.z - a.z); if (s && s !== a) { if (Math.abs(p.x - s.x) < nah) x = s.x; if (Math.abs(p.z - s.z) < nah) z = s.z; } if (dx < dz * .22) x = a.x; else if (dz < dx * .22) z = a.z; } return { x, z }; }
/** Deckenhöhe über einem Punkt. D: {a: Art, d: Seite 0 links, 1 hinten, 2 rechts, 3 vorne, k: Höhe an der Wand, l: Breite der Schräge}, H: volle Raumhöhe.
    Bei Tonne und zwei Schrägen zählt nur, ob d gerade ist: dann sind die niedrigen Seiten links und rechts */
export function decke(P, D, H) {
  if (!D) return () => H; const b = rahmen(P), k = Math.min(D.k, H), l = Math.max(D.l || 1, .1), eins = v => Math.max(-1, Math.min(1, v)), u = p => eins((p.x - b.mx) / (b.w / 2)), v = p => eins((p.z - b.mz) / (b.h / 2));
  const bogen = q => k + (H - k) * Math.sqrt(Math.max(0, 1 - q * q)), ab = (p, d) => Math.max(0, [p.x - b.x, p.z - b.z, b.x + b.w - p.x, b.z + b.h - p.z][d]), steigt = s => Math.min(H, k + (H - k) * s / l);
  if (D.a === 'tonne') return p => bogen(D.d % 2 ? v(p) : u(p)); if (D.a === 'kreuz') return p => Math.max(bogen(u(p)), bogen(v(p))); if (D.a === 'balken' || D.a === 'licht') return () => H; if (D.a === 'kuppel' || D.a === 'kegel') { const s = p => Math.abs(u(p)) + Math.abs(v(p)), c = Math.max(...P.map(s)); return p => (D.a === 'kegel' ? q => k + (H - k) * (1 - q) : bogen)(Math.min(1, Math.max(Math.abs(u(p)), Math.abs(v(p)), s(p) / c))); } // steigt von jeder Wand an, auch im Achteck
  if (D.a === 'sattel') return p => steigt(Math.min(ab(p, D.d % 2), ab(p, D.d % 2 + 2))); return p => steigt(ab(p, D.d));
}
/** Punkt am Regal: x von der Mitte nach rechts, t nach vorne */
export const amRegal = (o, x, t) => ({ x: o.x + Math.cos(o.r) * x + Math.sin(o.r) * t, z: o.z - Math.sin(o.r) * x + Math.cos(o.r) * t });
/** Passt ein Umriss [[x, Höhe]] an diesem Platz unter die Decke h? */
export const passt = (h, o, U, t) => U.every(([x, y]) => Math.min(h(amRegal(o, x, 0)), h(amRegal(o, x, t))) >= y - .05);
/** Teil eines Raums innerhalb eines Rechtecks */
export function schnitt(P, x0, z0, x1, z1) {
  for (const [k, g, s] of [['x', x0, 1], ['x', x1, -1], ['z', z0, 1], ['z', z1, -1]]) { const R = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], A = (a[k] - g) * s >= 0, B = (b[k] - g) * s >= 0; if (A) R.push(a); if (A !== B) { const f = (g - a[k]) / (b[k] - a[k]); R.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); } }); P = R; if (P.length < 3) return []; }
  return P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p.x - q.x, p.z - q.z) > 1e-4; });
}
/** Reihen eines Treppen- oder Dreieckregals von unten nach oben: Plätze unter der Linie von hoch (h) nach niedrig (h2). ph: Reihenhöhe, b0: unterster Boden */
export function stufen(n, h, h2, ph, b0, max = 20) { const R = []; for (let i = 0; i < max; i++) { const y = b0 + (i + 1) * ph, a = y <= h2 ? 1 : y > h ? 0 : (h - y) / (h - h2), m = Math.floor(a * n + .01); if (m < 1) break; R.push(m); } return R; }
