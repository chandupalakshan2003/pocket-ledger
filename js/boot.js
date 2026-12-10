/* Shared by first paint and the Appearance picker. */
const THEMES=[
  ['classic','Classic','dark'],
  ['arctic','Arctic Glass','light'],
  ['aurora','Aurora Dark','dark'],
  ['ivory','Ivory Minimal','light'],
  ['midnight-glass','Midnight Glass','dark'],
  ['vintage','Vintage Paper','light'],
  ['breeze','Light Breeze','light'],
  ['midnight-pro','Midnight Pro','dark'],
  ['nature','Nature Flow','dark'],
  ['sunset-glow','Sunset Glow','dark']
];
const retiredThemes={ocean:'arctic',rose:'ivory',violet:'midnight-glass',sunset:'sunset-glow'};
const NAV_STYLES=[
  ['dock','Dock Navigator'],
  ['pill','Slide Pill Navigator'],
  ['arc','Arc Floating Navigator'],
  ['edge','Vertical Edge Navigator'],
  ['fan','Floating Menu']
];
const navStyle=id=>NAV_STYLES.some(([key])=>key===id)?id:'dock';
document.documentElement.dataset.nav='dock';
const themeChoice=id=>THEMES.find(t=>t[0]===id||t[0]===retiredThemes[id])||THEMES[0];
function themeMode(mode,theme,systemLight){
  if(mode==='auto')return systemLight?'light':'dark';
  if(mode==='theme')return theme[2];
  return mode==='light'?'light':'dark';
}
/* Apply the saved theme before anything is drawn (no colour flash). */
try{
  const o=JSON.parse(localStorage.getItem('pocket_ledger_v2')||'null'),h=document.documentElement;
  const th=themeChoice(o?.theme);
  const md=o?o.mode||'dark':'auto';
  h.dataset.theme=th[0];h.dataset.hand=o&&o.hand=='l'?'left':'right';
  h.dataset.nav=navStyle(o?.nav);
  h.dataset.mode=themeMode(md,th,md==='auto'&&matchMedia('(prefers-color-scheme: light)').matches);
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
