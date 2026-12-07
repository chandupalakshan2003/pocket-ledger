const $=s=>document.querySelector(s),D=864e5,sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const id=()=>Date.now()*1000+Math.floor(Math.random()*1000),ago=n=>Date.now()-Math.min(n,new Date().getDate()-1)*D;
const S=Object.assign({cur:'LKR',start:1,tab:0,seg:'lent',alt:0,open:{},hint:1,prev:0,tx:[],debts:[],buys:[],base:0,hist:{},closed:[]},loadSaved());
const CUR=['$','Rs.','€','£'];
const f=n=>S.cur+(S.cur.length>1?' ':'')+(+n).toLocaleString('en',{maximumFractionDigits:2});
const dl=d=>{const n=Math.round((new Date().setHours(0,0,0,0)-new Date(d).setHours(0,0,0,0))/D);return n==0?'Today':n==1?'Yesterday':new Date(d).toLocaleDateString('en',{day:'numeric',month:'short'})};
const sh=(s)=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function per(t=new Date()){const y=t.getFullYear(),sd=m=>new Date(y,m,Math.min(S.start,new Date(y,m+1,0).getDate()));let m=t.getMonth(),s=sd(m);if(s>t){m--;s=sd(m)}const n=sd(m+1);return[s.getTime(),n.getTime()-1,s,new Date(n.getFullYear(),n.getMonth(),n.getDate()-1)]}
const pl=()=>{const[,,a,b]=per(),o={day:'numeric',month:'short'};return a.toLocaleDateString('en',o)+' – '+b.toLocaleDateString('en',o)};
const inP=()=>{const[a,b]=per();return S.tx.filter(t=>t.d>=a&&t.d<=b)};
const tot=ty=>sum(inP().filter(t=>t.type==ty),t=>t.amt);
const spentToday=()=>sum(S.tx.filter(t=>t.type=='out'&&dl(t.d)=='Today'),t=>t.amt);
const paid=x=>sum(x.paid,p=>p.amt),left=x=>x.amt-paid(x);
const bal=()=>S.base+sum(S.tx,t=>t.type=='out'?-t.amt:t.amt)+sum(S.debts,x=>x.legacy?0:x.dir=='lent'?-x.amt+paid(x):x.amt-paid(x));
const carry=()=>{const st=per()[0];return S.base+sum(S.tx.filter(t=>t.d<st),t=>t.type=='out'?-t.amt:t.amt)};
const tc=t=>t.type=='adj'?(t.amt<0?'out':'in'):t.type,sg=t=>(t.type=='out'||t.amt<0)?'−':'+';
const TT=['Pocket Ledger','Expenses','Debts','To buy','Settings','History'];
const acc=(k,t,s,b)=>`<button class="acc ${S.open[k]?'on':''}" data-acc="${k}"><span>${t}</span><small>${s}</small><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><div class="accb ${S.open[k]?'on':''}"><div>${b}</div></div>`;
const hint=()=>S.hint?`<div class="hint"><span>Swipe a row <b>right to edit</b> or <b>left to delete</b>.</span><button data-hint>Got it</button></div>`:'';
const CL=[['LKR','Sri Lankan Rupee'],['USD','US Dollar'],['EUR','Euro'],['GBP','British Pound'],['INR','Indian Rupee'],['AUD','Australian Dollar'],['CAD','Canadian Dollar'],['SGD','Singapore Dollar'],['AED','UAE Dirham'],['JPY','Japanese Yen']];
const pvt=()=>'Current month: '+pl()+(S.start>28?'. In shorter months it starts on the last day.':'');
function settings(){const k=CL.some(c=>c[0]==S.cur);return `<div class="card" style="margin-bottom:12px"><span class="lbl">Currency</span><select id="curS">${CL.map(c=>`<option value="${c[0]}" ${c[0]==S.cur?'selected':''}>${c[0]} · ${c[1]}</option>`).join('')}<option value="__c" ${k?'':'selected'}>Other…</option></select><input type="text" id="curC" placeholder="Type yours, e.g. NPR or Rs." maxlength="5" value="${k?'':sh(S.cur)}" style="${k?'display:none':''}"></div><div class="card"><span class="lbl">My month starts on day</span><select id="stS">${Array.from({length:31},(_,i)=>`<option value="${i+1}" ${i+1==S.start?'selected':''}>${i+1}${i?'':' (calendar month)'}</option>`).join('')}</select><p class="lbl" id="pv" style="margin-top:10px">${pvt()}</p></div><div class="card" style="margin-top:12px"><span class="lbl">Backup</span><div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="bk">Save backup</button><button class="btn ghost" id="rs">Restore</button></div><input type="file" id="rf" accept=".json" style="display:none"></div>`}
const IC=['M3 11l9-7 9 7v9H3zM9 20v-6h6v6','M4 7h16v12H4zM4 7l2-3h12l2 3M15 13h2','M7 7h12l-3-3M17 17H5l3 3','M5 8h14l-1 12H6zM9 8a3 3 0 016 0'];
$('#nav').insertAdjacentHTML('beforeend',['Home','Expenses','Debts','To buy'].map((n,i)=>`<button data-t="${i}"><svg viewBox="0 0 24 24"><path d="${IC[i]}"/></svg>${n}</button>`).join(''));
const head=()=>'';const head0=()=>`<div class="top"><div><h1>${TT[S.tab]}</h1></div><div style="display:flex;gap:6px"><button class="pill" id="per">${pl()}</button><button class="pill" id="cur">${S.cur}</button></div></div>`;
const txRow=t=>`<div class="sw" data-k="tx" data-id="${t.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row"><span class="dot ${tc(t)}"></span><div><b>${sh(t.note||(t.type=='in'?'Income':'Expense'))}</b><small>${dl(t.d)}</small></div><em class="${tc(t)}">${sg(t)}${f(Math.abs(t.amt))}</em></div></div>`;
const recent=()=>[...S.tx].sort((a,b)=>b.d-a.d).slice(0,3);
function home(){const c=Math.max(carry(),0),n=tot('in'),i=c+n,o=tot('out'),p=i?Math.round(o/i*100):(o?100:0);
return head()+`<div class="card gauge" id="gauge"><svg viewBox="0 0 240 130"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#cfae6f"/><stop offset="1" stop-color="${p>100?'#e0866f':'#e8a98a'}"/></linearGradient></defs><path class="trk" d="M20 120A100 100 0 0 1 220 120" pathLength="100"/><path class="arc" id="arc" data-p="${Math.min(p,100)}" d="M20 120A100 100 0 0 1 220 120" pathLength="100"/></svg>
<div class="mid"><div class="pct"><span data-n="${S.alt?Math.max(i-o,0):p}" data-s="${S.alt?'cur':'%'}">0</span></div><small>${S.alt?'left to spend':'of income spent'}</small></div>
<div class="ends"><div><span class="lbl">Carried over</span><div class="brass serif" data-n="${c}" data-s="cur" style="font-size:17px">0</div></div><div><span class="lbl">Income</span><div class="sage serif" data-n="${n}" data-s="cur" style="font-size:17px">0</div></div><div><span class="lbl">Spent</span><div class="clay serif" data-n="${o}" data-s="cur" style="font-size:17px">0</div></div></div></div>
<div class="card" style="margin-bottom:6px"><span class="lbl">Balance right now</span><div class="big" data-n="${bal()}" data-s="cur">0</div><small class="lbl">Income, spending, loans and repayments together</small></div>
<h2>Latest</h2>${recent().map(t=>`<div class="row mini"><span class="dot ${tc(t)}"></span><div><b>${sh(t.note||'Entry')}</b><small>${dl(t.d)}</small></div><em class="${tc(t)}">${sg(t)}${f(Math.abs(t.amt))}</em></div>`).join('')}`}
function exp(){const l=inP().sort((a,b)=>b.d-a.d),g=ty=>l.filter(t=>t.type==ty),e=(a,m)=>a.length?a.map(txRow).join(''):`<p class="empty">${m}</p>`;
return hint()+`<div class="grid"><div class="card"><span class="lbl">Balance now</span><div class="big" data-n="${bal()}" data-s="cur">0</div></div><div class="card"><span class="lbl">Spent this month</span><div class="big clay" data-n="${tot('out')}" data-s="cur">0</div></div></div>
<div class="strip"><span class="lbl">Income this month</span><b class="serif sage" style="font-size:20px">${f(tot('in'))}</b></div>
<div class="strip"><span class="lbl">Spent today</span><b class="serif clay" style="font-size:20px">${f(spentToday())}</b></div>`+acc('out','Spent',g('out').length+(g('out').length==1?' entry':' entries'),e(g('out'),'No spending yet this month.'))+acc('in','Income',g('in').length+(g('in').length==1?' entry':' entries'),e(g('in'),'No income yet. Tap + to add.'))}
function debts(){const g=d=>S.debts.filter(x=>x.dir==d),ow=sum(g('lent'),left),oi=sum(g('borrowed'),left),ls=d=>g(d).length?g(d).map(dc).join(''):'<p class="empty">No one here yet. Tap + to add.</p>',n=d=>g(d).length+(g(d).length==1?' person':' people');
return hint()+`<div class="grid"><div class="card"><span class="lbl">Owed to me</span><div class="big sage" data-n="${ow}" data-s="cur">0</div></div><div class="card"><span class="lbl">I owe</span><div class="big clay" data-n="${oi}" data-s="cur">0</div></div></div>
${acc('lent','I lent',n('lent'),ls('lent'))}${acc('borrowed','I borrowed',n('borrowed'),ls('borrowed'))}`}
const dc=x=>{const r=left(x),pc=Math.round(paid(x)/x.amt*100);return `<div class="sw" data-k="debt" data-id="${x.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row dc"><div class="t"><b>${sh(x.who)}</b><em class="${x.dir=='lent'?'sage':'clay'}">${r?f(r)+' left':'Settled'}</em></div><div class="bar"><i style="width:${pc}%"></i></div><div style="display:flex;justify-content:space-between;align-items:center"><small>${f(paid(x))} of ${f(x.amt)} · ${dl(x.d)}</small>${r?`<button class="btn ghost" data-pay="${x.id}">${x.dir=='lent'?'Got payment':'Pay'}</button>`:''}</div><div class="hist">${x.paid.length?x.paid.map(p=>`<p><span>${dl(p.d)}</span><span>${f(p.amt)}</span></p>`).join(''):'<p>No payments yet</p>'}</div></div></div>`}
function buy(){const o=S.buys.filter(b=>!b.done),d=S.buys.filter(b=>b.done);
const r=b=>`<div class="sw" data-k="buy" data-id="${b.id}"><div class="bg"><i>Edit</i><i>Delete</i></div><div class="row" style="${b.done?'opacity:.6':''}"><div><b>${sh(b.name)}${b.exp?'<span class="tag">In expenses</span>':''}</b><small>${b.done?'Paid '+f(b.cost):'Estimated '+f(b.est)}</small></div>${b.done?'':`<button class="btn" data-got="${b.id}">Bought</button>`}</div></div>`;
return hint()+`<div class="card" style="margin-bottom:14px"><span class="lbl">Estimated total</span><div class="big brass" data-n="${sum(o,b=>b.est)}" data-s="cur">0</div><small class="lbl">${o.length} item${o.length==1?'':'s'} waiting</small></div>${o.length?o.map(r).join(''):'<p class="empty">Your list is clear. Tap + to add something.</p>'}${d.length?'<h2>Bought</h2>'+d.map(r).join(''):''}`}
function render(a){persist();const m=$('#main'),v=[home,exp,debts,buy,settings,histv][S.tab]();m.innerHTML=v;$('#fab').style.display=S.tab&&S.tab<4?'block':'none';$('#ht').textContent=TT[S.tab];$('#per').textContent=pl();$('#back').style.display=S.tab>3?'':'none';$('#per').style.display=$('#gear').style.display=S.tab>3?'none':'';
document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',+b.dataset.t==S.tab));$('#ind').style.transform=`translateX(${Math.min(S.tab,3)*100}%)`;$('#ind').style.opacity=S.tab>3?0:1;
requestAnimationFrame(()=>{const A=$('#arc');if(A)setTimeout(()=>A.style.strokeDashoffset=100-A.dataset.p,60);
m.querySelectorAll('[data-n]').forEach(e=>cnt(e,+e.dataset.n,e.dataset.s))})}
function cnt(e,to,s){const fm=n=>s=='%'?Math.round(n)+'%':f(Math.round(n*100)/100);e.textContent=fm(to);if(e.clientWidth){let z=parseFloat(getComputedStyle(e).fontSize);while(e.scrollWidth>e.clientWidth&&z>10){z-=.5;e.style.fontSize=z+'px'}}const t0=performance.now();(function k(t){const p=Math.min((t-t0)/900,1),q=1-Math.pow(1-p,3);e.textContent=fm(to*q);if(p<1)requestAnimationFrame(k);else e.textContent=fm(to)})(t0)}
function go(t){const m=$('#main');m.style.opacity=0;setTimeout(()=>{S.tab=t;render();m.style.opacity=1;m.scrollTop=0},140)}
let tm,undo;
function toast(t,u){$('#tt').textContent=t;$('#tu').style.display=u?'':'none';undo=u;$('#toast').classList.add('on');clearTimeout(tm);tm=setTimeout(()=>$('#toast').classList.remove('on'),u?5000:2000)}
$('#tu').onclick=()=>{if(undo)undo();undo=null;$('#toast').classList.remove('on');render()};
const L={tx:()=>S.tx,debt:()=>S.debts,buy:()=>S.buys};
function del(k,i){const a=L[k](),ix=a.findIndex(x=>x.id==i),it=a.splice(ix,1)[0];render();toast('Deleted',()=>a.splice(ix,0,it))}
let C=null;
function open(o){C={...o,a:o.amt?String(o.amt):'',tv:o.tv,sv:o.sv||(o.seg&&o.seg[0])};draw();$('#sheet').classList.add('on');$('#dim').classList.add('on')}
function close(){$('#sheet').classList.remove('on');$('#dim').classList.remove('on');$('#sheet').style.transform='';C=null}
function draw(){const o=C;$('#sheet').innerHTML=`<div class="grab" id="grab"><i></i></div><h1 style="font-size:22px;text-align:center">${o.title}</h1>${o.seg?`<div class="seg" style="margin-top:12px">${o.seg.map(s=>`<button data-sv="${s}" class="${o.sv==s?'on':''}">${s}</button>`).join('')}</div>`:''}<div class="amt" id="amt">${f0(o.a)}</div><div class="err" id="err"></div>${o.ph?`<input type="text" id="txt" placeholder="${o.ph}" value="${sh(o.text||'')}" maxlength="40">`:''}${o.tg?`<div class="tg"><span>${o.tg}</span><div class="sx ${o.tv?'on':''}" id="sx"></div></div>`:''}<div class="pad">${[1,2,3,4,5,6,7,8,9,'.',0,'⌫'].map(k=>`<button data-key="${k}">${k}</button>`).join('')}</div><button class="btn" id="ok">${o.cta||'Save'}</button>`}
const f0=a=>S.cur+(S.cur.length>1?' ':'')+(a||'0');
function err(m){$('#err').textContent=m;const e=$('#amt');e.classList.remove('shake');void e.offsetWidth;e.classList.add('shake')}
function save(){const a=+C.a,t=$('#txt')?$('#txt').value.trim():'';if(!(a>0))return err('Enter an amount above zero');if(C.req&&!t)return err(C.req);const r=C.ok(a,t,C.sv,C.tv);if(typeof r=='string')return err(r);close();render()}
$('#sheet').addEventListener('click',e=>{const k=e.target.closest('[data-key]'),s=e.target.closest('[data-sv]');if(k){const v=k.dataset.key;let a=C.a;if(v=='⌫')a=a.slice(0,-1);else if(v=='.'){if(!a.includes('.'))a=(a||'0')+'.'}else if(a.length<9&&!(a=='0'))a+=v;else if(a=='0')a=v;if(/\.\d{3}/.test(a))return;C.a=a;$('#amt').textContent=f0(a);$('#err').textContent=''}
else if(s){C.sv=s.dataset.sv;draw()}else if(e.target.id=='sx'){C.tv=!C.tv;e.target.classList.toggle('on',C.tv)}else if(e.target.id=='ok')save()});
$('#dim').onclick=close;
let gy=null;$('#sheet').addEventListener('pointerdown',e=>{if(e.target.closest('#grab')){gy=e.clientY;$('#sheet').style.transition='none';e.target.setPointerCapture(e.pointerId)}});
$('#sheet').addEventListener('pointermove',e=>{if(gy!=null)$('#sheet').style.transform=`translateY(${Math.max(0,e.clientY-gy)}px)`});
$('#sheet').addEventListener('pointerup',e=>{if(gy==null)return;const d=e.clientY-gy;gy=null;$('#sheet').style.transition='';if(d>90)close();else $('#sheet').style.transform=''});
function edit(k,i){const x=L[k]().find(z=>z.id==i);if(x.type=='adj')return toast('Adjustments can only be deleted');
if(k=='tx')open({title:'Edit entry',seg:['Expense','Income'],sv:x.type=='in'?'Income':'Expense',amt:x.amt,text:x.note,ph:'What for? (optional)',cta:'Save changes',ok:(a,t,s)=>{x.amt=a;x.note=t;x.type=s=='Income'?'in':'out';toast('Entry updated')}});
if(k=='debt')open({title:'Edit '+x.who,amt:x.amt,text:x.who,ph:'Who?',req:'Add a name',cta:'Save changes',ok:(a,t)=>{if(a<paid(x))return'Can’t be less than the '+f(paid(x))+' already paid';x.amt=a;x.who=t;toast('Updated')}});
if(k=='buy')open({title:'Edit item',amt:x.done?x.cost:x.est,text:x.name,ph:'Item name',req:'Add a name',cta:'Save changes',ok:(a,t)=>{x.name=t;x.done?x.cost=a:x.est=a;toast('Updated')}})}
$('#fab').onclick=()=>{
if(S.tab==1)open({title:'New entry',seg:['Expense','Income'],ph:'What for? (optional)',ok:(a,t,s)=>{S.tx.unshift({id:id(),type:s=='Income'?'in':'out',amt:a,note:t,d:Date.now()});toast(s+' added')}});
if(S.tab==2)open({title:'New debt',seg:['I lent','I borrowed'],ph:'Who?',req:'Add a name',ok:(a,t,s)=>{const l=s=='I lent',k=l?'lent':'borrowed';S.debts.unshift({id:id(),dir:k,who:t,amt:a,paid:[],d:Date.now()});S.open[k]=1;toast(l?'Balance reduced by '+f(a):'Balance increased by '+f(a))}});
if(S.tab==3)open({title:'Add to buy list',ph:'What do you want to buy?',req:'Add an item name',cta:'Add item',ok:(a,t)=>{S.buys.push({id:id(),name:t,est:a,done:0});toast('Added to list')}})};
$('#main').addEventListener('click',e=>{const b=e.target.closest('button');
if(e.target.closest('[data-acc]')){const a=e.target.closest('[data-acc]');S.open[a.dataset.acc]^=1;a.classList.toggle('on');a.nextElementSibling.classList.toggle('on')}
else if(b&&b.dataset.hint!==undefined){S.hint=0;render()}
else if(0){}
else if(e.target.closest('#gauge')){S.alt^=1;render()}
else if(b&&b.dataset.seg){S.seg=b.dataset.seg;render()}
else if(b&&b.dataset.pay){const x=S.debts.find(z=>z.id==b.dataset.pay),l=x.dir=='lent';open({title:l?x.who+' paid you':'Pay '+x.who,ph:'Note (optional)',cta:'Record payment',ok:a=>{if(a>left(x))return'Only '+f(left(x))+' left to settle';x.paid.push({amt:a,d:Date.now()});toast(l?'Balance up '+f(a):'Balance down '+f(a))}})}
else if(b&&b.dataset.got){const x=S.buys.find(z=>z.id==b.dataset.got);open({title:'How much did it cost?',amt:x.est,tg:'Also add to expenses',tv:true,cta:'Mark as bought',ok:(a,t,s,tv)=>{x.done=1;x.cost=a;if(tv){x.exp=1;S.tx.unshift({id:id(),type:'out',amt:a,note:x.name,d:Date.now()})}toast(tv?'Bought and added to expenses':'Marked as bought')}})}});
let w=null;const M=$('#main');
M.addEventListener('pointerdown',e=>{const r=e.target.closest('.row');if(!r||r.classList.contains('mini')||e.target.closest('button'))return;w={r,x:e.clientX,dx:0};r.style.transition='none'});
M.addEventListener('pointermove',e=>{if(!w)return;w.dx=e.clientX-w.x;if(Math.abs(w.dx)>8){w.r.setPointerCapture(e.pointerId);w.r.style.transform=`translateX(${w.dx}px)`;w.r.parentNode.dataset.d=w.dx>0?'r':'l'}});
function endw(c){if(!w)return;const{r,dx}=w,p=r.parentNode;w=null;r.style.transition='';r.style.transform='';setTimeout(()=>delete p.dataset.d,250);if(c)return;if(Math.abs(dx)<8){if(p.dataset.k=='debt')p.classList.toggle('open')}else if(dx>90)edit(p.dataset.k,p.dataset.id);else if(dx<-90)del(p.dataset.k,p.dataset.id)}
M.addEventListener('pointerup',()=>endw());M.addEventListener('pointercancel',()=>endw(1));
$('#nav').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&+b.dataset.t!=S.tab)go(+b.dataset.t)});
$('#hd').addEventListener('click',e=>{if(e.target.closest('#gear')){S.prev=S.tab;go(4)}else if(e.target.closest('#per')){S.prev=S.tab;go(5)}else if(e.target.closest('#back'))go(S.prev)});
M.addEventListener('change',e=>{if(e.target.id=='curS'){const v=e.target.value,c=$('#curC');if(v=='__c'){c.style.display='';c.focus()}else{c.style.display='none';S.cur=v;toast('Currency set to '+v)}}if(e.target.id=='stS'){S.start=+e.target.value;$('#pv').textContent=pvt();toast('Your month starts on day '+S.start)}});
M.addEventListener('input',e=>{if(e.target.id=='curC'){const v=e.target.value.trim();if(v)S.cur=v}});
M.addEventListener('scroll',()=>$('#hd').classList.toggle('sm',M.scrollTop>24));
function compact(){let c=per()[0];for(let i=0;i<2;i++)c=per(new Date(c-1))[0];const old=S.tx.filter(t=>t.d<c);if(!old.length)return;old.forEach(t=>{const k=per(new Date(t.d))[0],h=S.hist[k]=S.hist[k]||{i:0,o:0};if(t.type=='in')h.i+=t.amt;else if(t.type=='out')h.o+=t.amt;S.base+=t.type=='out'?-t.amt:t.amt});S.tx=S.tx.filter(t=>t.d>=c)}
function chk(){const c=per()[0],p=per(new Date(c-1))[0];if(S.closed.includes(p)||!S.tx.some(t=>t.d<c))return;const e=Math.round(bal()*100)/100;open({title:'Last month ended. Recorded balance: '+f(e)+'. How much do you really have left?',amt:e>0?e:'',cta:'Confirm',ok:a=>{const d=Math.round((a-e)*100)/100;if(d)S.tx.unshift({id:id(),type:'adj',amt:d,note:'Balance adjustment',d:per()[0]-1});S.closed.push(p);toast(d?(d>0?'You have '+f(d)+' more than recorded':'You have '+f(-d)+' less than recorded'):'Matches your records')}})}
function histv(){const cs=per()[0],m={};S.tx.forEach(t=>{const k=per(new Date(t.d))[0];if(k<cs)(m[k]=m[k]||{l:[]}).l.push(t)});Object.keys(S.hist).forEach(k=>{if(+k<cs)m[k]=m[k]||{l:[]}});const o={day:'numeric',month:'short'};
const ks=Object.keys(m).map(Number).sort((a,b)=>b-a);return ks.length?ks.map(k=>{const x=m[k],h=S.hist[k]||{i:0,o:0},i=sum(x.l.filter(t=>t.type=='in'),t=>t.amt)+h.i,u=sum(x.l.filter(t=>t.type=='out'),t=>t.amt)+h.o,r=per(new Date(k));
return acc('h'+k,r[2].toLocaleDateString('en',o)+' – '+r[3].toLocaleDateString('en',{...o,year:'numeric'}),'+'+f(i)+' · −'+f(u),`<div class="card" style="margin-bottom:8px"><span class="lbl">Left over</span><div class="serif" style="font-size:22px">${f(i-u)}</div></div>`+(x.l.length?x.l.sort((a,b)=>b.d-a.d).map(txRow).join(''):'<p class="empty">Older than 3 months: totals only.</p>'))}).join(''):'<p class="empty">Past months will show here.</p>'}
M.addEventListener('click',e=>{if(e.target.id=='bk'){persist();const b=new Blob([localStorage.getItem(KEY)||'{}'],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pocket-ledger-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();toast('Backup saved')}if(e.target.id=='rs')$('#rf').click()});
M.addEventListener('change',e=>{if(e.target.id=='rf'){const r=new FileReader();r.onload=()=>{try{const o=JSON.parse(r.result);if(!Array.isArray(o.tx))throw 0;Object.assign(S,o);render();toast('Backup restored')}catch(x){toast('That file isn’t a valid backup')}};r.readAsText(e.target.files[0])}});
S.tx.forEach(t=>{if(t.type=='adj'&&t.d>=per()[0])t.d=per()[0]-1});
compact();setTimeout(()=>{render();$('#sp').classList.add('out');setTimeout(chk,900)},2600);
