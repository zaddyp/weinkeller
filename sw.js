// Offline-Cache für Mein Weinkeller. Bei jeder neuen Version VERSION erhöhen.
const VERSION='wk-44';
const CUSTOM='wk-custom'; // eigenes App-Symbol und Manifest, von der Seite geschrieben
const CORE=['./','index.html','manifest.webmanifest','catalog.json','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png',
  'lib/xlsx.full.min.js','lib/jspdf.umd.min.js','lib/jspdf.plugin.autotable.min.js'];
self.addEventListener('install',e=>{ e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())); });
self.addEventListener('activate',e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION&&k!==CUSTOM).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url); if(url.origin!==location.origin) return;
  if(/\/manifest\.webmanifest$/.test(url.pathname)||/\/custom\/icon-\d+\.png$/.test(url.pathname)){ // eigenes Symbol zuerst
    e.respondWith(caches.open(CUSTOM).then(c=>c.match(url.origin+url.pathname)).then(hit=>hit||caches.match(req,{ignoreSearch:true}).then(h=>h||fetch(req))));
    return;
  }
  if(/(aktionen|catalog|catalog_meta|anfragen)\.json$/.test(url.pathname)){ // immer zuerst Netz, damit Aktionen und Verzeichnisse aktuell sind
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
