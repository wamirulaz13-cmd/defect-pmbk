// Simpan fail app supaya boleh dibuka tanpa internet. Tukar V setiap kali app dikemas kini.
const V='defect-pmbk-3',PDF='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const CORE=['./','index.html','local.js','manifest.webmanifest','icon-192.png','icon-512.png','plans/logo.jpg',PDF];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('defect-pmbk-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.protocol.startsWith('http'))return;
  const own=u.origin===location.origin,font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(!own&&!font&&u.href!==PDF)return;
  const keep=r=>{if(r.ok||r.type==='opaque'){const c=r.clone();e.waitUntil(caches.open(V).then(x=>x.put(e.request,c)))}return r};
  const hit=()=>caches.match(e.request,{ignoreSearch:own,ignoreVary:true});
  e.respondWith(own?fetch(e.request).then(keep).catch(async()=>await hit()||(e.request.mode==='navigate'?caches.match('index.html'):Response.error()))
    :hit().then(r=>r||fetch(e.request).then(keep)));
});
