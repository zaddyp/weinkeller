// 3D-Weinflaschen für Weine ohne Foto (Technik aus der Shakerei, js/bottle3d.js).
// Jede Form ist ein Profil (Radius, Höhe); Glas, Wein, Kapsel und Etikett entstehen daraus.
// Etiketten sind neutral gestaltet: nur Text aus den Weinangaben, keine Originaletiketten oder Logos.
import * as THREE from './three.module.min.js';

// pts: [Radius, Höhe, Rundung]; label: [von, bis, halber Winkel in Grad]; caps: Länge der Kapsel; full: Füllhöhe
const S = {
  bordeaux: { pts: [[.43, 0, .04], [.44, 1.72, .22], [.165, 2.1, .14], [.15, 2.92, 0]], label: [.36, 1.44, 64], caps: .62, full: 2.4 },
  burgund: { pts: [[.47, 0, .05], [.475, 1.36, .5], [.165, 2.2, .3], [.15, 2.92, 0]], label: [.32, 1.26, 62], caps: .6, full: 2.42 },
  floete: { pts: [[.385, 0, .04], [.395, 1.4, .8], [.155, 2.5, .4], [.14, 3.0, 0]], label: [.34, 1.36, 66], caps: .5, full: 2.55 },
  schaum: { pts: [[.485, 0, .06], [.49, 1.36, .5], [.175, 2.3, .3], [.165, 2.8, 0]], label: [.34, 1.24, 60], caps: .8, full: 2.3 },
  brand: { pts: [[.37, 0, .05], [.38, 1.66, .2], [.14, 1.96, .12], [.13, 2.66, 0]], label: [.38, 1.42, 64], caps: 0, full: 2.1 },
};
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

/** Passende Form aus dem Umriss im Foto, sonst aus Art, Traube und Herkunft. */
export function shapeOf(b) {
  if (S[b.look?.form]) return b.look.form; // selbst gewählt
  if (b.type === 'spumante') return 'schaum';
  if (b.type === 'grappa') return 'brand';
  if (b.lab?.form?.length > 8) { // b.lab.form: Radien von unten nach oben, grösster Radius = 1
    const f = b.lab.form, y = v => { const i = f.findIndex((r, k) => k > f.length * .3 && r < v); return i < 1 ? 1 : (i - 1 + (f[i - 1] - v) / (f[i - 1] - f[i] || 1)) / (f.length - 1); }, slope = y(.5) - y(.9);
    return slope < .13 ? 'bordeaux' : slope < .28 ? 'burgund' : 'floete'; // wie steil die Schulter abfällt
  }
  const t = [b.name, b.grape, b.region, b.appellation].join(' ').toLowerCase();
  if (/riesling|gew(ü|u)rztraminer|sylvaner|silvaner|elsass|alsace|mosel|rheingau|kerner/.test(t) && b.type !== 'rosso') return 'floete';
  if (/bordeaux|sauvignon|merlot|m(é|e)doc|rioja|chianti|toscana|toskana/.test(t)) return 'bordeaux';
  if (/pinot|blauburgunder|sp(ä|a)tburgunder|chardonnay|burgund|bourgogne|gamay|d(ô|o)le|nebbiolo|barolo|barbaresco|langhe|rh(ô|o)ne|syrah|shiraz|chasselas|fendant|arvine|heida/.test(t)) return 'burgund';
  return 'bordeaux';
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
  if (shapes[key]) return shapes[key];
  const def = S[key], pr = profile(def.pts);
  const at = y => { for (let i = 1; i < pr.length; i++) if (pr[i][1] >= y) { const a = pr[i - 1], b = pr[i]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1] || 1), 0, 1)); } return pr.at(-1)[0]; };
  return shapes[key] = { def, pr, at, top: pr.at(-1)[1] };
}
const scaleOf = b => clamp(Math.cbrt((+b.volume || .75) / .75), .8, 1.12); // halbe Flaschen kleiner, Magnum grösser

const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), SEG);
/** Lage des Etiketts: [von, bis, halber Winkel]. Bei einem Foto nach dessen Seitenverhältnis und Höhe auf der Flasche. */
function labelArea(sh, lab) {
  const [a, b, deg] = sh.def.label; if (!lab) return [a, b, deg * Math.PI / 180];
  const R = Math.max(...sh.pr.map(p => p[0])), u = clamp(lab.u || .9, .4, .96); let top = a; while (top < sh.top && sh.at(top) > R * .93) top += .02;
  const h = Math.min(2 * R * u / (lab.ratio || .8), top - .1), y = clamp((lab.low ?? .12) * sh.top, .1, top - h); return [y, y + h, Math.asin(u)];
}
function labelGeo(sh, lab) {
  const [a, b, A] = labelArea(sh, lab), U = 40, V = 14, pos = [], uv = [], idx = [];
  for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const y = lerp(a, b, i / V), r = sh.at(y) + .008, t = lerp(-A, A, j / U); pos.push(r * Math.sin(t), y, r * Math.cos(t)); uv.push(lab ? Math.sin(t) / Math.sin(A) / 2 + .5 : j / U, i / V); }
  for (let i = 0; i < V; i++) for (let j = 0; j < U; j++) { const p = i * (U + 1) + j; idx.push(p, p + 1, p + U + 2, p, p + U + 2, p + U + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { g, ratio: sh.at((a + b) / 2) * 2 * A / (b - a) };
}

const VERT = 'varying vec3 n,v;varying float y;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;y=position.y;gl_Position=projectionMatrix*p;}';
const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
const srgb = c => new THREE.Color(c).convertLinearToSRGB();
const lum = c => { const k = srgb(c); return .3 * k.r + .59 * k.g + .11 * k.b; };
function glassMat(color, back) {
  const l = lum(color), clear = l > .8;
  return new THREE.ShaderMaterial({ ...blend, side: back ? THREE.BackSide : THREE.FrontSide,
    uniforms: { c: { value: srgb(color) }, a: { value: back ? (clear ? .1 : .5) : (clear ? .06 : l < .3 ? .52 : .34) }, hl: { value: back ? .12 : 1 } }, vertexShader: VERT,
    fragmentShader: `varying vec3 n,v;varying float y;uniform vec3 c;uniform float a,hl;
      float box(float x,float a,float b){return smoothstep(a,a+.07,x)*(1.-smoothstep(b-.07,b,x));}
      void main(){vec3 N=normalize(n),V=normalize(v);if(!gl_FrontFacing)N=-N;float f=pow(1.-abs(dot(N,V)),2.2);vec3 R=reflect(-V,N);
      float s=box(R.x,-.96,-.7)*box(R.y,-.6,.62)*.62+box(R.x,.74,.9)*box(R.y,-.6,.55)*.3;s=s*hl;
      float al=clamp(a+f*.62,0.,.94);vec3 k=mix(c,c*.42,f);gl_FragColor=vec4(k*al+vec3(s),clamp(al+s,0.,1.));}` });
}
function wineMat(color) {
  return new THREE.ShaderMaterial({ ...blend, uniforms: { c: { value: srgb(color) }, a: { value: lum(color) > .93 ? .34 : .93 } }, vertexShader: VERT,
    fragmentShader: `varying vec3 n,v;varying float y;uniform vec3 c;uniform float a;
      void main(){vec3 N=normalize(n),V=normalize(v);float d=abs(dot(N,V));vec3 k=mix(c*.5,c*1.12,smoothstep(0.,.9,d));k+=c*.22*smoothstep(.7,0.,y);
      float top=smoothstep(.8,.98,N.y);k=mix(k,min(c*1.25+.14,1.),top);float al=mix(min(a+.25,.96),a,smoothstep(0.,.6,d));al=mix(al,min(1.,a+.3),top);gl_FragColor=vec4(clamp(k,0.,1.)*al,al);}` });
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
/** Umriss des Etiketts: rect, round, bogen, oval oder wappen; hw: halbe Breite (0–1) auf der Höhe t (0 oben, 1 unten) */
function outline(x, W, H, kind, i = 0) {
  x.beginPath();
  if (kind === 'round') { const r = W * .14 - i * .6; x.moveTo(i + r, i); x.arcTo(W - i, i, W - i, H - i, r); x.arcTo(W - i, H - i, i, H - i, r); x.arcTo(i, H - i, i, i, r); x.arcTo(i, i, W - i, i, r); }
  else if (kind === 'oval') x.ellipse(W / 2, H / 2, W / 2 - i, H / 2 - i, 0, 0, 7);
  else if (kind === 'bogen') { x.moveTo(i, H - i); x.lineTo(i, H * .32); x.ellipse(W / 2, H * .32, W / 2 - i, H * .32 - i, 0, Math.PI, 2 * Math.PI); x.lineTo(W - i, H - i); }
  else if (kind === 'wappen') { x.moveTo(i, i); x.lineTo(W - i, i); x.lineTo(W - i, H * .62); x.quadraticCurveTo(W - i, H * .84, W / 2, H - i); x.quadraticCurveTo(i, H * .84, i, H * .62); }
  else x.rect(i, i, W - 2 * i, H - 2 * i);
  x.closePath();
}
const hw = (kind, t) => kind === 'oval' ? Math.sqrt(Math.max(0, 1 - ((t - .5) / .5) ** 2)) : kind === 'bogen' && t < .32 ? Math.sqrt(1 - ((.32 - t) / .32) ** 2) : kind === 'wappen' && t > .62 ? 1 - ((t - .62) / .42) ** 2 : 1;
/** Bild fürs Etikett: Foto oder gezeichnet, bei Bedarf in der gewählten Form ausgeschnitten */
function labelImage(b, pic, ratio) {
  const kind = b.look?.label || 'rect'; let c = pic || drawLabel(b, ratio); if (kind === 'rect') return c;
  if (pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height; c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(pic, 0, 0, w, h); }
  const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; outline(x, c.width, c.height, kind); x.fill(); return c;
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
/** Baut die Flasche als THREE.Group. */
function build(b, pic) {
  const key = shapeOf(b), sh = shape(key), look = lookOf(b), g = new THREE.Group();
  const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; g.add(m); return m; };
  const glass = lathe([[0, 0], ...sh.pr]); add(glass, glassMat(look[0], true), 1);
  const wine = [[0, BASE]]; for (let i = 0; i <= 44; i++) { const y = lerp(BASE, sh.def.full, i / 44); wine.push([Math.max(.02, sh.at(y) - WALL), y]); }
  add(lathe([...wine, wine.at(-1), [0, sh.def.full]]), wineMat(look[1]), 2);
  add(glass, glassMat(look[0], false), 3);
  if (b.look?.label !== 'none') {
    const { g: lg, ratio } = labelGeo(sh, b.lab), tex = new THREE.CanvasTexture(labelImage(b, pic, ratio)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    add(lg, pic ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true }) : new THREE.MeshStandardMaterial({ map: tex, roughness: .75, side: THREE.DoubleSide, transparent: true }), 4);
  }
  const bare = b.look?.cap === 'none', foil = new THREE.MeshStandardMaterial(bare ? { color: '#d2b184', roughness: .9 } : { color: look[2], roughness: .38, metalness: .25 }), top = sh.top;
  if (bare && sh.def.caps) { // ohne Kapsel: der Korken ist sichtbar
    const r = sh.at(top) - .02, up = key === 'schaum' ? [[r, top + .02], [r + .05, top + .08], [r + .04, top + .2], [r * .6, top + .24], [0, top + .25]] : [[r, top + .015], [0, top + .015]];
    add(lathe([[0, top - .42], [r, top - .42], ...up]), foil, 2);
  } else if (sh.def.caps) { // Kapsel folgt dem Hals, oben ein Wulst
    const pts = [], y0 = top - sh.def.caps; for (let i = 0; i <= 24; i++) { const y = lerp(y0, top - .16, i / 24); pts.push([sh.at(y) + .012, y]); }
    const r = pts.at(-1)[0], bulge = key === 'schaum' ? .05 : .014;
    pts.push([r + bulge, top - .13], [r + bulge, top - .02]);
    if (key === 'schaum') pts.push([r + .03, top + .02], [r + .05, top + .1], [r + .035, top + .2], [r * .6, top + .25], [0, top + .26]); // Korken unter der Folie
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
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#8a7d70', 1.7)); const k = new THREE.DirectionalLight('#fff6e8', 2.1); k.position.set(-2.5, 3, 4); s.add(k);
  return { s, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20) };
}
function frame(cam, w, h, viewH) { const half = viewH / 2, hw = half * w / h, t = .075, cy = half - OFF; Object.assign(cam, { left: -hw, right: hw, top: half, bottom: -half }); cam.position.set(0, cy + 8 * Math.sin(t), 8 * Math.cos(t)); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); }
const viewOf = b => Math.max(3, 3.1 * scaleOf(b) + .24); // kleine Flaschen wirken klein, grosse passen ganz ins Bild
function renderer(canvas) { const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: !canvas }); r.setClearColor(0, 0); return r; }

// ---------- Vorschaubilder ----------
const TH = 288, TW = 198, cache = new Map(), queue = []; let T3 = null, failed = false, busy = false;
const keyOf = b => JSON.stringify([b.name, b.type, b.vintage, b.producer, b.appellation, b.region, b.grape, b.volume, b.lab?.key, b.look]);
function draw(b, pic) {
  if (T3 && T3.r.getContext().isContextLost()) { T3.r.dispose(); T3 = null; } // iOS räumt im Hintergrund auf
  if (!failed && !T3) try { const r = renderer(); r.setSize(TW, TH, false); T3 = { r, ...world() }; } catch (e) { failed = true; }
  if (failed) return flat(b, pic);
  const g = build(b, pic); g.rotation.y = -.16; T3.s.add(g);
  try { frame(T3.cam, TW, TH, viewOf(b)); T3.r.render(T3.s, T3.cam); return T3.r.domElement.toDataURL('image/png'); } finally { T3.s.remove(g); if (T3.keep) g.userData.dispose(); else T3.keep = g; } // erste Flasche behalten, sonst übersetzt three.js die Shader jedes Mal neu
}
/** Füllt <img> mit dem 3D-Render; gerechnet wird häppchenweise, damit die Liste flüssig bleibt. */
export function thumb(img, b) {
  const k = keyOf(b); if (cache.has(k)) { img.src = cache.get(k); return; }
  queue.push([img, b, k]); if (!busy) { busy = true; requestAnimationFrame(work); }
}
async function work() {
  const t = performance.now();
  while (queue.length && performance.now() - t < 14) {
    const [img, b, k] = queue.shift(); if (!img.isConnected) continue; // Liste inzwischen neu gezeichnet
    try { if (!cache.has(k)) { const u = draw(b, await loadPic(b.lab?.img)); if (cache.size > 300) cache.delete(cache.keys().next().value); cache.set(k, u); } img.src = cache.get(k); } catch (e) { console.warn('3D-Flasche', e); }
  }
  if (queue.length) requestAnimationFrame(work); else busy = false;
}
/** Ersatzbild ohne WebGL: gleiche Silhouette, gleiches Etikett. */
function flat(b, pic) {
  const sh = shape(shapeOf(b)), look = lookOf(b), k = scaleOf(b), v = viewOf(b), w = v * TW / TH, [a, z, A] = labelArea(sh, b.lab);
  const c = document.createElement('canvas'); c.width = TW * 2; c.height = TH * 2; const x = c.getContext('2d'), u = c.height / v; x.setTransform(u * k, 0, 0, -u * k, w / 2 * u, (v - OFF) * u);
  const body = (from, d, col) => { x.beginPath(); const p = sh.pr.filter(q => q[1] >= from); x.moveTo(0, from); for (const [r, y] of p) x.lineTo(r + d, y); for (const [r, y] of [...p].reverse()) x.lineTo(-r - d, y); x.closePath(); x.fillStyle = col; x.fill(); };
  body(0, 0, look[0]); x.globalAlpha = .55; body(0, -.03, look[1]); x.globalAlpha = 1; body(sh.top - (sh.def.caps || .3), .015, b.look?.cap === 'none' ? '#d2b184' : look[2]);
  if (b.look?.label !== 'none') { const lw = sh.at((a + z) / 2) * Math.sin(A); x.save(); x.translate(0, z); x.scale(1, -1); x.drawImage(labelImage(b, pic, sh.at(a) * 2 * A / (z - a)), -lw, 0, lw * 2, z - a); x.restore(); }
  return c.toDataURL('image/png');
}

// ---------- Grosse, drehbare Flasche ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Stage {
  constructor(el, b, label) {
    this.el = el; this.b = b; this.aim = -.16; this.rot = calm() ? this.aim : -1.1; this.vel = 0; this.raf = 0; this.dead = false; this.x = null;
    const cv = this.cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', label || b.name);
    try { this.r = renderer(cv); } catch (e) { const i = new Image(); i.alt = label || b.name; el.replaceChildren(i); loadPic(b.lab?.img).then(p => { i.src = flat(b, p); }); return; }
    el.replaceChildren(cv); Object.assign(this, world()); loadPic(b.lab?.img).then(p => { if (this.dead || this.n) return; this.s.add(this.g = build(b, p)); this.kick(); });
    cv.addEventListener('webglcontextrestored', () => this.kick());
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(el); this.size();
    cv.addEventListener('pointerdown', e => { this.x = e.clientX; this.aim = null; this.vel = 0; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener('pointermove', e => { if (this.x == null) return; const d = (e.clientX - this.x) * .011; this.x = e.clientX; this.rot += d; this.vel = d; this.kick(); });
    const up = () => { this.x = null; if (calm()) this.vel = 0; this.kick(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  /** Andere Gestaltung zeigen, Drehung bleibt */
  async set(b) {
    const n = this.n = (this.n || 0) + 1, p = await loadPic(b.lab?.img); if (this.dead && this.r || n !== this.n) return; this.b = b;
    if (!this.r) { const i = this.el.querySelector('img'); if (i) i.src = flat(b, p); return; }
    const old = this.g; this.s.add(this.g = build(b, p)); if (old) { this.s.remove(old); old.userData.dispose(); } this.size();
  }
  size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); frame(this.cam, w, h, viewOf(this.b)); this.kick(); }
  kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => this.tick()); }
  tick() {
    this.raf = 0; if (this.dead || !this.g) return; if (!this.cv.isConnected) { this.dispose(); return; } let more = false;
    if (this.aim != null) { const d = this.aim - this.rot; if (Math.abs(d) > .002) { this.rot += d * .07; more = true; } }
    else if (this.x == null && Math.abs(this.vel) > .0006) { this.rot += this.vel; this.vel *= .94; more = true; }
    this.g.rotation.y = this.rot; this.r.render(this.s, this.cam); if (more) this.kick();
  }
  dispose() { if (this.dead) return; this.dead = true; if (!this.r) return; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.g?.userData.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
