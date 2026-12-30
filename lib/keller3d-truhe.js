/* 3D-Keller: Schatztruhe mit Deckel zum Öffnen, rotem Samt oder Stroh und Goldmünzen rundherum. 1 Einheit = 10 cm */
export const B = 7.6, TI = 5, HO = 3.1, TIEF = -.36; // Breite, Tiefe, Höhe des Kastens; Neigung der Flaschen

/** Baut die Truhe in die Gruppe z. H: Hilfen aus keller3d.js (T, put, m4, flush, M, X3, tex, rnd, std). Gibt den Deckel und die Lage der n Flaschen zurück */
export function truhe(z, n, bett, H) {
  const { T, put, m4, flush, M, X3, tex, rnd, std } = H, holz = M.raeucher, gold = X3.gold(), eisen = M.beschlag ??= std({ color: '#4a4038', roughness: .42, metalness: .85 }), zu = (a, b) => a + (b - a) * rnd();
  const P = (g, mt, x, y, zz, a, b, c, rx = 0, ry = 0, rz = 0, col = null) => put(g, mt, m4(x, y, zz, a, b, c, rx, ry, rz), col), W = B / 2, d = .34;
  // Kasten: Bretter, Eckbeschläge, Bänder und Schloss
  for (let i = 0; i < 3; i++) { const h = HO / 3, y = .3 + h * (i + .5); P('box', holz, 0, y, TI - d / 2, B, h - .035, d); P('box', holz, 0, y, d / 2, B, h - .035, d); for (const s of [-1, 1]) P('box', holz, s * (W - d / 2), y, TI / 2, d, h - .035, TI - .05); }
  P('box', holz, 0, .42, TI / 2, B - .1, .24, TI - .1); const o = .3 + HO;
  for (const s of [-1, 1]) for (const v of [0, TI]) { P('box', gold, s * (W - .3), .3 + HO / 2, v + (v ? .05 : -.05), .72, HO + .04, .1); P('box', gold, s * (W + .05), .3 + HO / 2, v + (v ? -.3 : .3), .1, HO + .04, .72); P('kugel', gold, s * (W - .32), .26, v + (v ? -.32 : .32), .38, .3, .38); }
  for (const x of [-1.75, 1.75]) { P('box', gold, x, .3 + HO / 2, TI + .04, .5, HO, .1); P('box', gold, x, .3 + HO / 2, -.04, .5, HO, .1); }
  for (const y of [.42, o - .14]) { P('box', gold, 0, y, TI + .06, B + .1, .26, .1); for (const s of [-1, 1]) P('box', gold, s * (W + .06), y, TI / 2, .1, .26, TI + .1); for (const x of [-3.45, -1.75, -.7, .7, 1.75, 3.45]) P('kugel', eisen, x, y, TI + .12, .075, .075, .06); }
  P('box', gold, 0, 2.15, TI + .1, 1.25, 1.35, .14); P('box', eisen, 0, 2.15, TI + .17, 1.02, 1.1, .05); P('zyl', gold, 0, 2.28, TI + .2, .2, .06, .2, Math.PI / 2); P('kugel', X3.dunkel(), 0, 2.28, TI + .23, .085, .085, .03); P('box', X3.dunkel(), 0, 2.08, TI + .21, .075, .32, .04);
  for (const s of [-1, 1]) { P('ring', gold, s * (W + .32), 1.55, TI / 2, .62, .62, 2.6, 0, Math.PI / 2 - s * .32); P('box', gold, s * (W + .12), 2.15, TI / 2, .16, .3, .7); }
  // Bett: rundum anliegend, mit einer Mulde je Flasche
  const platz = Math.min(1.24, (B - 1.1) / n), xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * (n < 4 ? 1.55 : platz)), z0 = TI - .85, y0 = o - .62;
  const samt = bett !== 'stroh', w2 = W - d, hoehe = (x, v) => { const r = (TI - d - v) / (TI - 2 * d); let y = y0 - .36 + r * 1.38 - Math.max(0, .24 - r) * .3; for (const q of xs) y -= .2 * Math.exp(-(((x - q) / .4) ** 2)); if (samt) y += .07 * Math.sin(x * 2.7 + v * 1.9) * Math.sin(v * 2.3 - x) + .05 * Math.sin(x * 6.1 - v * 4.4); else y += .05 * Math.sin(x * 9 + v * 7); return y; };
  const g = new T.PlaneGeometry(2 * w2, TI - 2 * d, 72, 48); g.rotateX(-Math.PI / 2); g.translate(0, 0, TI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hoehe(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const stoffS = () => new T.MeshPhysicalMaterial({ color: '#5c0716', roughness: .9, sheen: .55, sheenRoughness: .4, sheenColor: new T.Color('#e0304a') }), stroh = tex(512, 512, (c, w, h) => { c.fillStyle = '#a9812f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.3, l = zu(18, 60); c.strokeStyle = ['#e6c977', '#d2ae58', '#f2dc97', '#8c6a26', '#c29a45'][i % 5]; c.lineWidth = zu(1, 3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }, 2, 1.4);
  const me = new T.Mesh(g, samt ? stoffS() : std({ map: stroh, roughness: .95 })); me.receiveShadow = true; z.add(me);
  if (!samt) { const h = M.halm ??= std({ color: '#fff', roughness: .85 }); for (let i = 0; i < 620; i++) { const x = zu(-w2, w2) * .97, v = zu(d + .1, TI - d - .1), l = zu(.5, 1.3), a = Math.min(Math.abs(v - d), Math.abs(TI - d - v), 9) < .7 || Math.abs(x) > w2 - .7 ? 0 : 1; P('box', h, a ? x : Math.max(-w2 + .7, Math.min(w2 - .7, x)), hoehe(x, v) + zu(.02, .1), v, .035, .03, l, a ? zu(-.4, .3) : 0, a ? zu(0, 6.3) : Math.PI / 2 + zu(-.08, .08), 0, ['#e9cf82', '#d6b35c', '#f4e2a6', '#bf973f'][i % 4]); } }
  const lagen = xs.map((x, i) => m4(x, y0, z0, .98, .98, .98, -Math.PI / 2 - TIEF, 0, 0));
  // Münzen und Edelsteine
  const muenze = (x, y, v, rx, ry) => P('zyl', gold, x, y, v, .25, .05, .25, rx, ry); for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const a = zu(0, 6.3), r = zu(0, 1) ** .7 * 1.9; muenze(s * 5.2 + Math.cos(a) * r, .04 + Math.max(0, 1.1 - r) * zu(0, .55), 5 + Math.sin(a) * r * .8, zu(-.35, .35), zu(0, 6)); }
  for (let i = 0; i < 16; i++) muenze(zu(-3.8, 3.8), .04, zu(6, 7.8), zu(-.08, .08), 0);
  const stein = M.juwel ??= new T.MeshPhysicalMaterial({ color: '#fff', roughness: .06, clearcoat: 1, envMapIntensity: 2.2, flatShading: true }); [[-5, 6.4, '#c4122f'], [4.6, 6.6, '#0f7a4a'], [5.9, 5.4, '#1b4fc4'], [-6.1, 5.2, '#7a2bb8'], [-1.6, 6.9, '#0f7a4a'], [2.1, 7.2, '#c4122f']].forEach(([x, v, f], i) => P('sechsk', stein, x, .24, v, .27, .36, .27, i % 2 ? .3 : -.25, i, .2, f));
  flush(z);
  // Deckel: Tonnenform, dreht sich um die hintere Oberkante
  const dk = new T.Group(); dk.position.set(0, o, 0); const hb = TI / 2, bogen = (r, hh, ab) => { const L = []; for (let i = 0; i <= 26; i++) { const a = Math.PI * i / 26; L.push(new T.Vector2(-hb + Math.cos(a) * r, .16 + Math.sin(a) * hh)); } return ab ? L.reverse() : L; };
  const schale = (r, hh, rs, hs, breit, x, mt, rau) => { const f = new T.Shape([...bogen(r, hh), ...bogen(rs, hs, true)]), e = new T.Mesh(new T.ExtrudeGeometry(f, { depth: breit, bevelEnabled: false }), mt); e.rotation.y = Math.PI / 2; e.position.x = x - breit / 2; e.castShadow = e.receiveShadow = true; dk.add(e); };
  const hw = holz.clone(); hw.onBeforeCompile = holz.onBeforeCompile; hw.map = holz.map.clone(); const gm = () => gold.clone(), hh = 2.05;
  schale(hb, hh, hb - .26, hh - .26, B, 0, hw); for (const s of [-1, 1]) { const e = new T.Mesh(new T.ExtrudeGeometry(new T.Shape(bogen(hb - .02, hh - .02)), { depth: .3, bevelEnabled: false }), hw.clone()); e.material.onBeforeCompile = holz.onBeforeCompile; e.material.map = holz.map.clone(); e.rotation.y = Math.PI / 2; e.position.x = s * (W - .15) - .15; e.castShadow = true; dk.add(e); }
  schale(hb - .27, hh - .27, hb - .33, hh - .33, B - .7, 0, samt ? stoffS() : std({ color: '#5b3a20', roughness: .9 }));
  for (const [x, w] of [[-W + .28, .66], [-1.75, .5], [1.75, .5], [W - .28, .66]]) schale(hb + .09, hh + .09, hb - .02, hh - .02, w, x, gm());
  const Q = (g2, mt, x, y, v, a, b, c, rx = 0, ry = 0) => put(g2, mt, m4(x, y, v, a, b, c, rx, ry)); H.neu(); Q('box', gold, 0, .1, TI + .03, B + .1, .22, .12); for (const s of [-1, 1]) Q('box', gold, s * (W + .04), .1, hb, .1, .22, TI + .06); Q('box', gold, 0, -.05, TI + .24, .62, 1.05, .12); Q('kugel', gold, 0, -.42, TI + .3, .16, .16, .1);
  for (const x of [-3.5, -1.75, 1.75, 3.5]) for (const a of [.5, 1.1, 1.75, 2.4]) Q('kugel', eisen, x, .16 + Math.sin(a) * (hh + .1), hb + Math.cos(a) * (hb + .1), .08, .08, .08); flush(dk); z.add(dk);
  return { dk, lagen, oben: o };
}
