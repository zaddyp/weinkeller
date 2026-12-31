// Prüft vor jeder Veröffentlichung die wichtigsten Abläufe in der echten App: öffnen, Wein speichern, Sicherung zurückspielen.
// Lokal: npm install --no-save playwright@1.63.0 && npx playwright install chromium && node --test tools/app.test.mjs
// Anderer Browser: BROWSER=webkit (Safari). Die Tests nutzen Funktionen und ids der App statt Knopftexten, damit sie einen Umbau der Oberfläche überstehen.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import playwright from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const HTML = readFileSync(path.join(ROOT, 'index.html'), 'utf8'), SW = readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

let server, base, browser;
test.before(async () => {
  server = http.createServer(async (q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    try { if (!f.startsWith(ROOT + path.sep)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await playwright[process.env.BROWSER || 'chromium'].launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

/* Ein frisches, leeres Gerät. Begrüssung und Neuigkeiten gelten als gesehen, fremde Server sind gesperrt */
async function geraet() {
  const { defaultBrowserType, ...iphone } = playwright.devices['iPhone 14 Pro'];
  const ctx = await browser.newContext({ ...iphone, locale: 'de-CH', serviceWorkers: 'block', acceptDownloads: true });
  await ctx.route(u => u.protocol.startsWith('http') && u.hostname !== '127.0.0.1', r => r.abort());
  await ctx.addInitScript(terms => {
    for (const [k, v] of Object.entries({ wk_tut_done: '1', wk_news_v: '999.0.0', wk_terms: terms, wk_setup_done: '1', wk_lang: 'de', wk_tuts: '{}' })) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    Object.defineProperty(navigator, 'canShare', { value: undefined }); // Sicherung als Download statt über «Teilen»
  }, HTML.match(/TERMS_V\s*=\s*'?(\w+)/)[1]);
  const p = await ctx.newPage(), fehler = [];
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => fehler.push(e.message));
  await laden(p);
  return { ctx, p, fehler };
}
async function laden(p) {
  await p.goto(base);
  await p.waitForFunction('typeof DB!=="undefined"&&DB.db&&CATALOG&&CATALOG.length');
  await p.waitForTimeout(500);
  await zu(p);
}
const zu = p => p.evaluate(`document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);
const gespeichert = p => p.evaluate('DB.all()');
// Eigene Schleife: waitForFunction wertet ein Promise schon als «wahr» und würde gar nicht warten
async function bis(p, was, text) {
  for (const ende = Date.now() + 15000; Date.now() < ende; await p.waitForTimeout(50)) if (await p.evaluate(`DB.all().then(a=>!!(${was}))`)) return;
  assert.fail(text);
}

/* Einen neuen Wein über das Formular erfassen */
async function erfassen(p, name, menge) {
  await p.evaluate('void openEdit(makeWine({}),true)');
  await p.fill('#editForm [name=name]', name);
  await p.fill('#editForm [name=quantity]', String(menge));
  await p.click('#editForm [type=submit]');
  await bis(p, `a.some(w=>w.name===${JSON.stringify(name)})`, `«${name}» wurde nicht gespeichert`);
  await zu(p);
}
/* Sicherung einlesen und die Rückfrage bestätigen */
async function einlesen(p, datei) { await p.setInputFiles('#restoreFile', datei); await p.click('#askOk'); }

test('App öffnet ohne Fehler, alle Seiten lassen sich anzeigen', async () => {
  const { ctx, p, fehler } = await geraet();
  const seiten = await p.$$eval('nav.tabs [data-view]', l => l.map(b => b.dataset.view));
  assert.ok(seiten.length >= 4, 'Navigation fehlt');
  for (const v of seiten) {
    await p.click(`nav.tabs [data-view="${v}"]`); await p.waitForTimeout(250);
    assert.ok((await p.evaluate(`document.body.innerText.length`)) > 50, `Seite «${v}» ist leer`);
    await zu(p);
  }
  assert.deepEqual(fehler, []);
  await ctx.close();
});

test('Wein erfassen und bearbeiten: Beides ist nach einem Neustart noch da', async () => {
  const { ctx, p, fehler } = await geraet();
  await erfassen(p, 'Testwein Barolo', 3);
  await p.evaluate(`void openEdit(wines.find(w=>w.name==='Testwein Barolo'))`);
  await p.fill('#editForm [name=quantity]', '5');
  await p.click('#editForm [type=submit]');
  await bis(p, `a.some(w=>w.name==='Testwein Barolo'&&w.quantity===5)`, 'Die Änderung wurde nicht gespeichert');
  await laden(p);
  assert.deepEqual(await p.evaluate(`wines.map(w=>[w.name,w.quantity])`), [['Testwein Barolo', 5]]);
  assert.deepEqual(fehler, []);
  await ctx.close();
});

test('Sicherung: Ein neues Gerät hat danach denselben Keller, und ein voller Speicher löscht nichts', async () => {
  const alt = await geraet(), dir = await mkdtemp(path.join(tmpdir(), 'wk-'));
  await erfassen(alt.p, 'Testwein Merlot', 2);
  await erfassen(alt.p, 'Testwein Chasselas', 6);
  await alt.p.evaluate(`(async()=>{ const w=wines.find(x=>x.name==='Testwein Merlot'); w.photos=['${PIXEL}']; w.rating=4; w.notes='Notiz ä «ü»';
    w.tastings=[{id:'t1',date:'2026-05-01',bottles:1,rating:5,note:'fein',people:['Anna']}]; await save(w); })()`);
  const kern = l => l.map(w => ({ id: w.id, name: w.name, quantity: w.quantity, photos: w.photos, rating: w.rating, notes: w.notes, tastings: w.tastings, purchases: w.purchases })).sort((a, b) => a.id < b.id ? -1 : 1);
  const vorher = kern(await gespeichert(alt.p));
  assert.equal(vorher.length, 2);

  const lade = alt.p.waitForEvent('download');
  await alt.p.evaluate(`void document.querySelector('#btnBackup').click()`);
  const datei = path.join(dir, 'sicherung.json'); await (await lade).saveAs(datei);
  assert.deepEqual(alt.fehler, []); await alt.ctx.close();

  const neu = await geraet();
  await erfassen(neu.p, 'Wird ersetzt', 1);
  await einlesen(neu.p, datei);
  await bis(neu.p, `a.length===2&&!a.some(w=>w.name==='Wird ersetzt')`, 'Die Sicherung wurde nicht eingelesen');
  await neu.p.waitForTimeout(500);
  await laden(neu.p);
  assert.deepEqual(kern(await neu.p.evaluate('JSON.parse(JSON.stringify(wines))')), vorher);

  // Speicher voll: Der bisherige Keller muss bleiben
  const andere = path.join(dir, 'andere.json');
  await writeFile(andere, JSON.stringify({ app: 'weinkeller', exportedAt: new Date().toISOString(), wines: [{ id: 'n1', name: 'Neu 1' }, { id: 'n2', name: 'Neu 2' }] }));
  await neu.p.evaluate(`window._voll=0; { const put=IDBObjectStore.prototype.put; IDBObjectStore.prototype.put=function(v){ if(v&&v.id==='n2'){ window._voll++; throw new DOMException('voll','QuotaExceededError'); } return put.apply(this,arguments); }; }`);
  await einlesen(neu.p, andere);
  await neu.p.waitForFunction('window._voll>0'); await neu.p.waitForTimeout(700);
  assert.deepEqual(kern(await gespeichert(neu.p)), vorher, 'Der bisherige Keller ist beim gescheiterten Einlesen verloren gegangen');
  assert.deepEqual(neu.fehler, []);
  await neu.ctx.close();
});

test('Offline-Dateien vollständig, Cache-Nummer bei Änderungen an der App erhöht', () => {
  const core = [...SW.match(/const CORE=\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.ok(core.length > 5);
  assert.deepEqual(core.filter(f => f !== './' && !existsSync(path.join(ROOT, f))), [], 'Diese Dateien fehlen, die App liesse sich nicht aktualisieren');
  const nr = s => +s.match(/const VERSION='wk-(\d+)'/)[1], ref = process.env.BASE_REF; // nur im Pull Request: Vergleich mit main
  if (!ref) return void nr(SW);
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 });
  const app = git('diff', '--name-only', ref, 'HEAD', '--', 'index.html', 'lib').trim();
  if (app) assert.ok(nr(SW) > nr(git('show', `${ref}:sw.js`)), 'VERSION in sw.js erhöhen, sonst erhalten die Geräte die neue Version nicht');
});
