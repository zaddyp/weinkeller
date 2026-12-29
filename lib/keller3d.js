/* 3D-Keller: feste Lagerplätze im eigenen Kellerraum. Regale, Kartons und Raum selbst gestalten, Weine in Fächer legen, wiederfinden und umlagern.
   Nutzt die Hilfen aus index.html (wines, PROFILE, cellarOf, k3Racks, k3Save, openDrink, openDetail …). Gerendert mit three.js (MIT). 1 Einheit = 10 cm */
import * as T from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { shapeOf, labelName } from './flasche3d.js';

const t = (de, en, fr) => LANG === 'en' ? en : LANG === 'fr' ? fr : de;
const T3 = s => window.T(s);
const FORM = { schaum: 'sekt', prestige: 'sekt', brand: 'brand', floete: 'floe', waadt: 'floe', schmal: 'floe', ...Object.fromEntries(['burgund', 'burgundb', 'rhone', 'bauchig', 'keule', 'niedrig', 'fiasco', 'bocks', 'karaffe'].map(k => [k, 'burg'])) };
const FARBE = { rosso: ['#7d1730', '#0f1610', ['#5a0f22', '#8e1c34', '#3a0a16', '#a32a3c', '#741226', '#b0384a', '#4a0c1c', '#1d1d1f']], bianco: ['#d8b956', '#6c7a2e', ['#d9c06a', '#c9a24a', '#e2cf8a', '#cdb256', '#4c5a2c']], rosato: ['#e39a94', '#d98c86', ['#e7a1ad', '#d98f90', '#c9707a']], spumante: ['#9cc3d6', '#16351f', ['#9cc3d6', '#c6a14c', '#d8d3c6', '#2d3a34']], dolce: ['#c98a34', '#7a4c18', ['#8a5a1c', '#d59a46', '#3a2412']], grappa: ['#e9e6df', '#fff', ['#e9e6df', '#a67c4e', '#24262a']] }; // Punkt, Glas, Kapseln
const D = 3.4, PL = .45, TH = .11;
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const row = (k, n) => ({ k, s: Array.from({ length: n }, () => ({ off: false, b: [] })) }), rows = (k, ns) => ns.map(n => row(k, n)), x = (v, n) => Array(n).fill(v);
const clone = o => JSON.parse(JSON.stringify(o)), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const free = (s, w) => !s.off && s.b.length < K3F[w.k][1];

const CSS = `
#dlgK3{inset:0;margin:0;width:100vw;max-width:100vw;height:100%;height:100dvh;max-height:none;padding:0!important;border:0;border-radius:0;overflow:hidden;background:var(--bg);color:var(--ink);line-height:1.45}
#k3w{display:flex;flex-direction:column;height:100%}#k3w *{box-sizing:border-box;min-width:0}#k3w :is(h1,h2,p){margin:0}#k3w button{cursor:pointer}
#k3w :focus-visible{outline:3px solid var(--brass);outline-offset:2px}
#k3v{position:relative;flex:0 0 54%;overflow:hidden;background:#cfcac3}#k3v canvas{display:block;touch-action:none;outline-offset:-4px;-webkit-user-select:none;user-select:none}
#k3top{position:absolute;inset:calc(env(safe-area-inset-top) + 8px) 64px auto 0;display:flex;gap:8px;overflow-x:auto;padding:3px 4px 12px 12px;scrollbar-width:none}#k3top::-webkit-scrollbar{display:none}
#k3x{position:absolute;right:12px;top:calc(env(safe-area-inset-top) + 11px);width:48px;height:48px;border:0;border-radius:50%;background:rgba(255,255,255,.92);color:#1d1d1f;display:grid;place-items:center;box-shadow:0 2px 10px rgba(0,0,0,.14)}#k3x svg{width:22px;height:22px}
.k3t{flex:none;min-height:48px;border:0;border-radius:14px;padding:4px 14px;background:rgba(255,255,255,.9);color:#1d1d1f;text-align:left;font-weight:600;line-height:1.25;box-shadow:0 2px 10px rgba(0,0,0,.14)}.k3t small{display:block;font-size:13px;font-weight:400}.k3t[aria-pressed=true]{background:#1f4d4a;color:#fff}
#k3msg{position:absolute;inset:auto 12px 12px;display:flex;align-items:center;gap:10px;background:#1d1d1f;color:#fff;border-radius:14px;padding:8px 8px 8px 16px;max-width:520px;margin:auto}#k3msg[hidden]{display:none}#k3msg span{flex:1}#k3msg .k3b{background:#fff;color:#1d1d1f}
#k3p{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:14px 16px calc(env(safe-area-inset-bottom) + 28px);display:flex;flex-direction:column;gap:14px}#k3pan{display:contents}
.k3h{display:flex;align-items:center;gap:10px}#k3w h1{flex:1;font-size:24px;line-height:1.15;letter-spacing:-.5px}
.k3b{min-height:44px;border:0;border-radius:12px;padding:0 15px;background:var(--fill);color:inherit;font-weight:600}.k3b.p{background:var(--wine);color:#fff}:root[data-theme=dark] .k3b.p{background:#2f756e}.k3b.i{width:44px;padding:0;flex:none;font-size:19px}.k3b:disabled{opacity:.4}.k3b.g{flex:1}.k3b.s{font-size:14px;padding:0 12px}.k3b.bad{color:var(--bad)}.k3b.full{width:100%}
.k3f{width:100%;min-height:46px;border:0;border-radius:12px;padding:0 14px;background-color:var(--fill);font-size:16px;color:inherit}.k3h .k3f{flex:1;font-weight:700}
.k3c{background:var(--card);border-radius:16px;padding:16px}#k3w .k3c h2{font-size:18px}#k3w h2.pos{font-size:25px;line-height:1.2;letter-spacing:-.4px;margin-bottom:8px}.k3m{color:var(--muted)}
.k3r{display:flex;gap:8px;flex-wrap:wrap}
.k3i{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;border:0;border-top:1px solid var(--line);background:none;color:inherit;text-align:left;padding:8px 0}.k3i>span{flex:1}.k3i b,.k3i small{display:block}.k3i small{font-size:14px;color:var(--muted)}.k3i em{font-style:normal;font-weight:600;color:var(--wine)}:root[data-theme=dark] .k3i em{color:#8fd0c7}
.k3d{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}
.k3e{display:flex;align-items:center;gap:4px;margin-top:6px}.k3e>b{width:20px;flex:none;text-align:center}.k3e .k3f{flex:1;padding:0 6px}
.k3g{display:flex;flex-direction:column;gap:16px}.k3l{display:block;font-weight:600;margin-bottom:6px}
.k3s{display:flex;background:var(--fill);border-radius:12px;padding:3px}.k3s button{flex:1;min-height:42px;border:0;border-radius:10px;background:none;color:inherit;font-weight:600;font-size:14px;padding:0 4px}.k3s [aria-pressed=true]{background:var(--segon);box-shadow:0 1px 3px rgba(0,0,0,.2)}
.k3a{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:10px}.k3a button{border:0;background:none;color:inherit;padding:0;text-align:left;font-size:13px;font-weight:600}.k3a i{display:block;height:44px;border-radius:12px;margin-bottom:4px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.k3a [aria-pressed=true] i{outline:3px solid var(--wine);outline-offset:2px}
@media(min-width:820px){#k3w{flex-direction:row}#k3v{flex:1}#k3p{flex:0 0 372px;padding:18px 18px 32px}}
@media(max-height:480px) and (max-width:819px){#k3w{flex-direction:row}#k3v{flex:1}#k3p{flex:0 0 46%}}`;

/** Öffnet den 3D-Keller. o.id: Wein, der gezeigt oder eingeräumt wird, o.p: sein Fach */
export function open(o = {}) {
  let R3; try { R3 = new T.WebGLRenderer({ antialias: true }); } catch (e) { throw new Error('webgl'); }
  const K = { // Fachart: Name, Bezeichnung, Flaschen, Breite, Höhe, höchstens pro Reihe
    liege: [t('Liegend', 'Lying', 'Couché'), 1.12, 1.12], steh: [t('Stehend', 'Standing', 'Debout'), 1, 3.6], magnum: ['Magnum', 1.5, 1.5],
    raute: [t('Raute', 'Diamond', 'Losange'), 2.45, 2.45], klieg: [t('Karton liegt', 'Case on its side', 'Carton couché'), 2.8, 1.98], ksteh: [t('Karton steht', 'Case upright', 'Carton debout'), 2.8, 3.75]
  }; for (const k in K) K[k] = [K[k][0], T3(K3F[k][0]), K3F[k][1], K[k][1], K[k][2], K3F[k][2]];
  const MAT = { eiche: [t('Eiche', 'Oak', 'Chêne'), '#c9a274'], nuss: [t('Nussbaum', 'Walnut', 'Noyer'), '#6d4630'], stahl: [t('Schwarzstahl', 'Black steel', 'Acier noir'), '#24262a'], weiss: [t('Weiss', 'White', 'Blanc'), '#eeece7'], kuehl: [t('Kühlschrank', 'Wine fridge', 'Cave à vin'), '#15171a'], frei: [t('Ohne Regal', 'No rack', 'Sans étagère'), '#c79f6f'] };
  const RAUM = { beton: [t('Sichtbeton', 'Concrete', 'Béton brut'), '#a9a59e'], putz: [t('Heller Putz', 'Light plaster', 'Crépi clair'), '#e6e0d6'], stein: [t('Backstein', 'Brick', 'Brique'), '#a3796a'], nacht: [t('Dunkel', 'Dark', 'Sombre'), '#34393b'] };
  const TPL = [
    [t('Modernes Regal', 'Modern rack', 'Étagère moderne'), t('Oben stehend, darunter 4 Reihen liegend', 'Standing on top, 4 rows lying below', 'Debout en haut, 4 rangées couchées dessous'), 'eiche', 'm', () => [row('steh', 9), ...rows('liege', x(8, 4))]],
    [t('Rautenregal', 'Diamond rack', 'Casier en losanges'), t('3 Reihen mit je 4 Rauten', '3 rows of 4 diamonds', '3 rangées de 4 losanges'), 'nuss', 'm', () => rows('raute', x(4, 3))],
    [t('Weinkühlschrank', 'Wine fridge', 'Cave à vin'), t('7 Tablare mit je 5 Flaschen', '7 shelves of 5 bottles', '7 clayettes de 5 bouteilles'), 'kuehl', 'm', () => rows('liege', x(5, 7))],
    [t('Kartonstapel', 'Stack of cases', 'Pile de cartons'), t('Kartons liegend, zuoberst einer stehend', 'Cases on their side, one upright on top', 'Cartons couchés, un debout au-dessus'), 'frei', 'l', () => [row('ksteh', 1), ...rows('klieg', [2, 2])]],
    [t('Regal für Kartons', 'Rack for cases', 'Étagère à cartons'), t('Stahlregal mit 3 Böden', 'Steel rack with 3 shelves', 'Étagère en acier à 3 niveaux'), 'stahl', 'm', () => [row('ksteh', 3), ...rows('klieg', [3, 3])]],
    [t('Unter der Treppe', 'Under the stairs', 'Sous l’escalier'), t('Jede Reihe ein Stück länger', 'Each row a little longer', 'Chaque rangée un peu plus longue'), 'eiche', 'r', () => rows('liege', [3, 4, 5, 6, 7, 8, 9])]
  ];

  /* ---------- Weine und Plätze ---------- */
  let W = {}, Q = {}, cid, sig = '', saveT = 0, off = false; // W: Name, Jahrgang, Art, Form, Kapsel, Magnum
  const S = { room: 'beton', cur: -1, sel: null, hold: null, mode: 'view', q: '', racks: [] };
  let hist = [], fly = null;
  const first = o.id && wines.find(w => w.id === o.id);
  const lesen = c => { const W = {}, Q = {}; for (const w of wines) { if (cellarOf(w) !== c || !(+w.quantity > 0)) continue; const f = FARBE[w.type] || FARBE.rosso, cap = /^#[0-9a-f]{6}$/i.test(w.look?.cap) ? w.look.cap : f[2][hash(w.id) % f[2].length]; W[w.id] = [labelName(w) || w.name, w.vintage || '', FARBE[w.type] ? w.type : 'rosso', FORM[shapeOf(w)] || 'bord', cap, +w.volume >= 1.5]; Q[w.id] = Math.floor(+w.quantity); } return { W, Q, R: k3Racks(c) }; };
  const lade = (c, l = lesen(c)) => { cid = c; ({ W, Q } = l); S.room = RAUM[l.R.room] ? l.R.room : 'beton'; S.racks = l.R.racks; S.cur = -1; S.sel = S.hold = null; S.q = ''; hist = []; S.mode = S.racks.length ? 'view' : 'new'; sig = JSON.stringify(l); };
  const speichern = () => { clearTimeout(saveT); saveT = 0; k3Save(cid, { room: S.room, racks: S.racks }); sig = JSON.stringify(lesen(cid)); };
  lade(first ? cellarOf(first) : PROFILE.active !== 'all' ? PROFILE.active : (PROFILE.cellars.find(c => k3Racks(c.id).racks.length) || PROFILE.cellars[0]).id);

  document.getElementById('dlgK3')?.remove(); if (!document.getElementById('k3Css')) { const s = document.createElement('style'); s.id = 'k3Css'; s.textContent = CSS; document.head.append(s); }
  const d = document.createElement('dialog'); d.id = 'dlgK3'; d.setAttribute('aria-label', '3D-Keller'.replace('Keller', t('Keller', 'cellar', 'cave')));
  d.innerHTML = `<div id="k3w"><div id="k3v"><div id="k3top"></div><button type="button" id="k3x" aria-label="${t('Schliessen', 'Close', 'Fermer')}">${ic('x')}</button><div id="k3msg" role="status" hidden></div></div>
    <div id="k3p"><div class="k3h"><span id="k3cel" style="display:contents"></span><button type="button" class="k3b" id="k3edit"></button></div><input class="k3f" id="k3suche" type="search" autocomplete="off" placeholder="${t('Wo liegt … ?', 'Where is … ?', 'Où est … ?')}" aria-label="${t('Wein suchen', 'Find a wine', 'Chercher un vin')}"><div id="k3pan"></div></div></div>`;
  document.body.append(d); d.showModal();
  const $ = i => d.querySelector('#k3' + i), slot = (p, R = S.racks) => p && R[p[0]]?.rows[p[1]]?.s[p[2]], pos = p => `${T3('Reihe')} ${p[1] + 1}, ${K[S.racks[p[0]].rows[p[1]].k][1]} ${p[2] + 1}`;
  const each = (R, fn) => R.forEach((r, a) => r.rows.forEach((w, b) => w.s.forEach((s, c) => fn(s, w, a, b, c))));
  const todo = (R = S.racks) => { const n = { ...Q }; each(R, s => s.b.forEach(id => n[id]--)); const A = Object.keys(FARBE); return Object.keys(n).filter(k => n[k] > 0).sort((a, b) => A.indexOf(W[a][2]) - A.indexOf(W[b][2]) || W[a][0].localeCompare(W[b][0], LC)).map(k => [k, n[k]]); };
  const viele = Object.values(Q).reduce((a, n) => a + n, 0) > 150, klein = Object.keys(W).length > 60;

  /* ---------- Texturen ---------- */
  let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function tex(w, h, draw, rx = 1, ry = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; }
  const grain = (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { const y = rnd() * h, a = rnd() * 5; c.strokeStyle = `rgba(60,30,10,${.03 + rnd() * .11})`; c.lineWidth = .6 + rnd() * 2.2; c.beginPath(); for (let u = 0; u <= w; u += 32) c.lineTo(u, y + Math.sin(u / 90 + a) * 3); c.stroke(); } };
  const blotch = (n, a) => (c, w, h) => { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const X = rnd() * w, Y = rnd() * h, r = 20 + rnd() * 110; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (X + dx + r < 0 || X + dx - r > w || Y + dy + r < 0 || Y + dy - r > h) continue; const g = c.createRadialGradient(X + dx, Y + dy, 0, X + dx, Y + dy, r); const v = i % 2 ? '255,255,255' : '60,55,50'; g.addColorStop(0, `rgba(${v},${a})`); g.addColorStop(1, `rgba(${v},0)`); c.fillStyle = g; c.fillRect(X + dx - r, Y + dy - r, 2 * r, 2 * r); } } };
  const beton = (c, w, h) => { blotch(110, .03)(c, w, h); c.strokeStyle = 'rgba(40,36,32,.28)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h); for (const [a, b] of [[.12, .15], [.88, .15], [.12, .85], [.88, .85]]) { c.fillStyle = 'rgba(40,36,32,.35)'; c.beginPath(); c.arc(a * w, b * h, 5, 0, 7); c.fill(); } };
  const brick = (c, w, h) => { c.fillStyle = '#8d8781'; c.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) { const v = 205 + rnd() * 50 | 0; c.fillStyle = `rgb(${v},${v - 8},${v - 14})`; c.fillRect((i + (r % 2 ? .5 : 0)) * w / 4 + 3, r * h / 8 + 3, w / 4 - 6, h / 8 - 6); } };
  const kraft = (c, w, h) => { c.fillStyle = '#c69c6a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${rnd() > .5 ? '255,235,200' : '80,50,20'},.09)`; c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 14, 1); } for (let i = 0; i < w; i += 8) { c.fillStyle = 'rgba(90,55,20,.05)'; c.fillRect(i, 0, 3, h); } };
  const wash = (a, b) => (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); };
  const PAP = [['#f6f3ec', '#17181a'], ['#17181a', '#f3efe6'], ['#f6f3ec', '#17181a'], ['#e8ddc9', '#2a1d14'], ['#1f4d4a', '#f3efe6'], ['#fdfdfb', '#17181a'], ['#d9d4cb', '#17181a']];
  function label(id) { // reduziertes Etikett: Farbfläche, grosser Name, eine Form
    const [n, v, art, , cap] = W[id], h = hash(id), [bg, ink] = PAP[h % PAP.length], ac = art === 'rosso' && bg !== '#17181a' ? '#a3243c' : cap;
    return tex(klein ? 256 : 512, klein ? 280 : 560, (c, w, H) => { if (klein) { c.scale(.5, .5); w = 512; H = 560; }
      c.fillStyle = bg; c.fillRect(0, 0, w, H); c.fillStyle = ac;
      const d = h % 4; if (d === 0) { c.beginPath(); c.arc(w * .74, 118, 74, 0, 7); c.fill(); } else if (d === 1) c.fillRect(0, 0, w, 74); else if (d === 2) { c.beginPath(); c.moveTo(w, 0); c.lineTo(w, 220); c.lineTo(w - 220, 0); c.fill(); } else { c.beginPath(); c.arc(w * .5, 0, 120, 0, 7); c.fill(); }
      c.fillStyle = ink; c.textAlign = d === 3 ? 'center' : 'left'; const X = d === 3 ? w / 2 : 84; let z = 74, L;
      for (; ; z -= 4) { c.font = `700 ${z}px system-ui,-apple-system,sans-serif`; L = []; let l = ''; for (const q of n.split(' ')) { const t = l ? l + ' ' + q : q; if (l && c.measureText(t).width > w - 158) { L.push(l); l = q; } else l = t; } L.push(l); if (z < 40 || (L.length < 4 && L.every(t => c.measureText(t).width <= w - 158))) break; }
      L.forEach((t, i) => c.fillText(t, X, 268 + i * z * 1.08)); c.font = '500 60px system-ui,-apple-system,sans-serif'; c.fillText(v, X, H - 44);
    });
  }

  /* ---------- Szene ---------- */
  const box = $('v');
  R3.setPixelRatio(Math.min(devicePixelRatio, 2)); R3.shadowMap.enabled = true; R3.shadowMap.type = T.PCFSoftShadowMap; R3.toneMapping = T.ACESFilmicToneMapping; R3.toneMappingExposure = 1.05; R3.shadowMap.autoUpdate = false;
  box.prepend(R3.domElement); R3.domElement.tabIndex = 0; R3.domElement.setAttribute('aria-label', t('3D-Ansicht, mit den Pfeiltasten drehen', '3D view, turn with the arrow keys', 'Vue 3D, tourner avec les flèches'));
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 200), oc = new OrbitControls(cam, R3.domElement);
  sc.environment = new T.PMREMGenerator(R3).fromScene(new RoomEnvironment(), .03).texture; sc.environmentIntensity = .55;
  Object.assign(oc, { enableDamping: true, dampingFactor: .09, minPolarAngle: .7, maxPolarAngle: 1.62, minAzimuthAngle: -1.45, maxAzimuthAngle: 1.45, minDistance: 6, maxDistance: 60, screenSpacePanning: true });
  const hemi = new T.HemisphereLight('#fff6e8', '#5a5048', .55), sun = new T.DirectionalLight('#fff0dc', 1.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5; sc.add(hemi, sun, sun.target);
  const lights = new T.Group(), world = new T.Group(), show = new T.Group(); sc.add(lights, world, show);

  const GEO = {
    box: new T.BoxGeometry(1, 1, 1), plane: new T.PlaneGeometry(1, 1)
  };
  const PRO = { // Umriss: Radius, Höhe; dazu Kapsellänge und Etikett von/bis
    bord: [[[.34, 0], [.38, .05], [.383, 1.86], [.36, 2.02], [.25, 2.17], [.17, 2.3], [.15, 2.45], [.145, 3]], .62, .42, 1.55],
    burg: [[[.37, 0], [.41, .06], [.412, 1.2], [.39, 1.42], [.32, 1.72], [.23, 2.02], [.17, 2.28], [.15, 2.5], [.147, 2.98]], .6, .34, 1.18],
    floe: [[[.33, 0], [.37, .05], [.372, 1.3], [.35, 1.6], [.28, 2.05], [.2, 2.5], [.15, 2.85], [.142, 3.3]], .52, .34, 1.25],
    sekt: [[[.4, 0], [.44, .07], [.44, 1.2], [.42, 1.42], [.33, 1.78], [.22, 2.15], [.17, 2.4], [.165, 2.95]], .95, .36, 1.2],
    brand: [[[.31, 0], [.34, .05], [.342, 1.7], [.31, 1.84], [.17, 1.98], [.135, 2.1], [.13, 2.65]], .35, .36, 1.4]
  };
  for (const [k, [p, cl, a, b]] of Object.entries(PRO)) {
    const curve = [[0, .06], ...p].map(q => new T.Vector2(...q)), top = p.at(-1)[1], rad = y => { for (let i = 1; i < p.length; i++) if (p[i][1] >= y) { const [r0, y0] = p[i - 1], [r1, y1] = p[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1); } return p.at(-1)[0]; };
    const sh = new T.SplineCurve(curve.slice(3)).getPoints(viele ? 18 : 34), H = top - cl, ys = [H, H + cl * .25, H + cl * .5, top - .06, top - .015, top];
    GEO['g' + k] = new T.LatheGeometry([...curve.slice(0, 3), ...sh], viele ? 20 : 40);
    GEO['c' + k] = new T.LatheGeometry([...ys.map((y, i) => new T.Vector2(rad(Math.min(y, top)) + (i === 5 ? -.03 : .014), y)), new T.Vector2(0, top + .002)], viele ? 18 : 32);
    const A = 1.12, g = new T.CylinderGeometry(rad(a + .1) + .006, rad(a + .1) + .006, b - a, 30, 1, true, -A, 2 * A); g.translate(0, (a + b) / 2, 0); GEO['l' + k] = g;
  }
  const std = (o) => new T.MeshStandardMaterial(o), wood = tex(512, 512, grain), krf = tex(256, 256, kraft);
  const M = {
    glass: new T.MeshPhysicalMaterial({ color: '#fff', roughness: .1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.7 }),
    klar: new T.MeshPhysicalMaterial({ color: '#dfeae8', roughness: .05, transparent: true, opacity: .42, envMapIntensity: 1.6 }),
    cap: std({ color: '#fff', roughness: .34, metalness: .45 }), ghost: std({ color: '#8a857d', transparent: true, opacity: .16, depthWrite: false }),
    eiche: std({ map: wood, color: MAT.eiche[1], roughness: .62 }), nuss: std({ map: wood, color: MAT.nuss[1], roughness: .55 }), stahl: std({ color: MAT.stahl[1], roughness: .42, metalness: .6 }), weiss: std({ color: MAT.weiss[1], roughness: .5 }), kuehl: std({ color: MAT.kuehl[1], roughness: .3, metalness: .5 }),
    krf: std({ map: krf, roughness: .92 }), krd: std({ map: krf, color: '#d8cbb8', roughness: .95 }),
    warm: new T.MeshBasicMaterial({ map: tex(8, 128, wash('#ffd9a0', '#4a3524')) }), kalt: new T.MeshBasicMaterial({ map: tex(8, 128, wash('#f4fbff', '#8fa3ad')) }),
    led: new T.MeshBasicMaterial({ color: '#fff1d8' }), scheibe: new T.MeshPhysicalMaterial({ color: '#cfe0e6', transparent: true, opacity: .1, roughness: .02, depthWrite: false }),
    frei: new T.MeshBasicMaterial({ color: '#ffb52e', toneMapped: false, transparent: true, opacity: .68, depthWrite: false }), treff: new T.MeshBasicMaterial({ color: '#ffb52e', toneMapped: false }), zu: std({ color: '#77716a', roughness: .9 }), hit: new T.MeshBasicMaterial()
  };
  for (const [k, i] of [['eiche'], ['nuss']]) M[k + 'v'] = Object.assign(M[k].clone(), { map: Object.assign(wood.clone(), { rotation: Math.PI / 2 }) });
  const num = {}, numMat = (n, dark) => num[n + (dark ? 'd' : 'h')] ??= new T.MeshBasicMaterial({ transparent: true, map: tex(64, 64, c => { c.font = '600 46px system-ui,-apple-system,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = dark ? '#2a1c10' : '#fff'; c.fillText(n, 32, 35); }) });
  const lab = {}, labMat = id => lab[id] ??= std({ map: label(id), roughness: .75 });

  /* Sammelt gleiche Teile und zeichnet sie zusammen */
  let bat, slots = [], hitMesh;
  const m4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const put = (g, mat, m, col, noShadow) => { const k = g + '|' + mat.uuid + (noShadow ? 'n' : ''); (bat[k] ??= { g, mat, n: noShadow, a: [] }).a.push([m, col]); };
  function flush(group) { for (const b of Object.values(bat)) { const q = new T.InstancedMesh(GEO[b.g], b.mat, b.a.length), c = new T.Color(); b.a.forEach(([m, col], i) => { q.setMatrixAt(i, m); if (col) q.setColorAt(i, c.set(col)); }); q.castShadow = !b.n; q.receiveShadow = !b.n; group.add(q); } }
  function wipe(g) { for (const c of [...g.children]) { g.remove(c); c.dispose?.(); if (c.isMesh && !c.isInstancedMesh) { c.geometry.dispose(); c.material.dispose(); } } }
  function bottle(id, m, ghost) {
    const f = W[id][3], art = W[id][2];
    if (ghost) return put('g' + f, M.ghost, m, null, true);
    put('g' + f, art === 'grappa' ? M.klar : M.glass, m, FARBE[art][1]); put('c' + f, M.cap, m, W[id][4]); put('l' + f, labMat(id), m);
  }
  const lie = (x, y, z, s = 1) => m4(x, y, z, s, s, s, Math.PI / 2, 0, 0).multiply(new T.Matrix4().makeRotationY(Math.PI));

  /** Lage jeder Flasche im Fach; Ursprung: Mitte unten an der Rückwand */
  function spots(k, w, h) {
    const z = .16;
    if (k === 'liege') return [lie(0, .43, z)]; if (k === 'magnum') return [lie(0, .5, z, 1.12)]; if (k === 'steh') return [m4(0, 0, D / 2 + .35)];
    if (k === 'raute') return [[0, -.6], [-.6, 0], [.6, 0], [0, .6]].map(([a, b]) => lie(a, h / 2 + b, z));
    if (k === 'klieg') return [0, 1, 2, 3, 4, 5].map(i => lie((i % 3 - 1) * .83, .48 + (i / 3 | 0) * .83, z));
    return [0, 1, 2, 3, 4, 5].map(i => m4((i % 3 - 1) * .83, .06, D / 2 + .5 - (i / 3 | 0) * .84));
  }
  function carton(G, k, sid) { // offene Weinkiste aus Karton, gestellt oder auf die Seite gelegt
    const w = 2.56, t = .05, P = (x, y, z, a, b, c, rx = 0, rz = 0, mt = M.krf) => put('box', mt, G.clone().multiply(m4(x, y, z, a, b, c, rx, 0, rz)));
    if (k === 'klieg') {
      const h = 1.76, d = 3.05, z = .12 + d / 2; P(0, t / 2, z, w, t, d); P(0, h, z, w, t, d); for (const s of [-1, 1]) P(s * w / 2, h / 2, z, t, h, d); P(0, h / 2, .12, w, h, t);
      P(0, .9, z - .3, w - .1, .03, d - .7, 0, 0, M.krd); for (const s of [-.415, .415]) P(s, h / 2, z - .3, .03, h - .1, d - .7, 0, 0, M.krd);
      P(0, h + .13, .12 + d + .16, w - .06, t, .42, -.7); P(0, -.02, .12 + d + .2, w - .06, t, .4, .12);
    } else {
      const h = 2.05, d = 1.76, z = D / 2 + .08; P(0, t / 2, z, w, t, d); for (const s of [-1, 1]) { P(s * w / 2, h / 2, z, t, h, d); P(0, h / 2, z + s * d / 2, w, h, t); P(s * (w / 2 + .1), h - .24, z, t, .56, d - .08, 0, s * .36); P(0, h - .24, z + s * (d / 2 + .1), w - .08, .56, t, -s * .36); }
      P(0, h * .45, z, w - .1, h * .86, .03, 0, 0, M.krd); for (const s of [-.415, .415]) P(s, h * .45, z, .03, h * .86, d - .1, 0, 0, M.krd);
      if (sid) put('plane', labMat(sid), G.clone().multiply(m4(0, .82, z + d / 2 + .032, .98, 1.08, 1)));
    }
  }

  function dims(r) { const w = r.rows.map(q => q.s.length * K[q.k][3]), W0 = Math.max(...w), gap = r.mat === 'frei' ? 0 : TH; return { W: W0, w: w.map(v => v > W0 * .8 ? W0 : v), H: r.rows.reduce((a, q) => a + K[q.k][4] + gap, gap) - (r.mat === 'frei' && r.rows[0].k === 'ksteh' ? .9 : 0), gap, base: r.mat === 'frei' ? .02 : PL }; }
  let place = [], RW, RD, RH;
  function layout() {
    const ds = S.racks.map(dims), on = w => S.racks.map((r, i) => i).filter(i => S.racks[i].wall === w), len = l => l.reduce((a, i) => a + ds[i].W + 1.6, 0);
    const h = on('h'), l = on('l'), r = on('r'), side = Math.max(len(l), len(r));
    RW = Math.max(15, len(h) + 2 + (l.length ? D + 1 : 0) + (r.length ? D + 1 : 0)); RD = Math.max(8.5, side ? side + (h.length ? D : 0) + 1.6 : 0); RH = Math.max(12.5, ...ds.map(d => d.H + 3)); place = [];
    let u = -len(h) / 2 + ((l.length ? 1 : 0) - (r.length ? 1 : 0)) * (D + 1) / 2; for (const i of h) { place[i] = [u + ds[i].W / 2 + .8, 0, 0]; u += ds[i].W + 1.6; }
    for (const [L, s] of [[l, 1], [r, -1]]) { let v = (h.length ? D : 0) + .8; for (const i of L) { place[i] = [-s * RW / 2, v + ds[i].W / 2 + .4, s * Math.PI / 2]; v += ds[i].W + 1.6; } }
    return ds;
  }
  function build() {
    wipe(world); wipe(lights); bat = {}; slots = []; const ds = layout(), q = S.mode === 'view' ? S.q.trim().toLowerCase() : '';
    const wm = { beton: [beton, 6, 6, .82], putz: [blotch(90, .025), 9, 9, .95], stein: [brick, 6, 5, .9], nacht: [blotch(120, .03), 8, 8, .8] }[S.room], wt = M['w' + S.room] ??= tex(512, 512, wm[0]), ft = M.boden ??= tex(512, 512, blotch(160, .035));
    const wall = (w, h, X, Y, Z, ry) => { const t = wt.clone(); t.repeat.set(w / wm[1], h / wm[2]); const me = new T.Mesh(new T.BoxGeometry(w, h, .5), std({ map: t, color: RAUM[S.room][1], roughness: wm[3], bumpMap: S.room === 'stein' ? t : null, bumpScale: 2 })); me.position.set(X, Y, Z); me.rotation.y = ry; me.receiveShadow = true; world.add(me); };
    wall(RW + 1, RH, 0, RH / 2, -.26, 0); wall(RD, RH, -RW / 2 - .25, RH / 2, RD / 2, Math.PI / 2); wall(RD, RH, RW / 2 + .25, RH / 2, RD / 2, -Math.PI / 2);
    const f = ft.clone(); f.repeat.set(RW / 8, RD / 8); const fl = new T.Mesh(new T.BoxGeometry(RW + 1, .5, RD + .5), std({ map: f, color: S.room === 'nacht' ? '#4b4a48' : '#8f8a83', roughness: .38, metalness: .05 })); fl.position.set(0, -.25, RD / 2 - .25); fl.receiveShadow = true; world.add(fl);
    const bg = { beton: '#cfcac3', putz: '#ddd6cb', stein: '#cfc3b8', nacht: '#1b1e1f' }[S.room]; sc.background = new T.Color(bg); box.style.background = bg;
    sun.position.set(RW * .28, RH * 1.7, RD + 15); sun.target.position.set(0, RH * .3, 0); const sc2 = Math.max(RW, RH + RD) * .72; Object.assign(sun.shadow.camera, { left: -sc2, right: sc2, top: sc2, bottom: -sc2, near: 1, far: 90 }); sun.shadow.camera.updateProjectionMatrix(); sun.intensity = S.room === 'nacht' ? 1.1 : 1.9;

    S.racks.forEach((r, a) => {
      const d = ds[a], [px, pz, ry] = place[a], base = r.wall === 'h' ? m4(px, 0, pz) : m4(px, 0, pz, 1, 1, 1, 0, ry, 0), at = m => base.clone().multiply(m), fr = r.mat !== 'frei', cool = r.mat === 'kuehl', mt = M[r.mat], mv = M[r.mat + 'v'] || mt;
      const B = (x, y, z, w, h, dd, mm = mt, rz = 0) => put('box', mm, at(m4(x, y, z, w, h, dd, 0, 0, rz)));
      const dark = r.mat === 'eiche' || r.mat === 'weiss' || !fr;
      if (fr) { const pw = d.w.at(-1), px2 = r.al === 'l' ? -(d.W - pw) / 2 : r.al === 'r' ? (d.W - pw) / 2 : 0; B(px2, PL / 2, D / 2 - .12, pw - .2, PL, D - .5, cool ? mt : M.stahl); const L = new T.PointLight(cool ? '#e4f2ff' : '#ffd6a0', cool ? 60 : 26, 18, 1.6); L.position.copy(new T.Vector3(0, d.H * .72, D + 3).applyMatrix4(base)); lights.add(L); }
      if (cool) { const h = d.H + .5, y = PL + d.H / 2; for (const s of [-1, 1]) B(s * (d.W / 2 + .24), y, D / 2, .3, h, D + .1); B(0, y + h / 2, D / 2, d.W + .78, .3, D + .1); B(0, y - h / 2 + .06, D / 2, d.W + .78, .3, D + .1); put('box', M.scheibe, at(m4(0, y, D + .22, d.W + .4, h - .2, .06)), null, true); B(d.W / 2 + .3, y, D + .36, .1, h * .55, .12, M.stahl); B(0, y + h / 2 - .28, D - .1, d.W, .05, .08, M.led); }
      let y = d.base + d.H - d.gap + (fr || r.rows[0].k !== 'ksteh' ? 0 : .9);
      r.rows.forEach((w, b) => {
        const [, , , , h] = K[w.k], n = w.s.length, rw = d.w[b], cw = rw / n, x0 = r.al === 'l' ? -d.W / 2 : r.al === 'r' ? d.W / 2 - rw : -rw / 2, mid = x0 + rw / 2; y -= h;
        if (fr) {
          B(mid, y - TH / 2, D / 2, rw + TH * 2, TH, D); B(mid, y + h + TH / 2, D / 2, rw + TH * 2, TH, D - .002);
          for (const s of [0, 1]) B(x0 + s * rw + (s ? TH / 2 : -TH / 2), y + h / 2, D / 2 - .003, TH, h, D, mv);
          put('box', cool ? M.kalt : M.warm, at(m4(mid, y + h / 2, .05, rw, h, .06)), null, true); put('box', M.led, at(m4(mid, y + h - .03, .16, rw, .05, .06)), null, true);
          if (!cool && (w.k === 'liege' || w.k === 'magnum')) for (let i = 1; i < n; i++) B(x0 + i * cw, y + h / 2, D / 2 - .05, .05, h, D - .1, mv);
        }
        if (S.cur === a) put('plane', numMat(b + 1, S.room !== 'nacht'), at(m4(-d.W / 2 - (cool ? .85 : fr ? .55 : 1), y + h / 2, fr ? D - .1 : D, .62, .62, 1)), null, true);
        w.s.forEach((s, c) => {
          const X = x0 + (c + .5) * cw, G = at(m4(X, y, 0)), p = [a, b, c], isSel = S.sel && S.sel.join() === p.join(), hit = q && s.b.some(match), go = S.hold && free(s, w);
          if (w.k === 'raute' && fr) { const L = Math.hypot(cw, h) / 2, an = Math.atan2(h, cw); for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) B(X + sx * cw / 4, y + h / 2 + sy * h / 4, D / 2 - .06, L, .07, D - .12, mt, -sx * sy * an); }
          if (s.off) { if (fr) B(X, y + h / 2, D - .2, cw - .06, h, .12, M.zu); else if (S.mode === 'edit') put('box', M.frei, at(m4(X, y + h / 2, D / 2, cw - .2, h - .2, D - .4)), null, true); }
          else {
            if (w.k[0] === 'k') carton(G, w.k, s.b[0]);
            const sp = spots(w.k, cw, h); let skip = false;
            s.b.forEach((id, i) => { const M4 = G.clone().multiply(sp[i]); if (fly && fly.p.join() === p.join() && id === fly.id && !skip) { skip = true; fly.home = M4; return; } bottle(id, M4, (q && !match(id)) || (S.hold && !go)); });
            if (isSel && fly) fly.front = at(m4(X, Math.max(d.base + .5, Math.min(d.base + d.H - 4.4, y + h / 2 - 2.1)), D + 2.4, 1.35, 1.35, 1.35));
            if (go) put('box', M.frei, at(m4(X, y + h / 2, D + .02, cw - .14, h - .14, .03)), null, true);
            if (hit || isSel) { const e = .06, F = (x, yy, ww, hh) => put('box', M.treff, at(m4(x, yy, D + .05, ww, hh, .05)), null, true), hh = w.k === 'ksteh' && !fr ? 2.4 : h; F(X, y + .02, cw, e); F(X, y + hh - .02, cw, e); F(X - cw / 2 + .03, y + hh / 2, e, hh); F(X + cw / 2 - .03, y + hh / 2, e, hh); }
          }
          if (S.cur === a) { const nz = w.k === 'klieg' && !s.off ? D + .42 : D + .012; put('plane', numMat(c + 1, dark), at(m4(X, fr ? y - TH / 2 : y + .17, w.k[0] === 'k' ? D + .45 : nz, fr ? .19 : .3, fr ? .19 : .3, 1)), null, true); }
          slots.push({ p, m: at(m4(X, y + h / 2, D / 2, cw, h, D)) });
        });
        y -= d.gap;
      });
    });
    flush(world); hitMesh = new T.InstancedMesh(GEO.box, M.hit, Math.max(1, slots.length)); hitMesh.count = slots.length; slots.forEach((s, i) => hitMesh.setMatrixAt(i, s.m)); hitMesh.visible = false; hitMesh.computeBoundingSphere(); world.add(hitMesh); dirty = 60; R3.shadowMap.needsUpdate = true;
  }
  const match = id => `${W[id][0]} ${W[id][1]} ${T3(TYPE[W[id][2]].l)}`.toLowerCase().replace(/’/g, "'").includes(S.q.trim().toLowerCase().replace(/’/g, "'"));

  /* ---------- Kamera und Bewegung ---------- */
  let dirty = 60, tw = null; const calm = matchMedia('(prefers-reduced-motion: reduce)'), ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  function look(i = S.cur, now) {
    const th = Math.tan(cam.fov * Math.PI / 360), to = new T.Vector3(), dir = new T.Vector3(); let w, h, dz = 0;
    if (i < 0) { to.set(0, RH * .36, RD * .3); w = RW + 1.5; h = RH + 2; dir.set(.1, .26, 1); dz = RD * .42; } else { const d = dims(S.racks[i]), [px, pz, ry] = place[i]; to.set(0, d.base + d.H / 2, D / 2).applyMatrix4(m4(px, 0, pz, 1, 1, 1, 0, ry, 0)); w = d.W + 3; h = d.H + 2.6; dir.set(Math.sin(ry) * .92 + (ry ? 0 : .1), .13, Math.cos(ry) + (ry ? .42 : 0)); dz = D / 2; }
    const dist = Math.max(h / 2 / th, w / 2 / th / cam.aspect) + dz, end = to.clone().add(dir.normalize().multiplyScalar(dist)); oc.maxDistance = Math.max(60, dist * 1.3);
    if (now || calm.matches) { cam.position.copy(end); oc.target.copy(to); tw = null; } else tw = { t: performance.now(), a: cam.position.clone(), b: end, c: oc.target.clone(), d: to }; dirty = 60;
  }
  function present() { // gewählte Flasche kommt aus dem Fach und zeigt ihr Etikett
    wipe(show); if (!fly?.home) return; bat = {}; bottle(fly.id, new T.Matrix4()); flush(show); fly.t = performance.now(); if (!fly.front) fly.front = fly.home;
    const g = m => { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); return [p, q, s]; }; fly.A = g(fly.dir > 0 ? fly.home : fly.from || fly.front); fly.B = g(fly.dir > 0 ? fly.front : fly.home); step(performance.now());
  }
  function step(now) { if (!fly?.A) return; const t = calm.matches ? 1 : Math.min(1, (now - fly.t) / 650), e = ease(t), [p, q, s] = fly.A, [P, Q, Z] = fly.B; show.position.lerpVectors(p, P, e); show.position.y += Math.sin(e * Math.PI) * .25; show.quaternion.slerpQuaternions(q, Q, e); show.scale.lerpVectors(s, Z, e); dirty = 3; R3.shadowMap.needsUpdate = true; if (t === 1) { if (fly.dir < 0) { fly = null; wipe(show); build(); } else fly.A = null; } }
  function frame(now) {
    if (off) return;
    requestAnimationFrame(frame);
    if (tw) { const t = Math.min(1, (now - tw.t) / 1000), e = ease(t); cam.position.lerpVectors(tw.a, tw.b, e); oc.target.lerpVectors(tw.c, tw.d, e); dirty = 3; if (t === 1) tw = null; }
    if (oc.update()) dirty = 3; step(now); if (dirty > 0) { dirty--; R3.render(sc, cam); }
  }
  function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; R3.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); look(S.cur, true); R3.render(sc, cam); }
  let dn = null; const ray = new T.Raycaster();
  R3.domElement.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY, e.pointerId]; tw = null; });
  R3.domElement.addEventListener('pointerup', e => {
    if (!dn || dn[2] !== e.pointerId || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 7) return; const r = R3.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = ray.intersectObject(hitMesh)[0]; if (h) tap(slots[h.instanceId].p); else if (S.sel) pick(null);
  });
  R3.domElement.addEventListener('keydown', e => { const a = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (!a) return; e.preventDefault(); const o = cam.position.clone().sub(oc.target), s = new T.Spherical().setFromVector3(o); s.theta += a[0]; s.phi = Math.min(1.6, Math.max(.7, s.phi + a[1])); cam.position.copy(oc.target).add(o.setFromSpherical(s)); dirty = 3; });

  /* ---------- Bedienung ---------- */
  const btl = n => t(n === 1 ? 'Flasche' : 'Flaschen', n === 1 ? 'bottle' : 'bottles', n < 2 ? 'bouteille' : 'bouteilles'), cnt = n => `${n} ${btl(n)}`;
  const clr = () => { fly = null; wipe(show); }, oben = () => { $('p').scrollTop = 0; };
  const zielText = () => `${W[S.hold.id][0]}: ${S.cur < 0 ? t('Tippe auf ein Regal.', 'Tap a rack.', 'Touche une étagère.') : t('Tippe auf ein leuchtendes Fach.', 'Tap a glowing slot.', 'Touche un casier lumineux.')}`;
  let msgT; function say(s, act) { clearTimeout(msgT); const m = $('msg'); m.hidden = !s; if (!s) return; m.innerHTML = `<span>${esc(s)}</span>${act ? `<button type="button" class="k3b">${act[0]}</button>` : ''}`; if (act) m.querySelector('button').onclick = act[1]; if (!S.hold) msgT = setTimeout(() => { m.hidden = true; }, 7000); }
  const undo = () => { const h = hist.pop(); if (!h) return; Object.assign(S, h, { hold: null }); clr(); say(''); speichern(); draw(); look(); };
  function change(fn, msg, extra) { const s = { racks: S.racks, cur: S.cur, sel: S.sel, mode: S.mode, room: S.room }, z = { racks: clone(S.racks) }; if (fn(z) === false) return false; hist = hist.concat(s).slice(-30); Object.assign(S, z, extra || {}); speichern(); draw(); if (msg) say(msg, [t('Rückgängig', 'Undo', 'Annuler'), undo]); else say(''); return true; }
  function draw() { build(); present(); ui(); }
  function pick(p) { clr(); S.sel = p; const s = slot(p), neu = p && S.cur !== p[0]; if (p && s.b.length) fly = { p, id: s.b[0], dir: 1 }; if (neu) S.cur = p[0]; draw(); if (neu) look(); oben(); }
  function tap(p) {
    const s = slot(p), w = S.racks[p[0]].rows[p[1]];
    if (S.mode === 'edit') { if (p[0] !== S.cur) return goTo(p[0]); return change(z => { const q = slot(p, z.racks); q.off = !q.off; q.b = []; }, s.b.length ? t('Fach gesperrt, die Flaschen sind ohne Platz', 'Slot blocked, its bottles have no place', 'Casier bloqué, ses bouteilles sont sans place') : ''); }
    if (S.hold && p[0] === S.cur) return free(s, w) ? lay(p) : null;
    if (S.cur < 0 || S.hold) return goTo(p[0]); if (S.mode === 'new') S.mode = 'view';
    pick(S.sel?.join() === p.join() || s.off ? null : p);
  }
  function goTo(i) { S.cur = i; S.sel = null; clr(); if (S.mode === 'new' || i < 0) S.mode = 'view'; draw(); look(); oben(); if (S.hold) $('msg').querySelector('span').textContent = zielText(); }
  function lay(p, hold = S.hold) { const from = fly?.front, id = hold.id; fly = { p, id, dir: -1, from: from || null }; S.hold = null; const old = S.cur;
    change(z => { if (hold.from) { const b = slot(hold.from, z.racks).b; b.splice(b.indexOf(id), 1); } slot(p, z.racks).b.unshift(id); }, `${W[id][0]}: ${S.racks[p[0]].name || t('Ohne Name', 'Unnamed', 'Sans nom')}, ${pos(p)}`, { sel: p, cur: p[0], hold: null }); if (old !== p[0]) look(); }
  function take(id, from) { S.hold = { id, from }; S.sel = null; S.mode = 'view'; S.q = $('suche').value = ''; if (S.cur < 0 && S.racks.length === 1) { S.cur = 0; look(); } clr(); say(zielText(), [t('Abbrechen', 'Cancel', 'Annuler'), () => { S.hold = null; say(''); draw(); }]); draw(); oben(); }
  function auto() { // neben gleiche Weine, liegend (Grappa stehend), Weisse in den Kühlschrank, Magnum in grosse Fächer
    let n = 0; const ok = change(z => { todo(z.racks).forEach(([id, k]) => { while (k--) { let best, top = -99; const big = W[id][5];
      each(z.racks, (s, w, a, b, c) => { if (!free(s, w)) return; const white = ['bianco', 'spumante', 'rosato'].includes(W[id][2]), v = (s.b.length ? s.b.every(q => q === id) ? 6 : -4 : 0) + ([w.s[c - 1], w.s[c + 1]].some(q => q?.b.includes(id)) ? 4 : 0) + ((z.racks[a].mat === 'kuehl') === white ? 3 : 0) + ((w.k === 'magnum') === big ? 0 : -8) - (w.k[0] === 'k' ? 3 : 0) + ((w.k === 'steh') === (W[id][2] === 'grappa') ? 5 : 0); if (v > top) { top = v; best = s; } }); if (!best) return; best.b.push(id); n++; } }); return n > 0; }, '', { sel: null });
    const rest = todo().reduce((a, q) => a + q[1], 0);
    if (ok) say(t(`${cnt(n)} eingeräumt`, `${cnt(n)} placed`, `${cnt(n)} rangées`) + (rest ? t(`, für ${rest} fehlt der Platz`, `, no room for ${rest}`, `, pas de place pour ${rest}`) : ''), [t('Rückgängig', 'Undo', 'Annuler'), undo]); else say(t('Kein Platz mehr frei', 'No free places left', 'Plus de place libre')); }
  const stell = q => { const nm = (q[2] === 'kuehl' ? t('Kühlschrank', 'Fridge', 'Cave') : q[2] === 'frei' ? t('Kartons', 'Cases', 'Cartons') : t('Regal', 'Rack', 'Étagère')) + ' ', R = S.racks; let i = 0; while (i < 25 && R.some(r => r.name === nm + ABC[i])) i++; const wall = R.filter(r => r.wall === 'h').length < 2 ? 'h' : R.some(r => r.wall === 'r') ? 'l' : 'r';
    change(z => { z.racks.push({ name: nm + ABC[i], mat: q[2], al: q[3], wall, rows: q[4]() }); }, '', { cur: R.length, sel: null, mode: 'edit' }); look(); oben(); };

  const acts = {}; let ai; const on = f => { acts[++ai] = f; return `type="button" data-a="${ai}"`; }, dot = id => `<i class="k3d" style="background:${FARBE[W[id][2]][0]}"></i>`;
  const art = id => T3(TYPE[W[id][2]].l), meta = id => [W[id][1], art(id)].filter(Boolean).join(', '), btn = (s, f, c = '', at = '') => `<button class="k3b ${c}" ${at} ${on(f)}>${s}</button>`;
  const swat = (l, cur, f) => `<div class="k3a">${Object.entries(l).map(([k, v]) => `<button aria-pressed="${k === cur}" ${on(() => f(k))}><i style="background:${v[1]}"></i>${v[0]}</button>`).join('')}</div>`;
  const seg = (l, cur, f) => `<div class="k3s">${l.map(([k, n]) => `<button aria-pressed="${k === cur}" ${on(() => f(k))}>${n}</button>`).join('')}</div>`;
  const nameOf = r => esc(r.name || t('Ohne Name', 'Unnamed', 'Sans nom'));
  function ui() {
    ai = 0; for (const k in acts) delete acts[k]; const R = S.racks, r = R[S.cur], ed = S.mode === 'edit'; let h = '';
    const cs = PROFILE.cellars, cel = $('cel'); if (cel.dataset.c !== cid) { cel.dataset.c = cid; cel.innerHTML = cs.length > 1 ? `<select class="k3f" id="k3cs" aria-label="${t('Keller', 'Cellar', 'Cave')}">${cs.map(c => `<option value="${esc(c.id)}"${c.id === cid ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : `<h1>${esc(cs[0].name)}</h1>`; const s = $('cs'); if (s) s.onchange = () => { if (saveT) speichern(); lade(s.value); clr(); say(''); $('suche').value = ''; draw(); look(-1, true); }; }
    const top = $('top'), sx = top.scrollLeft;
    top.innerHTML = !R.length ? '' : `<button class="k3t" aria-pressed="${S.cur < 0 && S.mode !== 'new'}" ${on(() => goTo(-1))}>${t('Ganzer Raum', 'Whole room', 'Toute la pièce')}<small>${cnt(R.reduce((a, q) => a + q.rows.flatMap(w => w.s).reduce((n, s) => n + s.b.length, 0), 0))}</small></button>` + R.map((q, i) => { let c = 0, n = 0; q.rows.forEach(w => w.s.forEach(s => { if (!s.off) c += K[w.k][2]; n += s.b.length; })); return `<button class="k3t" aria-pressed="${i === S.cur}" ${on(() => goTo(i))}><span>${nameOf(q)}</span><small>${t(`${n} belegt, ${c - n} frei`, `${n} used, ${c - n} free`, `${n} occupés, ${c - n} libres`)}</small></button>`; }).join('') + (R.length < 24 ? `<button class="k3t" aria-pressed="${S.mode === 'new'}" ${on(() => { S.mode = 'new'; S.sel = null; S.hold = null; say(''); clr(); draw(); oben(); })}>+ ${t('Neu', 'New', 'Nouveau')}<small>${t('Regal, Kartons', 'Rack, cases', 'Étagère, cartons')}</small></button>` : '');
    top.scrollLeft = sx; const cur = top.querySelector('[aria-pressed=true]'); if (cur && (cur.offsetLeft < sx || cur.offsetLeft + cur.offsetWidth > sx + top.clientWidth)) top.scrollLeft = cur.offsetLeft - 12;
    $('edit').hidden = !R.length; $('edit').textContent = ed ? t('Fertig', 'Done', 'Terminé') : t('Gestalten', 'Design', 'Aménager'); $('edit').className = 'k3b' + (ed ? ' p' : ''); $('suche').hidden = S.mode !== 'view' || !!S.hold;
    if (S.mode === 'new') h = `<section class="k3c"><h2>${R.length ? t('Was möchtest du aufstellen?', 'What would you like to set up?', 'Que veux-tu installer ?') : t('Stell dein erstes Regal auf', 'Set up your first rack', 'Installe ta première étagère')}</h2>${R.length ? '' : `<p class="k3m" style="margin:4px 0 12px">${t('Wähle eine Vorlage, die deinem Keller am nächsten kommt. Reihen, Plätze und Material passt du danach an.', 'Choose the template closest to your cellar. You can adjust rows, places and material afterwards.', 'Choisis le modèle le plus proche de ta cave. Tu adaptes ensuite les rangées, les places et le matériau.')}</p>`}${TPL.map(q => `<button class="k3i" ${on(() => stell(q))}><span><b>${q[0]}</b><small>${q[1]}</small></span><em>${t('Aufstellen', 'Set up', 'Installer')}</em></button>`).join('')}</section>`;
    else if (ed) {
      const E = (f, m) => () => { if (change(z => f(z.racks[S.cur], z), m)) look(); }, li = t('Links', 'Left', 'À gauche'), re = t('Rechts', 'Right', 'À droite'), rh = b => `${T3('Reihe')} ${b + 1}`;
      if (r) h = `<section class="k3c k3g"><div><label class="k3l" for="k3nm">Name</label><input class="k3f" id="k3nm" maxlength="40" value="${esc(r.name)}"></div>
        <div><span class="k3l">${t('Reihen von oben nach unten', 'Rows from top to bottom', 'Rangées de haut en bas')}</span>${r.rows.map((w, b) => `<div class="k3e"><b>${b + 1}</b><select class="k3f" data-k="${b}" aria-label="${rh(b)}">${Object.entries(K).map(([k, v]) => `<option value="${k}"${k === w.k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>${btn('−', E(q => { if (q.rows[b].s.length < 2) return false; q.rows[b].s.pop(); }), 'i', `aria-label="${rh(b)}: ${t('ein Platz weniger', 'one place fewer', 'une place de moins')}"`)}<b>${w.s.length}</b>${btn('+', E(q => { if (q.rows[b].s.length >= K[w.k][5]) return false; q.rows[b].s.push({ off: false, b: [] }); }), 'i', `aria-label="${rh(b)}: ${t('ein Platz mehr', 'one place more', 'une place de plus')}"`)}${btn('×', E(q => { if (q.rows.length < 2) return false; q.rows.splice(b, 1); }, t(`Reihe ${b + 1} entfernt`, `Row ${b + 1} removed`, `Rangée ${b + 1} supprimée`)), 'i', `aria-label="${rh(b)} ${t('entfernen', 'remove', 'supprimer')}" style="background:none"`)}</div>`).join('')}
        <div style="margin-top:8px">${btn(t('+ Reihe hinzufügen', '+ Add a row', '+ Ajouter une rangée'), E(q => { if (q.rows.length > 11) return false; const l = q.rows.at(-1); q.rows.push(row(l.k, l.s.length)); }), 'full')}</div></div>
        <p class="k3m">${t('Tippe im 3D-Bild auf ein Fach, um es zu sperren, etwa bei einem Rohr.', 'Tap a slot in the 3D view to block it, for example where a pipe runs.', 'Touche un casier dans la vue 3D pour le bloquer, par exemple à cause d’un tuyau.')}</p>
        <div><span class="k3l">${t('Material', 'Material', 'Matériau')}</span>${swat(MAT, r.mat, k => E(q => { q.mat = k; })())}</div>
        <div><span class="k3l">${t('Steht an der Wand', 'Against the wall', 'Contre le mur')}</span>${seg([['l', li], ['h', t('Hinten', 'Back', 'Au fond')], ['r', re]], r.wall, k => E(q => { q.wall = k; })())}</div>
        <div><span class="k3l">${t('Kürzere Reihen', 'Shorter rows', 'Rangées plus courtes')}</span>${seg([['l', li], ['m', t('Mitte', 'Centre', 'Au milieu')], ['r', re]], r.al, k => E(q => { q.al = k; })())}</div>
        ${btn(t('Entfernen', 'Remove', 'Supprimer'), () => { change(z => { z.racks.splice(S.cur, 1); }, t(`${r.name} entfernt`, `${r.name} removed`, `${r.name} supprimé`), { cur: -1, sel: null, mode: R.length > 1 ? 'view' : 'new' }); look(); }, 'bad')}</section>`;
      h += `<section class="k3c k3g"><div><span class="k3l">${t('Raum', 'Room', 'Pièce')}</span>${swat(RAUM, S.room, k => { change(() => {}, '', { room: k }); })}</div></section>`;
    } else {
      const q = S.q.trim(), s = slot(S.sel);
      if (q) { const l = []; let n = 0; each(R, (z, w, a, b, c) => { const m = z.b.filter(match).length; if (m) { n += m; l.push([[a, b, c], m]); } }); h += `<section class="k3c"><h2>${n ? t(`${cnt(n)} gefunden`, `${cnt(n)} found`, `${cnt(n)} trouvée${n > 1 ? 's' : ''}`) : t('Liegt in keinem Fach', 'Not in any slot', 'Dans aucun casier')}</h2>${l.slice(0, 12).map(([p, m]) => { const id = slot(p).b.find(match); return `<button class="k3i" ${on(() => pick(p))}>${dot(id)}<span><b>${esc(W[id][0])}</b><small>${nameOf(R[p[0]])}, ${pos(p)}${m > 1 ? `, ${cnt(m)}` : ''}</small></span><em>${t('Zeigen', 'Show', 'Montrer')}</em></button>`; }).join('')}</section>`; }
      if (s && !S.hold) { h += `<section class="k3c"><p class="k3m">${nameOf(R[S.sel[0]])}</p><h2 class="pos">${pos(S.sel)}</h2>`;
        [...new Set(s.b)].forEach(id => { const n = s.b.filter(z => z === id).length, l = []; each(R, (z, w, a, b, c) => { const p = [a, b, c]; if (z.b.includes(id) && p.join() !== S.sel.join()) l.push(p); });
          h += `<button class="k3i" ${on(() => openDetail(id))}>${dot(id)}<span><b>${esc(W[id][0])}</b><small>${meta(id)}${n > 1 ? `, ${cnt(n)}` : ''}</small></span><em>${t('Details', 'Details', 'Détails')}</em></button><div class="k3r">${btn(t('Umlagern', 'Move', 'Déplacer'), () => take(id, S.sel), 'p g')}${btn(t('Getrunken', 'Drunk', 'Bue'), () => { const w = wines.find(z => z.id === id); if (w) { k3Pick({ cid, id, p: S.sel }); openDrink(w, false); } }, 'g')}</div>${l.length ? `<p style="font-weight:600;margin:14px 0 6px">${t('Weitere Flaschen', 'More bottles', 'Autres bouteilles')}</p><div class="k3r">${l.slice(0, 8).map(p => btn((p[0] !== S.sel[0] ? nameOf(R[p[0]]) + ', ' : '') + pos(p), () => pick(p), 's')).join('')}</div>` : ''}`; });
        if (!s.b.length) h += `<p>${t('Hier ist noch frei. Wähle unten eine Flasche dafür.', 'This one is free. Choose a bottle for it below.', 'Cette place est libre. Choisis une bouteille ci-dessous.')}</p>`; h += '</section>'; }
      const l = todo(), here = s && !s.b.length && !s.off; if (!S.hold && !q) h += `<section class="k3c"><div class="k3h"><h2 style="flex:1">${t('Noch ohne Platz', 'Without a place', 'Encore sans place')}</h2><b>${l.reduce((a, z) => a + z[1], 0)}</b></div>${l.length ? btn(t('Plätze vorschlagen', 'Suggest places', 'Proposer des places'), auto, 'p full', 'style="margin:10px 0"') : `<p class="k3m">${Object.keys(W).length ? t('Alles eingeräumt.', 'Everything has a place.', 'Tout est rangé.') : t('In diesem Keller sind noch keine Flaschen erfasst.', 'No bottles have been added to this cellar yet.', 'Aucune bouteille n’est encore saisie dans cette cave.')}</p>`}${l.map(([id, n]) => `<button class="k3i" ${on(() => here ? lay(S.sel, { id }) : take(id))}>${dot(id)}<span><b>${esc(W[id][0])}</b><small>${W[id][1] ? W[id][1] + ', ' : ''}${cnt(n)}</small></span><em>${here ? t('Hierhin', 'Put here', 'Ici') : t('Einräumen', 'Place', 'Ranger')}</em></button>`).join('')}</section>`;
      if (S.hold) h = `<section class="k3c"><p class="k3m">${S.hold.from ? t('Umlagern', 'Move', 'Déplacer') : t('Einräumen', 'Place', 'Ranger')}</p><div class="k3i">${dot(S.hold.id)}<span><b>${esc(W[S.hold.id][0])}</b><small>${S.hold.from ? t('Bisher', 'So far', 'Jusqu’ici') + ' ' + nameOf(R[S.hold.from[0]]) + ', ' + pos(S.hold.from) : meta(S.hold.id)}</small></span></div><p>${t('Freie Plätze leuchten gelb. Über die Knöpfe oben im Bild wechselst du zu einem anderen Regal.', 'Free places glow yellow. Use the buttons at the top of the view to switch to another rack.', 'Les places libres brillent en jaune. Les boutons en haut de la vue mènent à une autre étagère.')}</p></section>`;
      if (S.cur < 0 && !q && !S.hold) h = `<p class="k3m">${t('Ziehe, um den Raum zu drehen, und zoome mit zwei Fingern. Tippe auf ein Regal, um näher heranzugehen.', 'Drag to turn the room and pinch to zoom. Tap a rack to move closer.', 'Glisse pour tourner la pièce et zoome à deux doigts. Touche une étagère pour t’approcher.')}</p>` + h;
    }
    $('pan').innerHTML = h; const nm = $('nm'); if (nm) nm.oninput = () => { S.racks[S.cur].name = nm.value.trim(); top.children[S.cur + 1].firstChild.textContent = nm.value || t('Ohne Name', 'Unnamed', 'Sans nom'); clearTimeout(saveT); saveT = setTimeout(speichern, 500); };
    d.querySelectorAll('[data-k]').forEach(e => e.onchange = () => { const b = +e.dataset.k, k = e.value; change(z => { const w = z.racks[S.cur].rows[b], n = Math.max(1, Math.min(K[k][5], Math.round(w.s.length * K[w.k][3] / K[k][3]))), all = w.s.flatMap(s => s.b), f = row(k, n); f.s.forEach(s => { s.b = all.splice(0, K[k][2]); }); z.racks[S.cur].rows[b] = f; }); look(); });
  }
  d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) acts[b.dataset.a]?.(); });
  $('edit').onclick = () => { S.mode = S.mode === 'edit' ? 'view' : 'edit'; S.sel = null; S.hold = null; S.q = $('suche').value = ''; clr(); say(''); if (S.mode === 'edit' && S.cur < 0) S.cur = Math.max(0, S.racks.findIndex(r => r.mat !== 'frei')); draw(); look(); oben(); };
  $('suche').oninput = e => { const had = S.cur; S.q = e.target.value; S.sel = null; clr(); if (S.q.trim()) S.cur = -1; draw(); if (had !== S.cur) look(); };
  $('x').onclick = () => d.close();
  const zeig = q => { const w = q.id && W[q.id]; if (!w) return; if (q.p && slot(q.p)?.b.includes(q.id)) pick(q.p); else if (S.racks.length && todo().some(l => l[0] === q.id)) take(q.id); };

  const ro = new ResizeObserver(size);
  d.addEventListener('close', () => { if (saveT) speichern(); off = true; clearTimeout(msgT); ro.disconnect(); oc.dispose(); R3.dispose(); R3.forceContextLoss(); d.remove(); K3UI = null; }, { once: true });
  const api = { refresh() { // Bestand hat sich in der App geändert
    if (!PROFILE.cellars.some(c => c.id === cid)) return d.close(); if (saveT) speichern(); const l = lesen(cid); if (JSON.stringify(l) === sig) return;
    const { cur, mode } = S, n = S.racks.length; for (const id in l.W) if (lab[id] && String(W[id]) !== String(l.W[id])) { lab[id].map.dispose(); delete lab[id]; } lade(cid, l);
    S.cur = cur < S.racks.length ? cur : -1; if (S.racks.length && mode !== 'new') S.mode = mode; S.q = $('suche').value; clr(); say(''); draw(); if (n !== S.racks.length) look(); },
    show(q) { const w = wines.find(z => z.id === q.id); if (w && cellarOf(w) !== cid) { lade(cellarOf(w)); clr(); draw(); look(-1, true); } zeig(q); } };
  draw(); ro.observe(box); size(); requestAnimationFrame(frame); zeig(o); return api;
}
