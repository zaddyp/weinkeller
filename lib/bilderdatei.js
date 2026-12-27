// Private Bilddatei: ZIP mit Flaschenbildern für das Verzeichnis. Bleibt auf dem Gerät (eigene IndexedDB) und wird nirgends hingeschickt.
// Aufbau: bilder.json {"app":"weinkeller","art":"bilder","v":1,"name":"…"} und b/<Kennung aus catalog.json>.jpg|png|webp, unkomprimiert (tools/bilderdatei.py).
// Gelesen wird stückweise direkt aus der Datei, damit auch grosse Dateien auf dem iPhone Platz haben.
const TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }, MAX = { file: 400e6, one: 8e6, count: 20000 };
const bad = () => new Error('Das ist keine lesbare Bilddatei.');
const bytes = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer());

/** Inhaltsverzeichnis der ZIP: [{ id, type, at, size }] und der Name aus bilder.json. */
async function index(f) {
  if (f.size > MAX.file) throw new Error('Die Datei ist zu gross.');
  const t0 = Math.max(0, f.size - 65557), tail = await bytes(f, t0, f.size), tv = new DataView(tail.buffer); let e = tail.length - 22;
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const n = tv.getUint16(e + 10, true), len = tv.getUint32(e + 12, true), from = tv.getUint32(e + 16, true), d = await bytes(f, from, from + len), v = new DataView(d.buffer), items = []; let p = 0, meta = null;
  for (let i = 0; i < n && items.length < MAX.count; i++) {
    if (p + 46 > d.length || v.getUint32(p, true) !== 0x02014b50) throw bad();
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), path = new TextDecoder().decode(d.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); if (how !== 0 || size > MAX.one || /__MACOSX/.test(path)) continue;
    const m = path.match(/(?:^|\/)([\w.:-]{1,80})\.(\w+)$/); if (!m) continue;
    if (m[0].endsWith('bilder.json')) meta = { at, size }; else if (TYPE[m[2].toLowerCase()]) items.push({ id: m[1], type: TYPE[m[2].toLowerCase()], at, size });
  }
  let info = {}; if (meta) try { info = JSON.parse(new TextDecoder().decode(await body(f, meta))) || {}; } catch (_) {}
  if (info.app !== 'weinkeller') throw new Error('Das ist keine Bilddatei für den Weinkeller.');
  if (!items.length) throw new Error('In der Datei sind keine Bilder.');
  return { name: String(info.name || '').slice(0, 60), items: items.sort((a, b) => a.at - b.at) };
}
const head = (v, at) => { if (v.getUint32(at, true) !== 0x04034b50) throw bad(); return 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); };
async function body(f, x) { const h = await bytes(f, x.at, x.at + 30), s = x.at + head(new DataView(h.buffer), 0); return bytes(f, s, s + x.size); }

let db = null, ids = new Set(), info = null; const urls = new Map();
const open = () => new Promise((res, rej) => { const r = indexedDB.open('weinkeller-bilder', 1); r.onupgradeneeded = () => { r.result.createObjectStore('b'); r.result.createObjectStore('info'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = (f, m = 'readonly') => new Promise((res, rej) => { const t = db.transaction(['b', 'info'], m), q = f(t.objectStore('b'), t.objectStore('info')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('Der Speicher auf dem Gerät reicht nicht.')); });
export async function load() { db = db || await open(); info = await tx((b, i) => i.get('info')) || null; ids = new Set(info ? await tx(b => b.getAllKeys()) : []); }
export const has = id => ids.has(id), state = () => info && ids.size ? { ...info, n: ids.size } : null;
export async function blob(id) { const x = ids.has(id) && await tx(b => b.get(id)); return x ? new Blob([x.data], { type: x.type }) : null; }
export async function url(id) { if (urls.has(id)) return urls.get(id); const b = await blob(id); if (!b) return ''; if (urls.size > 400) { const [k, u] = urls.entries().next().value; URL.revokeObjectURL(u); urls.delete(k); } const u = URL.createObjectURL(b); urls.set(id, u); return u; }
/** Erkannte Lage des Etiketts je Bild (nur Koordinaten); wird mit der Bilddatei gelöscht */
export const geo = id => tx((b, i) => i.get('g:' + id)).catch(() => null), setGeo = (id, g) => tx((b, i) => i.put(g, 'g:' + id), 'readwrite').catch(() => {});
/** Liest die Datei ein und ersetzt eine frühere. say(fertig, alle) meldet den Fortschritt. */
export async function add(f, say = () => {}) {
  const { name, items } = await index(f), at = Date.now(), size = f.size, st = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
  if (st && st.quota && st.quota - st.usage + (info && info.size || 0) < size) throw new Error('Der Speicher auf dem Gerät reicht nicht.'); // vor dem Ersetzen prüfen: die frühere Datei bleibt
  await clear();
  try {
    for (let i = 0; i < items.length;) { // Häppchen von höchstens 4 MB
      let j = i, end = items[i].at; while (j < items.length && j - i < 400 && items[j].at + items[j].size - items[i].at < 4e6 + MAX.one * (j === i)) { end = items[j].at + 30 + 600 + items[j].size; j++; }
      const base = items[i].at, u = await bytes(f, base, Math.min(f.size, end)), v = new DataView(u.buffer), part = items.slice(i, j).map(x => { const s = x.at - base + head(v, x.at - base); return [x.id, { type: x.type, data: u.slice(s, s + x.size) }]; });
      await tx((b, k) => { for (const [id, x] of part) b.put(x, id); k.put({ name, at, size }, 'info'); }, 'readwrite'); i = j; say(i, items.length);
    }
  } catch (e) { await clear().catch(() => {}); throw e; }
  await load(); return ids.size;
}
export async function clear() { if (!db) await load(); await tx((b, i) => { b.clear(); i.clear(); }, 'readwrite'); ids = new Set(); info = null; urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); }
