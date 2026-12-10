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
