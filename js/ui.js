/* Pocket Ledger v1.2 – themes, round fan menu, profile photo. Loaded after app.js, before safe.js. */

/* ---------- themes ---------- */
function applyHand(){document.documentElement.dataset.hand=S.hand=='l'?'left':'right'}
const lightMQ=window.matchMedia?matchMedia('(prefers-color-scheme: light)'):null;
function applyTheme(){
  const h=document.documentElement;
  applyHand();
  const theme=themeChoice(S.theme);
  h.dataset.theme=theme[0];
  h.dataset.mode=themeMode(S.mode,theme,lightMQ?.matches);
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
const navIcon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
$('#app').insertAdjacentHTML('beforeend',
  '<div id="fm"><div id="fmd"></div><div id="fml">'+
  NAVI.map((n,i)=>'<button class="fi'+(n[0]=='add'?' add':'')+'" data-n="'+n[0]+'" style="--i:'+i+'"><span class="fl">'+n[1]+'</span><span class="fc"><svg viewBox="0 0 24 24"><path d="'+n[2]+'"/></svg></span></button>').join('')+
  '</div><button id="qadd" aria-label="Add"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><button id="fmb" aria-label="Menu" aria-expanded="false">'+
  '<svg class="g" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>'+
  '<svg class="x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'+
  '<nav id="navBar" aria-label="Main navigation">'+NAVI.map(([tab,label,path])=>
    '<button class="nav-item" data-n="'+tab+'" aria-label="'+label+'">'+navIcon(path)+'<span>'+label+'</span></button>'
  ).join('')+'<button class="nav-more" aria-label="More" aria-expanded="false">'+
  navIcon('M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z')+'<span>More</span></button></nav></div>');
const fm=$('#fm');
const menuButtons=[$('#fmb'),$('.nav-more')];
const setMenu=open=>{
  fm.classList.toggle('on',open);
  $('#fml').inert=!open;
  menuButtons.forEach(button=>button.setAttribute('aria-expanded',String(open)));
};
setMenu(false);
menuButtons.forEach(button=>button.addEventListener('click',()=>{
  setMenu(!fm.classList.contains('on'));
  if(navigator.vibrate)navigator.vibrate(8);
}));
$('#fmd').addEventListener('click',()=>setMenu(false));
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!fm.classList.contains('on'))return;
  setMenu(false);
  menuButtons.find(button=>button.getClientRects().length)?.focus();
});
$('#qadd').addEventListener('click',()=>{setMenu(false);if(navigator.vibrate)navigator.vibrate(8);addNew()});
fm.addEventListener('click',e=>{
  const b=e.target.closest('button[data-n]');if(!b)return;
  setMenu(false);
  const t=+b.dataset.n;
  if(t!=S.tab){if(t>3&&S.tab<=3)S.prev=S.tab;go(t)}
});

/* ---------- keep nav highlight + avatar in sync after every render ---------- */
const _cl=close;close=function(){_cl();$('#app').scrollTop=0};
function uiSync(){
  $('#app').scrollTop=0;
  const nd=dueN().length;menuButtons.forEach(button=>button.classList.toggle('bd',nd>0));
  $('.nav-more').classList.toggle('on',[3,4,5,6].includes(S.tab));
  if(S.tab==0&&nd)$('#main').insertAdjacentHTML('afterbegin','<button class="rmd" data-go="6"><b>'+nd+' reminder'+(nd>1?'s':'')+' due</b><span>Open Notes</span></button>');
  fm.querySelectorAll('button[data-n]').forEach(button=>{
    const active=Number(button.dataset.n)===S.tab;
    button.classList.toggle('on',active);
    if(active)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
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
  const card='<div class="card" style="margin-top:12px">',pic=okPic(S.pic);
  const ini=S.name?S.name.trim().charAt(0).toUpperCase():'👤';
  const cur=themeChoice(S.theme);
  return card+'<span class="lbl">Profile</span><div class="pfr"><div class="pfa"'+(pic?' style="background-image:url(\''+S.pic+'\');color:transparent"':'')+'>'+sh(ini)+'</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="pfPick">'+(pic?'Change photo':'Add photo')+'</button>'+(pic?'<button class="btn ghost" id="pfDel">Remove</button>':'')+'</div></div>'+
    '<input type="file" id="pf" accept="image/*" hidden><p class="lbl" style="margin-top:10px">Your photo stays on this phone.</p></div>'+
    card+'<span class="lbl">Appearance</span><div class="seg" style="margin:10px 0 4px">'+
    [['theme','Theme'],['auto','Auto'],['light','Light'],['dark','Dark']].map(k=>'<button data-md="'+k[0]+'" class="'+(S.mode==k[0]?'on':'')+'">'+k[1]+'</button>').join('')+'</div>'+
    '<div class="thm" role="group" aria-label="Theme">'+THEMES.map(([id,name])=>{
      return '<button type="button" data-th="'+id+'" aria-pressed="'+(cur[0]===id)+'"><i aria-hidden="true" data-palette="'+id+'"></i>'+name+'</button>';
    }).join('')+'</div>'+
    '<span class="lbl" style="display:block;margin-top:14px">Navigation style</span>'+
    '<div class="thm nav-choices" role="group" aria-label="Navigation style">'+NAV_STYLES.map(([id,name])=>
      '<button type="button" data-nav-choice="'+id+'" aria-pressed="'+(navStyle(S.nav)===id)+'">'+name+'</button>'
    ).join('')+'</div>'+
    '<span class="lbl" style="display:block;margin-top:14px">Buttons on the</span><div class="seg" style="margin:8px 0 4px"><button data-hd="l" class="'+(S.hand=='l'?'on':'')+'">Left</button><button data-hd="r" class="'+(S.hand!='l'?'on':'')+'">Right</button></div><p class="lbl">Theme: '+sh(cur[1])+(S.mode=='auto'?' · follows your phone’s light/dark setting':'')+'</p></div>';
}
document.addEventListener('click',e=>{
  const t=e.target,id0=t.id;
  const navChoice=t.closest('button[data-nav-choice]');
  if(id0=='pfPick')$('#pf').click();
  else if(id0=='pfDel'){S.pic='';persist();render()}
  else if(navChoice){
    S.nav=navStyle(navChoice.dataset.navChoice);
    document.documentElement.dataset.nav=S.nav;
    setMenu(false);
    persist();
    document.querySelectorAll('[data-nav-choice]').forEach(button=>
      button.setAttribute('aria-pressed',String(button===navChoice)));
  }
  else if(t.closest('button[data-th]')){
    S.theme=t.closest('button[data-th]').dataset.th;
    S.mode='theme';
    applyTheme();persist();render();
    document.querySelector('button[data-th="'+S.theme+'"]')?.focus({preventScroll:true});
  }
  else if(t.dataset&&t.dataset.hd){S.hand=t.dataset.hd;applyHand();persist();render()}
  else if(t.closest&&t.closest('[data-go]')){go(+t.closest('[data-go]').dataset.go)}
  else if(t.dataset&&t.dataset.md){S.mode=t.dataset.md;applyTheme();persist();render()}
});
document.addEventListener('change',e=>{
  if(e.target.id=='pf'){pickPhoto(e.target.files[0]);e.target.value=''}
});
