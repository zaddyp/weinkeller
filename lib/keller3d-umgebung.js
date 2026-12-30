/* 3D-Keller: Gelände rund um jeden Keller im grossen Raum. Es passt zum Design und läuft am Rand weich aus. 1 Einheit = 10 cm */
import { BERG } from './keller3d-truhe.js';

/** Welche Umgebung passt zu Wand, Boden und Ausstattung? */
export function umgebungsArt({ room, boden, deko = [], berg }) {
  const hat = (...l) => l.some(k => deko.includes(k)); if (berg) return 'huegel';
  if (room === 'meer' || boden === 'sand' || hat('palmen', 'liegen', 'neon')) return 'strand';
  if (room === 'huegel' || hat('arkaden')) return 'reben';
  if (room === 'garten' || boden === 'rasen' || hat('ranken', 'pflanzen')) return 'garten';
  if (room === 'fels' || boden === 'felsb' || hat('tropfstein', 'wasser')) return 'fels';
  if (['stuck', 'travertin'].includes(room) || boden === 'intarsien' || hat('papst', 'baldachin', 'saeulen')) return 'park';
  if (['balken', 'holz', 'klinker'].includes(room)) return 'wald';
  if (['natur', 'stein'].includes(room)) return 'fels';
  if (['beton', 'weissz', 'schiefer', 'lamellen', 'nacht'].includes(room)) return 'kies';
  return 'wiese';
}
// t: Zeichnung des Bodens, f: Farben von innen nach aussen, l: Pflanzen und Steine mit Anzahl je 100 Einheiten Umfang
const ARTEN = {
  strand: { t: 'sand', f: ['#fff2dc', '#f3dcb4', '#7fd0cf', '#3fb3c4'], l: [['palme', 4], ['stein', 4], ['muschel', 9], ['halme', 5]] },
  reben: { t: 'rasen', f: ['#fff3cf', '#e9e2ae', '#dfe0a8', '#d5dca6'], l: [['zypresse', 3], ['rebe', 15], ['blume', 6], ['stein', 2]] },
  garten: { t: 'rasen', f: ['#ffffff', '#f4ffe6', '#e6f6d2', '#e0f0cc'], l: [['baum', 3], ['kugel', 6], ['busch', 6], ['blume', 20]] },
  fels: { t: 'felsb', f: ['#e9dfd0', '#d9cfbd', '#b9bb95', '#a9b184'], l: [['fels', 9], ['tanne', 3], ['stein', 14], ['halme', 7]] },
  park: { t: 'kies', f: ['#fff6e2', '#fff0d4', '#b9d08c', '#a4c078'], l: [['zypresse', 5], ['kugel', 6], ['saeule', 3], ['blume', 8]] },
  wald: { t: 'rasen', f: ['#d8c39a', '#c9c08c', '#bccb90', '#b4c78c'], l: [['tanne', 7], ['stumpf', 3], ['busch', 5], ['stein', 5], ['halme', 5]] },
  kies: { t: 'kies', f: ['#ffffff', '#f3efe8', '#e2ddd2', '#d3cfc2'], l: [['baum', 2], ['halme', 15], ['fels', 3], ['kugel', 3], ['stein', 6]] },
  wiese: { t: 'rasen', f: ['#fdf6dc', '#f1f4d2', '#e4efc6', '#dcebc0'], l: [['baum', 4], ['busch', 7], ['blume', 16], ['stein', 4]] },
  huegel: { t: 'rasen', f: ['#f6f3d4', '#ecf2cc', '#e0ecc0', '#dae8ba'], l: [['busch', 4], ['blume', 12], ['stein', 5]] }
};
const HOCH = ['palme', 'zypresse', 'baum', 'tanne'], AUS = 8; // AUS: so breit läuft der Rand aus
/** So weit reicht das Gelände über die Wände hinaus */
export const rand = R => R.berg ? 5 : 11 + Math.min(4, Math.max(R.b, R.t) * .06);

const zufall = s => () => (s = s * 16807 % 2147483647) / 2147483647;

export function umgebung({ T, M, X3, GEO, std, tex, m4, BODEN }) {
  GEO.kegel ??= new T.ConeGeometry(1, 1, 9).translate(0, .5, 0);
  GEO.krone ??= (() => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = 1 + .13 * Math.sin(x * 5 + y * 4) + .1 * Math.sin(z * 7 - y * 3); p.setXYZ(i, x * f, y * f, z * f); } g.computeVertexNormals(); return g; })();
  const gruen = M.busch ??= std({ color: '#fff', roughness: 1, flatShading: true }), farbig = M.uf ??= std({ color: '#fff', roughness: .8 }), rinde = M.rinde ??= std({ color: '#6b4a30', roughness: .95 });
  const grund = {}, stoff = k => grund[k] ??= std({ map: tex(512, 512, BODEN[k][2]), vertexColors: true, transparent: true, depthWrite: false, roughness: .97, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

  /** Umriss: abgerundetes Rechteck mit unregelmässigem Rand. Abstand von der Mitte zur Kante im Winkel a */
  const umriss = (R, s) => { const m = rand(R) + 4, A = R.b / 2 + m, B = R.t / 2 + m, n = R.berg ? 2.2 : 3.4; return a => { const r = (Math.abs(Math.sin(a) / A) ** n + Math.abs(Math.cos(a) / B) ** n) ** (-1 / n); return r + Math.sin(a * 3 + s) * 1.6 + Math.sin(a * 5 + s * 2.3) * 1.2 + Math.sin(a * 11 - s) * .6; }; };
  function boden(R, s) {
    const A = ARTEN[R.art], rad = umriss(R, s), nA = 120, D = [0, 1.5, 3, 4.5, 6, AUS, 10, 13, 17], pos = [], col = [], uv = [], idx = [], F = A.f.map(f => new T.Color(f)), c = new T.Color(), q = BODEN[A.t][3]; pos.push(0, -.6, 0); col.push(F[0].r, F[0].g, F[0].b, 1); uv.push(0, 0);
    D.forEach((d, i) => { for (let k = 0; k < nA; k++) { const a = k / nA * 2 * Math.PI, r = Math.max(2, rad(a) - d), x = Math.sin(a) * r, z = Math.cos(a) * r, w = Math.min(1, Math.max(0, (d + (i ? Math.sin(a * 17 + d) * .8 : 0)) / AUS)), al = w * w * (3 - 2 * w), u = Math.min(2.999, Math.max(0, 3 - d / 17 * 3.6)); c.copy(F[u | 0]).lerp(F[(u | 0) + 1], u % 1);
      pos.push(x, -.6, z); col.push(c.r, c.g, c.b, al); uv.push(x / q, z / q); const j = (k + 1) % nA, o = 1 + i * nA; if (i) idx.push(o - nA + k, o - nA + j, o + k, o - nA + j, o + j, o + k); if (i === D.length - 1) idx.push(o + k, o + j, 0); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const me = new T.Mesh(g, stoff(A.t)); me.receiveShadow = true; me.renderOrder = -1; return me;
  }

  const DING = { // gibt Radius und Teile zurück: [Form, Material, Matrix, Farbe, ohne Schatten]
    baum(z, w) { const h = z(9, 12), k = z(2.5, 3.3), L = [['zyl', rinde, m4(0, h / 2, 0, .5, h, .5)]]; for (const [x, y, v, f] of [[0, 1.5, 0, 1], [.75, .2, .35, .72], [-.65, .4, -.4, .75], [-.1, .1, .75, .66], [.2, .5, -.75, .66]]) L.push(['krone', gruen, m4(x * k, h + y * k * .6, v * k, k * f, k * f * .9, k * f, 0, z(0, 6)), w(['#6f9a45', '#5d8a3a', '#83ab52'])]); return [k * 1.5, L]; },
    tanne(z, w) { const h = z(13, 20), b = h * .23, f = w(['#3f6b3a', '#4b7a42', '#365f38']), L = [['zyl', rinde, m4(0, 1.2, 0, .5, 2.6, .5)]]; for (let i = 0; i < 4; i++) L.push(['kegel', gruen, m4(0, 1.8 + h * .2 * i, 0, b * (1 - i * .21), h * .38, b * (1 - i * .21), 0, i + z(0, 3)), f]); return [b * .8, L]; },
    zypresse(z, w) { const h = z(14, 20), b = h * .095; return [b + .4, [['zyl', rinde, m4(0, .8, 0, .35, 2, .35)], ['krone', gruen, m4(0, 1.2 + h * .42, 0, b * 1.15, h * .44, b * 1.15, 0, z(0, 6)), w(['#3f6a3c', '#355c36'])], ['krone', gruen, m4(0, h * .72, 0, b * .72, h * .34, b * .72, 0, z(0, 6)), '#47743f']]]; },
    palme(z) { const H = z(13, 18), nx = z(-3, 3), n = 7, L = [], st = s => [nx * s * s, H * s]; for (let i = 0; i < n; i++) { const [a, b] = st(i / n), [c, e] = st((i + 1) / n), r = .7 - .34 * i / n; L.push(['zyl', X3.stamm(), m4((a + c) / 2, (b + e) / 2, 0, r, (e - b) * 1.1, r, 0, 0, -Math.atan2(c - a, e - b))]); } const [X, Y] = st(1); for (let i = 0; i < 13; i++) { const l = z(5.2, 6.8); L.push(['wedel', X3.wedel(), m4(X, Y, 0, l, l * z(.75, 1.1), l, 0, i * 2.4).multiply(m4(0, 0, 0, 1, 1, 1, i % 3 ? 0 : -.45))]); } return [5.6, L]; },
    busch(z, w) { const L = []; for (let i = 0; i < 4; i++) { const k = z(.9, 1.7); L.push(['krone', gruen, m4(z(-1.3, 1.3), k * .6, z(-1.3, 1.3), k, k * .85, k, 0, z(0, 6)), w(['#5f8a3a', '#4c7630', '#7da04a'])]); } return [2.4, L]; },
    kugel(z) { const k = z(1.3, 2); return [k + .3, [['krone', gruen, m4(0, k * .85, 0, k, k * .95, k, 0, z(0, 6)), '#5b8a3f']]]; },
    blume(z, w) { const L = [], f = w([['#f2f0e6', '#f7d65a'], ['#d8485e', '#ef8a9a'], ['#8f6cc4', '#b89be0'], ['#f0a63c', '#f7d65a']]); for (let i = 0; i < 7; i++) { const x = z(-1.4, 1.4), v = z(-1.4, 1.4), h = z(.7, 1.3); L.push(['kegel', gruen, m4(x, -.1, v, .3, h, .3), '#5f8f3d', true], ['beere', farbig, m4(x, h, v, .34, .26, .34), w(f)]); } return [1.6, L]; },
    halme(z, w) { const L = [], f = w(['#b9b06a', '#9fae62', '#cbbf80']); for (let i = 0; i < 11; i++) { const a = i * 2.4, n = z(.12, .5); L.push(['kegel', gruen, m4(Math.sin(a) * .5, -.1, Math.cos(a) * .5, .16, z(2.2, 3.8), .16, Math.cos(a) * n, 0, -Math.sin(a) * n), f]); } return [1.4, L]; },
    fels(z) { const k = z(1.7, 3.2), L = [['fels', X3.fels(), m4(0, k * .35, 0, k * 1.25, k, k, z(-.4, .4), z(0, 6))]]; for (let i = 0; i < 3; i++) { const q = k * z(.25, .5), a = z(0, 6); L.push(['fels', X3.fels(), m4(Math.sin(a) * k * 1.3, q * .3, Math.cos(a) * k * 1.3, q * 1.2, q, q, z(-1, 1), z(0, 6))]); } return [k * 1.4, L]; },
    stein(z) { const k = z(.4, 1); return [k, [['fels', X3.fels(), m4(0, k * .25, 0, k * 1.3, k * .8, k, z(-.4, .4), z(0, 6))]]]; },
    muschel(z, w) { const k = z(.35, .6); return [.6, [['halb', farbig, m4(0, 0, 0, k * 1.2, k * .6, k, 0, z(0, 6)), w(['#fff3e4', '#f4c3b0', '#e9d3f0'])]]]; },
    stumpf(z) { const k = z(.9, 1.4), h = z(1, 2); return [k + .3, [['zyl', rinde, m4(0, h / 2, 0, k, h, k)], ['zyl', farbig, m4(0, h, 0, k * .88, .08, k * .88), '#d7b27c']]]; },
    rebe(z, w) { const L = [['zyl', rinde, m4(0, 1.9, 0, .16, 4.2, .16)]]; for (let i = 0; i < 5; i++) { const k = z(.7, 1.1); L.push(['krone', gruen, m4((i - 2) * .7, z(2.2, 3.6), z(-.25, .25), k, k * .9, k * .7, 0, z(0, 6)), w(['#6f9a3c', '#86a944', '#5c8634'])]); } L.push(['beere', farbig, m4(z(-1, 1), 1.7, .5, .3, .5, .3), '#5a2350']); return [1.5, L]; },
    saeule(z) { const h = z(5, 11), s = X3.marmor(); return [1.4, [['box', s, m4(0, .3, 0, 2.6, .7, 2.6)], ['zyl', s, m4(0, .6 + h / 2, 0, .95, h, .95)], h > 8 ? ['box', s, m4(0, h + .9, 0, 2.5, .6, 2.5)] : ['fels', s, m4(0, h + .5, 0, .92, .3, .92)]]]; }
  };
  /** Was rund um den Keller steht, mit Ort im Raum R. Immer gleich, solange sich der Raum nicht ändert */
  function dinge(R, s) {
    const z0 = zufall(4001 + Math.round(s * 977)); z0(); const z = (a, b) => a + (b - a) * z0(), w = l => l[z0() * l.length | 0], b = R.berg ? 0 : R.b / 2, t = R.berg ? 0 : R.t / 2, rad = umriss(R, s), L = [], um = (R.b + R.t) * 2 / 100;
    for (const [n, dichte] of ARTEN[R.art].l) for (let i = 0, k = Math.max(1, Math.round(dichte * um)); i < k; i++) { const [r, teile] = DING[n](z, w), hoch = HOCH.includes(n);
      for (let v = 0; v < 24; v++) { let x, y, a; if (n === 'rebe') { const e = (i * 7 + v) % 3, sp = Math.floor(z(-t / 3.1, t / 3.1 + 1)) * 3.1; x = (i % 2 ? 1 : -1) * (b + 3.4 + e * 3.6); y = sp; a = Math.PI / 2; } else { const an = z(0, 2 * Math.PI), g = rad(an); const u = R.berg ? BERG.weg + 6.6 : 0, d = R.berg ? z(u, Math.max(u, g - 4)) : z(Math.min(b, t), g - (hoch ? 5 : 4)); x = Math.sin(an) * d; y = Math.cos(an) * d; a = z(0, 6); }
        const l = r + (hoch ? .8 : .5); if (!R.berg && Math.abs(x) < b + l && Math.abs(y) < t + l || Math.hypot(x, y) > rad(Math.atan2(x, y)) - 2.5 || !R.berg && y > t && Math.abs(x) < 3.4 + r || L.some(o => Math.hypot(o.x - x, o.z - y) < (o.r + r) * (n === 'rebe' ? .95 : 1))) continue;
        L.push({ x, z: y, a, r, hoch, teile }); break; } }
    return L;
  }
  return { boden, dinge };
}
