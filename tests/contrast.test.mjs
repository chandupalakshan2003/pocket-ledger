// Checks every theme keeps text readable (WCAG AA: 4.5:1 for text, 3:1 for large/graphics).
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const css=fs.readFileSync(new URL('../css/app.css',import.meta.url),'utf8');
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const themes=[...css.matchAll(/\[data-theme=(\w+)\]\[data-mode=(\w+)\]\{([^}]*)\}/g)].map(m=>({name:m[1]+'/'+m[2],v:Object.fromEntries([...m[3].matchAll(/--(\w+):(#[0-9A-Fa-f]{3,6})\b/g)].map(x=>[x[1],x[2].length===4?'#'+[...x[2].slice(1)].map(c=>c+c).join(''):x[2]]))}));
test('there are 5 themes x light/dark',()=>assert.equal(themes.length,10));
for(const t of themes){
  test('contrast '+t.name,()=>{const v=t.v;
    const pairs=[['ink','bg',4.5],['ink','surf',4.5],['mut','bg',4.5],['mut','surf',4.5],['mut','surf2',4.5],['acc','surf',4.5],['in','surf',4.5],['out','surf',4.5],['warn','surf',4.5],['onacc','acc',4.5]];
    for(const [a,b,min] of pairs){const r=ratio(v[a],v[b]);assert.ok(r>=min,`${t.name}: ${a} on ${b} is ${r.toFixed(2)}`)}
    for(const h of ['h1','h2']){const r=ratio('#ffffff',v[h]);assert.ok(r>=4.5,`${t.name}: white on hero ${h} is ${r.toFixed(2)}`)}
  });
}
