/* Jahresrückblick: eine Bildfolge zum Durchtippen, wird erst beim Öffnen geladen.
   Nutzt die Hilfen aus index.html (wines, T, esc, ic, purchasesOf, canonGrapes, b3Html, saveFile …). Alles wird auf dem Gerät berechnet. */
const t = (de, en, fr) => LANG === 'en' ? en : LANG === 'fr' ? fr : de;
const nf = (v, d = 0) => (+v).toLocaleString(LC, { maximumFractionDigits: d });
const chf = v => 'CHF ' + nf(Math.round(v));
const btl = n => t(n === 1 ? 'Flasche' : 'Flaschen', n === 1 ? 'bottle' : 'bottles', n < 2 ? 'bouteille' : 'bouteilles');
const inYear = (d, y) => String(d || '').slice(0, 4) === String(y);
const add = (m, k, n) => { if (k) m.set(k, (m.get(k) || 0) + n); };
const top = m => [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0], LC));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const label = w => w.name + (w.vintage ? ' ' + w.vintage : '');

/* ---------- Auswertung ---------- */
export function yearData(list, y) {
  const o = { y, bottles: 0, liters: 0, value: 0, gifts: 0, months: Array(12).fill(0), prev: 0, bought: 0, spent: 0, eur: false, other: [], dear: null };
  const days = Array(7).fill(0), types = new Map(), grapes = new Map(), lands = new Map(), people = new Map(), occ = new Map(), dealers = new Map(), per = new Map(), rated = [], ages = [];
  let shared = 0;
  const inChf = (p, c) => { if ((c || 'CHF') === 'CHF') return +p; if (c === 'EUR') { o.eur = true; return p * eurRate(); } if (!o.other.includes(c)) o.other.push(c); return null; };
  for (const w of list) {
    let sum = 0, n = 0, drunk = 0, note = '';
    for (const e of w.tastings || []) {
      const q = +e.bottles || 1, real = !e.noDeduct && !e.giftTo;
      if (real && inYear(e.date, y - 1)) o.prev += q;
      if (!inYear(e.date, y)) continue;
      if (e.giftTo) { if (!e.noDeduct) o.gifts += q; continue; }
      if (+e.rating) { sum += +e.rating; n++; if (e.note) note = e.note; }
      if (!real) continue;
      const d = new Date(e.date + 'T12:00:00'); if (isNaN(d)) continue;
      drunk += q; o.bottles += q; o.liters += q * (+w.volume || 0.75); o.months[d.getMonth()] += q; days[d.getDay()] += q;
      if (num(w.price) !== '') o.value += (inChf(w.price, w.currency) || 0) * q;
      add(types, w.type, q); add(lands, w.country, q); canonGrapes(w.grape).forEach(g => add(grapes, g, q));
      if (num(w.vintage) !== '') for (let i = 0; i < q; i++) ages.push(y - num(w.vintage));
      add(occ, e.occasion, 1);
      if ((e.people || []).length) shared += q;
      new Set(e.people || []).forEach(p => { if (!people.has(p)) people.set(p, new Set()); people.get(p).add(e.date); });
    }
    if (drunk) per.set(w, drunk);
    const r = n ? sum / n : drunk && +w.rating ? +w.rating : 0;
    if (r) rated.push({ w, r, drunk, note });
    for (const p of purchasesOf(w)) {
      if (!inYear(p.date, y)) continue;
      const q = +p.qty || 0; o.bought += q; add(dealers, p.dealer, q);
      if (num(p.price) === '' || !(p.price > 0)) continue;
      const c = inChf(p.price, p.currency); if (c === null) continue;
      o.spent += c * q; if (!o.dear || c > o.dear.c) o.dear = { w, c };
    }
  }
  const peak = Math.max(...o.months), dm = Math.max(...days);
  o.peak = peak && o.months.filter(m => m === peak).length === 1 ? o.months.indexOf(peak) : -1;
  o.day = o.bottles >= 5 && days.filter(d => d === dm).length === 1 ? days.indexOf(dm) : -1;
  Object.assign(o, { types: top(types), grapes: top(grapes), lands: top(lands), occ: top(occ), dealers: top(dealers), per: top(per), shared });
  o.people = [...people].map(([p, s]) => [p, s.size]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], LC));
  o.best = rated.sort((a, b) => b.r - a.r || b.drunk - a.drunk || label(a.w).localeCompare(label(b.w), LC)).slice(0, 5);
  o.age = ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : 0;
  o.who = persona(o);
  return o;
}
function persona(o) {
  if (o.bottles < 3) return null;
  const part = k => ((o.types.find(x => x[0] === k) || [0, 0])[1]) / o.bottles, fav = o.per[0];
  const P = [
    [o.lands.length >= 5, 'map', t('Weltenbummler im Glas', 'Globetrotter by the glass', 'Globe-trotter au verre'), t(`Weine aus ${o.lands.length} Ländern in einem Jahr. Dein Glas kommt weit herum.`, `Wines from ${o.lands.length} countries in one year. Your glass gets around.`, `Des vins de ${o.lands.length} pays en une année. Ton verre voyage loin.`)],
    [o.age >= 8, 'clock', t('Die geduldige Seele', 'The patient soul', 'L’âme patiente'), t(`Deine Weine waren im Schnitt ${nf(o.age)} Jahre alt. Warten lohnt sich.`, `Your wines were ${nf(o.age)} years old on average. Waiting pays off.`, `Tes vins avaient ${nf(o.age)} ans en moyenne. L’attente en vaut la peine.`)],
    [part('spumante') >= 0.4, 'spark', t('Perlenliebe', 'Bubble lover', 'L’amour des bulles'), t('Bei dir darf es prickeln, auch ohne Anlass.', 'You like it sparkling, no occasion needed.', 'Chez toi, ça pétille, même sans occasion.')],
    [fav && fav[1] >= 3 && fav[1] / o.bottles >= 0.3, 'heart', t('Die treue Seele', 'The loyal soul', 'L’âme fidèle'), fav && t(`${fav[1]}-mal «${label(fav[0])}». Du weisst, was du magst.`, `«${label(fav[0])}» ${fav[1]} times. You know what you like.`, `${fav[1]} fois «${label(fav[0])}». Tu sais ce que tu aimes.`)],
    [o.grapes.length >= 8, 'grape', t('Traubenentdecker', 'Grape explorer', 'L’esprit curieux des cépages'), t(`${o.grapes.length} verschiedene Trauben im Glas. Immer neugierig.`, `${o.grapes.length} different grapes in your glass. Always curious.`, `${o.grapes.length} cépages différents dans ton verre. Toujours curieux.`)],
    [o.shared / o.bottles >= 0.7, 'users', t('Die gesellige Runde', 'The good company', 'La bonne compagnie'), t('Fast jede Flasche hast du geteilt. Wein schmeckt dir in Gesellschaft.', 'You shared nearly every bottle. You like your wine in company.', 'Tu as partagé presque chaque bouteille. Le vin, tu l’aimes en compagnie.')],
    [part('rosso') >= 0.7, 'heart', t('Rotes Herz', 'Red at heart', 'Le cœur rouge'), t(`${nf(part('rosso') * 100)} % deiner Flaschen waren Rotwein.`, `${nf(part('rosso') * 100)}% of your bottles were red wine.`, `${nf(part('rosso') * 100)} % de tes bouteilles étaient du vin rouge.`)],
    [part('bianco') >= 0.6, 'drop', t('Klar und frisch', 'Crisp and clear', 'Frais et limpide'), t(`${nf(part('bianco') * 100)} % deiner Flaschen waren Weisswein.`, `${nf(part('bianco') * 100)}% of your bottles were white wine.`, `${nf(part('bianco') * 100)} % de tes bouteilles étaient du vin blanc.`)],
    [true, 'glass', t('Vielseitiger Gaumen', 'Versatile palate', 'Le palais polyvalent'), t('Von allem etwas. Festlegen lässt du dich nicht.', 'A bit of everything. You do not like to be pinned down.', 'Un peu de tout. Tu ne te limites pas.')]];
  const p = P.find(x => x[0]); return { ic: p[1], n: p[2], x: p[3] };
}

/* ---------- Beispiel für einen Keller ohne Einträge ---------- */
export function demoWines(y) {
  const W = (name, vintage, type, country, grape, price, ts, rating = 0) => ({ id: 'demo' + name, name, vintage, type, country, grape, price, currency: 'CHF', volume: 0.75, quantity: 2, rating: 0, photos: [], purchases: [{ date: `${y}-03-14`, qty: ts.length + 2, price, currency: 'CHF', dealer: t('Weinhandlung', 'Wine shop', 'Caviste') }],
    tastings: ts.map(([d, people, occasion]) => ({ date: `${y}-${d}`, bottles: 1, people, occasion, rating, note: '' })) });
  const fest = t('Geburtstag', 'Birthday', 'Anniversaire'), rac = t('Raclette-Abend', 'Raclette evening', 'Soirée raclette');
  return [W('Barolo', 2016, 'rosso', 'ITA', 'Nebbiolo', 48, [['11-14', ['Anna', 'Luca'], fest], ['12-24', ['Anna', 'Mia', 'Luca'], '']], 5), W('Chasselas', 2024, 'bianco', 'CH', 'Chasselas', 17, [['01-10', ['Anna'], rac], ['06-20', ['Mia'], ''], ['12-05', ['Anna', 'Mia'], rac]], 4),
    W('Rioja Reserva', 2018, 'rosso', 'ESP', 'Tempranillo', 24, [['02-21', ['Luca'], ''], ['10-10', ['Anna'], '']], 4), W('Champagne Brut', '', 'spumante', 'FRA', 'Chardonnay, Pinot Noir', 42, [['12-31', ['Anna', 'Luca'], '']], 5), W('Riesling', 2022, 'bianco', 'DEU', 'Riesling', 19, [['07-04', ['Mia'], ''], ['08-01', ['Anna'], '']], 4), W('Blauburgunder', 2021, 'rosso', 'CH', 'Pinot Noir', 26, [['09-19', ['Anna'], ''], ['12-12', ['Luca', 'Anna'], '']], 3)];
}

/* ---------- Seiten ---------- */
const big = (v, o = {}) => `<b class="rbn" data-n="${v}" data-p="${o.pre || ''}">${o.pre || ''}${nf(v)}</b>`;
const an = (i, h, cls = '') => `<div class="rba ${cls}" style="--i:${i}">${h}</div>`;
const month = (m, f = 'long') => new Date(2026, m, 15).toLocaleDateString(LC, { month: f });
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const weekday = d => new Date(2026, 0, 4 + d, 12).toLocaleDateString(LC, { weekday: 'long' });
const rows = (l, f) => { const mx = Math.max(...l.map(x => x[1])); return `<div class="rbrows">${l.map(([k, v], i) => `<div class="rba" style="--i:${i + 3}"><span>${esc(f(k))}</span><b>${nf(v)}</b><i><u style="--w:${v / mx * 100}%"></u></i></div>`).join('')}</div>`; };
function slides(o, demo) {
  const S = [], push = (bg, ac, h, x = {}) => S.push({ bg, ac, h, ...x }), now = o.y === YEAR;
  push(['#7a1d38', '#2c0713'], '#ffc4cf', `${an(0, `<svg class="rbglass" viewBox="0 0 120 170" aria-hidden="true"><defs><clipPath id="rbcup"><path d="M27 10h66c4 34 1 78-33 78S23 44 27 10z"/></clipPath></defs><g clip-path="url(#rbcup)"><g class="rbfill"><path d="M-60 40q15-9 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0v90H-60z" fill="#e8607c"/></g></g><path d="M27 10h66c4 34 1 78-33 78S23 44 27 10zM60 88v66M34 158h52" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}
    ${an(2, `<h2 class="rbxl">${t('Dein Weinjahr', 'Your year in wine', 'Ton année en vins')}<br><em>${o.y}</em></h2>`)}${an(4, `<p>${now && !demo ? t(`Stand ${fmtDate(today())}. Schauen wir zurück.`, `As of ${fmtDate(today())}. Let’s look back.`, `État au ${fmtDate(today())}. Regardons en arrière.`) : t('Schauen wir zurück.', 'Let’s look back.', 'Regardons en arrière.')}</p>`)}`, { mid: 1 });
  if (o.bottles) {
    const df = o.bottles - o.prev, cmp = !o.prev ? '' : !df ? t(`Genau gleich viele wie ${o.y - 1}.`, `Exactly as many as in ${o.y - 1}.`, `Exactement autant qu’en ${o.y - 1}.`) : df > 0 ? t(`${df} mehr als ${o.y - 1}.`, `${df} more than in ${o.y - 1}.`, `${df} de plus qu’en ${o.y - 1}.`) : t(`${-df} weniger als ${o.y - 1}.`, `${-df} fewer than in ${o.y - 1}.`, `${-df} de moins qu’en ${o.y - 1}.`);
    push(['#1f4d4a', '#08201f'], '#8fe0d3', `${an(0, `<p class="rbk">${t('Du hast geöffnet', 'You opened', 'Tu as ouvert')}</p>`)}${an(1, big(o.bottles))}${an(2, `<h2>${btl(o.bottles)}</h2>`)}
      ${an(3, `<p>${t(`Das sind ${nf(o.liters, 1)} Liter.`, `That is ${nf(o.liters, 1)} litres.`, `Cela fait ${nf(o.liters, 1)} litres.`)} ${cmp}${o.gifts ? ' ' + t(`Dazu ${o.gifts} verschenkt.`, `Plus ${o.gifts} given away.`, `Et ${o.gifts} en cadeau.`) : ''}</p>`)}<div class="rbbtl" aria-hidden="true">${Array.from({ length: Math.min(o.bottles, 40) }, (_, i) => `<span style="--i:${i}">${ic('bottle')}</span>`).join('')}</div>`);
  }
  if (o.bottles >= 3) { const mx = Math.max(...o.months);
    push(['#33205e', '#110a26'], '#cdb6ff', `${an(0, `<p class="rbk">${o.peak >= 0 ? t('Dein stärkster Monat', 'Your busiest month', 'Ton mois le plus actif') : t('Durchs Jahr', 'Through the year', 'Au fil de l’année')}</p>`)}${an(1, `<h2 class="rbxl">${o.peak >= 0 ? esc(cap(month(o.peak))) : t('Schön verteilt', 'Nicely spread', 'Bien réparti')}</h2>`)}
      ${an(2, `<p>${o.peak >= 0 ? `${mx} ${btl(mx)}. ` : ''}${o.day >= 0 ? t(`Am liebsten öffnest du am ${weekday(o.day)}.`, `You like to open bottles on a ${weekday(o.day)}.`, `Ton jour préféré : le ${weekday(o.day)}.`) : ''}</p>`)}
      <div class="rbmon">${o.months.map((v, i) => `<div class="${i === o.peak ? 'on' : ''}" aria-label="${esc(month(i))}: ${v}"><b>${v || ''}</b><i style="--h:${v / mx * 100}%;--i:${i}"></i><small>${esc(month(i, 'narrow'))}</small></div>`).join('')}</div>`); }
  if (o.grapes.length) { const [g, n] = o.grapes[0], w = o.per.find(([x]) => canonGrapes(x.grape).includes(g))[0], col = { rosso: '#a03a5e', bianco: '#c9c25a', rosato: '#e7a1ad', spumante: '#d8cf86', dolce: '#d59a46' }[w.type] || '#a03a5e';
    push(['#5a2a56', '#1f0b1e'], '#ffb8ef', `${an(0, `<div class="rbgr">${grapeSvg(col, true)}</div>`)}${an(1, `<p class="rbk">${t('Deine Traube des Jahres', 'Your grape of the year', 'Ton cépage de l’année')}</p>`)}${an(2, `<h2 class="rbxl">${esc(g)}</h2>`)}
      ${an(3, `<p>${t(`In ${n} ${btl(n)}.`, `In ${n} ${btl(n)}.`, `Dans ${n} ${btl(n)}.`)}${o.grapes.length > 1 ? ' ' + t('Dahinter:', 'Followed by:', 'Ensuite :') + ' ' + esc(o.grapes.slice(1, 4).map(x => x[0]).join(', ')) + '.' : ''}</p>`)}`); }
  if (o.lands.length) push(['#1d4468', '#08172a'], '#9fd0ff', `${an(0, `<p class="rbk">${t('Deine Weinreise', 'Your wine journey', 'Ton voyage en vins')}</p>`)}${an(1, `<h2 class="rbxl">${o.lands.length === 1 ? esc(countryName(o.lands[0][0])) : t(`${o.lands.length} Länder`, `${o.lands.length} countries`, `${o.lands.length} pays`)}</h2>`)}
      ${an(2, `<p>${o.lands.length === 1 ? t('Ein ganzes Jahr, ein Land.', 'One whole year, one country.', 'Toute une année, un seul pays.') : t('Ohne den Tisch zu verlassen.', 'Without leaving the table.', 'Sans quitter la table.')}</p>`)}${rows(o.lands.slice(0, 5), countryName)}`);
  if (o.best.length) { const b = o.best[0], st = r => `<span class="rbst" aria-label="${nf(r, 1)}/5">${'★'.repeat(Math.round(r))}<s>${'★'.repeat(5 - Math.round(r))}</s></span>`;
    push(['#8a5a1c', '#2b1804'], '#ffe0a3', `${an(0, `<p class="rbk">${t('Dein Wein des Jahres', 'Your wine of the year', 'Ton vin de l’année')}</p>`)}<div class="rbbest">${an(3, `<div class="rbpic">${botPic(b.w)}</div>`)}${an(4, `<h2>${esc(label(b.w))}</h2>${st(b.r)}${b.note ? `<p class="rbq">«${esc(b.note.length > 90 ? b.note.slice(0, 88).trim() + '…' : b.note)}»</p>` : ''}`)}</div>
      ${o.best.length > 1 ? `<ol start="2">${o.best.slice(1).map((x, i) => `<li class="rba" style="--i:${i + 6}"><b>${i + 2}</b><span>${esc(label(x.w))}</span>${st(x.r)}</li>`).join('')}</ol>` : ''}`, { ms: 9000 }); }
  if (o.people.length) { const l = o.people.slice(0, 5), mx = l[0][1];
    push(['#1d5c52', '#062019'], '#a4f0cf', `${an(0, `<p class="rbk">${t('Angestossen mit', 'You raised a glass with', 'Tu as trinqué avec')}</p>`)}<div class="rbppl">${l.map(([p, n], i) => `<div class="rba" style="--i:${i + 1};--s:${0.62 + 0.38 * n / mx}"><i>${esc(initials(p))}</i><b>${esc(p)}</b><small>${n}×</small></div>`).join('')}</div>
      ${an(7, `<p>${o.people.length > 1 ? t(`${o.people.length} Personen, am häufigsten ${esc(l[0][0])}.`, `${o.people.length} people, most often ${esc(l[0][0])}.`, `${o.people.length} personnes, le plus souvent ${esc(l[0][0])}.`) : ''}${o.occ.length ? ' ' + t('Zum Beispiel:', 'For example:', 'Par exemple :') + ' ' + esc(o.occ.slice(0, 2).map(x => x[0]).join(', ')) + '.' : ''}</p>`)}`); }
  if (o.bought) push(['#3d4a1c', '#141a06'], '#dcee9a', `${an(0, `<p class="rbk">${o.spent ? t('In deinen Keller gesteckt', 'Invested in your cellar', 'Investi dans ta cave') : t('Neu im Keller', 'New in the cellar', 'Nouveau en cave')}</p>`)}${an(1, o.spent ? big(Math.round(o.spent), { pre: 'CHF ' }) : big(o.bought))}
      ${an(2, `<h2>${o.spent ? t(`für ${o.bought} ${btl(o.bought)}`, `for ${o.bought} ${btl(o.bought)}`, `pour ${o.bought} ${btl(o.bought)}`) : btl(o.bought)}</h2>`)}
      <div class="rbfacts">${[o.dear && [t('Teuerste Flasche', 'Most expensive bottle', 'Bouteille la plus chère'), label(o.dear.w), chf(o.dear.c)], o.dealers[0] && [t('Meiste Flaschen von', 'Most bottles from', 'Plus de bouteilles de'), o.dealers[0][0], nf(o.dealers[0][1])], o.value > 0 && [t('Wert der geöffneten Flaschen', 'Value of opened bottles', 'Valeur des bouteilles ouvertes'), chf(o.value), '']].filter(Boolean).map((x, i) => an(i + 3, `<small>${x[0]}</small><span><b>${esc(x[1])}</b><em>${esc(x[2])}</em></span>`)).join('')}</div>
      ${o.eur || o.other.length ? an(6, `<p class="rbfn">${o.eur ? t('EUR umgerechnet zum aktuellen Kurs.', 'EUR converted at the current rate.', 'EUR convertis au taux actuel.') : ''}${o.other.length ? ' ' + t(`Ohne ${esc(o.other.join(', '))}.`, `Excluding ${esc(o.other.join(', '))}.`, `Sans ${esc(o.other.join(', '))}.`) : ''}</p>`) : ''}`);
  if (o.who) push(['#a13a2a', '#33090a'], '#ffcfae', `${an(0, `<p class="rbk">${t('Dein Weintyp', 'Your wine personality', 'Ton profil de vin')}</p>`)}${an(2, `<div class="rbmed">${ic(o.who.ic)}</div>`)}${an(4, `<h2 class="rbxl">${esc(o.who.n)}</h2>`)}${an(5, `<p>${esc(o.who.x)}</p>`)}`, { mid: 1 });
  push(['#4a1026', '#14040a'], '#ffc4cf', `<div class="rbend"><div class="rbcard" id="rbImg"></div><p class="rbfn">${t('Auf dem Bild stehen keine Beträge und keine Personen.', 'The image shows no amounts and no people.', 'L’image ne contient ni montants ni personnes.')}</p>
    <div class="rbacts"><button type="button" class="p" id="rbShare" disabled>${ic('share')}${t('Bild teilen', 'Share image', 'Partager l’image')}</button><button type="button" id="rbAgain">${ic('restore')}${t('Nochmals', 'Replay', 'Revoir')}</button></div></div>`, { last: 1 });
  return S;
}

/* ---------- Bild zum Teilen (1080 × 1920) ---------- */
async function bottleImg(w, host) {
  const own = w.photos && w.photos[0] && showsPhoto(w); if (own) return loadImg(w.photos[0]);
  const m = await f3(), i = new Image(); i.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none'; host.append(i);
  try { await new Promise((res, rej) => { i.onload = res; i.onerror = rej; setTimeout(rej, 6000); m.thumb(i, { ...b3Spec(w), lab: lab3Of(w), parts: teile3Of(w) }); }); } finally { i.remove(); }
  return i;
}
async function shareImage(o, host, demo) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), F = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const g = x.createLinearGradient(0, 0, W * 0.5, H); g.addColorStop(0, '#8c2444'); g.addColorStop(1, '#24060f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.055)'; for (const [y, a] of [[1240, 46], [1330, 60]]) { x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 12) x.lineTo(i, y + Math.sin(i / 170 + a) * a); x.lineTo(W, H); x.fill(); }
  const font = (s, b) => { x.font = `${b || 400} ${s}px ${F}`; };
  const text = (s, px, py, size, w, col, bold, al = 'left') => { s = String(s); font(size, bold); while (x.measureText(s).width > w && size > 30) font(size -= 2, bold); if (x.measureText(s).width > w) { while (s && x.measureText(s + '…').width > w) s = s.slice(0, -1); s = s.trim() + '…'; } x.textAlign = al; x.fillStyle = col; x.fillText(s, px, py); };
  const P = 90, pink = '#ffc4cf', white = '#fff';
  text(demo ? t('Beispiel', 'Example', 'Exemple') : t('Mein Weinkeller', 'My wine cellar', 'Ma cave à vin'), P, 170, 40, W - 2 * P, pink, 600);
  text(t('Mein Weinjahr', 'My year in wine', 'Mon année en vins'), P, 280, 104, W - 2 * P, white, 800); text(o.y, P, 440, 170, W - 2 * P, pink, 800);
  const b = o.best[0] || (o.per[0] && { w: o.per[0][0] }); let y = 590;
  if (b) {
    let im = null; try { im = await bottleImg(b.w, host); } catch (e) { }
    const L = im ? 440 : P, bw = W - P - L; if (im) { const own = b.w.photos && b.w.photos[0] && showsPhoto(b.w), k = Math.min(300 / im.width, 620 / im.height) * (own ? 1 : 1.4); x.drawImage(im, 230 - im.width * k / 2, 860 - im.height * k / 2, im.width * k, im.height * k); }
    text(o.best[0] ? t('Wein des Jahres', 'Wine of the year', 'Vin de l’année') : t('Am häufigsten geöffnet', 'Opened most often', 'Le plus souvent ouvert'), L, 700, 40, bw, pink, 600);
    font(66, 800); const words = label(b.w).split(' '), ln = ['']; for (const s of words) { const q = ln[ln.length - 1], n = q ? q + ' ' + s : s; if (q && x.measureText(n).width > bw) ln.push(s); else ln[ln.length - 1] = n; } if (ln.length > 4) ln.splice(3, 99, ln.slice(3).join(' '));
    ln.forEach((s, i) => text(s, L, 785 + i * 76, 66, bw, white, 800)); if (b.r) text('★'.repeat(Math.round(b.r)), L, 785 + ln.length * 76 + 6, 56, bw, '#ffd98a', 400);
    y = 1250;
  }
  const cells = [o.bottles && [t('Geöffnet', 'Opened', 'Ouvert'), `${nf(o.bottles)} ${btl(o.bottles)}`], o.grapes[0] && [t('Traube des Jahres', 'Grape of the year', 'Cépage de l’année'), o.grapes[0][0]], o.lands[0] && [t('Lieblingsland', 'Favourite country', 'Pays préféré'), countryName(o.lands[0][0])],
    o.peak >= 0 && o.bottles >= 3 && [t('Stärkster Monat', 'Busiest month', 'Mois le plus actif'), cap(month(o.peak))], !o.bottles && o.bought && [t('Neu im Keller', 'New in the cellar', 'Nouveau en cave'), `${nf(o.bought)} ${btl(o.bought)}`]].filter(Boolean);
  const cw = (W - 2 * P - 50) / 2; cells.slice(0, 4).forEach(([l, v], i) => { const px = P + (i % 2) * (cw + 50), py = y + (i >> 1) * 170; text(l, px, py, 36, cw, pink, 600); text(v, px, py + 64, 56, cw, white, 800); });
  if (o.who) { text(t('Mein Weintyp', 'My wine personality', 'Mon profil de vin'), P, 1660, 36, W - 2 * P, pink, 600); text(o.who.n, P, 1745, 80, W - 2 * P, white, 800); }
  return new Promise((res, rej) => c.toBlob(v => v ? res(v) : rej(new Error('blob')), 'image/png'));
}

/* ---------- Ablauf ---------- */
const CSS = `
#dlgRb{inset:0;margin:0;width:100vw;max-width:100vw;height:100%;height:100dvh;max-height:none;padding:0!important;border:0;border-radius:0;overflow:hidden;background:#14040a;color:#fff;-webkit-user-select:none;user-select:none;touch-action:none}
#dlgRb::backdrop{background:rgba(0,0,0,.72)}
#dlgRb:focus{outline:none}
@media(min-width:560px) and (min-height:500px){#dlgRb{margin:auto;width:min(440px,92vw);height:min(94dvh,860px);border-radius:28px}}
#rbS{position:absolute;inset:0;container-type:size;background:linear-gradient(160deg,var(--a),var(--b))}
#rbS .rbwave{position:absolute;left:0;right:0;bottom:0;height:var(--lvl);transition:height 1s;pointer-events:none;color:var(--ac);opacity:.13}
#rbS .rbwave svg{position:absolute;left:0;bottom:100%;width:200%;height:26px;margin-bottom:-1px;animation:rbw 7s linear infinite;display:block}
#rbS .rbwave::after{content:'';position:absolute;inset:0;background:currentColor}
@keyframes rbw{to{transform:translateX(-50%)}}
.rbhead{position:absolute;left:0;right:0;top:0;z-index:3;padding:calc(env(safe-area-inset-top) + 10px) 14px 0}
.rbbars{display:flex;gap:4px}.rbbars i{flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,.3);overflow:hidden}
.rbbars u{display:block;height:100%;width:0;background:#fff;border-radius:3px}.rbbars .d u{width:100%}.rbbars .r u{animation:rbp var(--ms) linear forwards}
@keyframes rbp{to{width:100%}}
.rbbar2{display:flex;align-items:center;gap:4px;margin-top:6px;font-size:13px;font-weight:600}.rbbar2 span{flex:1}
.rbbar2 button{width:44px;height:44px;border:0;background:none;color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer;border-radius:50%}
.rbpage{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;justify-content:center;gap:2cqh;padding:calc(env(safe-area-inset-top) + 74px) 8cqw calc(env(safe-area-inset-bottom) + 28px)}
.rbpage.mid{text-align:center;align-items:center}
.rbpage p{margin:0;font-size:clamp(15px,4.6cqw,19px);line-height:1.4;color:rgba(255,255,255,.88);text-wrap:pretty}
.rbpage .rbk{font-weight:700;color:var(--ac)}
.rbpage h2{margin:0;font-size:clamp(20px,6.4cqw,28px);line-height:1.12;letter-spacing:-.02em;font-weight:800;overflow-wrap:anywhere;text-wrap:balance}
.rbpage h2.rbxl{font-size:clamp(30px,11.5cqw,50px);line-height:1.02}.rbxl em{font-style:normal;color:var(--ac);font-size:1.9em;letter-spacing:-.05em}
.rbn{display:block;font-size:clamp(56px,min(27cqw,24cqh),130px);line-height:.95;font-weight:800;letter-spacing:-.05em;color:var(--ac);font-variant-numeric:tabular-nums;white-space:nowrap}
.rbn[data-p^=CHF]{font-size:clamp(38px,15cqw,66px)}
.rbfn{font-size:12.5px!important;color:rgba(255,255,255,.72)!important}
.rba{animation:rbin .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*.14s + .1s)}
@keyframes rbin{from{opacity:0;transform:translateY(26px)}}
.rbglass{height:min(34cqh,230px);width:auto;display:block}.rbfill{animation:rbf 3.2s cubic-bezier(.3,.6,.3,1) both .3s}
@keyframes rbf{from{transform:translate(60px,62px)}to{transform:translate(0,0)}}
.rbbtl{display:flex;flex-wrap:wrap;gap:1cqw;color:var(--ac);font-size:clamp(20px,7.4cqw,32px);max-height:32cqh;overflow:hidden}
.rbbtl span{animation:rbpop .4s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(var(--i)*.05s + .7s)}
@keyframes rbpop{from{opacity:0;transform:scale(0) rotate(-25deg)}}
.rbmon{display:grid;grid-template-columns:repeat(12,1fr);gap:1.4cqw;height:34cqh;margin-top:1cqh}
.rbmon div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;min-height:0;font-size:12.5px;color:rgba(255,255,255,.75);gap:4px}.rbmon b{color:#fff;font-size:13px}
.rbmon i{width:100%;height:calc(var(--h)*.76);min-height:3px;border-radius:5px;background:rgba(255,255,255,.32);transform-origin:bottom;animation:rbg .7s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*.06s + .5s)}
.rbmon .on i{background:var(--ac)}.rbmon small{font-size:12px}
@keyframes rbg{from{transform:scaleY(0)}}
.rbgr svg{height:min(30cqh,210px);width:auto;display:block;margin-left:-3cqw}
.rbrows{display:grid;gap:1.8cqh;margin-top:1cqh}.rbrows>div{display:grid;grid-template-columns:1fr auto;gap:5px 12px;font-size:clamp(15px,4.6cqw,19px);font-weight:600}
.rbrows i{grid-column:1/-1;height:8px;border-radius:6px;background:rgba(255,255,255,.16);overflow:hidden}.rbrows u{display:block;height:100%;width:var(--w);border-radius:6px;background:var(--ac);transform-origin:left;animation:rbx .9s .6s cubic-bezier(.2,.8,.2,1) both}
@keyframes rbx{from{transform:scaleX(0)}}
.rbbest{display:grid;grid-template-columns:min(34cqw,150px) 1fr;gap:5cqw;align-items:center}
.rbpic{height:min(36cqh,290px);display:flex;align-items:center;justify-content:center;font-size:70px;filter:drop-shadow(0 14px 22px rgba(0,0,0,.45))}.rbpic *{pointer-events:none}
.rbpic .b3.b3.b3{background:none!important}.rbpic img{max-width:100%;height:100%;object-fit:contain}.rbpic .b3:not(.pf) img{transform:scale(1.4)}.rbpic>img{border-radius:12px}
.rbst{color:#ffd98a;letter-spacing:1px;white-space:nowrap}.rbst s{text-decoration:none;color:rgba(255,255,255,.28)}.rbbest .rbst{display:block;font-size:21px;margin:8px 0}
.rbpage .rbq{font-size:14px;font-style:italic}
.rbpage ol{list-style:none;margin:0;padding:0;display:grid;gap:1.3cqh}.rbpage li{display:grid;grid-template-columns:20px 1fr auto;gap:8px;align-items:center;font-weight:600;font-size:15px}.rbpage li>b{color:var(--ac)}.rbpage li span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rbpage li .rbst{font-size:13px}
.rbppl{display:flex;flex-wrap:wrap;gap:2cqh 5cqw;align-items:flex-end}.rbppl>div{display:flex;flex-direction:column;align-items:center;max-width:25cqw;font-size:15px}
.rbppl i{font-style:normal;width:calc(min(25cqw,14cqh)*var(--s));aspect-ratio:1;border-radius:50%;background:var(--ac);color:#0b2c25;font-weight:800;font-size:calc(min(9cqw,5cqh)*var(--s));display:flex;align-items:center;justify-content:center;margin-bottom:6px}
.rbppl b{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rbppl small{font-size:13px;color:rgba(255,255,255,.75)}
.rbfacts{display:grid;gap:1.6cqh;margin-top:1cqh}.rbfacts>div{border-top:1px solid rgba(255,255,255,.22);padding-top:1.3cqh}.rbfacts small{font-size:13px;color:var(--ac)}.rbfacts span{display:flex;justify-content:space-between;gap:14px;font-size:16px}.rbfacts em{font-style:normal;white-space:nowrap}
.rbfacts b{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.rbmed{width:min(44cqw,26cqh);aspect-ratio:1;border-radius:50%;background:var(--ac);color:#5a160f;display:flex;align-items:center;justify-content:center;font-size:calc(min(44cqw,26cqh)*.48);box-shadow:0 0 0 10px rgba(255,255,255,.12),0 0 0 24px rgba(255,255,255,.06);margin:24px}
.rbend{display:flex;flex-direction:column;align-items:center;gap:1.6cqh;height:100%;text-align:center}.rbcard{flex:1;min-height:0;max-width:100%;aspect-ratio:9/16;border-radius:18px;overflow:hidden;background:rgba(255,255,255,.08);box-shadow:0 16px 40px rgba(0,0,0,.45);animation:rbin .7s both}.rbcard:has(img){background:none;box-shadow:none;aspect-ratio:auto;width:100%;border-radius:0;display:flex;align-items:center;justify-content:center}.rbcard img{max-width:100%;max-height:100%;border-radius:18px;display:block}
.rbacts{display:flex;gap:10px;width:100%;justify-content:center}.rbacts button{min-height:48px;border:0;border-radius:14px;padding:0 clamp(10px,4.4cqw,18px);font-weight:700;cursor:pointer;background:rgba(255,255,255,.18);color:#fff;display:flex;align-items:center;gap:8px;white-space:nowrap}.rbacts .p{background:#fff;color:#4a1026}.rbacts button:disabled{opacity:.5}
#dlgRb button:focus-visible{outline:3px solid #fff;outline-offset:2px}
#dlgRb.pause *,#dlgRb.pause *::after{animation-play-state:paused!important}
@media(prefers-reduced-motion:reduce){#dlgRb *{animation:none!important;transition:none!important}.rbbars .r u{width:100%}}`;
const ICP = { pause: '<path d="M8.5 5v14M15.5 5v14"/>', play: '<path d="M8 5l11 7-11 7z"/>' }, icp = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICP[k]}</svg>`;

export function open(y, demo) {
  if (!document.getElementById('rbCss')) { const s = document.createElement('style'); s.id = 'rbCss'; s.textContent = CSS; document.head.append(s); }
  const o = yearData(demo ? demoWines(y) : wines, y), S = slides(o, demo);
  let d = document.getElementById('dlgRb'); if (d) d.remove(); d = document.createElement('dialog'); d.id = 'dlgRb'; d.tabIndex = -1; document.body.append(d);
  d.setAttribute('aria-label', t('Jahresrückblick', 'Year in review', 'Rétrospective') + ' ' + o.y);
  d.innerHTML = `<div id="rbS"><div class="rbwave"><svg viewBox="0 0 1200 26" preserveAspectRatio="none"><path fill="currentColor" d="M0 13q75-20 150 0t150 0 150 0 150 0 150 0 150 0 150 0 150 0v13H0z"/></svg></div><div class="rbpage"></div>
    <div class="rbhead"><div class="rbbars">${S.map(() => '<i><u></u></i>').join('')}</div><div class="rbbar2"><span>${demo ? t('Beispiel mit erfundenen Daten', 'Example with made-up data', 'Exemple avec des données fictives') : ''}</span><button type="button" id="rbPause"></button><button type="button" id="rbX" aria-label="${t('Schliessen', 'Close', 'Fermer')}">${ic('x')}</button></div></div></div>`;
  const $ = q => d.querySelector(q), page = $('.rbpage'), bars = [...d.querySelectorAll('.rbbars i')]; let i = 0, held = false, user = false, raf = 0, img = null;
  const sync = () => { d.classList.toggle('pause', held || user); const b = $('#rbPause'); b.innerHTML = icp(user ? 'play' : 'pause'); b.setAttribute('aria-label', user ? t('Weiter abspielen', 'Resume', 'Reprendre') : t('Pause', 'Pause', 'Pause')); b.hidden = calm() || !!S[i].last; b.style.display = b.hidden ? 'none' : ''; };
  const count = () => { cancelAnimationFrame(raf); const el = page.querySelector('.rbn'); if (!el || calm()) return; const n = +el.dataset.n, p = el.dataset.p; let v = 0, last = 0;
    el.setAttribute('aria-label', p + nf(n)); const step = ts => { if (last && !d.classList.contains('pause')) v += ts - last; last = ts; const k = Math.min(1, v / 1300); el.textContent = p + nf(Math.round(n * (1 - (1 - k) ** 3))); if (k < 1 && d.open) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  /* lange Wörter (z. B. Gewürztraminer) kleiner statt getrennt */
  const fit = () => { const h = page.querySelector('h2.rbxl'); if (!h) return; h.style.overflowWrap = 'normal'; let z = parseFloat(getComputedStyle(h).fontSize); while (h.scrollWidth > page.clientWidth * 0.84 + 1 && z > 22) h.style.fontSize = (z -= 2) + 'px'; h.style.overflowWrap = ''; };
  const show = k => { i = Math.max(0, Math.min(S.length - 1, k)); const s = S[i], r = $('#rbS').style; r.setProperty('--a', s.bg[0]); r.setProperty('--b', s.bg[1]); r.setProperty('--ac', s.ac); r.setProperty('--ms', (s.ms || 6500) + 'ms'); r.setProperty('--lvl', 6 + 62 * i / (S.length - 1) + '%');
    bars.forEach((b, j) => { b.className = ''; void b.offsetWidth; b.className = j < i || (j === i && s.last) ? 'd' : j === i ? 'r' : ''; });
    page.className = 'rbpage' + (s.mid ? ' mid' : ''); page.innerHTML = s.h; fit(); sync(); count(); if (s.last) end(); };
  const end = async () => { $('#rbAgain').onclick = () => { user = false; show(0); }; if (!img) img = shareImage(o, d, demo).then(blob => ({ blob, url: URL.createObjectURL(blob) }));
    try { const m = await img; const box = $('#rbImg'); if (!box) return; const im = new Image(); im.src = m.url; im.alt = `${t('Mein Weinjahr', 'My year in wine', 'Mon année en vins')} ${o.y}`; box.replaceChildren(im); const b = $('#rbShare'); b.disabled = false;
      b.onclick = async () => { if (await saveFile(m.blob, `Weinjahr_${o.y}.png`)) toast(t('Bild bereit', 'Image ready', 'Image prête')); }; }
    catch (e) { console.warn(e); img = null; toast(t('Das Bild konnte nicht erstellt werden.', 'The image could not be created.', 'L’image n’a pas pu être créée.')); } };
  $('.rbbars').addEventListener('animationend', e => { if (e.animationName === 'rbp') show(i + 1); });
  $('#rbX').onclick = () => d.close(); $('#rbPause').onclick = () => { user = !user; sync(); };
  /* Tippen: rechts weiter, links zurück. Halten: Pause. Wischen: seitlich blättern, nach unten schliessen. */
  let p = null; const s = $('#rbS');
  s.onpointerdown = e => { if (e.target.closest('button') || !e.isPrimary || e.button) return; p = { x: e.clientX, y: e.clientY, t: Date.now() }; held = true; sync(); };
  s.onpointerup = e => { if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Date.now() - p.t; p = null; held = false; sync();
    if (dy > 90 && dy > Math.abs(dx)) return d.close(); if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return show(i + (dx < 0 ? 1 : -1)); if (dt > 350 || Math.hypot(dx, dy) > 14) return;
    const b = s.getBoundingClientRect(); if (e.clientX - b.left < b.width * 0.33) show(i - 1); else if (!S[i].last) show(i + 1); };
  s.onpointercancel = s.onpointerleave = () => { if (p) { p = null; held = false; sync(); } }; s.oncontextmenu = e => e.preventDefault();
  d.onkeydown = e => { if (e.key === 'ArrowRight') show(i + 1); else if (e.key === 'ArrowLeft') show(i - 1); else if (e.key === ' ' && !e.target.closest('button')) { user = !user; sync(); } else return; e.preventDefault(); };
  const vis = () => { held = document.hidden; sync(); }; document.addEventListener('visibilitychange', vis);
  d.addEventListener('close', () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); if (img) img.then(m => URL.revokeObjectURL(m.url)).catch(() => {}); d.remove(); });
  d.showModal(); d.focus(); show(0);
}
