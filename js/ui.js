/* Pocket Ledger v1.2 – themes, round fan menu, profile photo. Loaded after app.js, before safe.js. */

/* ---------- themes ---------- */
const THEMES=[
  ['classic','Classic',['#cfae6f','#060908'],['#8a6a1f','#f4efe3']],
  ['ocean','Ocean',['#5cc8e8','#050b12'],['#0b78a0','#eaf4f8']],
  ['rose','Rose',['#f08aa8','#0d070a'],['#b83a64','#fbeff2']],
  ['violet','Violet',['#a995f0','#09070f'],['#5b43c4','#f1eefb']],
  ['sunset','Sunset',['#ff9a52','#0f0805'],['#c4561a','#fbf0e6']]
];
function applyHand(){document.documentElement.dataset.hand=S.hand=='l'?'left':'right'}
const lightMQ=window.matchMedia?matchMedia('(prefers-color-scheme: light)'):null;
const isLight=()=>S.mode=='light'||(S.mode=='auto'&&!!lightMQ&&lightMQ.matches);
function applyTheme(){
  const h=document.documentElement;
  applyHand();
  h.dataset.theme=THEMES.some(t=>t[0]==S.theme)?S.theme:'classic';
  h.dataset.mode=isLight()?'light':'dark';
  const bg=getComputedStyle(h).getPropertyValue('--bg').trim(),m=document.querySelector('meta[name=theme-color]');
  if(m&&bg)m.content=bg;
}
if(lightMQ&&lightMQ.addEventListener)lightMQ.addEventListener('change',()=>{if(S.mode=='auto')applyTheme()});

/* ---------- profile photo ---------- */
const okPic=p=>typeof p=='string'&&p.length<2e5&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p);
if(!okPic(S.pic))S.pic='';
function pickPhoto(file){
  if(!file||!/^image\//.test(file.type))return toast('Please choose a photo');
  const url=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{
    const z=256,c=document.createElement('canvas'),m=Math.min(im.width,im.height);
    c.width=c.height=z;
    c.getContext('2d').drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,z,z);
    URL.revokeObjectURL(url);
    S.pic=c.toDataURL('image/jpeg',.82);persist();toast('Photo updated');render();
  };
  im.onerror=()=>{URL.revokeObjectURL(url);toast('Couldn’t read that photo')};
  im.src=url;
}

/* ---------- round fan menu ---------- */
const NAVI=[
  [0,'Home',IC[0]],[1,'Spending',IC[1]],[7,'Insights','M4 20V10M10 20V4M16 20v-7M22 20H2'],[2,'Debts',IC[2]],[3,'To buy',IC[3]],
  [6,'Notes','M6 3h9l4 4v14H6zM9 12h7M9 16h5'],
  [5,'History','M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z'],
  [4,'Settings','M20 21v-1a5 5 0 00-5-5H9a5 5 0 00-5 5v1M12 11a4 4 0 100-8 4 4 0 000 8z']
];
$('#app').insertAdjacentHTML('beforeend',
  '<div id="fm"><div id="fmd"></div><div id="fml">'+
  NAVI.map((n,i)=>'<button class="fi'+(n[0]=='add'?' add':'')+'" data-n="'+n[0]+'" style="--i:'+i+'"><span class="fl">'+n[1]+'</span><span class="fc"><svg viewBox="0 0 24 24"><path d="'+n[2]+'"/></svg></span></button>').join('')+
  '</div><button id="qadd" aria-label="Add"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button id="fmb" aria-label="Menu" aria-expanded="false">'+
  '<svg class="g" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>'+
  '<svg class="x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>');
const fm=$('#fm');
const setMenu=o=>{fm.classList.toggle('on',o);$('#fmb').setAttribute('aria-expanded',o?'true':'false')};
$('#fmb').addEventListener('click',()=>{setMenu(!fm.classList.contains('on'));if(navigator.vibrate)navigator.vibrate(8)});
$('#fmd').addEventListener('click',()=>setMenu(false));
$('#qadd').addEventListener('click',()=>{setMenu(false);if(navigator.vibrate)navigator.vibrate(8);addNew()});
$('#fml').addEventListener('click',e=>{
  const b=e.target.closest('.fi');if(!b)return;
  setMenu(false);
  if(b.dataset.n=='add')return setTimeout(addNew,120);
  const t=+b.dataset.n;
  if(t!=S.tab){if(t>3&&S.tab<=3)S.prev=S.tab;go(t)}
});

/* ---------- keep nav highlight + avatar in sync after every render ---------- */
const _cl=close;close=function(){_cl();$('#app').scrollTop=0};
function uiSync(){
  $('#app').scrollTop=0;
  const nd=dueN().length;$('#fmb').classList.toggle('bd',nd>0);
  if(S.tab==0&&nd)$('#main').insertAdjacentHTML('afterbegin','<button class="rmd" data-go="6"><b>'+nd+' reminder'+(nd>1?'s':'')+' due</b><span>Open Notes</span></button>');
  document.querySelectorAll('.fi[data-n]').forEach(b=>b.classList.toggle('on',b.dataset.n==String(S.tab)));
  const v=$('#av');
  if(v){
    if(okPic(S.pic)&&S.tab==0){v.textContent='';v.style.backgroundImage='url("'+S.pic+'")';v.classList.add('pic')}
    else{v.style.backgroundImage='';v.classList.remove('pic')}
  }
}
const _rd2=render;
render=function(a){_rd2(a);uiSync()};

/* ---------- Settings cards: Profile + Appearance ---------- */
function xa(){
  const card='<div class="card" style="margin-top:12px">',pic=okPic(S.pic),lt=isLight();
  const ini=S.name?S.name.trim().charAt(0).toUpperCase():'👤';
  const cur=THEMES.find(t=>t[0]==S.theme)||THEMES[0];
  return card+'<span class="lbl">Profile</span><div class="pfr"><div class="pfa"'+(pic?' style="background-image:url(\''+S.pic+'\');color:transparent"':'')+'>'+sh(ini)+'</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="pfPick">'+(pic?'Change photo':'Add photo')+'</button>'+(pic?'<button class="btn ghost" id="pfDel">Remove</button>':'')+'</div></div>'+
    '<input type="file" id="pf" accept="image/*" hidden><p class="lbl" style="margin-top:10px">Your photo stays on this phone.</p></div>'+
    card+'<span class="lbl">Appearance</span><div class="seg" style="margin:10px 0 4px">'+
    [['auto','Auto'],['light','Light'],['dark','Dark']].map(k=>'<button data-md="'+k[0]+'" class="'+(S.mode==k[0]?'on':'')+'">'+k[1]+'</button>').join('')+'</div>'+
    '<div class="thm">'+THEMES.map(t=>{const c=lt?t[3]:t[2];return '<button data-th="'+t[0]+'" class="'+(S.theme==t[0]?'on':'')+'" aria-label="'+t[1]+'" style="background:linear-gradient(135deg,'+c[0]+' 50%,'+c[1]+' 50%)"></button>'}).join('')+'</div>'+
    '<span class="lbl" style="display:block;margin-top:14px">Buttons on the</span><div class="seg" style="margin:8px 0 4px"><button data-hd="l" class="'+(S.hand=='l'?'on':'')+'">Left</button><button data-hd="r" class="'+(S.hand!='l'?'on':'')+'">Right</button></div><p class="lbl">Theme: '+sh(cur[1])+(S.mode=='auto'?' · follows your phone’s light/dark setting':'')+'</p></div>';
}
document.addEventListener('click',e=>{
  const t=e.target,id0=t.id;
  if(id0=='pfPick')$('#pf').click();
  else if(id0=='pfDel'){S.pic='';persist();render()}
  else if(t.dataset&&t.dataset.th){S.theme=t.dataset.th;applyTheme();persist();render()}
  else if(t.dataset&&t.dataset.hd){S.hand=t.dataset.hd;applyHand();persist();render()}
  else if(t.closest&&t.closest('[data-go]')){go(+t.closest('[data-go]').dataset.go)}
  else if(t.dataset&&t.dataset.md){S.mode=t.dataset.md;applyTheme();persist();render()}
});
document.addEventListener('change',e=>{
  if(e.target.id=='pf'){pickPhoto(e.target.files[0]);e.target.value=''}
});
