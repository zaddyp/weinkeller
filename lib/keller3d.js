/* 3D-Keller: feste Lagerplätze im eigenen Kellerraum. Regale, Kartons und Raum selbst gestalten, Weine in Fächer legen, wiederfinden und umlagern.
   Nutzt die Hilfen aus index.html (wines, PROFILE, cellarOf, k3Racks, k3Save, openDrink, openDetail …). Gerendert mit three.js (MIT). 1 Einheit = 10 cm */
import * as T from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { shapeOf, labelName } from './flasche3d.js';
import * as G2 from './grundriss.js';

const t = (de, en, fr) => LANG === 'en' ? en : LANG === 'fr' ? fr : de;
const T3 = s => window.T(s);
const FORM = { schaum: 'sekt', prestige: 'sekt', brand: 'brand', floete: 'floe', waadt: 'floe', schmal: 'floe', ...Object.fromEntries(['burgund', 'burgundb', 'rhone', 'bauchig', 'keule', 'niedrig', 'fiasco', 'bocks', 'karaffe'].map(k => [k, 'burg'])) };
const FARBE = { rosso: ['#7d1730', '#0f1610', ['#5a0f22', '#8e1c34', '#3a0a16', '#a32a3c', '#741226', '#b0384a', '#4a0c1c', '#1d1d1f']], bianco: ['#d8b956', '#6c7a2e', ['#d9c06a', '#c9a24a', '#e2cf8a', '#cdb256', '#4c5a2c']], rosato: ['#e39a94', '#d98c86', ['#e7a1ad', '#d98f90', '#c9707a']], spumante: ['#9cc3d6', '#16351f', ['#9cc3d6', '#c6a14c', '#d8d3c6', '#2d3a34']], dolce: ['#c98a34', '#7a4c18', ['#8a5a1c', '#d59a46', '#3a2412']], grappa: ['#e9e6df', '#fff', ['#e9e6df', '#a67c4e', '#24262a']] }; // Punkt, Glas, Kapseln
const D = 3.4, PL = .45, TH = .11;
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const row = (k, n) => ({ k, s: Array.from({ length: n }, () => ({ off: false, b: [] })) }), rows = (k, ns) => ns.map(n => row(k, n)), x = (v, n) => Array(n).fill(v);
const clone = o => JSON.parse(JSON.stringify(o)), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const cap = w => K3F[w.k][1] * (w.z || 1), free = (s, w) => !s.off && s.b.length < cap(w);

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
.k3h{display:flex;align-items:center;gap:10px}.k3h[hidden]{display:none}#k3w h1{flex:1;font-size:24px;line-height:1.15;letter-spacing:-.5px}
.k3b{min-height:44px;border:0;border-radius:12px;padding:0 15px;background:var(--fill);color:inherit;font-weight:600}.k3b.p{background:var(--wine);color:#fff}:root[data-theme=dark] .k3b.p{background:#2f756e}.k3b.i{width:44px;padding:0;flex:none;font-size:19px}.k3b:disabled{opacity:.4}.k3b.g{flex:1}.k3b.s{font-size:14px;padding:0 12px}.k3b.bad{color:var(--bad)}.k3b.full{width:100%}
.k3f{width:100%;min-height:46px;border:0;border-radius:12px;padding:0 14px;background-color:var(--fill);font-size:16px;color:inherit}.k3h .k3f{flex:1;font-weight:700}
.k3c{background:var(--card);border-radius:16px;padding:16px}#k3w .k3c h2{font-size:18px}#k3w h2.pos{font-size:25px;line-height:1.2;letter-spacing:-.4px;margin-bottom:8px}.k3m{color:var(--muted)}
.k3r{display:flex;gap:8px;flex-wrap:wrap}
.k3i{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;border:0;border-top:1px solid var(--line);background:none;color:inherit;text-align:left;padding:8px 0}.k3i>span{flex:1}.k3i b,.k3i small{display:block}.k3i small{font-size:14px;color:var(--muted)}.k3i em{font-style:normal;font-weight:600;color:var(--wine)}:root[data-theme=dark] .k3i em{color:#8fd0c7}
.k3d{width:14px;height:14px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}
.k3e{display:flex;align-items:center;gap:4px;margin-top:6px}.k3e>b{width:20px;flex:none;text-align:center}.k3e .k3f{flex:1;padding:0 6px}
.k3z>:first-child{flex:1;font-weight:600}.k3z .k3f{flex:0 0 84px;text-align:right;padding:0 10px}.k3z>span:not(:first-child){width:24px;color:var(--muted)}.k3z>b{width:34px;font-size:18px}.k3art svg{width:52px;height:52px;flex:none}
.k3k{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}.k3k button{border:0;border-radius:12px;background:var(--fill);color:inherit;padding:10px 6px;font-size:13px;font-weight:600;line-height:1.25}.k3k.b{grid-template-columns:repeat(auto-fill,minmax(98px,1fr))}.k3k.b button{padding:10px 2px}.k3k svg{display:block;width:44px;height:44px;margin:0 auto 6px}.k3k [aria-pressed=true]{outline:3px solid var(--wine);outline-offset:-1px}
.k3g{display:flex;flex-direction:column;gap:16px}.k3l{display:block;font-weight:600;margin-bottom:6px}
.k3s{display:flex;background:var(--fill);border-radius:12px;padding:3px}.k3s button{flex:1;min-height:42px;border:0;border-radius:10px;background:none;color:inherit;font-weight:600;font-size:14px;padding:0 4px}.k3s [aria-pressed=true]{background:var(--segon);box-shadow:0 1px 3px rgba(0,0,0,.2)}
.k3a{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:10px}.k3a button{border:0;background:none;color:inherit;padding:0;text-align:left;font-size:13px;font-weight:600}.k3a i{display:block;height:44px;border-radius:12px;margin-bottom:4px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.k3a [aria-pressed=true] i{outline:3px solid var(--wine);outline-offset:2px}
#k3plan{position:absolute;inset:0;width:100%;height:100%;background:var(--card);touch-action:none;cursor:crosshair;-webkit-user-select:none;user-select:none}#k3plan[hidden]{display:none}#k3plan *{vector-effect:non-scaling-stroke}
#k3plan .n,#k3plan .m{stroke:var(--line);stroke-width:1;opacity:.45}#k3plan .m{opacity:1}#k3plan .r{fill:var(--bg);opacity:.8}#k3plan .w{fill:none;stroke:var(--ink);stroke-width:6;stroke-linecap:round;stroke-linejoin:round}#k3plan .w.on{stroke:var(--brass)}#k3plan .y{stroke:var(--brass);stroke-width:2;stroke-dasharray:7 6;fill:none}#k3plan .t{fill:transparent;stroke:transparent;stroke-width:28;cursor:move}#k3plan circle.t{stroke:none}
#k3plan .e{fill:var(--card);stroke:var(--ink);stroke-width:2.5}#k3plan .e.a{fill:var(--brass)}#k3plan text{font-weight:600;pointer-events:none}#k3plan .l{fill:var(--ink)}#k3plan .h{fill:var(--muted)}#k3plan .d{fill:#1d1d1f}#k3plan .k{fill:#fff}
#k3plan .g{cursor:grab}#k3plan .g polygon{stroke:var(--muted);stroke-width:1.5}#k3plan .g path{stroke:var(--brass);stroke-width:4}#k3plan .g.on polygon{stroke:var(--brass);stroke-width:4}#k3plan .g.x polygon{stroke:var(--bad);stroke-width:4;opacity:.6}
@media(min-width:820px){#k3w{flex-direction:row}#k3v{flex:1}#k3p{flex:0 0 372px;padding:18px 18px 32px}}
@media(max-height:480px) and (max-width:819px){#k3w{flex-direction:row}#k3v{flex:1}#k3p{flex:0 0 46%}}`;

/** Öffnet den 3D-Keller. o.id: Wein, der gezeigt oder eingeräumt wird, o.p: sein Fach */
export function open(o = {}) {
  let R3; try { R3 = new T.WebGLRenderer({ antialias: true }); } catch (e) { throw new Error('webgl'); }
  const K = { // Fachart: Name, Bezeichnung, Flaschen, Breite, Höhe, höchstens pro Reihe
    liege: [t('Liegend', 'Lying', 'Couché'), 1.12, 1.12], schraeg: [t('Schräge Kacheln', 'Slanted tiles', 'Cases en biais'), 1.22, 1.22], offen: [t('Offener Boden', 'Open shelf', 'Tablette ouverte'), 1, 1.12], steh: [t('Stehend', 'Standing', 'Debout'), 1, 3.6], magnum: ['Magnum', 1.5, 1.5],
    raute: [t('Raute', 'Diamond', 'Losange'), 2.45, 2.45], klieg: [t('Karton liegt', 'Case on its side', 'Carton couché'), 2.8, 1.98], ksteh: [t('Karton steht', 'Case upright', 'Carton debout'), 2.8, 3.75]
  }; for (const k in K) K[k] = [K[k][0], T3(K3F[k][0]), K3F[k][1], K[k][1], K[k][2], K3F[k][2]];
  const MAT = { nuss: [t('Nussbaum', 'Walnut', 'Noyer'), '#54341f', 'repeating-linear-gradient(176deg,#3b2213 0 3px,#6a4429 5px 9px,#4c2e1b 11px 14px)'], eiche: [t('Eiche', 'Oak', 'Chêne'), '#c9a274'], stahl: [t('Schwarzstahl', 'Black steel', 'Acier noir'), '#24262a'], weiss: [t('Weiss', 'White', 'Blanc'), '#eeece7'], kuehl: [t('Kühlschrank', 'Wine fridge', 'Cave à vin'), '#15171a'], frei: [t('Ohne Regal', 'No rack', 'Sans étagère'), '#c79f6f'] };
  const RAUM = { beton: [t('Sichtbeton', 'Concrete', 'Béton brut'), '#a9a59e'], putz: [t('Heller Putz', 'Light plaster', 'Crépi clair'), '#e6e0d6'], stein: [t('Backstein', 'Brick', 'Brique'), '#a3796a'], nacht: [t('Dunkel', 'Dark', 'Sombre'), '#34393b'], natur: [t('Naturstein', 'Natural stone', 'Pierre naturelle'), '#c9bda8'], holz: [t('Holz', 'Wood', 'Bois'), '#b98d5f'] };
  const BODEN = { beton: [t('Beton', 'Concrete', 'Béton'), '#8f8a83'], platten: [t('Steinplatten', 'Stone slabs', 'Dalles de pierre'), '#a89a85'], dielen: [t('Holzdielen', 'Floorboards', 'Parquet'), '#8a5f3c'] };
  const TPL = [
    [t('Modernes Regal', 'Modern rack', 'Étagère moderne'), t('Oben stehend, darunter 4 Reihen liegend', 'Standing on top, 4 rows lying below', 'Debout en haut, 4 rangées couchées dessous'), 'nuss', 'm', () => [row('steh', 9), ...rows('liege', x(8, 4))]],
    [t('Rautenregal', 'Diamond rack', 'Casier en losanges'), t('3 Reihen mit je 4 Rauten', '3 rows of 4 diamonds', '3 rangées de 4 losanges'), 'nuss', 'm', () => rows('raute', x(4, 3))],
    [t('Weinkühlschrank', 'Wine fridge', 'Cave à vin'), t('7 Tablare mit je 5 Flaschen', '7 shelves of 5 bottles', '7 clayettes de 5 bouteilles'), 'kuehl', 'm', () => rows('liege', x(5, 7))],
    [t('Kartonstapel', 'Stack of cases', 'Pile de cartons'), t('Kartons liegend, zuoberst einer stehend', 'Cases on their side, one upright on top', 'Cartons couchés, un debout au-dessus'), 'frei', 'l', () => [row('ksteh', 1), ...rows('klieg', [2, 2])]],
    [t('Regal für Kartons', 'Rack for cases', 'Étagère à cartons'), t('Stahlregal mit 3 Böden', 'Steel rack with 3 shelves', 'Étagère en acier à 3 niveaux'), 'stahl', 'm', () => [row('ksteh', 3), ...rows('klieg', [3, 3])]],
    [t('Unter der Treppe', 'Under the stairs', 'Sous l’escalier'), t('Jede Reihe ein Stück länger', 'Each row a little longer', 'Chaque rangée un peu plus longue'), 'nuss', 'r', () => rows('liege', [3, 4, 5, 6, 7, 8, 9])]
  ];

  /* ---------- Weine und Plätze ---------- */
  let W = {}, Q = {}, cid, sig = '', saveT = 0, off = false; // W: Name, Jahrgang, Art, Form, Kapsel, Magnum
  const S = { room: 'beton', cur: -1, sel: null, hold: null, mode: 'view', q: '', racks: [], plan: null, hoch: 0, decke: null, boden: 'beton' }; let N = null; // N: Möbel im Aufbau
  let hist = [], fly = null;
  const first = o.id && wines.find(w => w.id === o.id);
  const lesen = c => { const W = {}, Q = {}; for (const w of wines) { if (cellarOf(w) !== c || !(+w.quantity > 0)) continue; const f = FARBE[w.type] || FARBE.rosso, cap = /^#[0-9a-f]{6}$/i.test(w.look?.cap) ? w.look.cap : f[2][hash(w.id) % f[2].length]; W[w.id] = [labelName(w) || w.name, w.vintage || '', FARBE[w.type] ? w.type : 'rosso', FORM[shapeOf(w)] || 'bord', cap, +w.volume >= 1.5]; Q[w.id] = Math.floor(+w.quantity); } return { W, Q, R: k3Racks(c) }; };
  const lade = (c, l = lesen(c)) => { cid = c; ({ W, Q } = l); S.room = RAUM[l.R.room] ? l.R.room : 'beton'; S.racks = l.R.racks; S.plan = l.R.plan || null; S.hoch = l.R.hoch || 0; S.decke = l.R.decke || null; S.boden = l.R.boden || 'beton'; N = null; S.cur = -1; S.sel = S.hold = null; S.q = ''; hist = []; S.mode = S.racks.length ? 'view' : 'plan'; sig = JSON.stringify(l); };
  const speichern = () => { clearTimeout(saveT); saveT = 0; if (N) return; k3Save(cid, { room: S.room, racks: S.racks, plan: S.plan, ...(S.hoch ? { hoch: S.hoch } : {}), ...(S.decke ? { decke: S.decke } : {}), boden: S.boden }); sig = JSON.stringify(lesen(cid)); };
  lade(first ? cellarOf(first) : PROFILE.active !== 'all' ? PROFILE.active : (PROFILE.cellars.find(c => k3Racks(c.id).racks.length) || PROFILE.cellars[0]).id);

  document.getElementById('dlgK3')?.remove(); if (!document.getElementById('k3Css')) { const s = document.createElement('style'); s.id = 'k3Css'; s.textContent = CSS; document.head.append(s); }
  const d = document.createElement('dialog'); d.id = 'dlgK3'; d.setAttribute('aria-label', '3D-Keller'.replace('Keller', t('Keller', 'cellar', 'cave')));
  d.innerHTML = `<div id="k3w"><div id="k3v"><svg id="k3plan" hidden role="img" aria-label="${t('Grundriss von oben', 'Floor plan from above', 'Plan vu de dessus')}"></svg><div id="k3top"></div><button type="button" id="k3x" aria-label="${t('Schliessen', 'Close', 'Fermer')}">${ic('x')}</button><div id="k3msg" role="status" hidden></div></div>
    <div id="k3p"><div class="k3s" role="group" style="flex:none"><button type="button" aria-pressed="false" id="k3zu">${T3(regal() === 'liste' ? 'Liste' : '2D-Regal')}</button><button type="button" aria-pressed="true">${T3('3D-Keller')}</button></div><div class="k3h"><span id="k3cel" style="display:contents"></span><button type="button" class="k3b" id="k3edit"></button></div><input class="k3f" id="k3suche" type="search" autocomplete="off" placeholder="${t('Wo liegt … ?', 'Where is … ?', 'Où est … ?')}" aria-label="${t('Wein suchen', 'Find a wine', 'Chercher un vin')}"><div id="k3pan"></div></div></div>`;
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
  const stein = (c, w, h) => { c.fillStyle = '#857b6d'; c.fillRect(0, 0, w, h); let y = 0; const R = [.13, .1, .15, .11, .14, .1, .15, .12]; for (const f of R) { const H = f * h, k = 4 + (rnd() * 3 | 0), g = Array.from({ length: k }, () => .6 + rnd()), sum = g.reduce((a, b) => a + b, 0), v0 = rnd() * w; let X = v0; for (const q of g) { const B = q / sum * w, v = 188 + rnd() * 62 | 0, o = [rnd(), rnd(), rnd(), rnd()].map(z => z * 7); for (const dx of [0, -w]) { c.beginPath(); c.roundRect(X + dx + 3, y + 3 + o[0] / 3, B - 6, H - 6 - o[1] / 3, o.map(z => 5 + z)); c.fillStyle = `rgb(${v},${v - 6 - rnd() * 8 | 0},${v - 16 - rnd() * 14 | 0})`; c.fill(); c.strokeStyle = 'rgba(255,250,240,.35)'; c.lineWidth = 2; c.stroke(); } X += B; } y += H; } for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${rnd() > .5 ? '255,250,240' : '50,42,34'},.1)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 4, 1 + rnd() * 3); } };
  const bretter = n => (c, w, h) => { const b = w / n; for (let i = 0; i < n; i++) { const v = 212 + rnd() * 43 | 0; c.fillStyle = `rgb(${v},${v - 8},${v - 16})`; c.fillRect(i * b, 0, b, h); for (let j = 0; j < 9; j++) { const X = (i + rnd()) * b, a = 1 + rnd() * 2; c.strokeStyle = `rgba(70,38,14,${.05 + rnd() * .16})`; c.lineWidth = .8 + rnd() * 2; c.beginPath(); for (let y = 0; y <= h; y += 16) c.lineTo(Math.min((i + 1) * b - 2, Math.max(i * b + 2, X + Math.sin(y / h * 6.283 * (j % 3 + 1)) * a * 2)), y); c.stroke(); } c.fillStyle = 'rgba(35,18,6,.55)'; c.fillRect(i * b, 0, 2.5, h); } };
  const platten = (c, w, h) => { blotch(120, .05)(c, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = rnd() * .14; c.fillStyle = `rgba(60,50,40,${v})`; for (const o of [0, -w]) c.fillRect((j + (i % 2 ? .5 : 0)) * w / 2 + o, i * h / 4, w / 2, h / 4); } c.strokeStyle = 'rgba(45,38,30,.6)'; c.lineWidth = 4; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); for (let j = 0; j < 2; j++) { const X = (j + (i % 2 ? .5 : 0)) * w / 2; c.moveTo(X, i * h / 4); c.lineTo(X, (i + 1) * h / 4); } c.stroke(); } };
  const nussholz = (c, w, h) => { // dunkles Nussholz: breite Fladern, feine Jahrringe und Poren, nahtlos in beide Richtungen
    const im = c.createImageData(w, h), F = [[43, 27, 18], [72, 47, 31], [101, 69, 46]], T2 = Math.PI * 2, korn = Array.from({ length: h }, () => rnd()); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w * T2, v = y / h * T2, g = 5 * v + 2.3 * Math.sin(u + 1.7 * Math.sin(v)) + 1.1 * Math.sin(2 * u - 2 * v + 1) + .5 * Math.sin(5 * u + v), a = .5 + .5 * Math.sin(g), b = .5 + .5 * Math.sin(4 * g + Math.sin(3 * u)), t = Math.min(1, Math.max(0, .52 * a ** 1.4 + .24 * b + .2 * korn[y] + .1 * Math.sin(v + 2 * Math.sin(u)))) * 2, i = Math.min(1, t | 0), f = t - i, p = (y * w + x) * 4; for (let k = 0; k < 3; k++) im.data[p + k] = F[i][k] + (F[i + 1][k] - F[i][k]) * f; im.data[p + 3] = 255; }
    c.putImageData(im, 0, 0); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${rnd() > .25 ? '22,11,5' : '165,115,75'},${.12 + rnd() * .22})`; c.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 34, .8 + rnd() * .8); } };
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
  /** Maserung in echter Grösse und längs zum Brett, statt über jedes Teil gestreckt */
  const maser = m => Object.assign(m, { onBeforeCompile: s => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    vec3 kS = vec3(1.); float kO = 0.;
    #ifdef USE_INSTANCING
      kS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); kO = fract(dot(instanceMatrix[3].xyz, vec3(.37, .71, .53)));
    #endif
    vec3 kP = position * kS, kN = abs(normal); vec2 kU = kN.x > .5 ? kP.zy : kN.y > .5 ? kP.xz : kP.xy, kG = kN.x > .5 ? kS.zy : kN.y > .5 ? kS.xz : kS.xy; if (kG.y > kG.x) kU = kU.yx;
    vMapUv = kU / vec2(11., 3.) + vec2(kO, kO * 7.3);`); } });
  const M = {
    glass: new T.MeshPhysicalMaterial({ color: '#fff', roughness: .1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.7 }),
    klar: new T.MeshPhysicalMaterial({ color: '#dfeae8', roughness: .05, transparent: true, opacity: .42, envMapIntensity: 1.6 }),
    cap: std({ color: '#fff', roughness: .34, metalness: .45 }), probe: std({ color: '#7d3a48', roughness: .4, transparent: true, opacity: .5, depthWrite: false }), ghost: std({ color: '#8a857d', transparent: true, opacity: .16, depthWrite: false }),
    eiche: std({ map: wood, color: MAT.eiche[1], roughness: .62 }), nuss: maser(std({ map: tex(1024, 256, nussholz), roughness: .78 })), stahl: std({ color: MAT.stahl[1], roughness: .42, metalness: .6 }), weiss: std({ color: MAT.weiss[1], roughness: .5 }), kuehl: std({ color: MAT.kuehl[1], roughness: .3, metalness: .5 }),
    krf: std({ map: krf, roughness: .92 }), krd: std({ map: krf, color: '#d8cbb8', roughness: .95 }),
    warm: new T.MeshBasicMaterial({ map: tex(8, 128, wash('#ffd9a0', '#4a3524')) }), kalt: new T.MeshBasicMaterial({ map: tex(8, 128, wash('#f4fbff', '#8fa3ad')) }),
    led: new T.MeshBasicMaterial({ color: '#fff1d8' }), scheibe: new T.MeshPhysicalMaterial({ color: '#cfe0e6', transparent: true, opacity: .1, roughness: .02, depthWrite: false }),
    frei: new T.MeshBasicMaterial({ color: '#ffb52e', toneMapped: false, transparent: true, opacity: .68, depthWrite: false }), treff: new T.MeshBasicMaterial({ color: '#ffb52e', toneMapped: false }), zu: std({ color: '#77716a', roughness: .9 }), hit: new T.MeshBasicMaterial()
  };
  M.eichev = Object.assign(M.eiche.clone(), { map: Object.assign(wood.clone(), { rotation: Math.PI / 2 }) });
  const num = {}, numMat = (n, dark) => num[n + (dark ? 'd' : 'h')] ??= new T.MeshBasicMaterial({ transparent: true, map: tex(64, 64, c => { c.font = '600 46px system-ui,-apple-system,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = dark ? '#2a1c10' : '#fff'; c.fillText(n, 32, 35); }) });
  const lab = {}, labMat = id => lab[id] ??= std({ map: label(id), roughness: .75 });

  /* Sammelt gleiche Teile und zeichnet sie zusammen */
  let bat, slots = [], hitMesh;
  const m4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const put = (g, mat, m, col, noShadow) => { const k = g + '|' + mat.uuid + (noShadow ? 'n' : ''); (bat[k] ??= { g, mat, n: noShadow, a: [] }).a.push([m, col]); };
  function flush(group) { for (const b of Object.values(bat)) { const q = new T.InstancedMesh(GEO[b.g], b.mat, b.a.length), c = new T.Color(); b.a.forEach(([m, col], i) => { q.setMatrixAt(i, m); if (col) q.setColorAt(i, c.set(col)); }); q.castShadow = !b.n; q.receiveShadow = !b.n; group.add(q); } }
  function wipe(g) { for (const c of [...g.children]) { g.remove(c); if (c.isGroup) wipe(c); c.dispose?.(); if (c.isMesh && !c.isInstancedMesh) { c.geometry.dispose(); c.material.map?.dispose(); c.material.dispose(); } } }
  function bottle(id, m, ghost) {
    const f = W[id][3], art = W[id][2];
    if (ghost) return put('g' + f, M.ghost, m, null, true);
    put('g' + f, art === 'grappa' ? M.klar : M.glass, m, FARBE[art][1]); put('c' + f, M.cap, m, W[id][4]); put('l' + f, labMat(id), m);
  }
  const lie = (x, y, z, s = 1) => m4(x, y, z, s, s, s, Math.PI / 2, 0, 0).multiply(new T.Matrix4().makeRotationY(Math.PI));

  /** Lage jeder Flasche im Fach; Ursprung: Mitte unten an der Rückwand */
  function spots(k, w, h, D, tief = 1) { // vorderste Reihe zuerst
    if (k === 'klieg') return [0, 1, 2, 3, 4, 5].map(i => lie((i % 3 - 1) * .83, .48 + (i / 3 | 0) * .83, .16));
    if (k === 'ksteh') return [0, 1, 2, 3, 4, 5].map(i => m4((i % 3 - 1) * .83, .06, D / 2 + .5 - (i / 3 | 0) * .84));
    return Array.from({ length: tief }, (_, i) => { const z = D - 3.24 - i * (k === 'magnum' ? 3.4 : 3.1);
      if (k === 'steh') return [m4(0, 0, tief > 1 ? D - .55 - i * .9 : D / 2 + .35)]; if (k === 'magnum') return [lie(0, .5, z, 1.12)]; if (k === 'schraeg') return [lie(0, h / 2, z)];
      if (k === 'raute') { const a = .6 * w / 2.45, b = .6 * h / 2.45; return [[0, -b], [-a, 0], [a, 0], [0, b]].map(([x, y]) => lie(x, h / 2 + y, z)); } return [lie(0, .43, z)]; }).flat();
  }
  function carton(G, k, sid, D) { // offene Weinkiste aus Karton, gestellt oder auf die Seite gelegt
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

  /** Innenmasse eines Möbels: gewünschte Grösse, aber nie kleiner als sein Inhalt */
  function dims(r) {
    const nat = r.rows.map(q => q.s.length * K[q.k][3]), top = Math.max(...nat), W = Math.max(top, r.b || 0), gap = r.mat === 'frei' ? 0 : TH, n = r.rows.length, sum = r.rows.reduce((a, q) => a + K[q.k][4], 0);
    const f = r.mat === 'frei' || r.f ? 1 : Math.max(1, ((r.h || 0) - gap * (n + 1)) / sum), tief = q => (q.z || 1) < 2 ? q.k === 'steh' ? 1.2 : 3.4 : q.k === 'steh' ? .3 + .9 * q.z : .3 + (q.k === 'magnum' ? 3.4 : 3.1) * q.z;
    const w = r.f ? nat.map(v => v * W / top) : r.b && !r.st ? nat.map(() => W) : nat.map(v => v > top * .8 ? W : v * W / top), hs = r.rows.map(q => K[q.k][4] * f), H = sum * f + gap * (n + 1) - (r.mat === 'frei' && r.rows[0].k === 'ksteh' ? .9 : 0);
    const seite = (b, y) => r.al === 'm' ? [[-b / 2, y], [b / 2, y]] : r.al === 'l' ? [[-W / 2, y], [b - W / 2, y]] : [[W / 2 - b, y], [W / 2, y]]; let U = [], y = H, L = null; // U: Umriss oben, L: schräger Abschluss [hoch, niedrig]
    w.forEach((b, i) => { U.push(...seite(b, y)); y -= hs[i] + gap; });
    if (r.f === 'd') { const lo = r.h2 || hs.at(-1) + 2 * gap, hi = Math.max(r.h || H + hs[0] * .7, lo + .5); let c = 0; w.forEach((b, i) => { c = Math.max(c, U[2 * i][1] + TH - hi + (hi - lo) * b / W); }); L = [hi + c, lo + c]; U = r.al === 'm' ? [[-W / 2, L[1]], [0, L[0]], [W / 2, L[1]]] : r.al === 'l' ? [[-W / 2, L[0]], [W / 2, L[1]]] : [[-W / 2, L[1]], [W / 2, L[0]]]; }
    return { W, w, hs, H, U, L, top: Math.max(...U.map(q => q[1])), t: Math.max(r.t || 3.4, ...r.rows.map(tief)), gap, base: r.mat === 'frei' ? .02 : PL };
  }
  /** Fläche am Boden, dazu die Prüfung, ob es dort unter die Decke passt. DK: Raum, für den geprüft wird */
  let DK = null; const raumFuer = z => { DK = z.plan && z.decke ? G2.decke(z.plan, z.decke, z.hoch) : null; };
  const foot = r => { const d = dims(r), e = r.mat === 'kuehl' ? .8 : r.mat === 'frei' ? .1 : .25, t = d.t + .15, U = d.U.map(([x, y]) => [x + Math.sign(x) * e / 2, y + d.base + (r.mat === 'kuehl' ? .5 : 0)]); return { w: d.W + e, t, ok: o => !DK || G2.passt(DK, o, U, t) }; };
  let place = [], RW, RD, RH, mauern = [], gestelle = [];
  function layout() {
    raumFuer(S);
    const ds = S.racks.map(dims), on = w => S.racks.map((r, i) => i).filter(i => S.racks[i].wall === w), len = l => l.reduce((a, i) => a + ds[i].W + 1.6, 0);
    const h = on('h'), l = on('l'), r = on('r'), side = Math.max(len(l), len(r));
    if (S.plan) { const b = G2.rahmen(S.plan); RW = b.w; RD = b.h; RH = S.decke ? S.hoch : Math.max(S.hoch || 12.5, ...ds.map(d => d.top + (S.hoch ? 1 : 3))); place = S.racks.map(r => [r.pos.x - b.mx, r.pos.z - b.z, r.pos.r]); mauern = G2.waende(S.plan.map(p => ({ x: p.x - b.mx, z: p.z - b.z }))); return ds; }
    const D = Math.max(3.4, ...ds.map(d => d.t)); RW = Math.max(15, len(h) + 2 + (l.length ? D + 1 : 0) + (r.length ? D + 1 : 0)); RD = Math.max(8.5, side ? side + (h.length ? D : 0) + 1.6 : 0); RH = S.decke ? S.hoch : Math.max(S.hoch || 12.5, ...ds.map(d => d.top + (S.hoch ? 1 : 3))); place = [];
    let u = -len(h) / 2 + ((l.length ? 1 : 0) - (r.length ? 1 : 0)) * (D + 1) / 2; for (const i of h) { place[i] = [u + ds[i].W / 2 + .8, 0, 0]; u += ds[i].W + 1.6; }
    for (const [L, s] of [[l, 1], [r, -1]]) { let v = (h.length ? D : 0) + .8; for (const i of L) { place[i] = [-s * RW / 2, v + ds[i].W / 2 + .4, s * Math.PI / 2]; v += ds[i].W + 1.6; } }
    mauern = G2.waende([{ x: -RW / 2, z: RD }, { x: -RW / 2, z: 0 }, { x: RW / 2, z: 0 }, { x: RW / 2, z: RD }]).slice(0, 3); // vorne offen
    return ds;
  }
  let rippen = null;
  /** Decke von unten gesehen, von oben schaut man hindurch. Dazu Gurtbögen im Gewölbe und Sparren unter der Dachschräge */
  function gewoelbe(P, h, wt, wm, relief) {
    const D = S.decke, x0 = -RW / 2, grad = (o, l, k) => [...new Set([o, ...k, o + l])].filter(v => v >= o && v <= o + l).sort((a, b) => a - b), rund = (o, l) => Array.from({ length: 29 }, (_, i) => o + l / 2 * (1 - Math.cos(Math.PI * i / 28))), q = D.d % 2, dach = D.a === 'schraeg' || D.a === 'sattel', l = D.l || 0;
    const X = dach ? grad(x0, RW, D.a === 'sattel' ? q ? [] : [x0 + l, -x0 - l] : [[x0 + l], [], [-x0 - l], []][D.d]) : D.a === 'tonne' && q ? [x0, -x0] : rund(x0, RW), Z = dach ? grad(0, RD, D.a === 'sattel' ? q ? [l, RD - l] : [] : [[], [l], [], [RD - l]][D.d]) : D.a === 'tonne' && !q ? [0, RD] : rund(0, RD);
    const bogen = (n, f) => { const T = [0]; for (let i = 1; i <= 90; i++) T.push(T[i - 1] + Math.hypot(n / 90, f(n * i / 90) - f(n * (i - 1) / 90))); return v => { const s = Math.min(89.999, Math.max(0, v / n * 90)), i = s | 0; return T[i] + (T[i + 1] - T[i]) * (s - i); }; }, sx = bogen(RW, v => h({ x: x0 + v, z: 0 })), sz = bogen(RD, v => h({ x: x0, z: v })), mx = bogen(RW, v => h({ x: x0 + v, z: RD / 2 })), mz = bogen(RD, v => h({ x: 0, z: v }));
    const laengs = D.a === 'kuppel' ? 2 : D.a === 'kreuz' ? 3 : q ? 1 : 0, uv = (p, c) => { const quer = laengs > 1 ? (Math.abs(c.x) / RW > Math.abs(c.z - RD / 2) / RD) === (laengs === 3) : laengs === 1; return quer ? [p.x - x0, (laengs === 3 ? sz : mz)(p.z)] : [p.z, (laengs === 3 ? sx : mx)(p.x - x0)]; };
    const pos = [], nor = [], tx = [], drei = (a, b, c) => { const f = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x); if (Math.abs(f) < 1e-5) return; if (f < 0) [b, c] = [c, b]; const m = { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 }; for (const p of [a, b, c]) { const g = { x: p.x + (m.x - p.x) * .04, z: p.z + (m.z - p.z) * .04 }, e = .01, n = new T.Vector3((h({ x: g.x + e, z: g.z }) - h({ x: g.x - e, z: g.z })) / 2 / e, -1, (h({ x: g.x, z: g.z + e }) - h({ x: g.x, z: g.z - e })) / 2 / e).normalize(), [u, v] = uv(p, m); pos.push(p.x, h(p), p.z); nor.push(n.x, n.y, n.z); tx.push(u / wm[1], v / wm[2]); } };
    for (let i = 1; i < X.length; i++) for (let j = 1; j < Z.length; j++) { const C = G2.schnitt(P, X[i - 1], Z[j - 1], X[i], Z[j]); if (C.length < 3) continue; if (C.length === 4 && Math.abs(Math.abs(G2.flaeche(C)) - (X[i] - X[i - 1]) * (Z[j] - Z[j - 1])) < 1e-3) { const a = { x: X[i - 1], z: Z[j - 1] }, b = { x: X[i], z: Z[j - 1] }, c = { x: X[i], z: Z[j] }, d = { x: X[i - 1], z: Z[j] }; if ((a.x + b.x) * (a.z + c.z - RD) > 0) { drei(a, b, c); drei(a, c, d); } else { drei(a, b, d); drei(b, c, d); } } else T.ShapeUtils.triangulateShape(C.map(p => new T.Vector2(p.x, p.z)), []).forEach(([a, b, c]) => drei(C[a], C[b], C[c])); }
    const g = new T.BufferGeometry(), t = wt.clone(); t.repeat.set(1, 1); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(tx, 2)); world.add(new T.Mesh(g, std({ map: t, color: RAUM[S.room][1], roughness: wm[3], bumpMap: relief ? t : null, bumpScale: 2 })));
    bat = {}; const mt = dach ? M.nuss : M['g' + S.room] ??= std({ color: new T.Color(RAUM[S.room][1]).multiplyScalar(.72), roughness: .95 }), [bw, bh] = dach ? [.8, 1.1] : [1.3, .55];
    const rippe = (a, b, T2) => { const at = s => ({ x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s }); for (let i = 1; i < T2.length; i++) { const p = at(T2[i - 1]), r = at(T2[i]); if (!G2.drin(P, at((T2[i - 1] + T2[i]) / 2))) continue; const A = new T.Vector3(p.x, h(p), p.z), B = new T.Vector3(r.x, h(r), r.z), dx = B.clone().sub(A), len = dx.length(); if (len < .02) continue; dx.normalize(); const dz = new T.Vector3(b.x - a.x, 0, b.z - a.z).normalize().cross(new T.Vector3(0, 1, 0)), dy = dz.clone().cross(dx).normalize(), c = A.add(B).multiplyScalar(.5).addScaledVector(dy, -bh * .3); put('box', mt, new T.Matrix4().makeBasis(dx, dy, dz).scale(new T.Vector3(len + (dach ? .02 : .12), bh, bw)).setPosition(c), null, true); } };
    const cos = Array.from({ length: 29 }, (_, i) => (1 - Math.cos(Math.PI * i / 28)) / 2), quer = dach ? D.a === 'sattel' ? !q : D.d % 2 === 0 : !q, S1 = quer ? RW : RD, S2 = quer ? RD : RW, n = Math.max(1, Math.round(S2 / (dach ? 8 : 22)));
    if (dach || D.a === 'tonne') { const T2 = dach ? grad(0, 1, [...(quer ? X : Z).map(v => (v - (quer ? x0 : 0)) / S1), ...(P.length > 4 ? Array.from({ length: 13 }, (_, i) => i / 12) : [])]) : cos; for (let i = 0; i <= n; i++) { const s = .5 + (S2 - 1) * i / n; rippe(quer ? { x: x0, z: s } : { x: x0 + s, z: 0 }, quer ? { x: -x0, z: s } : { x: x0 + s, z: RD }, T2); } }
    else if (D.a === 'kreuz') { rippe({ x: x0, z: 0 }, { x: -x0, z: RD }, cos); rippe({ x: -x0, z: 0 }, { x: x0, z: RD }, cos); }
    else if (P.length < 9) for (const p of P) rippe(p, { x: 0, z: RD / 2 }, cos.filter(v => v <= .5).map(v => v * 2)); // Grate von jeder Ecke zum Scheitel
    rippen = new T.Group(); flush(rippen); rippen.h = h; world.add(rippen);
    const L = new T.PointLight('#ffe2b8', 190, 90, 1.5); L.position.set(0, RH * .45, RD * .55); lights.add(L);
  }
  function build() {
    wipe(world); wipe(lights); bat = {}; slots = []; const ds = layout(), q = S.mode === 'view' ? S.q.trim().toLowerCase() : '';
    const wm = { beton: [beton, 6, 6, .82], putz: [blotch(90, .025), 9, 9, .95], stein: [brick, 6, 5, .9], nacht: [blotch(120, .03), 8, 8, .8], natur: [stein, 11, 11, .95], holz: [bretter(6), 9, 14, .7] }[S.room], wt = M['w' + S.room] ??= tex(512, 512, wm[0]), ft = M['b' + S.boden] ??= tex(512, 512, { beton: blotch(160, .035), platten, dielen: bretter(5) }[S.boden]);
    const P0 = S.decke && mauern.map(v => v.a), hd = S.decke && G2.decke(P0, S.decke, RH), relief = S.room === 'stein' || S.room === 'natur';
    const giebel = (u, v, u2) => { // Wand, deren Oberkante der Decke folgt
      const w = v.l + u + u2, s = new T.Shape(), n = 48, t = wt.clone(); s.moveTo(0, 0); s.lineTo(w, 0); for (let i = n; i >= 0; i--) { const q = Math.min(v.l, Math.max(0, w * i / n - u)); s.lineTo(w * i / n, hd({ x: v.a.x + v.dx * q, z: v.a.z + v.dz * q }) + .12); }
      t.repeat.set(1 / wm[1], 1 / wm[2]); const me = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .5, bevelEnabled: false }), std({ map: t, color: RAUM[S.room][1], roughness: wm[3], bumpMap: relief ? t : null, bumpScale: 2 })); me.position.set(v.a.x - v.dx * u - v.nx * .51, 0, v.a.z - v.dz * u - v.nz * .51); me.rotation.y = Math.atan2(v.nx, v.nz); me.receiveShadow = true; world.add(me); return me; };
    const mauer = (h, u, v, o, u2) => { const w = v.l + u + u2, t = wt.clone(); t.repeat.set(w / wm[1], h / wm[2]); const me = new T.Mesh(new T.BoxGeometry(w, h, .5), std({ map: t, color: RAUM[S.room][1], roughness: wm[3], bumpMap: relief ? t : null, bumpScale: 2 })), m = (v.l + u2 - u) / 2; me.position.set(v.a.x + v.dx * m - v.nx * .26, o + h / 2, v.a.z + v.dz * m - v.nz * .26); me.rotation.y = Math.atan2(v.nx, v.nz); me.receiveShadow = true; world.add(me); return me; };
    mauern.forEach((v, i) => { // aussen an der Ecke verlängern, an einspringenden Ecken nicht; der Sockel bleibt sichtbar, wenn die Wand ausgeblendet ist
      const n = mauern.length, ecke = (a, b) => a && b && a.dx * b.dz - a.dz * b.dx > .1 ? .5 : 0, zu = !!S.plan, u = ecke(mauern[zu ? (i + n - 1) % n : i - 1], v), u2 = ecke(v, mauern[zu ? (i + 1) % n : i + 1]); v.me = hd ? giebel(u, v, u2) : mauer(RH, u, v, 0, u2); if (zu) mauer(.8, u, v, -.55, u2); });
    const f = ft.clone(), fm = std({ map: f, color: S.boden !== 'beton' ? BODEN[S.boden][1] : S.room === 'nacht' ? '#4b4a48' : '#8f8a83', roughness: S.boden === 'beton' ? .38 : .6, metalness: .05 }); let fl;
    if (S.plan) { const b = G2.rahmen(S.plan); f.repeat.set(1 / 8, 1 / 8); fl = new T.Mesh(new T.ShapeGeometry(new T.Shape(S.plan.map(p => new T.Vector2(p.x - b.mx, b.z - p.z)))), fm); fl.rotation.x = -Math.PI / 2; }
    else { f.repeat.set(RW / 8, RD / 8); fl = new T.Mesh(new T.BoxGeometry(RW + 1, .5, RD + .5), fm); fl.position.set(0, -.25, RD / 2 - .25); } fl.receiveShadow = true; world.add(fl);
    rippen = null; if (hd) gewoelbe(P0, hd, wt, wm, relief);
    const bg = { beton: '#cfcac3', putz: '#ddd6cb', stein: '#cfc3b8', nacht: '#1b1e1f', natur: '#d3cabb', holz: '#d9c8b2' }[S.room]; sc.background = new T.Color(bg); box.style.background = bg;
    sun.position.set(RW * .28, RH * 1.7, RD + 15); sun.target.position.set(0, RH * .3, S.plan ? RD / 2 : 0); const sc2 = Math.max(RW, RH + RD) * .72; Object.assign(sun.shadow.camera, { left: -sc2, right: sc2, top: sc2, bottom: -sc2, near: 1, far: Math.max(90, RD * 2 + 60) }); sun.shadow.camera.updateProjectionMatrix(); sun.intensity = S.room === 'nacht' ? 1.1 : 1.9;

    gestelle = []; S.racks.forEach((r, a) => {
      bat = {}; const d = ds[a], D = d.t, [px, pz, ry] = place[a], base = m4(px, 0, pz, 1, 1, 1, 0, ry, 0), at = m => base.clone().multiply(m), fr = r.mat !== 'frei', cool = r.mat === 'kuehl', mt = M[r.mat], mv = M[r.mat + 'v'] || mt;
      const B = (x, y, z, w, h, dd, mm = mt, rz = 0) => put('box', mm, at(m4(x, y, z, w, h, dd, 0, 0, rz)));
      const dark = r.mat === 'eiche' || r.mat === 'weiss' || !fr;
      if (fr) { const pw = d.w.at(-1), px2 = r.al === 'l' ? -(d.W - pw) / 2 : r.al === 'r' ? (d.W - pw) / 2 : 0; B(px2, PL / 2, D / 2 - .12, pw - .2, PL, D - .5, cool ? mt : M.stahl); const L = new T.PointLight(cool ? '#e4f2ff' : '#ffd6a0', cool ? 60 : 26, 18, 1.6); L.position.copy(new T.Vector3(r.f && r.al !== 'm' ? d.W * (r.al === 'l' ? -.2 : .2) : 0, d.H * .72, D + 3).applyMatrix4(base)); lights.add(L); }
      if (cool) { const h = d.H + .5, y = PL + d.H / 2; for (const s of [-1, 1]) B(s * (d.W / 2 + .24), y, D / 2, .3, h, D + .1); B(0, y + h / 2, D / 2, d.W + .78, .3, D + .1); B(0, y - h / 2 + .06, D / 2, d.W + .78, .3, D + .1); put('box', M.scheibe, at(m4(0, y, D + .22, d.W + .4, h - .2, .06)), null, true); B(d.W / 2 + .3, y, D + .36, .1, h * .55, .12, M.stahl); B(0, y + h / 2 - .28, D - .1, d.W, .05, .08, M.led); }
      let y = d.base + d.H - d.gap + (fr || r.rows[0].k !== 'ksteh' ? 0 : .9);
      r.rows.forEach((w, b) => {
        const h = d.hs[b], n = w.s.length, rw = d.w[b], cw = rw / n, x0 = r.al === 'l' ? -d.W / 2 : r.al === 'r' ? d.W / 2 - rw : -rw / 2, mid = x0 + rw / 2; y -= h;
        if (fr) {
          if (d.L) { const v = y + TH / 2 - d.base, bb = Math.min(d.W, d.W * (d.L[0] - v) / (d.L[0] - d.L[1])), ex = bb - rw; if (ex > .1) for (const s of r.al === 'm' ? [-1, 1] : [r.al === 'l' ? 1 : -1]) { const e = r.al === 'm' ? ex / 2 : ex; B(mid + s * (rw + e) / 2, y - TH / 2, D / 2, e, TH, D); } }
          B(mid, y - TH / 2, D / 2, rw + TH * 2, TH, D); B(mid, y + h + TH / 2, D / 2, rw + TH * 2, TH, D - .002);
          for (const s of [0, 1]) B(x0 + s * rw + (s ? TH / 2 : -TH / 2), y + h / 2, D / 2 - .003, TH, h, D, mv);
          B(mid, y + h / 2, .01, rw, h, .02); put('box', cool ? M.kalt : M.warm, at(m4(mid, y + h / 2, .05, rw, h, .06)), null, true); put('box', M.led, at(m4(mid, y + h - .03, .16, rw, .05, .06)), null, true);
          if (!cool && (w.k === 'liege' || w.k === 'magnum')) for (let i = 1; i < n; i++) B(x0 + i * cw, y + h / 2, D / 2 - .05, .05, h, D - .1, mv);
        }
        if (S.cur === a) put('plane', numMat(b + 1, S.room !== 'nacht'), at(m4(-d.W / 2 - (cool ? .85 : fr ? .55 : 1), y + h / 2, fr ? D - .1 : D, .62, .62, 1)), null, true);
        w.s.forEach((s, c) => {
          const X = x0 + (c + .5) * cw, G = at(m4(X, y, 0)), p = [a, b, c], isSel = S.sel && S.sel.join() === p.join(), hit = q && s.b.some(match), go = S.hold && free(s, w);
          if ((w.k === 'raute' || w.k === 'schraeg') && fr) { const L = Math.hypot(cw, h) / 2, an = Math.atan2(h, cw); for (const [sx, sy] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) B(X + sx * cw / 4, y + h / 2 + sy * h / 4, D / 2 - .06, L, .07, D - .12, mt, -sx * sy * an); }
          if (s.off) { if (fr) B(X, y + h / 2, D - .2, cw - .06, h, .12, M.zu); else if (S.mode === 'edit') put('box', M.frei, at(m4(X, y + h / 2, D / 2, cw - .2, h - .2, D - .4)), null, true); }
          else {
            if (w.k[0] === 'k') carton(G, w.k, s.b[0], D);
            const sp = spots(w.k, cw, h, D, w.z); let skip = false; if (N && a === S.cur) sp.forEach(q => put('gbord', M.probe, G.clone().multiply(q), null, true)); // Beispielflaschen im Entwurf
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
      const g = new T.Group();
      if (d.L && fr) { // Dreieck: schräges Brett, Seiten und Rückwand
        const [hi, lo] = d.L, w2 = d.W / 2, m = r.al === 'm', O = m ? [[-w2, lo], [0, hi], [w2, lo]] : r.al === 'l' ? [[-w2, hi], [w2, lo]] : [[-w2, lo], [w2, hi]], z = D / 2;
        for (let i = 1; i < O.length; i++) { const [a, b] = [O[i - 1], O[i]], an = Math.atan2(b[1] - a[1], b[0] - a[0]); B((a[0] + b[0]) / 2, d.base + (a[1] + b[1]) / 2 - TH * .3, z, Math.hypot(b[0] - a[0], b[1] - a[1]) + TH, TH, D + .01, mt, an); }
        for (const [x, h] of [O[0], O.at(-1)]) B(x + Math.sign(x) * TH / 2, d.base + h / 2, z, TH, h, D, mv);
        const f = new T.Mesh(new T.ShapeGeometry(new T.Shape([[-w2, 0], ...O, [w2, 0]].map(q => new T.Vector2(...q)))), std({ color: new T.Color(MAT[r.mat][1]).multiplyScalar(.75), roughness: .7 })); f.applyMatrix4(at(m4(0, d.base, .012))); f.receiveShadow = true; g.add(f);
      }
      flush(g); world.add(g); gestelle[a] = g;
    });
    hitMesh = new T.InstancedMesh(GEO.box, M.hit, Math.max(1, slots.length)); hitMesh.count = slots.length; slots.forEach((s, i) => hitMesh.setMatrixAt(i, s.m)); hitMesh.visible = false; hitMesh.computeBoundingSphere(); world.add(hitMesh); dirty = 60; R3.shadowMap.needsUpdate = true;
  }
  const match = id => `${W[id][0]} ${W[id][1]} ${T3(TYPE[W[id][2]].l)}`.toLowerCase().replace(/’/g, "'").includes(S.q.trim().toLowerCase().replace(/’/g, "'"));

  /* ---------- Kamera und Bewegung ---------- */
  let dirty = 60, tw = null; const calm = matchMedia('(prefers-reduced-motion: reduce)'), ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const frei = () => { oc.minAzimuthAngle = -Infinity; oc.maxAzimuthAngle = Infinity; };
  function grenze() { if (S.cur < 0 && S.plan) return frei(); const r = S.cur < 0 ? 0 : place[S.cur][2], n = v => Math.atan2(Math.sin(v), Math.cos(v)); oc.minAzimuthAngle = n(r - 1.35); oc.maxAzimuthAngle = n(r + 1.35); } // ein Regal zeigt sich nur von vorne
  /** Blendet aus, was zwischen Kamera und Ziel steht: Wände von aussen und Regale vor dem gewählten */
  function durchblick() {
    const c = { x: cam.position.x, z: cam.position.z }, i = S.cur, Z = []; if (i >= 0 && place[i]) { const w = foot(S.racks[i]), o = { x: place[i][0], z: place[i][1], r: place[i][2] }, E = G2.ecken(o, w, .1); Z.push(E[2], E[3], { x: (E[2].x + E[3].x) / 2, z: (E[2].z + E[3].z) / 2 }); }
    for (const v of mauern) v.me.visible = (c.x - v.a.x) * v.nx + (c.z - v.a.z) * v.nz > .3 && !Z.some(z => G2.kreuzt(c, z, v.a, v.b));
    gestelle.forEach((g, a) => { if (i < 0 && S.decke) { const [x, z, r] = place[a], hinten = (c.x - x) * Math.sin(r) + (c.z - z) * Math.cos(r) < 0; g.visible = !(hinten && mauern.some(v => !v.me.visible && Math.abs((x - v.a.x) * v.nx + (z - v.a.z) * v.nz) < 1)); return; } if (i < 0 || a === i) { g.visible = true; return; } const E = G2.ecken({ x: place[a][0], z: place[a][1], r: place[a][2] }, foot(S.racks[a])); g.visible = !Z.some(z => E.some((p, k) => G2.kreuzt(c, z, p, E[(k + 1) % 4]))); });
  }
  const bild = () => { durchblick(); if (rippen) rippen.visible = cam.position.y < rippen.h({ x: Math.max(-RW / 2, Math.min(RW / 2, cam.position.x)), z: Math.max(0, Math.min(RD, cam.position.z)) }); R3.render(sc, cam); };
  function look(i = S.cur, now) {
    const th = Math.tan(cam.fov * Math.PI / 360), to = new T.Vector3(), dir = new T.Vector3(); let w, h, dz = 0;
    if (i < 0) { to.set(0, RH * .36, RD * .3); w = RW + 1.5; h = RH + 2; dir.set(.1, .26, 1); dz = RD * .42; if (S.plan) { to.set(0, RH * .25, RD / 2); w = Math.max(RW, RD * .7) + 3; h = RH * .8 + RD * .6; dir.set(.12, .62, 1); dz = RD * .45; } if (S.decke) { to.set(0, RH * .46, RD / 2); w = RW + 3; h = RH + 2; dir.set(S.decke.d === 2 ? -.06 : .06, .03, 1); dz = RD / 2; } } else { const d = dims(S.racks[i]), [px, pz, ry] = place[i]; to.set(0, d.base + d.top / 2, d.t / 2).applyMatrix4(m4(px, 0, pz, 1, 1, 1, 0, ry, 0)); w = d.W + 3; h = d.top + 2.6; dir.set(Math.sin(ry) * .92 + (ry ? 0 : .1), .13, Math.cos(ry) + (ry && !S.plan ? .42 : 0)); dz = d.t / 2; }
    const dist = Math.max(h / 2 / th, w / 2 / th / cam.aspect) + dz, end = to.clone().add(dir.normalize().multiplyScalar(dist)); oc.maxDistance = Math.max(60, dist * 1.3);
    frei(); if (now || calm.matches) { cam.position.copy(end); oc.target.copy(to); tw = null; grenze(); } else { const sp = v => new T.Spherical().setFromVector3(v), a = sp(cam.position.clone().sub(oc.target)), b = sp(end.clone().sub(to)); b.theta = a.theta + Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta)); tw = { t: performance.now(), a, b, c: oc.target.clone(), d: to }; } dirty = 60;
  }
  function present() { // gewählte Flasche kommt aus dem Fach und zeigt ihr Etikett
    wipe(show); if (!fly?.home) return; bat = {}; bottle(fly.id, new T.Matrix4()); flush(show); fly.t = performance.now(); if (!fly.front) fly.front = fly.home;
    const g = m => { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); return [p, q, s]; }; fly.A = g(fly.dir > 0 ? fly.home : fly.from || fly.front); fly.B = g(fly.dir > 0 ? fly.front : fly.home); step(performance.now());
  }
  function step(now) { if (!fly?.A) return; const t = calm.matches ? 1 : Math.min(1, (now - fly.t) / 650), e = ease(t), [p, q, s] = fly.A, [P, Q, Z] = fly.B; show.position.lerpVectors(p, P, e); show.position.y += Math.sin(e * Math.PI) * .25; show.quaternion.slerpQuaternions(q, Q, e); show.scale.lerpVectors(s, Z, e); dirty = 3; R3.shadowMap.needsUpdate = true; if (t === 1) { if (fly.dir < 0) { fly = null; wipe(show); build(); } else fly.A = null; } }
  function frame(now) {
    if (off) return;
    requestAnimationFrame(frame);
    if (tw) { const t = Math.min(1, (now - tw.t) / 1000), e = ease(t); const l = T.MathUtils.lerp; oc.target.lerpVectors(tw.c, tw.d, e); cam.position.setFromSphericalCoords(l(tw.a.radius, tw.b.radius, e), l(tw.a.phi, tw.b.phi, e), l(tw.a.theta, tw.b.theta, e)).add(oc.target); dirty = 3; if (t === 1) { tw = null; grenze(); } }
    if (oc.update()) dirty = 3; step(now); if (dirty > 0) { dirty--; if (S.mode !== 'plan') bild(); }
  }
  function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; R3.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); look(S.cur, true); bild(); plan(); }
  let dn = null; const ray = new T.Raycaster();
  R3.domElement.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY, e.pointerId]; if (tw) { tw = null; grenze(); } });
  R3.domElement.addEventListener('pointerup', e => {
    if (!dn || dn[2] !== e.pointerId || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 7) return; const r = R3.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = ray.intersectObject(hitMesh).find(q => gestelle[slots[q.instanceId].p[0]].visible); if (h) tap(slots[h.instanceId].p); else if (S.sel) pick(null);
  });
  R3.domElement.addEventListener('keydown', e => { const a = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (!a) return; e.preventDefault(); const o = cam.position.clone().sub(oc.target), s = new T.Spherical().setFromVector3(o); s.theta += a[0]; s.phi = Math.min(1.6, Math.max(.7, s.phi + a[1])); cam.position.copy(oc.target).add(o.setFromSpherical(s)); dirty = 3; });

  /* ---------- Bedienung ---------- */
  const btl = n => t(n === 1 ? 'Flasche' : 'Flaschen', n === 1 ? 'bottle' : 'bottles', n < 2 ? 'bouteille' : 'bouteilles'), cnt = n => `${n} ${btl(n)}`;
  const clr = () => { fly = null; wipe(show); }, oben = () => { $('p').scrollTop = 0; };
  const zielText = () => `${W[S.hold.id][0]}: ${S.cur < 0 ? t('Tippe auf ein Regal.', 'Tap a rack.', 'Touche une étagère.') : t('Tippe auf ein leuchtendes Fach.', 'Tap a glowing slot.', 'Touche un casier lumineux.')}`;
  let msgT; function say(s, act) { clearTimeout(msgT); const m = $('msg'); m.hidden = !s; if (!s) return; m.innerHTML = `<span>${esc(s)}</span>${act ? `<button type="button" class="k3b">${act[0]}</button>` : ''}`; if (act) m.querySelector('button').onclick = act[1]; if (!S.hold) msgT = setTimeout(() => { m.hidden = true; }, 7000); }
  const undo = () => { const h = hist.pop(); if (!h) return; Object.assign(S, h, { hold: null }); clr(); say(''); speichern(); draw(); look(); };
  const stelle = z => { const l = []; z.racks.forEach((r, i) => { const w = foot(r), da = z.racks.filter((q, j) => j !== i && (j < i || (q.pos && !G2.stoert(z.plan, [], q.pos, foot(q))))).map(q => ({ pos: q.pos, w: foot(q) })); r.pos = G2.richte(z.plan, da, r.pos, w); l.push(r); }); }; // im Grundriss steht jedes Regal im Raum und frei
  function change(fn, msg, extra) { const s = { racks: S.racks, plan: S.plan, hoch: S.hoch, decke: S.decke, boden: S.boden, cur: S.cur, sel: S.sel, mode: S.mode, room: S.room }, z = { racks: clone(S.racks), plan: clone(S.plan), hoch: S.hoch, decke: clone(S.decke), boden: S.boden }; raumFuer(S); if (fn(z) === false) { raumFuer(S); return false; } raumFuer(z); if (z.plan) stelle(z); hist = hist.concat(s).slice(-30); Object.assign(S, z, extra || {}); speichern(); draw(); if (msg) say(msg, [t('Rückgängig', 'Undo', 'Annuler'), undo]); else say(''); return true; }
  function draw() { build(); present(); plan(); ui(); }
  function pick(p) { clr(); S.sel = p; const s = slot(p), neu = p && S.cur !== p[0]; if (p && s.b.length) fly = { p, id: s.b[0], dir: 1 }; if (neu) S.cur = p[0]; draw(); if (neu) look(); oben(); }
  function tap(p) {
    if (N) return; const s = slot(p), w = S.racks[p[0]].rows[p[1]];
    if (S.mode === 'edit') { if (p[0] !== S.cur) return goTo(p[0]); return change(z => { const q = slot(p, z.racks); q.off = !q.off; q.b = []; }, s.b.length ? t('Fach gesperrt, die Flaschen sind ohne Platz', 'Slot blocked, its bottles have no place', 'Casier bloqué, ses bouteilles sont sans place') : ''); }
    if (S.hold && p[0] === S.cur) return free(s, w) ? lay(p) : null;
    if (S.cur < 0 || S.hold) return goTo(p[0]);
    pick(S.sel?.join() === p.join() || s.off ? null : p);
  }
  function goTo(i) { L.zug = L.raum = null; S.cur = i; S.sel = null; clr(); if (['new', 'plan', 'stil'].includes(S.mode) || i < 0) S.mode = 'view'; draw(); look(); oben(); if (S.hold) $('msg').querySelector('span').textContent = zielText(); }
  function lay(p, hold = S.hold) { const from = fly?.front, id = hold.id; fly = { p, id, dir: -1, from: from || null }; S.hold = null; const old = S.cur;
    change(z => { if (hold.from) { const b = slot(hold.from, z.racks).b; b.splice(b.indexOf(id), 1); } slot(p, z.racks).b.unshift(id); }, `${W[id][0]}: ${S.racks[p[0]].name || t('Ohne Name', 'Unnamed', 'Sans nom')}, ${pos(p)}`, { sel: p, cur: p[0], hold: null }); if (old !== p[0]) look(); }
  function take(id, from) { S.hold = { id, from }; S.sel = null; S.mode = 'view'; S.q = $('suche').value = ''; if (S.cur < 0 && S.racks.length === 1) { S.cur = 0; look(); } clr(); say(zielText(), [t('Abbrechen', 'Cancel', 'Annuler'), () => { S.hold = null; say(''); draw(); }]); draw(); oben(); }
  function auto() { // neben gleiche Weine, liegend (Grappa stehend), Weisse in den Kühlschrank, Magnum in grosse Fächer
    let n = 0; const ok = change(z => { todo(z.racks).forEach(([id, k]) => { while (k--) { let best, top = -99; const big = W[id][5];
      each(z.racks, (s, w, a, b, c) => { if (!free(s, w)) return; const white = ['bianco', 'spumante', 'rosato'].includes(W[id][2]), v = (s.b.length ? s.b.every(q => q === id) ? 6 : -4 : 0) + ([w.s[c - 1], w.s[c + 1]].some(q => q?.b.includes(id)) ? 4 : 0) + ((z.racks[a].mat === 'kuehl') === white ? 3 : 0) + ((w.k === 'magnum') === big ? 0 : -8) - (w.k[0] === 'k' ? 3 : 0) + ((w.k === 'steh') === (W[id][2] === 'grappa') ? 5 : 0); if (v > top) { top = v; best = s; } }); if (!best) return; best.b.push(id); n++; } }); return n > 0; }, '', { sel: null });
    const rest = todo().reduce((a, q) => a + q[1], 0);
    if (ok) say(t(`${cnt(n)} eingeräumt`, `${cnt(n)} placed`, `${cnt(n)} rangées`) + (rest ? t(`, für ${rest} fehlt der Platz`, `, no room for ${rest}`, `, pas de place pour ${rest}`) : ''), [t('Rückgängig', 'Undo', 'Annuler'), undo]); else say(t('Kein Platz mehr frei', 'No free places left', 'Plus de place libre')); }
  const stell = (q, imPlan) => { const R = S.racks, { name, wand } = namen(q[2], R);
    if (imPlan) L.rack = R.length; change(z => { if (imPlan) mitPlan(z); z.racks.push({ name, mat: q[2], al: q[3], wall: wand, rows: q[4]() }); }, '', imPlan ? { sel: null, cur: -1, mode: 'plan' } : { cur: R.length, sel: null, mode: 'edit' }); if (!imPlan) look(); oben(); if (S.plan && G2.stoert(S.plan, S.racks.slice(0, -1).map(r => ({ pos: r.pos, w: foot(r) })), S.racks.at(-1).pos, foot(S.racks.at(-1)))) say(t('Dafür ist im Raum kein Platz mehr frei. Vergrössere den Raum oder mach das Regal schmaler.', 'There is no space left for this. Enlarge the room or make the rack narrower.', 'Il n’y a plus de place. Agrandis la pièce ou réduis l’étagère.'), [t('Rückgängig', 'Undo', 'Annuler'), undo]); };

  /* ---------- Grundriss ---------- von oben: Wände zeichnen, Regale als Module anordnen */
  const L = { zug: null, raum: null, zeiger: null, weite: 60, rack: -1, wand: -1, ziehen: null, V: null }; // zug: Punkte der Zeichnung, weite: Breite der Zeichenfläche
  const FORMEN = { // Anteile an Breite und Tiefe
    rechteck: [t('Rechteck', 'Rectangle', 'Rectangle'), [[0, 0], [1, 0], [1, 1], [0, 1]]], l: [t('L-Form', 'L-shape', 'En L'), [[0, 0], [1, 0], [1, .5], [.55, .5], [.55, 1], [0, 1]]], ecke: [t('Schräge Ecke', 'Slanted corner', 'Angle coupé'), [[0, 0], [.75, 0], [1, .4], [1, 1], [0, 1]]],
    u: [t('U-Form', 'U-shape', 'En U'), [[0, 0], [1, 0], [1, 1], [.68, 1], [.68, .45], [.32, .45], [.32, 1], [0, 1]], [40, 34]], trapez: [t('Trapez', 'Trapezoid', 'Trapèze'), [[.18, 0], [.82, 0], [1, 1], [0, 1]]],
    achteck: [t('Achteck, Turm', 'Octagon, tower', 'Octogone, tour'), [[.293, 0], [.707, 0], [1, .293], [1, .707], [.707, 1], [.293, 1], [0, .707], [0, .293]], [36, 36]],
    nische: [t('Mit Nische', 'With an alcove', 'Avec niche'), [[.3, 0], [.7, 0], [.7, .25], [1, .25], [1, 1], [0, 1], [0, .25], [.3, .25]]], gang: [t('Schmaler Gang', 'Narrow passage', 'Couloir étroit'), [[0, 0], [1, 0], [1, 1], [0, 1]], [14, 40]] };
  for (const k in FORMEN) { const [w, h] = FORMEN[k][2] || [32, 26], m = Math.max(w, h) / 38; FORMEN[k] = [FORMEN[k][0], `<svg viewBox="0 0 48 48" aria-hidden="true"><polygon fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" points="${FORMEN[k][1].map(([x, z]) => `${24 + (x - .5) * w / m},${24 + (z - .5) * h / m}`).join(' ')}"/></svg>`, FORMEN[k][1], FORMEN[k][2]]; }
  const STIFT = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 6" d="M7 12l17-5 16 9-3 9"/><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M7 12v28h14M24 40l2-8 13-13 6 6-13 13z"/></svg>`;
  const zeichnen = () => { L.raum = null; L.zug = []; L.weite = 60; draw(); oben(); };
  const form = q => FORMEN[q.form][2].map(([x, z]) => ({ x: Math.round(x * q.b * 10) / 10, z: Math.round(z * q.t * 10) / 10 }));
  const neuerRaum = () => { L.zug = null; L.raum = { form: 'rechteck', b: 32, t: 25, h: S.hoch || 23 }; };
  const meter = v => (v / 10).toLocaleString(LC, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /** Aus dem automatisch angeordneten Raum einen Grundriss machen, ohne dass sich etwas verschiebt */
  function planAuto() { const w = Math.max(RW, 25) / 2, d = Math.max(RD, 20), P = [{ x: -w, z: 0 }, { x: w, z: 0 }, { x: w, z: d }, { x: -w, z: d }], R = []; S.racks.forEach((r, i) => { const [x, z, ry] = place[i], b = foot(r); R.push({ pos: G2.richte(P, R, { x: r.wall === 'h' ? x : r.wall === 'l' ? -w : w, z, r: ry }, b), w: b }); }); return { plan: P, pos: R.map(q => q.pos) }; }
  function planStart() { weg(); L.zug = L.raum = null; L.rack = -1; L.wand = -1; S.mode = 'plan'; S.cur = -1; S.sel = S.hold = null; S.q = $('suche').value = ''; say(''); clr(); draw(); oben(); }
  const mitPlan = z => { if (!z.plan) { const a = planAuto(); z.plan = a.plan; z.racks.forEach((r, i) => { r.pos = a.pos[i]; }); } return z; };
  const raum = (P, m, hoch) => { const Q = G2.ordne(P); if (!G2.gueltig(Q)) { say(t('Die Wände kreuzen sich oder der Raum ist zu klein.', 'The walls cross or the room is too small.', 'Les murs se croisent ou la pièce est trop petite.')); return false; } const vor = L.raum; L.raum = null; const ok = change(z => { const alt = z.plan; mitPlan(z); raumFuer({ ...z, plan: Q, hoch: hoch || z.hoch }); const l = z.racks.map(r => ({ pos: r.pos, w: foot(r) })), pos = G2.folge(alt || z.plan, Q, l); z.plan = Q; if (hoch) z.hoch = hoch; z.racks.forEach((r, i) => { r.pos = pos[i]; }); }, m); if (!ok) L.raum = vor; return ok; };
  const fertig = P => { L.zug = null; L.zeiger = null; if (!raum(P)) { L.zug = P; draw(); } };
  function ansicht() { // sichtbarer Ausschnitt in Einheiten; oben bleibt Platz für die Knöpfe
    const w = box.clientWidth || 390, h = box.clientHeight || 400, oben = $('top').offsetTop + 72; if (L.zug) { const s = L.weite / (w - 32); return { s, x: -16 * s, y: -oben * s, w: w * s, h: h * s }; }
    const b = G2.rahmen(L.P), s = Math.max(b.w / (w - 84), b.h / Math.max(60, h - oben - 44)); return { s, x: b.mx - w * s / 2, y: b.mz - (h + oben - 20) * s / 2, w: w * s, h: h * s };
  }
  function plan() {
    const g = $('plan'); g.toggleAttribute('hidden', S.mode !== 'plan'); if (S.mode !== 'plan') return; const D2 = L.ziehen; if (!S.plan && !S.racks.length && !L.zug && !L.raum) neuerRaum();
    if (!D2 && L.raum) { L.P = form(L.raum); L.R = []; L.V = ansicht(); }
    else if (!D2) { const a = S.plan ? { plan: S.plan, pos: S.racks.map(r => r.pos) } : planAuto(); L.P = a.plan; L.R = S.racks.map((r, i) => ({ pos: a.pos[i], w: foot(r), n: r.name || '–', c: MAT[r.mat][1], hell: ['eiche', 'weiss', 'frei'].includes(r.mat) })); L.V = ansicht(); }
    const V = L.V, s = V.s, p = q => `${q.x.toFixed(2)},${q.z.toFixed(2)}`, txt = (x, z, k, c, a = '') => `<text x="${x.toFixed(2)}" y="${z.toFixed(2)}" font-size="${(13 * s).toFixed(3)}" text-anchor="middle" dominant-baseline="central" class="${c}" ${a}>${esc(k)}</text>`;
    let h = ''; const x0 = Math.floor(V.x / 5) * 5, z0 = Math.floor(V.y / 5) * 5; for (let x = x0; x < V.x + V.w; x += 5) h += `<path class="${x % 10 ? 'n' : 'm'}" d="M${x} ${V.y}v${V.h}"/>`; for (let z = z0; z < V.y + V.h; z += 5) h += `<path class="${z % 10 ? 'n' : 'm'}" d="M${V.x} ${z}h${V.w}"/>`;
    const mass = (a, b, k, aus) => { const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1) return ''; const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, o = aus * s; const mx = (a.x + b.x) / 2 - nx * o, mz = (a.z + b.z) / 2 - nz * o; let g = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI; if (g > 90.1) g -= 180; else if (g < -89.9) g += 180; return txt(mx, mz, k + meter(l), 'l', `transform="rotate(${g.toFixed(1)} ${mx.toFixed(2)} ${mz.toFixed(2)})"`); };
    if (L.zug) {
      const Z = L.zug, e = L.zeiger, A = e ? [...Z, e] : Z; if (A.length > 1) h += `<polyline class="w" points="${A.map(p).join(' ')}"/>`; for (let i = 1; i < A.length; i++) h += mass(A[i - 1], A[i], '', 22);
      A.forEach((q, i) => { h += `<circle class="${i ? 'e' : 'e a'}" cx="${q.x}" cy="${q.z}" r="${(i ? 5 : 9) * s}"/>`; }); if (!A.length) h += txt(V.x + V.w / 2, V.y + V.h * .55, t('Hier die erste Wand ziehen', 'Drag the first wall here', 'Trace le premier mur ici'), 'h');
    } else {
      const W = G2.waende(L.P); h += `<polygon class="r" points="${L.P.map(p).join(' ')}"/>`;
      if (S.decke && !L.raum) { const D = S.decke, b = G2.rahmen(L.P), li = (x, z, x2, z2) => { h += `<path class="y" d="M${x} ${z}L${x2} ${z2}"/>`; }, X = v => li(v, b.z, v, b.z + b.h), Z = v => li(b.x, v, b.x + b.w, v), q = D.d % 2; if (D.a === 'tonne') q ? Z(b.mz) : X(b.mx); else if (D.a === 'schraeg') [() => X(b.x + D.l), () => Z(b.z + D.l), () => X(b.x + b.w - D.l), () => Z(b.z + b.h - D.l)][D.d](); else if (D.a === 'sattel') { if (q) { Z(b.z + D.l); Z(b.z + b.h - D.l); } else { X(b.x + D.l); X(b.x + b.w - D.l); } } else { li(b.x, b.z, b.x + b.w, b.z + b.h); li(b.x + b.w, b.z, b.x, b.z + b.h); } }
      W.forEach((v, i) => { h += `<path class="w${i === L.wand ? ' on' : ''}" d="M${p(v.a)}L${p(v.b)}"/><path class="t" data-w="${i}" d="M${p(v.a)}L${p(v.b)}"/>` + mass(v.a, v.b, i + 1 + ': ', 24); }); L.P.forEach((q, i) => { h += `<circle class="e" cx="${q.x}" cy="${q.z}" r="${5 * s}"/><circle class="t" data-e="${i}" cx="${q.x}" cy="${q.z}" r="${15 * s}"/>`; });
      L.R.forEach((q, i) => { const E = G2.ecken(q.pos, q.w), m = G2.mitte(q.pos, q.w), g0 = -q.pos.r * 180 / Math.PI, dreh = ((g0 + 89.9) % 180 + 180) % 180 - 89.9, bad = D2?.r === i && G2.stoert(L.P, L.R.filter((_, j) => j !== i), q.pos, q.w); h += `<g data-r="${i}" class="g${i === L.rack ? ' on' : ''}${bad ? ' x' : ''}"><polygon points="${E.map(p).join(' ')}" fill="${q.c}"/><path d="M${p(E[2])}L${p(E[3])}"/>${txt(m.x, m.z, q.n.length * 8 > q.w.w / s ? q.n.split(' ').pop().slice(0, Math.max(1, q.w.w / s / 9 | 0)) : q.n, q.hell ? 'd' : 'k', `transform="rotate(${dreh.toFixed(1)} ${m.x.toFixed(2)} ${m.z.toFixed(2)})"`)}</g>`; });
    }
    g.setAttribute('viewBox', `${V.x} ${V.y} ${V.w} ${V.h}`); g.innerHTML = h;
  }
  const punkt = e => { const r = $('plan').getBoundingClientRect(), V = L.V; return { x: V.x + (e.clientX - r.left) * V.s, z: V.y + (e.clientY - r.top) * V.s }; };
  $('plan').addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return; const q = punkt(e); $('plan').setPointerCapture(e.pointerId); e.preventDefault();
    if (L.zug) { L.ziehen = { zug: 1 }; if (!L.zug.length) L.zug.push(G2.linie(null, q)); L.zeiger = zugEnde(q); return plan(); }
    const el = e.target, r = el.closest('[data-r]'), P = L.P;
    if (r) { const i = +r.dataset.r, m = G2.mitte(L.R[i].pos, L.R[i].w); L.ziehen = { r: i, dx: q.x - m.x, dz: q.z - m.z, q }; L.rack = i; L.wand = -1; }
    else if (el.dataset.e || el.dataset.w) { L.ziehen = el.dataset.e ? { e: +el.dataset.e, P, q } : { w: +el.dataset.w, P, q }; L.wand = el.dataset.w ? +el.dataset.w : -1; L.rack = -1; }
    else { L.rack = L.wand = -1; L.ziehen = { q }; } plan();
  });
  const zugEnde = q => { const Z = L.zug, n = 14 * L.V.s; return Z.length > 2 && Math.hypot(q.x - Z[0].x, q.z - Z[0].z) < 22 * L.V.s ? { ...Z[0], zu: 1 } : G2.linie(Z.at(-1), q, Z[0], n); };
  $('plan').addEventListener('pointermove', e => {
    const m = L.ziehen; if (!m || !e.isPrimary) return; const q = punkt(e); if (m.zug) { L.zeiger = zugEnde(q); return plan(); }
    if (!m.an && Math.hypot(q.x - m.q.x, q.z - m.q.z) < 6 * L.V.s) return; m.an = 1;
    if (m.r != null) { const o = L.R[m.r]; o.pos = G2.setze(L.P, { x: q.x - m.dx, z: q.z - m.dz }, o.pos.r, o.w); }
    else if (m.w != null) { const v = G2.waende(m.P)[m.w]; L.P = G2.wandSchieben(m.P, m.w, Math.round((q.x - m.q.x) * v.nx + (q.z - m.q.z) * v.nz)); }
    else if (m.e != null) { const n = m.P.length, a = m.P[(m.e + n - 1) % n], b = m.P[(m.e + 1) % n], k = 10 * L.V.s, near = (v, c) => c.find(z => Math.abs(z - v) < k) ?? Math.round(v); L.P = m.P.map((z, i) => i === m.e ? { x: near(q.x, [a.x, b.x]), z: near(q.z, [a.z, b.z]) } : z); }
    plan();
  });
  const los = ab => e => {
    const m = L.ziehen; if (!m || !e.isPrimary) return; L.ziehen = null;
    if (m.zug) { const z = L.zeiger, l = L.zug.at(-1); L.zeiger = null; if (ab) return draw(); if (z?.zu) return fertig(L.zug); if (z && Math.hypot(z.x - l.x, z.z - l.z) >= 2) L.zug.push(z); plan(); return ui(); }
    if (ab || !m.an) { plan(); return ui(); }
    if (m.r != null) { const o = L.R[m.r]; change(z => { mitPlan(z); z.racks[m.r].pos = G2.richte(z.plan, z.racks.filter((_, j) => j !== m.r).map(r => ({ pos: r.pos, w: foot(r) })), o.pos, o.w); }); }
    else if (m.w != null || m.e != null) { if (!raum(L.P)) draw(); }
  };
  $('plan').addEventListener('pointerup', los(false)); $('plan').addEventListener('pointercancel', los(true));
  function planUi() {
    const R = S.racks, sec = (h, b) => `<section class="k3c"><h2>${h}</h2>${b}</section>`, r = R[L.rack];
    if (L.zug) return sec(t('Raum zeichnen', 'Draw the room', 'Dessiner la pièce'), `<p class="k3m" style="margin:4px 0 14px">${t('Zieh jede Wand als Linie, eine nach der anderen. Endest du beim ersten Punkt, ist der Raum fertig. Die Masse passt du danach genau an.', 'Drag each wall as a line, one after the other. End at the first point to finish the room. You can set exact lengths afterwards.', 'Trace chaque mur comme une ligne, l’un après l’autre. Termine au premier point pour fermer la pièce. Tu ajustes ensuite les longueurs exactes.')}</p>
      <div class="k3r">${btn(t('Linie zurück', 'Undo line', 'Annuler la ligne'), () => { L.zug.pop(); if (L.zug.length === 1) L.zug = []; plan(); ui(); }, 'g', L.zug.length ? '' : 'disabled')}${btn(t('Schliessen', 'Close room', 'Fermer'), () => fertig(L.zug), 'p g', L.zug.length > 2 ? '' : 'disabled')}</div>
      <div style="margin-top:14px"><span class="k3l">${t('Breite der Zeichenfläche', 'Width of the drawing area', 'Largeur du plan')}</span>${seg([[30, '3 m'], [60, '6 m'], [120, '12 m']], L.weite, k => { const f = k / L.weite; if (f < 1 && L.zug.some(q => q.x > k || q.z > k)) L.zug = []; L.weite = k; plan(); ui(); })}</div>`)
      + btn(t('Lieber Masse eingeben', 'Enter dimensions instead', 'Plutôt saisir les dimensions'), () => { neuerRaum(); say(''); draw(); oben(); }, '', 'style="flex:none"');
    if (L.raum) { const q = L.raum, set = k => v => { q[k] = v; plan(); ui(); };
      return `<section class="k3c"><p class="k3m">${t('Zuerst der Raum', 'First the room', 'D’abord la pièce')}</p><h2 class="pos">${t('Wie sieht dein Keller aus?', 'What does your cellar look like?', 'À quoi ressemble ta cave ?')}</h2>${kachel({ frei: [t('Eigene Form zeichnen', 'Draw your own shape', 'Dessiner sa propre forme'), STIFT], ...FORMEN }, q.form, k => { if (k === 'frei') return zeichnen(); const v = q.form; q.form = k; if (FORMEN[k][3]) [q.b, q.t] = FORMEN[k][3]; else if (FORMEN[v][3]) { q.b = 32; q.t = 25; } plan(); ui(); })}
        <div style="margin-top:12px">${feld(t('Breite', 'Width', 'Largeur'), q.b, 12, 200, set('b'), 1)}${feld(t('Tiefe', 'Depth', 'Profondeur'), q.t, 12, 200, set('t'), 1)}${feld(t('Höhe', 'Height', 'Hauteur'), q.h, 15, 60, set('h'), 1)}</div>
        <div class="k3r" style="margin-top:16px">${btn(R.length ? t('Übernehmen', 'Apply', 'Appliquer') : t('Weiter', 'Next', 'Suivant'), () => { if (raum(form(q), '', q.h) && !S.racks.length) stil(); }, 'p g')}</div><p class="k3m" style="margin-top:12px">${t('Gewölbe, Dachschräge und Wände wählst du danach unter «Decke und Stil».', 'You choose vaults, sloping ceilings and walls next, under «Ceiling and style».', 'Tu choisis ensuite la voûte, la pente du toit et les murs sous «Plafond et style».')}</p></section>${S.plan || R.length ? btn(t('Abbrechen', 'Cancel', 'Annuler'), () => { L.raum = null; draw(); }, '', 'style="flex:none"') : ''}`; }
    const rueck = k => () => change(z => { mitPlan(z); const q = z.racks[L.rack], w = foot(q), n = G2.steht(z.plan, q.pos, w), l = z.racks.filter(y => y !== q).map(y => ({ pos: y.pos, w: foot(y) })), o = n ? G2.anWand(G2.waende(z.plan)[n.i], n.t - k, w) : { ...q.pos, x: q.pos.x + Math.cos(q.pos.r) * k, z: q.pos.z - Math.sin(q.pos.r) * k }; if (G2.stoert(z.plan, l, o, w)) return false; q.pos = o; });
    const dreh = () => { if (!change(z => { mitPlan(z); const q = z.racks[L.rack], w = foot(q), l = z.racks.filter(y => y !== q).map(y => ({ pos: y.pos, w: foot(y) })), m = G2.mitte(q.pos, w); for (let i = 1; i < 4; i++) { const o = G2.ausMitte(m, q.pos.r + i * Math.PI / 2, w); if (!G2.stoert(z.plan, l, o, w)) { q.pos = o; return; } } return false; })) say(t('Zum Drehen ist hier zu wenig Platz. Zieh das Modul zuerst in den Raum.', 'Not enough space to rotate here. Drag the module into the room first.', 'Pas assez de place pour tourner ici. Glisse d’abord le module dans la pièce.')); };
    let h = r ? `<section class="k3c"><p class="k3m">${t('Gewählt', 'Selected', 'Sélection')}</p><h2 class="pos">${nameOf(r)}</h2><div class="k3r">${btn('‹', rueck(-1), 'i', `aria-label="${t('10 cm nach links', '10 cm to the left', '10 cm à gauche')}"`)}${btn('›', rueck(1), 'i', `aria-label="${t('10 cm nach rechts', '10 cm to the right', '10 cm à droite')}"`)}${btn(t('Drehen', 'Rotate', 'Tourner'), dreh, 'g')}${btn(t('Gestalten', 'Design', 'Aménager'), () => { S.cur = L.rack; S.mode = 'edit'; draw(); look(); oben(); }, 'g')}</div></section>`
      : `<p class="k3m">${R.length ? t('Zieh ein Regal an seinen Platz, an der Wand rastet es ein. Auch Wände und Ecken lassen sich ziehen.', 'Drag a rack to its place, it snaps to the wall. Walls and corners can be dragged too.', 'Glisse une étagère à sa place, elle s’aligne au mur. Les murs et les angles se déplacent aussi.') : t('Der Raum steht. Passe hier die Masse an und wähle dann Decke und Stil.', 'The room is ready. Adjust the dimensions here, then choose ceiling and style.', 'La pièce est prête. Adapte les dimensions ici, puis choisis le plafond et le style.')}</p>`;
    if (!R.length) h += btn(t('Weiter: Decke und Stil', 'Next: ceiling and style', 'Suivant : plafond et style'), stil, 'p', 'style="flex:none"'); else { if (R.length < 24) h += btn(t('Möbel hinzufügen', 'Add furniture', 'Ajouter un meuble'), () => neu(true), 'p', 'style="flex:none"'); h += btn(t('Decke und Stil', 'Ceiling and style', 'Plafond et style'), stil, '', 'style="flex:none"'); }
    h += sec(t('Wände in Metern', 'Walls in metres', 'Murs en mètres'), `${G2.waende(L.P).map((v, i) => { const l = k => { L.wand = i; raum(G2.wandLaenge(L.P, i, k)); }; return `<div class="k3e"><b>${i + 1}</b><input class="k3f" inputmode="decimal" data-l="${i}" value="${meter(v.l)}" aria-label="${t('Wand', 'Wall', 'Mur')} ${i + 1}">${btn('−', () => l(v.l - 1), 'i', `aria-label="${t('Wand', 'Wall', 'Mur')} ${i + 1}: −10 cm"`)}${btn('+', () => l(v.l + 1), 'i', `aria-label="${t('Wand', 'Wall', 'Mur')} ${i + 1}: +10 cm"`)}</div>`; }).join('')}<div style="margin-top:12px">${feld(t('Raumhöhe', 'Room height', 'Hauteur de la pièce'), S.hoch || RH, 15, 60, v => change(z => { mitPlan(z); z.hoch = v; }), 1)}</div><div style="margin-top:12px">${btn(t('Anderer Raum', 'Different room', 'Autre pièce'), () => { neuerRaum(); say(''); draw(); oben(); }, 'full')}</div>`);
    if (hist.length) h += btn(t('Letzte Änderung zurück', 'Undo last change', 'Annuler la dernière modification'), undo, '', 'style="flex:none"');
    return h;
  }

  const acts = {}; let ai; const on = f => { acts[++ai] = f; return `type="button" data-a="${ai}"`; }, dot = id => `<i class="k3d" style="background:${FARBE[W[id][2]][0]}"></i>`;
  const art = id => T3(TYPE[W[id][2]].l), meta = id => [W[id][1], art(id)].filter(Boolean).join(', '), btn = (s, f, c = '', at = '') => `<button class="k3b ${c}" ${at} ${on(f)}>${s}</button>`;
  const swat = (l, cur, f) => `<div class="k3a">${Object.entries(l).map(([k, v]) => `<button aria-pressed="${k === cur}" ${on(() => f(k))}><i style="background:${v[2] || v[1]}"></i>${v[0]}</button>`).join('')}</div>`;
  const seg = (l, cur, f) => `<div class="k3s">${l.map(([k, n]) => `<button aria-pressed="${k === cur}" ${on(() => f(k))}>${n}</button>`).join('')}</div>`;
  /* ---------- Möbel in Schritten aufbauen ---------- Art, Masse, Inhalt, Anordnung. N.r steht als Entwurf im Raum und wird erst am Schluss gespeichert */
  const RAND = { kuehl: [.8, .85, .15], frei: [.1, 0, .15] }, rand = m => RAND[m] || [.25, PL, .15]; // so viel ist das Möbel aussen grösser: Breite, Höhe, Tiefe
  const aussen = r => { const e = dims(r), [a, b, c] = rand(r.mat); return { b: e.W + a, h: e.top + b, t: e.t + c }; };
  const svg = s => `<svg viewBox="0 0 48 48" aria-hidden="true">${s}</svg>`, gitter = (a, b, w, h, n, m, f) => Array.from({ length: n * m }, (_, i) => `<circle cx="${a + (i % n + .5) * w / n}" cy="${b + ((i / n | 0) + .5) * h / m}" r="${Math.min(w / n, h / m) * .34}" fill="${f}"/>`).join('');
  const ARTEN = {
    regal: [t('Regal', 'Rack', 'Étagère'), t('Für einzelne Flaschen, liegend oder stehend', 'For single bottles, lying or standing', 'Pour des bouteilles, couchées ou debout'), svg('<path fill="#54341f" d="M6 4h36v40H6z"/><path fill="#d9b98c" d="M9 7h30v34H9z"/>' + gitter(9, 7, 30, 34, 3, 4, '#a32a3c')), { b: 10, h: 18, t: 3.6 }],
    stufen: [t('Stufenregal', 'Stepped rack', 'Étagère en escalier'), t('Als Treppe oder Dreieck, passt sich der Dachschräge an', 'As steps or a triangle, fits a sloping ceiling', 'En escalier ou en triangle, suit la pente du toit'), svg('<path fill="#54341f" d="M4 44V32h10V20h10V9h20v35z"/><path fill="#d9b98c" d="M7 41v-6h34v6zM17 32v-9h24v9zM27 20v-8h14v8z"/>' + [[12, 38], [20, 38], [28, 38], [36, 38], [22, 27.500], [30, 27.500], [37, 27.500], [31, 16], [37, 16]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#a32a3c"/>`).join('')), { b: 14, h: 20, t: 3.6 }],
    kuehl: [t('Weinkühlschrank', 'Wine fridge', 'Cave réfrigérée'), t('Mit Tablaren und Glastür', 'With shelves and a glass door', 'Avec clayettes et porte vitrée'), svg('<path fill="#15171a" d="M10 3h28v42H10z"/><path fill="#dbe9ee" d="M13 7h22v34H13z"/>' + gitter(13, 7, 22, 34, 3, 4, '#6c7a2e')), { b: 6, h: 12.5, t: 3.6 }],
    kregal: [t('Regal für Kartons', 'Rack for cases', 'Étagère à cartons'), t('Breite Böden für ganze Kartons', 'Wide shelves for whole cases', 'Tablettes larges pour cartons entiers'), svg('<path fill="#33363b" d="M5 4h3v40H5zM40 4h3v40h-3zM5 14h38v2H5zM5 28h38v2H5zM5 42h38v2H5z"/><path fill="#c69c6a" d="M10 5h12v9H10zM25 5h12v9H25zM10 19h12v9H10zM25 19h12v9H25zM10 33h12v9H10z"/>'), { b: 9, h: 14, t: 3.6 }],
    karton: [t('Kartons', 'Cases', 'Cartons'), t('Direkt am Boden gestapelt', 'Stacked on the floor', 'Empilés au sol'), svg('<path fill="#c69c6a" d="M5 26h18v18H5zM25 26h18v18H25zM15 6h18v18H15z"/><path fill="#a77f50" d="M12 26h4v7h-4zM32 26h4v7h-4zM22 6h4v7h-4z"/>'), null]
  };
  const mu = s => svg('<path fill="#5b4128" d="M4 4h40v40H4z"/>' + s), kr = (x, y) => `<circle cx="${x}" cy="${y}" r="6" fill="#a32a3c"/>`, vier = f => [[14, 14], [34, 14], [14, 34], [34, 34]].map(f).join('');
  const MUSTER = {
    liege: [t('Gerade Kacheln', 'Straight tiles', 'Cases droites'), mu('<path stroke="#c9a274" stroke-width="3" d="M24 4v40M4 24h40"/>' + vier(([x, y]) => kr(x, y)))],
    schraeg: [t('Schräge Kacheln', 'Slanted tiles', 'Cases en biais'), mu(vier(([x, y]) => `<path fill="none" stroke="#c9a274" stroke-width="2.5" d="M${x} ${y - 10}l10 10-10 10-10-10z"/>` + kr(x, y)))],
    raute: [t('Grosse Rauten', 'Large diamonds', 'Grands losanges'), mu('<path fill="none" stroke="#c9a274" stroke-width="3" d="M24 4l20 20-20 20L4 24z"/>' + [[24, 13], [13, 24], [35, 24], [24, 35]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="#a32a3c"/>`).join(''))],
    offen: [t('Offene Böden', 'Open shelves', 'Tablettes ouvertes'), mu('<path stroke="#c9a274" stroke-width="3" d="M4 24h40M4 43h40"/>' + [11, 24, 37].map(x => kr(x, 16) + kr(x, 35)).join(''))]
  };
  const umr = d => svg(`<path fill="#54341f" stroke="#54341f" stroke-width="3" stroke-linejoin="round" d="${d}"/>`), BAUART = { g: [t('Gerade', 'Straight', 'Droite'), umr('M8 6h32v37H8z')], t: [t('Treppe', 'Steps', 'Escalier'), umr('M6 43V33h9V24h9v-9h9V6h9v37z')], d: [t('Dreieck', 'Triangle', 'Triangle'), umr('M6 43v-8L42 6v37z')] };
  let zahlen = []; const cm = v => String(Math.round(v * 10));
  /** Zahlenfeld mit − und +. Werte in Einheiten zu 10 cm, Anzeige in m oder cm */
  const feld = (name, v, min, max, set, m) => { const i = zahlen.length, lim = x => Math.min(max, Math.max(min, x)), st = m ? 1 : .5; zahlen.push(s => { const x = parseFloat(String(s).replace(',', '.')) * (m ? 10 : .1); if (Number.isFinite(x)) set(lim(x)); else ui(); });
    return `<div class="k3e k3z"><label for="k3z${i}">${name}</label><input class="k3f" id="k3z${i}" data-z="${i}" inputmode="decimal" value="${m ? meter(v) : cm(v)}"><span>${m ? 'm' : 'cm'}</span>${btn('−', () => set(lim(Math.ceil(v / st - .01) * st - st)), 'i', `aria-label="${name}: ${t('kleiner', 'smaller', 'plus petit')}"${v <= min + .01 ? ' disabled' : ''}`)}${btn('+', () => set(lim(Math.floor(v / st + .01) * st + st)), 'i', `aria-label="${name}: ${t('grösser', 'larger', 'plus grand')}"${v >= max - .01 ? ' disabled' : ''}`)}</div>`; };
  const zaehl = (name, v, min, max, set) => `<div class="k3e k3z"><span>${name}</span><b>${v}</b>${btn('−', () => set(v - 1), 'i', `aria-label="${name}: ${t('weniger', 'fewer', 'moins')}"${v <= min ? ' disabled' : ''}`)}${btn('+', () => set(v + 1), 'i', `aria-label="${name}: ${t('mehr', 'more', 'plus')}"${v >= max ? ' disabled' : ''}`)}</div>`;
  const kachel = (l, cur, f, c = '') => `<div class="k3k ${c}">${Object.entries(l).map(([k, v]) => `<button aria-pressed="${k === cur}" ${on(() => f(k))}>${v[1]}<span>${v[0]}</span></button>`).join('')}</div>`;

  /* ---------- Decke und Stil ---------- */
  const profil = (d, f, x = '') => svg(`<path fill="${f}" d="${d}"/>${x}`), dunkel = d => `<path fill="none" stroke="#3a2a1c" stroke-width="2.5" d="${d}"/>`;
  const DECKEN = { flach: [t('Flach', 'Flat', 'Plat'), profil('M5 9h38v34H5z', 'currentColor')], tonne: [t('Tonnengewölbe', 'Barrel vault', 'Voûte en berceau'), profil('M5 43V27a19 20 0 0 1 38 0v16z', 'currentColor')], kreuz: [t('Kreuzgewölbe', 'Groin vault', 'Voûte d’arêtes'), profil('M5 43V27a19 20 0 0 1 38 0v16z', 'currentColor', '<path fill="none" stroke="var(--card)" stroke-width="2.5" d="M5 28Q24 -2 43 43M43 28Q24 -2 5 43"/>')], kuppel: [t('Kuppel', 'Dome', 'Coupole'), profil('M5 43V28h2a17 20 0 0 1 34 0h2v15z', 'currentColor')], schraeg: [t('Dachschräge', 'Sloping ceiling', 'Sous-pente'), profil('M5 43V31L31 7h12v36z', 'currentColor')], sattel: [t('Zwei Schrägen', 'Two slopes', 'Deux pentes'), profil('M5 43V30L19 7h10l14 23v13z', 'currentColor')] };
  const bild2 = (d, wand, boden, x) => svg(`<path fill="${wand}" d="${d}"/><path fill="${boden}" d="M5 38h38v5H5z"/>${x || ''}`), T1 = 'M5 40V27a19 20 0 0 1 38 0v13z', G1 = 'M5 40V30L19 7h10l14 23v10z';
  const STILE = { // Name, Bild, Wand, Boden, Decke
    gewoelbe: [t('Gewölbekeller', 'Vaulted cellar', 'Cave voûtée'), bild2(T1, '#b5a78e', '#8d7f6a', dunkel('M10 38V28a14 15 0 0 1 28 0v10')), 'natur', 'platten', 'tonne'], ziegel: [t('Ziegelgewölbe', 'Brick vault', 'Voûte en brique'), bild2(T1, '#a3694f', '#8d7f6a', dunkel('M5 28Q24 -2 43 38M43 28Q24 -2 5 38')), 'stein', 'platten', 'kreuz'], turm: [t('Turmkeller', 'Tower cellar', 'Cave de tour'), bild2('M5 40V28h2a17 20 0 0 1 34 0h2v12z', '#b5a78e', '#8d7f6a'), 'natur', 'platten', 'kuppel'],
    dach: [t('Dachboden', 'Attic', 'Combles'), bild2(G1, '#e6e0d6', '#8a5f3c', dunkel('M5 30L19 7h10l14 23')), 'putz', 'dielen', 'sattel'], treppe: [t('Unter der Treppe', 'Under the stairs', 'Sous l’escalier'), bild2('M5 40V34L40 7h3v33z', '#e6e0d6', '#8f8a83', dunkel('M5 34h6v-5h6v-5h6v-5h6v-5h6v-5h8')), 'putz', 'beton', 'schraeg', b => ({ k: 6, l: b.w })],
    stube: [t('Holzstube', 'Wood-panelled room', 'Carnotzet en bois'), bild2('M5 9h38v31H5z', '#b98d5f', '#8a5f3c', '<path stroke="#7c5330" stroke-width="1.5" d="M13 9v29M21 9v29M29 9v29M37 9v29"/>'), 'holz', 'dielen', 'flach'], modern: [t('Moderner Weinraum', 'Modern wine room', 'Cave moderne'), bild2('M5 9h38v31H5z', '#34393b', '#6a6763', '<path stroke="#ffd9a0" stroke-width="2" d="M9 13h30"/>'), 'nacht', 'beton', 'flach'], beton: [t('Betonkeller', 'Concrete cellar', 'Cave en béton'), bild2('M5 9h38v31H5z', '#a9a59e', '#8f8a83'), 'beton', 'beton', 'flach'] };
  function vorgabe(a, b, H) { const r = Math.round, w = b.w; return { a, d: 0, k: Math.max(3, r(H * { tonne: .42, kreuz: .4, kuppel: .5, schraeg: .4, sattel: .4 }[a])), l: Math.max(2, r(w * (a === 'schraeg' ? .6 : .42))) }; }
  function deckeSetzen(fn, extra, msg) { // fn bekommt die Decke und gibt die neue zurück
    if (!change(z => { const neu = fn(z); if (neu) { mitPlan(z); z.hoch = z.hoch || Math.max(23, Math.ceil(RH)); z.decke = neu(z); } else if (neu === null) z.decke = null; }, msg, extra)) return; if (N) return; const eng = S.plan && S.decke ? S.racks.filter(r => !foot(r).ok(r.pos)) : []; if (eng.length) say(t(`${eng[0].name || 'Ein Möbel'} passt nicht unter diese Decke.`, `${eng[0].name || 'One piece'} does not fit under this ceiling.`, `${eng[0].name || 'Un meuble'} ne passe pas sous ce plafond.`), [t('Rückgängig', 'Undo', 'Annuler'), undo]); }
  function stil() { weg(); clr(); say(''); L.zug = L.raum = null; S.sel = S.hold = null; S.cur = -1; S.mode = 'stil'; S.q = $('suche').value = ''; draw(); look(-1, true); oben(); }
  function stilUi() {
    const D = S.decke, a = D?.a || 'flach', cur = Object.keys(STILE).find(k => STILE[k][2] === S.room && STILE[k][3] === S.boden && STILE[k][4] === a), rahm = z => G2.rahmen(z.plan), art = (k, f) => k === 'flach' ? null : z => { const b = rahm(z), v = vorgabe(k, b, z.hoch); return { ...v, ...(f ? f(b) : {}) }; };
    const setze = k => v => deckeSetzen(() => z => ({ ...z.decke, [k]: v })), H = S.hoch || RH, sp = D && S.plan ? (b => D.a === 'schraeg' ? D.d % 2 ? b.h : b.w : (D.d % 2 ? b.h : b.w) / 2)(G2.rahmen(S.plan)) : 0;
    let h = `<section class="k3c"><p class="k3m">${t('Decke und Stil', 'Ceiling and style', 'Plafond et style')}</p><h2 class="pos">${t('Wie soll dein Keller wirken?', 'What should your cellar feel like?', 'Quelle ambiance pour ta cave ?')}</h2>${kachel(STILE, cur, k => { const [, , room, boden, d, f] = STILE[k]; deckeSetzen(z => { z.boden = boden; return art(d, f); }, { room }); look(); }, 'b')}</section>
      <section class="k3c"><h2 style="margin-bottom:10px">${t('Decke', 'Ceiling', 'Plafond')}</h2>${kachel(DECKEN, a, k => { deckeSetzen(() => art(k)); look(); }, 'b')}`;
    if (D) { const zwei = D.a === 'tonne' || D.a === 'sattel', li = t('Links', 'Left', 'Gauche'), hi = t('Hinten', 'Back', 'Fond'), re = t('Rechts', 'Right', 'Droite'), vo = t('Vorne', 'Front', 'Avant');
      if (zwei) h += `<div style="margin-top:14px"><span class="k3l">${t('Verläuft', 'Runs', 'Orientation')}</span>${seg([[0, t('Nach hinten', 'Front to back', 'Vers le fond')], [1, t('Von links nach rechts', 'Left to right', 'De gauche à droite')]], D.d % 2, d => deckeSetzen(() => z => { const b = rahm(z); return { ...z.decke, d, l: Math.min(D.l, Math.floor((d ? b.h : b.w) / 2)) }; }))}</div>`;
      if (D.a === 'schraeg') h += `<div style="margin-top:14px"><span class="k3l">${t('Niedrige Seite', 'Low side', 'Côté bas')}</span>${seg([[0, li], [1, hi], [2, re], [3, vo]], D.d, d => deckeSetzen(() => z => { const b = rahm(z); return { ...z.decke, d, l: Math.min(D.l, d % 2 ? b.h : b.w) }; }))}</div>`;
      h += `<div style="margin-top:12px">${feld(t('Höhe an der Wand', 'Height at the wall', 'Hauteur au mur'), Math.min(D.k, H), 1, H - 1, setze('k'), 1)}${D.a === 'schraeg' || D.a === 'sattel' ? feld(t('Breite der Schräge', 'Width of the slope', 'Largeur de la pente'), Math.min(D.l, sp), 2, sp, setze('l'), 1) : ''}`;
    } else h += '<div style="margin-top:12px">';
    h += `${feld(D ? t('Höchster Punkt', 'Highest point', 'Point le plus haut') : t('Raumhöhe', 'Room height', 'Hauteur de la pièce'), H, 15, 60, v => { change(z => { mitPlan(z); z.hoch = v; if (z.decke) z.decke.k = Math.min(z.decke.k, v - 1); }); look(); }, 1)}</div></section>
      <section class="k3c k3g"><div><span class="k3l">${t('Wände', 'Walls', 'Murs')}</span>${swat(RAUM, S.room, k => change(() => {}, '', { room: k }))}</div><div><span class="k3l">${t('Boden', 'Floor', 'Sol')}</span>${swat(BODEN, S.boden, k => change(z => { z.boden = k; }))}</div></section>
      <div class="k3r" style="flex:none">${btn(t('Grundriss', 'Floor plan', 'Plan'), planStart, 'g')}${S.racks.length ? btn(t('Fertig', 'Done', 'Terminé'), () => goTo(-1), 'p g') : btn(t('Weiter: Möbel', 'Next: furniture', 'Suivant : meubles'), () => neu(), 'p g')}</div>`;
    return h;
  }

  const weg = () => { if (!N) return; S.racks = N.basis; N = null; S.cur = -1; };
  function neu(imPlan) { weg(); clr(); say(''); L.zug = L.raum = null; S.sel = S.hold = null; S.cur = -1; S.mode = 'new'; N = { i: 1, basis: S.racks, imPlan }; draw(); look(); oben(); }
  const liegt = () => N.art === 'regal' ? N.muster : N.art === 'kuehl' ? 'liege' : N.karton;
  const unten = () => Math.ceil((PL + 3 * TH + K[liegtS()][4]) * 10) / 10, liegtS = () => N.lage === 's' ? 'steh' : N.muster; // niedrigste Seite, die noch eine Reihe fasst
  const reihen = n => { const k = liegtS(); return G2.stufen(n, N.h - PL - TH, Math.min(N.h2, N.h - .1) - PL - TH, K[k][4] + TH, TH); };
  /** Stufenregal an die Decke anpassen: Platz mit dem grössten Gefälle suchen und beide Höhen ablesen */
  function anpassen() {
    const min = unten(); N.passt = false; if (S.plan && DK) { const w = N.b, t = N.t, B = N.basis.map(q => ({ pos: q.pos, w: { ...foot(q), ok: null } })); let best = null, top = 10;
      for (const v of G2.waende(S.plan)) for (let s = w / 2; s <= v.l - w / 2 + .01; s += .5) { const o = G2.anWand(v, s, w); if (G2.stoert(S.plan, B, o, { w, t })) continue; const [l, m, r] = [-w / 2, 0, w / 2].map(x => Math.min(DK(G2.amRegal(o, x, 0)), DK(G2.amRegal(o, x, t))) - .3);
        for (const [al, hi, lo, seite] of [['r', r, l, l], ['l', l, r, r], ['m', m, Math.min(l, r), Math.max(l, r)]]) { if ((N.seite && al !== N.al) || lo < min) continue; const h = Math.min(hi, 24), k = (h - seite) * 10 - lo; if (h - seite > 1 && k > top) { top = k; best = { al, h, h2: lo, pos: o }; } } }
      if (best) { Object.assign(N, best, { h: Math.floor(best.h * 10) / 10, h2: Math.floor(best.h2 * 10) / 10, passt: true }); return; } }
    N.pos = null; N.h = ARTEN.stufen[3].h; if (S.hoch) N.h = Math.min(N.h, S.hoch); N.h2 = Math.max(min, Math.round(N.h * .3));
  }
  function grenzen() { // so viel passt in die gewählten Masse
    if (N.art === 'karton') return { n: 6, r: 6 }; const [a, h0] = rand(N.mat), k = liegt(), steh = N.lage === 's' ? 'steh' : k, obenauf = N.lage === 'o' ? K.steh[4] + TH : 0, H = N.h - h0 - TH - obenauf;
    return { n: Math.max(1, Math.min(K[steh][5], Math.floor((N.b - a) / K[steh][3] + .01))), r: N.f ? Math.max(1, reihen(Math.max(1, Math.min(N.n || 99, K[steh][5], Math.floor((N.b - a) / K[steh][3] + .01)))).length) : Math.max(1, Math.min(20, Math.floor(H / (K[steh][4] + TH) + .01) + (obenauf ? 1 : 0))) };
  }
  function entwurf(voll) { // Möbel aus den Angaben bauen und in den Raum stellen
    if (N.f && voll) { raumFuer(S); if (N.an) anpassen(); else N.h2 = Math.min(N.h - .5, Math.max(unten(), N.h2)); } const g = grenzen(), k = liegt(); if (voll) { N.n = N.art === 'karton' ? N.n || 2 : g.n; N.r2 = N.art === 'karton' ? N.r2 || 2 : g.r; } N.n = Math.min(N.n, g.n); N.r2 = Math.min(N.r2, g.r);
    const kinds = Array.from({ length: N.r2 }, (_, i) => N.lage === 's' || (N.lage === 'o' && !i) ? 'steh' : k), [a, h0, c] = rand(N.mat), r = { name: N.name, mat: N.mat, al: 'm', wall: N.wand, rows: kinds.map(q => { const m = q === 'steh' && N.lage === 'o' ? Math.max(1, Math.min(K.steh[5], Math.floor((N.b - a) / K.steh[3] + .01))) : N.n, w = row(q, m); if (N.z > 1 && q[0] !== 'k') w.z = N.z; return w; }) };
    if (N.f) { const l = reihen(N.n).slice(0, N.r2), q = liegtS(); r.rows = (l.length ? l : [N.n]).reverse().map(m => { const w = row(q, m); if (N.z > 1) w.z = N.z; return w; }); Object.assign(r, { f: N.f, al: N.al, h2: N.h2 - h0 }); }
    if (N.art !== 'karton') { Object.assign(r, { b: N.b - a, h: N.h - h0, t: N.t - c }); N.t = Math.max(N.t, dims(r).t + c); r.t = N.t - c; }
    if (S.plan) r.pos = G2.richte(S.plan, N.basis.map(q => ({ pos: q.pos, w: foot(q) })), N.pos, foot(r)), N.pos = r.pos; S.racks = N.basis.concat(r); S.cur = N.basis.length;
  }
  const zeichne = voll => { entwurf(voll); draw(); look(); };
  function waehle(wahl) { const art = wahl === 'stufen' ? 'regal' : wahl, v = ARTEN[wahl][3] || {}, mat = { regal: 'nuss', kuehl: 'kuehl', kregal: 'stahl', karton: 'frei' }[art], B = N.basis; Object.assign(N, { art, ...v, mat, f: wahl === 'stufen' ? 't' : '', al: 'r', h2: 6, an: true, seite: false, muster: 'liege', lage: 'l', karton: 'klieg', z: 1, n: 0, r2: 0, pos: null, i: art === 'karton' ? 3 : 2, ...namen(mat, B) }); if (S.hoch && N.h > S.hoch) N.h = S.hoch; zeichne(true); oben(); }
  const namen = (mat, R) => { const nm = (mat === 'kuehl' ? t('Kühlschrank', 'Fridge', 'Cave') : mat === 'frei' ? t('Kartons', 'Cases', 'Cartons') : t('Regal', 'Rack', 'Étagère')) + ' '; let i = 0; while (i < 25 && R.some(r => r.name === nm + ABC[i])) i++; return { name: nm + ABC[i], wand: R.filter(r => r.wall === 'h').length < 2 ? 'h' : R.some(r => r.wall === 'r') ? 'l' : 'r' }; };
  function fertigBau() { const { r, basis, imPlan } = { r: S.racks.at(-1), basis: N.basis, imPlan: N.imPlan }, i = basis.length; N = null; S.racks = basis; if (imPlan) L.rack = i; change(z => { z.racks.push(r); }, t(`${r.name} aufgestellt`, `${r.name} set up`, `${r.name} installé`), imPlan && S.plan ? { cur: -1, sel: null, mode: 'plan' } : { cur: i, sel: null, mode: 'view' }); look(); oben(); if (S.plan && G2.stoert(S.plan, S.racks.filter((_, j) => j !== i).map(q => ({ pos: q.pos, w: foot(q) })), S.racks[i].pos, foot(S.racks[i]))) say(t('Dafür ist im Raum kein Platz mehr frei. Vergrössere den Raum oder mach das Möbel schmaler.', 'There is no space left for this. Enlarge the room or make the furniture narrower.', 'Il n’y a plus de place. Agrandis la pièce ou réduis le meuble.'), [t('Rückgängig', 'Undo', 'Annuler'), undo]); }
  function bauUi() {
    const kopf = (i, n, h, x) => `<section class="k3c"><p class="k3m">${t(`Schritt ${i} von ${n}`, `Step ${i} of ${n}`, `Étape ${i} sur ${n}`)}</p><h2 class="pos">${h}</h2>${x ? `<p class="k3m">${x}</p>` : ''}`;
    if (N.i === 1) return kopf(1, 4, t('Was stellst du auf?', 'What are you setting up?', 'Que veux-tu installer ?')) + Object.entries(ARTEN).map(([k, v]) => `<button class="k3i k3art" ${on(() => waehle(k))}>${v[2]}<span><b>${v[0]}</b><small>${v[1]}</small></span></button>`).join('') + `</section>${btn(t('Abbrechen', 'Cancel', 'Annuler'), () => { const p = N.imPlan || !N.basis.length; weg(); S.mode = p ? 'plan' : 'view'; draw(); look(); }, '', 'style="flex:none"')}
      <section class="k3c"><h2>${t('Oder eine fertige Vorlage', 'Or a ready-made template', 'Ou un modèle prêt')}</h2>${TPL.map(q => `<button class="k3i" ${on(() => { const p = N.imPlan && S.plan; weg(); stell(q, p); })}><span><b>${q[0]}</b><small>${q[1]}</small></span><em>${t('Aufstellen', 'Set up', 'Installer')}</em></button>`).join('')}</section>`;
    const r = S.racks.at(-1), g = grenzen(), muster = N.art === 'regal' && N.lage !== 's', letzte = N.art === 'karton' ? 2 : muster ? 4 : 3, nr = N.art === 'karton' ? 2 : N.i, platz = r.rows.reduce((a, w) => a + w.s.length * cap(w), 0), set = (k, voll) => v => { N[k] = v; zeichne(voll); };
    const summe = `<p style="margin:12px 0 0;font-weight:600">${t(`Platz für ${cnt(platz)}`, `Room for ${cnt(platz)}`, `Place pour ${cnt(platz)}`)}</p>`, ende = nr >= letzte;
    const mat = N.art === 'regal' || N.art === 'kregal' ? `<div style="margin-top:14px"><span class="k3l">${t('Material', 'Material', 'Matériau')}</span>${swat(Object.fromEntries(Object.entries(MAT).filter(([k]) => !['kuehl', 'frei'].includes(k))), N.mat, set('mat'))}</div>` : '';
    let h = '';
    const eng = S.plan && DK && !foot(r).ok(r.pos) ? `<p class="k3m" style="margin-top:10px;color:var(--bad)">${t('Stösst hier an die Decke. Mach es niedriger oder schmaler.', 'Hits the ceiling here. Make it lower or narrower.', 'Touche le plafond ici. Réduis la hauteur ou la largeur.')}</p>` : '';
    if (N.i === 2) h = kopf(2, letzte, t('Wie gross ist es?', 'How big is it?', 'Quelle taille ?'), t('Aussenmasse', 'Outer dimensions', 'Dimensions extérieures')) + (N.art !== 'regal' ? '' : `<div style="margin:12px 0">${kachel(BAUART, N.f || 'g', k => { const vor = !!N.f; N.f = k === 'g' ? '' : k; if (N.f && N.lage === 'o') N.lage = 'l'; if (N.f && !vor) { N.an = true; N.b = Math.max(N.b, 14); } if (!N.f && vor) { Object.assign(N, ARTEN.regal[3]); if (S.hoch) N.h = Math.min(N.h, S.hoch); N.pos = null; } zeichne(true); })}</div>`)
      + (N.f ? `<div style="margin-bottom:6px"><span class="k3l">${t('Hohe Seite', 'High side', 'Côté haut')}</span>${seg([['l', t('Links', 'Left', 'À gauche')], ['m', t('Mitte', 'Centre', 'Au milieu')], ['r', t('Rechts', 'Right', 'À droite')]], N.al, v => { N.al = v; N.seite = true; if (S.decke) N.an = true; zeichne(true); })}</div>` : '') + feld(t('Breite', 'Width', 'Largeur'), N.b, 3.5, 34, set('b', true)) + feld(N.f ? t('Höhe hoch', 'Height, high side', 'Hauteur, côté haut') : t('Höhe', 'Height', 'Hauteur'), N.h, N.art === 'kuehl' ? 4 : 5, Math.max(5, S.hoch || 30), v => { N.an = false; N.passt = false; set('h', true)(v); }) + (N.f ? feld(t('Höhe niedrig', 'Height, low side', 'Hauteur, côté bas'), N.h2, unten(), N.h - .5, v => { N.an = false; N.passt = false; set('h2', true)(v); }) : '') + feld(t('Tiefe', 'Depth', 'Profondeur'), N.t, 3.55, 14, set('t', !!N.f)) + (N.f && N.passt ? `<p style="margin-top:10px;font-weight:600">${t('An deine Decke angepasst.', 'Fitted to your ceiling.', 'Adaptée à ton plafond.')}</p>` : N.f && S.decke && !N.an ? `<div style="margin-top:10px">${btn(t('An die Decke anpassen', 'Fit to the ceiling', 'Adapter au plafond'), () => { N.an = true; zeichne(true); }, 'full')}</div>` : '') + eng;
    if (N.i === 3) {
      const neben = t('Nebeneinander', 'Side by side', 'Côte à côte'), ueber = t('Reihen übereinander', 'Rows on top of each other', 'Rangées superposées'), k = N.art === 'karton' || N.art === 'kregal';
      h = kopf(nr, letzte, k ? t('Wie viele Kartons?', 'How many cases?', 'Combien de cartons ?') : t('Was kommt hinein?', 'What goes inside?', 'Que contient-il ?')) + (k ? `<div style="margin:12px 0 6px">${seg([['klieg', t('Kartons liegen', 'On their side', 'Couchés')], ['ksteh', t('Kartons stehen', 'Upright', 'Debout')]], N.karton, set('karton', N.art === 'kregal'))}</div>` : N.art === 'regal' ? `<div style="margin:12px 0 6px">${seg([['l', t('Liegend', 'Lying', 'Couché')], ...(N.f ? [] : [['o', t('Oben stehend', 'Top standing', 'Haut debout')]]), ['s', t('Stehend', 'Standing', 'Debout')]], N.lage, set('lage', true))}</div>` : '')
        + zaehl(N.f ? t('Flaschen in der untersten Reihe', 'Bottles in the bottom row', 'Bouteilles dans la rangée du bas') : neben, N.n, 1, g.n, set('n')) + zaehl(ueber, N.r2, N.lage === 'o' ? 2 : 1, g.r, set('r2')) + (k ? '' : zaehl(t('Hintereinander', 'One behind another', 'L’une derrière l’autre'), N.z, 1, 4, v => { const vor = N.t; N.z = v; if (v === 1) N.t = Math.min(N.t, 3.6); zeichne(!!N.f && N.an); if (N.t > vor + .01) say(t(`Tiefe jetzt ${cm(N.t)} cm`, `Depth now ${cm(N.t)} cm`, `Profondeur : ${cm(N.t)} cm`)); }))
        + (N.art !== 'karton' && (N.n >= g.n || N.r2 >= g.r) ? `<p class="k3m" style="margin-top:8px">${t('Mehr passt bei diesen Massen nicht hinein.', 'No more fits at this size.', 'Rien de plus ne rentre avec ces dimensions.')}</p>` : '') + summe + (ende ? mat : '') + eng;
    }
    if (N.i === 4) h = kopf(4, 4, t('Wie sind die Fächer angeordnet?', 'How are the slots arranged?', 'Comment sont disposés les casiers ?')) + `<div style="margin-top:12px">${kachel(MUSTER, N.muster, set('muster', true))}</div>` + summe + mat;
    return h + `<div class="k3r" style="margin-top:16px">${btn(t('Zurück', 'Back', 'Retour'), () => { if (N.i === 2 || N.art === 'karton') { const { basis, imPlan } = N; N = { i: 1, basis, imPlan }; S.racks = basis; S.cur = -1; draw(); look(); } else { N.i--; say(''); draw(); } oben(); }, 'g')}${ende ? btn(t('Fertig', 'Done', 'Terminé'), fertigBau, 'p g') : btn(t('Weiter', 'Next', 'Suivant'), () => { N.i++; say(''); draw(); oben(); }, 'p g')}</div></section>`;
  }

  const nameOf = r => esc(r.name || t('Ohne Name', 'Unnamed', 'Sans nom'));
  function ui() {
    ai = 0; zahlen = []; for (const k in acts) delete acts[k]; const R = S.racks, r = R[S.cur], ed = S.mode === 'edit'; let h = '';
    const cs = PROFILE.cellars, cel = $('cel'); if (cel.dataset.c !== cid) { cel.dataset.c = cid; cel.innerHTML = cs.length > 1 ? `<select class="k3f" id="k3cs" aria-label="${t('Keller', 'Cellar', 'Cave')}">${cs.map(c => `<option value="${esc(c.id)}"${c.id === cid ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : `<h1>${esc(cs[0].name)}</h1>`; const s = $('cs'); if (s) s.onchange = () => { if (saveT) speichern(); lade(s.value); clr(); say(''); $('suche').value = ''; draw(); look(-1, true); }; }
    const top = $('top'), sx = top.scrollLeft;
    top.innerHTML = !R.length || N ? '' : `<button class="k3t" aria-pressed="${S.cur < 0 && !['new', 'plan', 'stil'].includes(S.mode)}" ${on(() => goTo(-1))}>${t('Ganzer Raum', 'Whole room', 'Toute la pièce')}<small>${cnt(R.reduce((a, q) => a + q.rows.flatMap(w => w.s).reduce((n, s) => n + s.b.length, 0), 0))}</small></button><button class="k3t" aria-pressed="${S.mode === 'plan'}" ${on(planStart)}>${t('Grundriss', 'Floor plan', 'Plan')}<small>${t('Raum, Module', 'Room, modules', 'Pièce, modules')}</small></button>` + R.map((q, i) => { let c = 0, n = 0; q.rows.forEach(w => w.s.forEach(s => { if (!s.off) c += cap(w); n += s.b.length; })); return `<button class="k3t" aria-pressed="${i === S.cur}" ${on(() => goTo(i))}><span>${nameOf(q)}</span><small>${t(`${n} belegt, ${c - n} frei`, `${n} used, ${c - n} free`, `${n} occupés, ${c - n} libres`)}</small></button>`; }).join('') + (R.length < 24 ? `<button class="k3t" aria-pressed="${S.mode === 'new'}" ${on(() => neu())}>+ ${t('Neu', 'New', 'Nouveau')}<small>${t('Regal, Box …', 'Rack, case …', 'Étagère, carton …')}</small></button>` : '');
    top.scrollLeft = sx; const cur = top.querySelector('[aria-pressed=true]'); if (cur && (cur.offsetLeft < sx || cur.offsetLeft + cur.offsetWidth > sx + top.clientWidth)) top.scrollLeft = cur.offsetLeft - 12;
    d.querySelector('.k3h').hidden = !!N || !!L.raum || !!L.zug; $('edit').hidden = !R.length || !!N || !!L.raum || !!L.zug; $('edit').textContent = ed || S.mode === 'plan' || S.mode === 'stil' ? t('Fertig', 'Done', 'Terminé') : t('Gestalten', 'Design', 'Aménager'); $('edit').className = 'k3b' + (ed || S.mode === 'plan' || S.mode === 'stil' ? ' p' : ''); $('suche').hidden = S.mode !== 'view' || !!S.hold;
    if (S.mode === 'plan') h = planUi();
    else if (S.mode === 'new') h = bauUi();
    else if (S.mode === 'stil') h = stilUi();
    else if (ed) {
      const E = (f, m) => () => { if (change(z => f(z.racks[S.cur], z), m)) look(); }, li = t('Links', 'Left', 'À gauche'), re = t('Rechts', 'Right', 'À droite'), rh = b => `${T3('Reihe')} ${b + 1}`;
      if (r) h = `<section class="k3c k3g"><div><label class="k3l" for="k3nm">Name</label><input class="k3f" id="k3nm" maxlength="40" value="${esc(r.name)}"></div>
        <div><span class="k3l">${t('Reihen von oben nach unten', 'Rows from top to bottom', 'Rangées de haut en bas')}</span>${r.rows.map((w, b) => `<div class="k3e"><b>${b + 1}</b><select class="k3f" data-k="${b}" aria-label="${rh(b)}">${Object.entries(K).map(([k, v]) => `<option value="${k}"${k === w.k ? ' selected' : ''}>${v[0]}</option>`).join('')}</select>${btn('−', E(q => { if (q.rows[b].s.length < 2) return false; q.rows[b].s.pop(); }), 'i', `aria-label="${rh(b)}: ${t('ein Platz weniger', 'one place fewer', 'une place de moins')}"`)}<b>${w.s.length}</b>${btn('+', E(q => { if (q.rows[b].s.length >= K[w.k][5]) return false; q.rows[b].s.push({ off: false, b: [] }); }), 'i', `aria-label="${rh(b)}: ${t('ein Platz mehr', 'one place more', 'une place de plus')}"`)}${btn('×', E(q => { if (q.rows.length < 2) return false; q.rows.splice(b, 1); }, t(`Reihe ${b + 1} entfernt`, `Row ${b + 1} removed`, `Rangée ${b + 1} supprimée`)), 'i', `aria-label="${rh(b)} ${t('entfernen', 'remove', 'supprimer')}" style="background:none"`)}</div>`).join('')}
        <div style="margin-top:8px">${btn(t('+ Reihe hinzufügen', '+ Add a row', '+ Ajouter une rangée'), E(q => { if (q.rows.length > 19) return false; const l = q.rows.at(-1); q.rows.push({ ...row(l.k, l.s.length), ...(l.z ? { z: l.z } : {}) }); }), 'full')}</div></div>
        ${r.mat === 'frei' ? '' : (() => { const a = aussen(r), n = aussen({ ...r, b: 0, h: 0, t: 0 }), [x0, y0, z0] = rand(r.mat), set = (k, off) => v => E(q => { if (!q.b) { const e = dims(q), nat = q.rows.map(w => w.s.length * K[w.k][3]); if (Math.min(...nat) <= Math.max(...nat) * .8) q.st = true; q.b = e.W; q.h = e.H; q.t = e.t; } q[k] = v - off; })();
          return `<div><span class="k3l">${t('Aussenmasse', 'Outer dimensions', 'Dimensions extérieures')}</span>${feld(t('Breite', 'Width', 'Largeur'), a.b, n.b, 40, set('b', x0))}${r.f ? '' : feld(t('Höhe', 'Height', 'Hauteur'), a.h, n.h, Math.max(n.h, S.hoch || 40), set('h', y0))}${feld(t('Tiefe', 'Depth', 'Profondeur'), a.t, r.rows.every(w => w.k === 'steh') ? 1.5 : Math.min(n.t, a.t), 16, set('t', z0))}</div>`; })()}
        ${r.rows.every(w => w.k[0] === 'k') ? '' : `<div><span class="k3l">${t('Flaschen hintereinander', 'Bottles one behind another', 'Bouteilles l’une derrière l’autre')}</span>${seg([1, 2, 3, 4].map(n => [n, String(n)]), Math.max(...r.rows.map(w => w.z || 1)), n => E(q => { q.rows.forEach(w => { if (w.k[0] === 'k') return; if (n > 1) w.z = n; else delete w.z; w.s.forEach(s => { s.b = s.b.slice(0, cap(w)); }); }); if (n === 1 && q.t) q.t = 3.4; })())}</div>`}
        <p class="k3m">${t('Tippe im 3D-Bild auf ein Fach, um es zu sperren, etwa bei einem Rohr.', 'Tap a slot in the 3D view to block it, for example where a pipe runs.', 'Touche un casier dans la vue 3D pour le bloquer, par exemple à cause d’un tuyau.')}</p>
        <div><span class="k3l">${t('Material', 'Material', 'Matériau')}</span>${swat(MAT, r.mat, k => E(q => { q.mat = k; })())}</div>
        <div><span class="k3l">${S.plan ? t('Platz im Raum', 'Place in the room', 'Place dans la pièce') : t('Steht an der Wand', 'Against the wall', 'Contre le mur')}</span>${S.plan ? btn(t('Im Grundriss verschieben', 'Move in the floor plan', 'Déplacer dans le plan'), () => { const i = S.cur; planStart(); L.rack = i; plan(); ui(); }, 'full') : seg([['l', li], ['h', t('Hinten', 'Back', 'Au fond')], ['r', re]], r.wall, k => E(q => { q.wall = k; })())}</div>
        ${r.f ? `<div><span class="k3l">${t('Oberer Abschluss', 'Top edge', 'Bord supérieur')}</span>${seg([['t', BAUART.t[0]], ['d', BAUART.d[0]]], r.f, k => E(q => { q.f = k; })())}</div>` : ''}${r.b && !r.st && !r.f ? '' : `<div><span class="k3l">${r.f ? t('Hohe Seite', 'High side', 'Côté haut') : t('Kürzere Reihen', 'Shorter rows', 'Rangées plus courtes')}</span>${seg([['l', li], ['m', t('Mitte', 'Centre', 'Au milieu')], ['r', re]], r.al, k => E(q => { q.al = k; })())}</div>`}
        ${btn(t('Entfernen', 'Remove', 'Supprimer'), () => { change(z => { z.racks.splice(S.cur, 1); }, t(`${r.name} entfernt`, `${r.name} removed`, `${r.name} supprimé`), { cur: -1, sel: null, mode: R.length > 1 ? 'view' : 'plan' }); look(); }, 'bad')}</section>`;
      h += `<section class="k3c k3g"><div><span class="k3l">${t('Raum', 'Room', 'Pièce')}</span>${btn(t('Decke und Stil', 'Ceiling and style', 'Plafond et style'), stil, 'full')}</div></section>`;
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
    $('pan').innerHTML = h; const nm = $('nm'); if (nm) nm.oninput = () => { S.racks[S.cur].name = nm.value.trim(); top.children[S.cur + 2].firstChild.textContent = nm.value || t('Ohne Name', 'Unnamed', 'Sans nom'); clearTimeout(saveT); saveT = setTimeout(speichern, 500); };
    d.querySelectorAll('[data-z]').forEach(e => e.onchange = () => zahlen[+e.dataset.z]?.(e.value));
    d.querySelectorAll('[data-l]').forEach(e => e.onchange = () => { const v = parseFloat(e.value.replace(',', '.')) * 10, i = +e.dataset.l; L.wand = i; if (!(v >= 2 && v <= 300) || !raum(G2.wandLaenge(L.P, i, Math.round(v * 10) / 10))) draw(); });
    d.querySelectorAll('[data-k]').forEach(e => e.onchange = () => { const b = +e.dataset.k, k = e.value; change(z => { const w = z.racks[S.cur].rows[b], n = Math.max(1, Math.min(K[k][5], Math.round(w.s.length * K[w.k][3] / K[k][3]))), all = w.s.flatMap(s => s.b), f = row(k, n); if (w.z > 1 && k[0] !== 'k') f.z = w.z; f.s.forEach(s => { s.b = all.splice(0, cap(f)); }); z.racks[S.cur].rows[b] = f; }); look(); });
  }
  d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) acts[b.dataset.a]?.(); });
  $('edit').onclick = () => { if (S.mode === 'plan' || S.mode === 'stil') { L.zug = L.raum = null; return goTo(-1); } S.mode = S.mode === 'edit' ? 'view' : 'edit'; S.sel = null; S.hold = null; S.q = $('suche').value = ''; clr(); say(''); if (S.mode === 'edit' && S.cur < 0) S.cur = Math.max(0, S.racks.findIndex(r => r.mat !== 'frei')); draw(); look(); oben(); };
  $('suche').oninput = e => { const had = S.cur; S.q = e.target.value; S.sel = null; clr(); if (S.q.trim()) S.cur = -1; draw(); if (had !== S.cur) look(); };
  $('x').onclick = () => d.close(); $('zu').onclick = () => { d.close(); if (state.view !== 'cellar') switchView('cellar'); };
  const zeig = q => { const w = q.id && W[q.id]; if (!w) return; if (q.p && slot(q.p)?.b.includes(q.id)) pick(q.p); else if (S.racks.length && todo().some(l => l[0] === q.id)) take(q.id); };

  const ro = new ResizeObserver(size);
  d.addEventListener('close', () => { if (saveT) speichern(); off = true; clearTimeout(msgT); ro.disconnect(); oc.dispose(); R3.dispose(); R3.forceContextLoss(); d.remove(); K3UI = null; }, { once: true });
  const api = { refresh() { // Bestand hat sich in der App geändert
    if (!PROFILE.cellars.some(c => c.id === cid)) return d.close(); if (saveT) speichern(); const l = lesen(cid); if (JSON.stringify(l) === sig) return;
    const { cur, mode } = S, n = S.racks.length; for (const id in l.W) if (lab[id] && String(W[id]) !== String(l.W[id])) { lab[id].map.dispose(); delete lab[id]; } L.zug = L.raum = null; lade(cid, l);
    S.cur = cur < S.racks.length ? cur : -1; if (n && S.racks.length && mode !== 'new') S.mode = mode; S.q = $('suche').value; clr(); say(''); draw(); if (n !== S.racks.length) look(); },
    show(q) { weg(); if (S.racks.length && S.mode !== 'view') { L.zug = L.raum = null; S.mode = 'view'; draw(); } const w = wines.find(z => z.id === q.id); if (w && cellarOf(w) !== cid) { lade(cellarOf(w)); clr(); draw(); look(-1, true); } zeig(q); } };
  draw(); ro.observe(box); size(); requestAnimationFrame(frame); zeig(o); return api;
}
