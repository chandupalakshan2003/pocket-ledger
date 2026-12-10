/* Apply the saved theme before anything is drawn (no colour flash). */
try{
  const o=JSON.parse(localStorage.getItem('pocket_ledger_v2')||'null'),h=document.documentElement;
  const th=o&&['classic','ocean','rose','violet','sunset'].includes(o.theme)?o.theme:'classic';
  const md=o?o.mode||'dark':'auto';
  h.dataset.theme=th;h.dataset.hand=o&&o.hand=='l'?'left':'right';
  h.dataset.mode=md=='light'||(md=='auto'&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';
}catch(e){}
/* Starts the service worker, shows the "new version" pill, and loads fonts without blocking the first paint. */
document.getElementById('fnt').media='all';
document.getElementById('updb').onclick=()=>location.reload();
if('serviceWorker' in navigator){
  const had=navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update()});
    setInterval(()=>r.update(),36e5);
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)document.getElementById('upd').classList.add('on')});
}
