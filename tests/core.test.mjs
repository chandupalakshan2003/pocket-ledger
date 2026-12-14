import test from 'node:test';import assert from 'node:assert/strict';
import * as K from '../js/core.js';
const day=n=>{const d=new Date(2026,11,14,12);d.setDate(d.getDate()+n);return d.getTime()};
const fresh=(o={})=>K.setState({start:1,...o});

test('money formatting uses a real minus and hides amounts on request',()=>{
  fresh();assert.equal(K.fmt(-136360),'−Rs.\u00a0136,360');assert.equal(K.fmt(1234.5),'Rs.\u00a01,234.50');
  K.setMasked(true);assert.equal(K.fmt(50),'Rs.\u00a0••••');K.setMasked(false);
  assert.equal(K.compact(12500),'13k');assert.equal(K.compact(2500000),'2.5M');
});
test('periods follow the chosen start day, including short months',()=>{
  fresh({start:31});const [a,,s,e]=K.per(new Date(2026,1,15));
  assert.equal(K.ymd(s),'2026-01-31');assert.equal(K.ymd(e),'2026-02-27');
  fresh({start:1});assert.equal(K.ymd(K.per(new Date(2026,11,14))[2]),'2026-12-01');
});
test('balance counts income, spending, debts and bank/cash split',()=>{
  fresh({base:1000,sb:400,split:1,tx:[{id:1,type:'in',amt:500,d:day(-1),acc:'b'},{id:2,type:'out',amt:200,d:day(-1),acc:'c'},{id:3,type:'xf',amt:100,d:day(-1),to:'c'}],
    debts:[{id:4,dir:'lent',who:'A',amt:300,d:day(-1),acc:'b',paid:[{amt:100,d:day(-1),acc:'b'}]}]});
  assert.equal(K.bal(),1000+500-200-300+100);assert.equal(K.bank(),400+500-100-300+100);assert.equal(K.cash(),K.bal()-K.bank());
  assert.equal(K.owedToMe(),200);assert.equal(K.netWorth(),K.bal()+200);
});
test('recurring entries post every missed date and clamp month ends',()=>{
  fresh({recurring:[{id:1,type:'out',amt:50,note:'Rent',cat:'Rent',acc:'c',frequency:'monthly',day:31,next:'2024-01-31'}]});
  assert.equal(K.postRecurring('2024-03-01'),2);assert.deepEqual(K.getState().tx.map(t=>K.ymd(t.d)).sort(),['2024-01-31','2024-02-29']);
  assert.equal(K.getState().recurring[0].next,'2024-03-31');
});
test('scheduled bills are listed up to a date without posting them',()=>{
  fresh({recurring:[{id:1,type:'out',amt:10,note:'x',cat:'Bills',acc:'c',frequency:'weekly',day:1,next:K.ymd(day(2))}]});
  assert.equal(K.scheduled(day(17)).length,3);assert.equal(K.getState().tx.length,0);
});
test('safe-to-spend reserves upcoming bills and never goes negative',()=>{
  fresh({base:30000,recurring:[{id:1,type:'out',amt:6000,note:'Rent',cat:'Rent',acc:'c',frequency:'monthly',day:20,next:'2026-12-20'}]});
  const a=K.allowance(); assert.ok(a.perDay>0);assert.equal(a.pending,6000);
  fresh({base:-50});assert.equal(K.allowance().perDay,0);
});
test('budgets report status and alerts',()=>{
  fresh({budgets:[{category:'Food',limit:1000}]});const t={id:1,type:'out',amt:850,cat:'Food',d:Date.now()};K.getState().tx.push(t);
  assert.match(K.budgetAlert(t),/left/);t.amt=1200;assert.match(K.budgetAlert(t),/over/);
});
test('CSV export neutralises spreadsheet formulas',()=>{
  const csv=K.entriesCSV([{d:Date.now(),type:'out',cat:'=HYPERLINK("x")',note:'+cmd',amt:5,acc:'b'}],'Rs.');
  assert.ok(csv.includes('"\'=HYPERLINK(""x"")"'));assert.ok(csv.includes('"\'+cmd"'));
});
test('bill split shares every cent',()=>{
  const s=K.billShares(100,['a','b','c']);assert.equal(s.reduce((x,y)=>x+y.amount,0).toFixed(2),'100.00');assert.equal(s[0].amount,33.34);
});
test('restoring a backup keeps only known, valid fields',()=>{
  fresh();const out=K.cleanBackup({tx:[{type:'out',amt:'12',note:'<img src=x onerror=1>',d:1,cat:'Food',evil:1},{type:'hack',amt:1},null],debts:[{dir:'lent',who:'A',amt:5,paid:[]}],cur:'<b>Rs',start:99,pic:'javascript:alert(1)',recurring:[{type:'out',amt:5,next:'nope'}],__proto__:{x:1}});
  assert.equal(out.tx.length,1);assert.equal(out.tx[0].evil,undefined);assert.equal(out.cur,'bRs');assert.equal(out.start,1);assert.equal(out.pic,undefined);assert.equal(out.recurring.length,0);
  assert.throws(()=>K.cleanBackup({}),/shape/);
});
test('escaping covers quotes so values are safe in attributes',()=>{assert.equal(K.esc('"><script>\'&'),'&quot;&gt;&lt;script&gt;&#39;&amp;')});
test('insights compare to the same point last period and produce highlights',()=>{
  const tx=[];for(let i=0;i<12;i++)tx.push({id:i,type:'out',amt:500,cat:i%2?'Food':'Fun',note:'Spot',d:day(-i)});
  tx.push({id:99,type:'in',amt:90000,cat:'Salary',d:day(-10)});fresh({tx});
  const d=K.insightsData(1);assert.ok(d.spent>0&&d.cats.length>=1);assert.ok(Array.isArray(K.highlights(d)));
  assert.equal(K.monthly(6).length,6);assert.equal(K.balanceSeries(30).length,30);
});
test('old detail is summarised so the app stays light',()=>{
  const old=Date.now()-800*864e5;fresh({tx:[{id:1,type:'out',amt:100,d:old,cat:'Food'},{id:2,type:'in',amt:300,d:old}]});
  assert.equal(K.compactOld(),2);assert.equal(K.getState().tx.length,0);assert.equal(K.getState().base,200);
});
