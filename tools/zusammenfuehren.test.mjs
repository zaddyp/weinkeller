// node --test tools/zusammenfuehren.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { vereine, plane, kellerZuordnung } from '../lib/zusammenfuehren.js';

let uhr = 0, nr = 0;
const zeit = () => new Date(1.7e12 + ++uhr * 1000).toISOString(), id = () => 'i' + ++nr, k = x => structuredClone(x);
const wein = o => ({ id: id(), name: 'Barolo', producer: 'Rossi', vintage: 2018, volume: .75, quantity: 6, photos: [], tastings: [], notes: '', purchaseDate: '', updatedAt: zeit(), createdAt: zeit(), cellar: 'main', ...o });
const kauf = (w, qty, date = '2026-01-01') => { if (!(w.purchases || []).length) { const q = w.quantity + w.tastings.reduce((s, t) => s + (t.noDeduct ? 0 : t.bottles), 0); w.purchases = q ? [{ id: 'legacy', date: w.purchaseDate, qty: q, legacy: true }] : []; }
  w.purchases.push({ id: id(), date, qty }); w.quantity += qty; w.updatedAt = zeit(); return w; };
const trink = (w, bottles = 1, o = {}) => { w.tastings.push({ id: id(), date: '2026-02-01', bottles, note: '', ...o }); if (!o.noDeduct) w.quantity -= bottles; w.updatedAt = zeit(); return w; };
const loesche = (w, art, x) => { w.weg = [...(w.weg || []), x.id]; w[art] = w[art].filter(y => y !== x); w.quantity += art === 'tastings' ? x.bottles : -x.qty; w.updatedAt = zeit(); };
const eins = (a, b, o) => vereine(k(a), k(b), o);

test('verschiedene Weine: danach alle fünf', () => {
  const a = ['A', 'B', 'C'].map(name => wein({ name })), b = ['D', 'E'].map(name => wein({ name })), p = plane(a, b);
  assert.equal(p.neu.length, 2); assert.equal(p.beide.length, 0);
});
test('gleicher Wein, auf beiden Seiten verändert: Einkauf und Verkostung zählen je einmal', () => {
  const a = wein(), b = k(a); trink(a); kauf(b, 3);
  for (const [x, y] of [[a, b], [b, a]]) { const r = eins(x, y); assert.equal(r.wein.quantity, 8); assert.equal(r.wein.tastings.length, 1); assert.equal(r.unklar, false); assert.equal(r.wein.id, x.id); }
});
test('nochmals zusammenführen ändert nichts, hin und zurück ergibt dasselbe', () => {
  const a = wein(), b = k(a); trink(a); kauf(b, 3);
  const a2 = eins(a, b).wein; assert.equal(plane([a2], [k(b)]).unveraendert, 1);
  const b2 = eins(b, a2).wein; assert.equal(b2.quantity, 8); assert.equal(plane([a2], [b2]).unveraendert, 1);
});
test('ohne Einkäufe bleibt der Wein ohne Einkaufsliste', () => { const a = wein(), b = trink(k(a)); const r = eins(a, b); assert.equal(r.wein.quantity, 5); assert.equal(r.wein.purchases, undefined); });
test('auf beiden Geräten separat aus derselben Liste erfasst: nicht doppelt', () => {
  const a = wein(), b = wein(); const p = plane([a], [b]); assert.equal(p.beide.length, 1); assert.equal(p.beide[0].wein.quantity, 6); assert.equal(p.beide[0].unklar, false);
  kauf(b, 3); const r = plane([a], [k(b)]).beide[0]; assert.equal(r.wein.quantity, 9); assert.equal(r.unklar, true);
  assert.equal(plane([r.wein], [k(b)]).unveraendert, 1);
  const back = eins(b, r.wein); assert.equal(back.bekannt, true); assert.equal(back.wein.quantity, 9);
});
test('separat an verschiedenen Tagen gekauft: zusammengezählt, aber zur Prüfung', () => {
  const a = wein({ purchaseDate: '2026-01-01', quantity: 6 }), b = wein({ purchaseDate: '2026-03-01', quantity: 2 }), r = eins(a, b); assert.equal(r.wein.quantity, 8); assert.equal(r.unklar, true);
});
test('bestätigter Bestand bleibt bei späterem Zusammenführen', () => {
  const a = kauf(wein(), 1), b = k(a); a.quantity = 5; a.updatedAt = zeit(); b.quantity = 6; b.updatedAt = zeit();
  const r = eins(a, b, { menge: 4 }); assert.equal(r.unklar, true); assert.equal(r.wein.quantity, 4);
  assert.equal(plane([r.wein], [k(b)]).unveraendert, 1);
  trink(b); const s = eins(r.wein, b); assert.equal(s.unklar, false); assert.equal(s.wein.quantity, 3);
});
test('gelöschte Einkäufe und Verkostungen kommen nicht zurück', () => {
  const a = trink(kauf(wein(), 3)), b = k(a); loesche(a, 'purchases', a.purchases[1]); loesche(a, 'tastings', a.tastings[0]);
  for (const [x, y] of [[a, b], [b, a]]) { const r = eins(x, y); assert.equal(r.wein.quantity, 6); assert.equal(r.wein.tastings.length, 0); assert.equal(r.unklar, false); }
});
test('gelöschte Weine werden nur angeboten', () => { const a = wein(), p = plane([], [a], [a.id]); assert.equal(p.neu.length, 0); assert.equal(p.geloescht.length, 1); });
test('Bemerkungen und Fotos beider Seiten bleiben, eigene Trinkreife geht vor Schätzung', () => {
  const a = wein({ notes: 'fein', photos: ['x'], drinkFrom: 2026, drinkTo: 2030 }), b = { ...k(a), notes: 'kräftig', photos: ['y'], drinkFrom: 2024, drinkTo: 2028, dwAuto: true, updatedAt: zeit() }, w = eins(a, b).wein;
  assert.match(w.notes, /fein/); assert.match(w.notes, /kräftig/); assert.deepEqual(w.photos, ['y', 'x']); assert.equal(w.drinkTo, 2030); assert.ok(!w.dwAuto);
  assert.equal(plane([w], [b]).unveraendert, 1);
});
test('Angaben: neuere gewinnt, Wahl der Seite möglich', () => {
  const a = wein({ location: 'Regal A' }), b = { ...k(a), location: 'Regal B', updatedAt: zeit() }, r = eins(a, b); assert.deepEqual(r.anders, ['location']); assert.equal(r.wein.location, 'Regal B');
  const s = eins(a, b, { seite: 'l' }).wein; assert.equal(s.location, 'Regal A'); assert.equal(eins(b, s).wein.location, 'Regal A');
});
test('anderer Jahrgang, Produzent oder Keller ist ein anderer Wein', () => { const a = wein(); for (const o of [{ vintage: 2019 }, { producer: 'Bianchi' }, { cellar: 'c2' }, { volume: 1.5 }]) assert.equal(plane([a], [wein(o)]).neu.length, 1); });
test('Sicherung als neuer Keller: eigene Einträge, der Keller hier bleibt unverändert, nochmals einlesen zählt nichts doppelt', () => {
  const a = wein(), t = wein({ name: 'Tot' }), b = { ...k(a), cellar: 'neu', updatedAt: zeit(), quantity: 3 }, p = plane([a], [b, { ...t, cellar: 'neu' }], [t.id], ['neu']);
  assert.equal(p.neu.length, 2); assert.equal(p.beide.length, 0); assert.equal(p.geloescht.length, 0); assert.notEqual(p.neu[0].id, a.id); assert.deepEqual(p.neu[0].aka, [a.id]);
  assert.equal(plane([a, p.neu[0]], [b], [], ['neu']).unveraendert, 1);
  const andere = plane([k(a)], [p.neu[0], a]); assert.equal(andere.unveraendert, 1); assert.equal(andere.neu.length, 1);
});
test('Keller zuordnen', () => assert.deepEqual(kellerZuordnung([{ id: 'main', name: 'Zuhause' }, { id: 'c1', name: 'Ferien' }], [{ id: 'main', name: 'ferien' }, { id: 'c9', name: 'Büro' }]), { main: 'c1', c9: '' }));
test('Zufall: zwei Geräte, beliebige Änderungen, gegenseitiges Zusammenführen ergibt den wahren Bestand', () => {
  let s = 7; const z = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let r = 0; r < 400; r++) {
    const a = r % 2 ? wein({ quantity: 20 }) : { ...wein({ quantity: 20 }), purchases: [{ id: id(), date: '2026-01-01', qty: 20 }] }; let g = [a, k(a)], wahr = 20;
    for (let i = 0; i < 12; i++) {
      const w = g[z(2)];
      if (z(4) === 0) { const j = z(2); g[j] = eins(g[j], g[1 - j]).wein; } else if (z(2)) { const n = 1 + z(3); kauf(w, n, '2026-0' + (1 + z(9)) + '-01'); wahr += n; }
      else if (w.quantity > 0) { trink(w, 1); wahr--; }
    }
    if (wahr < 0) continue;
    g[0] = eins(g[0], g[1]).wein; g[1] = eins(g[1], g[0]).wein;
    assert.equal(g[0].quantity, wahr, 'Lauf ' + r); assert.equal(g[1].quantity, wahr); assert.equal(plane([g[0]], [k(g[1])]).unveraendert, 1);
  }
});
