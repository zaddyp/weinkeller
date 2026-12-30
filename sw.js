// Offline-Cache für Mein Weinkeller. Bei jeder neuen Version VERSION erhöhen.
const VERSION='wk-105';
const CUSTOM='wk-custom'; // eigenes App-Symbol und Manifest, von der Seite geschrieben
const FOTOS='wk-fotos'; // bereits geladene Verzeichnisbilder: Kellerweine, die noch darauf zeigen, behalten so ihr Foto
const CORE=['./','index.html','manifest.webmanifest','catalog.json','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png',
  'lib/xlsx.full.min.js','lib/jspdf.umd.min.js','lib/jspdf.plugin.autotable.min.js','lib/flasche3d.js','lib/etikett.js','lib/etikett-arbeiter.js','lib/bilderdatei.js','lib/freistellen.js','lib/rechnung.js','lib/rechnungsfoto.js','lib/rueckblick.js','lib/keller3d.js','lib/keller3d-stoffe.js','lib/keller3d-szenen.js','lib/grundriss.js','lib/OrbitControls.js','lib/RoomEnvironment.js','lib/zusammenfuehren.js','lib/three.module.min.js'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())); });
// Fotos und die Lesehilfen für Rechnungen (pdf.js 1,5 MB, Texterkennung 6 MB, erst bei Gebrauch geladen) überstehen ein Update
async function keepPhotos(k){ const alt=await caches.open(k), neu=await caches.open(FOTOS);
  for(const q of await alt.keys()) if(/\/cat\/[^/]+\.jpg$|\/lib\/(ocr\/.+|pdf\.(worker\.)?min\.js)$/.test(new URL(q.url).pathname)){ const r=await alt.match(q); if(r&&r.ok) await neu.put(q,r); } }
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION&&k!==CUSTOM&&k!==FOTOS).map(k=>keepPhotos(k).catch(()=>{}).then(()=>caches.delete(k))))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url); if(url.origin!==location.origin) return;
  if(/\/manifest\.webmanifest$/.test(url.pathname)||/\/custom\/icon-\d+\.png$/.test(url.pathname)){ // eigenes Symbol zuerst
    e.respondWith(caches.open(CUSTOM).then(c=>c.match(url.origin+url.pathname)).then(hit=>hit||caches.match(req,{ignoreSearch:true}).then(h=>h||fetch(req))));
    return;
  }
  if(/(aktionen|catalog|catalog_meta|anfragen|bildrechte|bildlinks|umrisse)\.json$/.test(url.pathname)){ // immer zuerst Netz, damit Aktionen und Verzeichnisse aktuell sind
    e.respondWith(fetch(req).then(r=>{ if(r.ok){ const c=r.clone(); caches.open(VERSION).then(x=>x.put(req,c)); } return r; }).catch(()=>caches.match(req)));
    return;
  }
  const page=req.mode==='navigate'||url.pathname.endsWith('/')||url.pathname.endsWith('index.html');
  if(page){ // zuerst Netz (damit Updates ankommen), sonst Cache
    e.respondWith(fetch(req).then(r=>{ const c=r.clone(); caches.open(VERSION).then(x=>x.put('index.html',c)); return r; }).catch(()=>caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{ if(r.ok){ const c=r.clone(); caches.open(VERSION).then(x=>x.put(req,c)); } return r; })));
});
