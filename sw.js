// Releases: change the version in js/version.js only. That file is checked for changes too, so phones notice the update.
importScripts('js/version.js');
const C='pocket-ledger-'+self.APP_VER;
const A=['./','index.html','privacy.html','css/app.css','css/doc.css','js/version.js','js/boot.js','js/app.js','js/core.js','js/store.js','js/ui.js','js/views.js','js/charts.js','js/entry.js','js/forms.js','js/gates.js','js/icons.js',
  'manifest.json','icon.svg','assets/fonts/bricolage.woff2','assets/fonts/instrument.woff2','assets/icons/icon-192.png','assets/icons/icon-512.png','assets/icons/maskable-512.png','assets/icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(C).then(c=>Promise.all(A.map(u=>fetch(new Request(u,{cache:'reload'})).then(r=>r.ok?c.put(u,r):0).catch(()=>0)))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!=='GET')return;
  if(new URL(q.url).origin!==location.origin)return;
  // Cache first: instant start and works offline. New versions arrive through the install step above.
  e.respondWith(caches.match(q,{ignoreSearch:true}).then(r=>r||fetch(q).then(res=>{
    if(res.ok){const c=res.clone();caches.open(C).then(x=>x.put(q,c))}return res;
  }).catch(()=>q.mode==='navigate'?caches.match('index.html'):Response.error())));
});
