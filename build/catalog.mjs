import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
const index=rows=>{
 const map=new Map();
 for(const r of rows){
  assert.ok(r.id && !map.has(r.id),'Duplicate or missing id: '+r.id);
  map.set(r.id,r);
 }
 return map;
};
export function loadCatalog(){
 const {groups,subs}=read('taxonomy');
 const methods=read('techniques'),recipes=read('recipes');
 const rows=['vocabulary','extensions','moss'].flatMap(read);
 const G=index(groups),S=index(subs),M=index(methods),all=index(rows);
 index(recipes);
 for(const m of methods){
  assert.ok(G.has(m.group)&&m.name&&m.guide&&m.score>=m.images&&m.images>0,m.id);
  m.examples=[];m.count=0;
 }
 const populated=new Set();
 for(const r of rows){
  assert.match(r.id,/^(?:P\d{4}|[SZ][a-f0-9]{12})$/);
  assert.ok(r.term&&r.name&&r.sub&&r.target&&r.origin,r.id);
  assert.equal(S.get(r.sub)?.group,r.group,r.id);
  assert.ok(['tag','written','phrase','original'].includes(r.kind),r.id);
  assert.ok(['core','ext','moss'].includes(r.origin),r.id);
  assert.ok(['base','camera','uc'].includes(r.target),r.id);
  if(r.kind==='tag')assert.ok(r.tag&&r.proof,r.id);
  if(r.trigger)assert.equal(r.origin,'moss',r.id);
  if(r.method){
   const method=M.get(r.method);
   assert.equal(method?.group,r.group,r.id);
   method.count++;method.examples.push(r.id);
  }
  for(const sub of [r.sub,...(r.alsoSubs||[]),...(r.routes||[])]){
   assert.ok(S.has(sub),r.id+' / '+sub);
   populated.add(sub);
  }
 }
 for(const m of methods){
  assert.ok(m.count>0,'Technique without any example: '+m.id);
  m.examples.sort((a,b)=>(all.get(b).score||0)-(all.get(a).score||0));
  m.examples=m.examples.slice(0,4);
 }
 for(const sub of subs)assert.ok(populated.has(sub.id),'Empty category: '+sub.id);
 for(const recipe of recipes){
  assert.ok(Number.isInteger(recipe.id)&&recipe.items.length>0&&recipe.name,recipe.id);
  assert.equal(new Set(recipe.items).size,recipe.items.length);
  for(const item of recipe.items)assert.ok(all.has(item),recipe.name+' / '+item);
 }
 return {groups,subs,methods,recipes,rows};
}
