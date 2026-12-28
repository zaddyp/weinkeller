// Zwei Keller zusammenführen: eine Sicherung vom anderen Gerät mit dem Keller auf diesem Gerät vereinen.
// Reine Funktionen ohne Oberfläche und Speicher; getestet mit tools/zusammenfuehren.test.mjs.
//
// Derselbe Wein wird an seiner id erkannt, sonst an Name, Jahrgang, Grösse, Produzent und Keller. Der Bestand ergibt sich aus den
// Bewegungen beider Seiten (Einkäufe minus Getrunkenes), nicht aus der Summe. Damit mehrmaliges Zusammenführen in beide Richtungen
// immer zum selben Stand führt, merkt sich der Wein:
//   aka   ids, unter denen er auf anderen Geräten liegt
//   weg   ids gelöschter oder doppelter Einkäufe und Verkostungen (kommen nicht zurück)
//   korr  [{id, qty}] Korrekturen am Bestand, die beim Zusammenführen bestätigt wurden
const n0 = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
const arr = v => Array.isArray(v) ? v : [];
const leer = v => v === undefined || v === null || v === '' || v === 0 || (Array.isArray(v) && !v.length);
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const uniq = a => [...new Set(a)];
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const idsOf = w => [w.id, ...arr(w.aka)];
const legacyId = w => 'legacy-' + w.id;
const summe = (a, k) => a.reduce((s, x) => s + n0(x[k]), 0);
const getrunken = ts => ts.reduce((s, t) => s + (t.noDeduct ? 0 : n0(t.bottles) || 1), 0);
const klon = x => JSON.parse(JSON.stringify(x));
const stabil = v => Array.isArray(v) ? v.map(stabil) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, stabil(v[k])])) : v;
const gleich = (a, b) => JSON.stringify(stabil(a)) === JSON.stringify(stabil(b));

/** Bewegungen eines Weins. Ohne erfasste Einkäufe (virt) steht ein einziger, errechneter Einkauf für den ganzen Bestand. */
function bewegungen(w) {
  const t = arr(w.tastings), k = arr(w.korr), virt = !arr(w.purchases).length;
  const p = virt ? [{ id: legacyId(w), date: w.purchaseDate || '', qty: n0(w.quantity) + getrunken(t) - summe(k, 'qty'), price: w.price, currency: w.currency || 'CHF', dealer: w.dealer || '', legacy: true }]
    : w.purchases.map(x => x.id === 'legacy' ? { ...x, id: legacyId(w) } : x);
  return { p, t, k, virt };
}

/** Zwei Listen mit ids: alles einmal in der Reihenfolge l, f, bei gleicher id die Fassung der gewählten Seite, ohne Gelöschtes. */
function vereint(l, f, seite, weg) { const m = new Map(); for (const x of [...l, ...f]) if (!weg.has(x.id) && (seite === 'f' || !m.has(x.id))) m.set(x.id, x); return [...m.values()]; }

/** Unabhängig voneinander erfasste Weine: gleiche Einkäufe und Verkostungen nur einmal zählen. Liefert die ids der Doppelten aus b. */
function doppelte(a, b) {
  const weg = [], pa = [...a.p], ta = [...a.t], d = x => x.date || '';
  const nimm = (l, f) => { const i = l.findIndex(f); return i < 0 ? null : l.splice(i, 1)[0]; };
  const offen = b.p.filter(y => { const x = nimm(pa, x => d(x) === d(y) && n0(x.qty) === n0(y.qty)); if (x && x.id !== y.id) weg.push(y.id); return !x; });
  for (const y of offen) { const x = nimm(pa, x => d(x) === d(y) || ((!d(x) || !d(y)) && n0(x.qty) === n0(y.qty))); if (x) weg.push(y.id); }
  for (const y of b.t) { const x = nimm(ta, x => d(x) === d(y) && (n0(x.bottles) || 1) === (n0(y.bottles) || 1) && !x.noDeduct === !y.noDeduct && (x.giftTo || '') === (y.giftTo || '') && (!x.note || !y.note || norm(x.note) === norm(y.note)));
    if (x && x.id !== y.id) weg.push(y.id); }
  return weg;
}

// Angaben, die zusammengehören. auto: von der App geschätzt, eine eigene Angabe geht vor.
const GRUPPEN = [
  { f: ['drinkFrom', 'drinkTo', 'peak', 'storage', 'dwAuto', 'dwOk'], hat: w => !leer(w.drinkFrom) || !leer(w.drinkTo), auto: 'dwAuto' },
  { f: ['grape', 'grapeAuto'], hat: w => !leer(w.grape), auto: 'grapeAuto' },
  { f: ['aromas', 'pairing', 'body', 'tasteAuto'], hat: w => !leer(w.aromas) || !leer(w.pairing), auto: 'tasteAuto' },
  { f: ['vintage', 'vintageNote'], hat: w => !leer(w.vintage) || !leer(w.vintageNote) },
  { f: ['price', 'currency'], hat: w => !leer(w.price) },
  { f: ['photos', 'lab', 'teile', 'bild'], hat: w => !leer(w.photos) }];
const EIGEN = new Set(['id', 'aka', 'weg', 'korr', 'quantity', 'purchases', 'tastings', 'notes', 'createdAt', 'updatedAt', 'solo', 'vor', ...GRUPPEN.flatMap(g => g.f)]);

function angaben(vor, nach) {
  const o = klon(vor);
  for (const g of GRUPPEN) if (g.hat(nach) && (!g.hat(vor) || (g.auto && vor[g.auto] && !nach[g.auto]))) for (const k of g.f) { if (nach[k] === undefined) delete o[k]; else o[k] = klon(nach[k]); }
  for (const k of Object.keys(nach)) if (!EIGEN.has(k) && leer(o[k]) && !leer(nach[k])) o[k] = klon(nach[k]);
  o.photos = uniq([...arr(vor.photos), ...arr(nach.photos)]);
  const a = String(vor.notes || '').trim(), b = String(nach.notes || '').trim(); // eigene Bemerkungen gehen nie verloren
  o.notes = !b || a.includes(b) ? String(vor.notes ?? '') : b.includes(a) ? String(nach.notes) : a + '\n\n' + b;
  return o;
}

// Felder, deren Abweichung im Überblick erscheint
export const FELDER = { name: 'Name', producer: 'Produzent', vintage: 'Jahrgang', price: 'Preis', location: 'Lagerort', rating: 'Bewertung', dealer: 'Händler', drinkFrom: 'Trinkbar ab', drinkTo: 'Trinkbar bis' };
function abweichend(l, f) {
  return Object.keys(FELDER).filter(k => !leer(l[k]) && !leer(f[k]) && norm(l[k]) !== norm(f[k]) && !(k.startsWith('drink') && (l.dwAuto || f.dwAuto)));
}

/**
 * Einen Wein aus beiden Kellern vereinen. l: hier, f: aus der Datei.
 * o.seite 'l'|'f': wessen Angaben gelten (sonst die zuletzt geänderten), o.menge: bestätigter Bestand.
 */
export function vereine(l, f, o = {}) {
  const neuer = String(f.updatedAt || '') > String(l.updatedAt || '') ? 'f' : 'l', seite = o.seite || neuer;
  const bekannt = idsOf(l).some(i => idsOf(f).includes(i)), L = bewegungen(l), F = bewegungen(f);
  const weg = new Set([...arr(l.weg), ...arr(f.weg), ...(bekannt ? [] : doppelte(L, F))]);
  // Errechnete Einkäufe tragen auf beiden Seiten dieselbe id, aber evtl. eine andere Zahl: die Datei gibt die Basis, der Rest zählt als Abweichung
  if (L.virt || F.virt) L.p = L.p.map(x => { const y = x.legacy && F.p.find(y => y.id === x.id); return y ? { ...x, qty: y.qty } : x; });
  const rest = (w, B) => n0(w.quantity) - (summe(B.p, 'qty') - getrunken(B.t) + summe(B.k, 'qty'));
  const rl = rest(l, L), rf = rest(f, F);
  const p = vereint(L.p, F.p, seite, weg), t = vereint(L.t, F.t, seite, weg), k = vereint(L.k, F.k, seite, weg);
  const basis = summe(p, 'qty') - getrunken(t) + summe(k, 'qty');
  const vorschlag = Math.max(0, basis + (neuer === 'f' ? rf : rl)), menge = o.menge ?? vorschlag;
  const unklar = rl !== rf || (!bekannt && !(n0(l.quantity) === n0(f.quantity) && n0(l.quantity) === vorschlag));
  const kd = menge - basis - rf; if (kd) k.push({ id: 'k' + neueId(), qty: kd });

  const w = angaben(...(seite === 'f' ? [f, l] : [l, f]));
  w.id = l.id; w.quantity = menge; w.tastings = klon(t);
  const einzig = p.length === 1 && p[0].id === legacyId(l) && !k.length && L.virt;
  if (einzig) delete w.purchases; else w.purchases = klon(p.filter(x => n0(x.qty) || !x.legacy));
  const tage = p.map(x => x.date).filter(Boolean).sort(); if (tage.length) w.purchaseDate = tage[tage.length - 1];
  const setze = (key, v) => { if (v.length) w[key] = v; else delete w[key]; };
  setze('aka', uniq([...arr(l.aka), ...idsOf(f)]).filter(i => i !== l.id).sort()); setze('weg', [...weg].sort()); setze('korr', klon(k));
  w.createdAt = [l.createdAt, f.createdAt].filter(Boolean).sort()[0] || '';
  w.updatedAt = kd || (o.seite && o.seite !== neuer) ? new Date().toISOString() : neuer === 'f' ? f.updatedAt : l.updatedAt;
  return { wein: w, vorschlag, unklar, neuer, bekannt, anders: abweichend(l, f) };
}

/** Eigener Eintrag für einen Wein, dessen id hier schon vergeben ist. Der errechnete Einkauf behält seine id, damit er später erkannt wird. */
function kopie(f) { const { p, virt } = bewegungen(f), o = { ...f, id: neueId(), aka: idsOf(f) }; if (!virt || n0(p[0].qty)) o.purchases = p; return o; }

const ohneZeit = w => { const { updatedAt, ...r } = w; return { ...r, purchases: arr(r.purchases).map(p => p.id === 'legacy' ? { ...p, id: legacyId(w) } : p) }; };

/** Keller der Datei den Kellern hier zuordnen: { idDatei: idHier | '' (neu anlegen) }; gleicher Name vor gleicher id. */
export function kellerZuordnung(hier, datei) {
  const z = {};
  for (const c of datei) { const x = hier.find(h => norm(h.name) === norm(c.name)) || hier.find(h => h.id === c.id); z[c.id] = x ? x.id : ''; }
  return z;
}

/**
 * Überblick, ohne etwas zu ändern. hier/datei: Weine mit gültigem w.cellar (in der Datei schon auf die Keller hier übersetzt), geloescht: hier gelöschte ids.
 * eigen: Keller hier, die von Hand gewählt oder neu sind; ihre Weine werden nur mit Weinen im selben Keller verbunden, sonst kommen sie als eigene Einträge dazu.
 * Liefert neu und geloescht (Weine aus der Datei), beide [{ l, f, ...vereine() }] und die Anzahl unveränderter.
 */
export function plane(hier, datei, geloescht = [], eigen = []) {
  const byId = new Map(), frei = new Set(hier), tot = new Set(geloescht), out = { neu: [], geloescht: [], beide: [], unveraendert: 0 }, rest = [], fest = new Set(eigen);
  for (const w of hier) for (const i of idsOf(w)) byId.set(i, [...(byId.get(i) || []), w]);
  const paar = (l, f) => { frei.delete(l); const r = vereine(l, f); if (gleich(ohneZeit(l), ohneZeit(r.wein))) out.unveraendert++; else out.beide.push({ l, f, ...r }); };
  const bekannt = (f, ok) => idsOf(f).flatMap(i => byId.get(i) || []).find(x => frei.has(x) && ok(x)), offen = []; // zuerst im selben Keller suchen
  for (const f of datei) { const l = bekannt(f, x => (x.cellar || '') === (f.cellar || '')); if (l) paar(l, f); else offen.push(f); }
  for (const f of offen) { const l = !fest.has(f.cellar) && bekannt(f, x => !fest.has(x.cellar)); if (l) paar(l, f); else rest.push(f); }
  const key = w => [norm(w.name), w.vintage || norm(w.vintageNote), n0(w.volume), w.cellar || ''].join('|'), byKey = new Map();
  for (const w of frei) { const k = key(w); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(w); }
  const passt = (a, b) => { const x = norm(a.producer), y = norm(b.producer); return !x || !y || x.includes(y) || y.includes(x); };
  const belegt = new Set(hier.map(w => w.id));
  for (const f of rest) {
    if (!fest.has(f.cellar) && idsOf(f).some(i => tot.has(i))) { out.geloescht.push(f); continue; }
    const c = norm(f.name) ? (byKey.get(key(f)) || []).filter(w => frei.has(w) && passt(w, f)) : [], l = c.find(w => n0(w.price) === n0(f.price)) || c[0];
    if (l) paar(l, f); else if (belegt.has(f.id)) out.neu.push(kopie(f)); else { belegt.add(f.id); out.neu.push(f); }
  }
  return out;
}
