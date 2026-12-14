// Releases: change the version in js/version.js only. That file is checked for changes too, so phones notice the update.
importScripts('js/version.js');
const C='pocket-ledger-'+self.APP_VER,F='pl-fonts';
const A=['./','index.html','privacy.html','css/app.css','css/bg.svg','js/version.js','js/boot.js','js/storage.js','js/app.js','js/money.js','js/extras.js','js/ui.js','js/planning.js','js/safe.js','manifest.json','icon.svg','icon-192.png','icon-512.png'];
A.push(...['arctic','aurora','ivory','midnight-glass','vintage','breeze','midnight-pro','nature','sunset-glow']
  .map(theme=>'assets/themes/'+theme+'.jpg'));
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(C).then(c=>Promise.all(A.map(u=>fetch(new Request(u,{cache:'reload'})).then(r=>r.ok?c.put(u,r):0).catch(()=>0)))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==F).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!='GET')return;
  const u=new URL(q.url);
  if(u.origin==location.origin){
    // Cache first = instant start, works offline. New versions arrive through the install step above.
    e.respondWith(caches.match(q,{ignoreSearch:true}).then(r=>r||fetch(q).then(res=>{
      if(res.ok){const c=res.clone();caches.open(C).then(x=>x.put(q,c))}return res;
    }).catch(()=>q.mode=='navigate'?caches.match('index.html'):Response.error())));
  }else if(u.hostname=='fonts.googleapis.com'||u.hostname=='fonts.gstatic.com'){
    // Fonts: use the saved copy, refresh it quietly in the background.
    e.respondWith(caches.open(F).then(c=>c.match(q).then(r=>{
      const n=fetch(q).then(res=>{if(res.ok||res.type=='opaque')c.put(q,res.clone());return res}).catch(()=>r);
      return r||n;
    })));
  }
});
