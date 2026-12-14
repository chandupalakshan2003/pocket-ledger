/* Runs before anything is drawn: picks the saved theme (no flash), registers the offline worker, shows the "new version" pill. */
(function(){
  try{
    var m=JSON.parse(localStorage.getItem('pl_meta')||'{}'),h=document.documentElement;
    var t=['treasury','sapphire','amethyst','rosewood','graphite'].indexOf(m.theme)>-1?m.theme:'treasury',md=m.mode||'auto';
    h.dataset.theme=t;h.dataset.mode=md==='auto'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):md;
  }catch(e){}
  if('serviceWorker' in navigator){
    var had=navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(function(r){
      document.addEventListener('visibilitychange',function(){if(!document.hidden)r.update()});
      setInterval(function(){r.update()},36e5);
    }).catch(function(){});
    navigator.serviceWorker.addEventListener('controllerchange',function(){if(had){var u=document.getElementById('upd');if(u)u.classList.add('on')}});
  }
  document.addEventListener('DOMContentLoaded',function(){var b=document.getElementById('updb');if(b)b.onclick=function(){location.reload()}});
})();
