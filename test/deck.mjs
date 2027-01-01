import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadCatalog} from '../build/catalog.mjs';
import {
 registerLibrary,cardRows,list,groupBy,subBy,methodBy,byID,bySub,byGroup,byRecipe,recipeNames,byMethod,
 queryLibrary,mainText,emptyDeck,cleanDeck,makeSelection,addRows,removeRows,activeRoute,
 autoScene,mergeSelection,companions,rowText
} from '../src/deck.js';
import {actorBase,handTypes,cleanScene,fresh,mirrorPose,poseBy} from '../src/state.js';
import {frustumPoses} from '../src/frustum-poses.js';
const data=loadCatalog();
registerLibrary(data);
const get=id=>byID.get(id);
const pick=(...ids)=>{const d=emptyDeck();addRows(d,ids.map(get),'auto','A');return d};

test('Public dictionary integrity, coverage and provenance',()=>{
 assert.deepEqual([groupBy.size,subBy.size,methodBy.size,list.length,recipeNames.size],[17,397,628,5562,36]);
 assert.deepEqual(['core','ext','moss'].map(s=>list.filter(r=>r.origin===s).length),[1953,3163,446]);
 assert.deepEqual(['tag','original','written','phrase'].map(k=>list.filter(r=>r.kind===k).length),[2440,115,2250,757]);
 assert.equal(new Set(list.filter(r=>r.kind==='tag').map(r=>r.tag)).size,1942);
 assert.ok([...subBy.keys()].every(id=>bySub.get(id)?.length));
 for(const r of list){
  assert.ok(get(r.id)===r && mainText(r) && r.name && bySub.get(r.sub)?.includes(r) && byGroup.get(r.group)?.includes(r),r.id);
  assert.ok(!Object.keys(r).some(k=>['refs','sourcePath','file','pics','weightId','imagePath','metadata','filename','seed'].includes(k)),r.id);
  if(r.kind==='tag')assert.ok(r.tag&&r.proof,r.id);
  if(r.kind==='original')assert.equal(r.origin,'moss');
  if(r.kind==='written')assert.ok(!r.score);
  if(r.score)assert.ok(r.images&&r.images<=r.score);
  assert.doesNotMatch(mainText(r),/undefined|<script/i,r.id);
 }
});
test('Aggregate method scores are independent of example text',()=>{
 for(const [id,m] of methodBy){
  assert.ok(m.images<=m.score && m.count===byMethod.get(id).length);
  for(const key of m.examples)assert.equal(get(key)?.method,id);
 }
 for(const g of data.groups.filter(g=>g.methodCount)){
  const methods=data.methods.filter(m=>m.group===g.id);
  assert.equal(g.methodCount,methods.length);assert.equal(g.score,methods.reduce((n,m)=>n+m.score,0));
 }
 assert.equal(methodBy.get('K001').score,59);
 assert.equal(get('P1302').score,51);
});
test('Every recipe has distinct choices and no preset actions are run on select-all',()=>{
 assert.equal(byRecipe.size,36);
 for(const [id,rows] of byRecipe){
  assert.ok(recipeNames.get(id)&&rows.length>=4);
  assert.equal(new Set(rows.map(mainText)).size,rows.length);
  const d=emptyDeck();addRows(d,rows,'auto','A');
  const s=makeSelection(d);assert.ok(s.positive&&!s.uc,recipeNames.get(id));
  assert.equal(s.items.length,rows.length);
  assert.equal(queryLibrary({recipe:id}).length,rows.length);
 }
 assert.ok(companions(get('P1302')).length);
});
test('Select all, per-column deduplication, only-tags mode and UC separation',()=>{
 const d=emptyDeck();assert.equal(addRows(d,list,'auto','A'),list.length);assert.equal(addRows(d,list,'auto','A'),0);
 assert.deepEqual(cleanDeck(JSON.parse(JSON.stringify(d))),d);
 const all=makeSelection(d),only=makeSelection(d,{strict:true});
 assert.equal(all.items.length,5562);assert.equal(all.items.filter(x=>x.dest==='uc').length,19);
 assert.equal(only.skipped,5562-2440);assert.ok(only.items.filter(x=>!x.off).every(x=>x.kind==='tag'));
 const split=pick('P1605','P1730'),s=makeSelection(split);
 assert.equal(s.positive,'film grain,');assert.equal(s.uc,'film grain,');
 assert.ok(s.warnings.some(t=>t.includes('正反向')));
 assert.equal(activeRoute(get('P1730'),'camera'),'uc');
 removeRows(split,[get('P1730')]);assert.equal(makeSelection(split).uc,'');
});
test('Weights, source choice and per-actor routing',()=>{
 const d=pick('P0114','S69998c328fee');
 assert.equal(rowText(get('P0114'),d.items[0],d).text,'0.7::fisheye::');
 d.items[0][3]=1.25;d.preferRaw=true;
 assert.equal(rowText(get('P0114'),d.items[0],d).text,'1.25::fisheye::');
 assert.equal(rowText(get(d.items[1][0]),d.items[1],d).kind,'original');
 const both=pick('P0114','P1605','P1730','P0269');addRows(both,[get('P0269')],'b','B');
 const ask=makeSelection(both),scene=fresh();
 assert.equal(autoScene(scene,ask).options.incLens,false);assert.equal(scene.options.incLens,true);
 const text=mergeSelection({camera:'full body,',full:'full body,',base:'',a:'',b:''},ask,{actors:[{actor:{id:'A'},visible:true},{actor:{id:'B'},visible:false}]});
 assert.equal(text.a,'standing,');assert.equal(text.b,'');assert.doesNotMatch(text.camera,/film grain|standing/);
 assert.match(text.camera,/fisheye/);assert.equal(text.uc,'film grain,');
});
test('No selector, unknown id, duplicate id or arbitrary payload can enter a saved selection',()=>{
 const s=fresh();s.deck.items=[['payload','base'],['P0000','base'],['P0114','bad'],['P0114','camera',2,8,'extra'],['P0114','camera',0,1]];
 assert.deepEqual(cleanScene(s).deck.items,[['P0114','camera',0,5]]);
});
test('Search for Chinese terms, English tags, origins, hex identifiers and presets',()=>{
 for(const q of ['鱼眼','广角镜头','超广角镜头','长焦','移轴','微距','景深','构图','光晕','轮廓光','镜头眩光','粒子','胶片','配色','留白','水彩','材质','透视','低机位','等轴测'])assert.ok(queryLibrary({q}).length>0,q);
 for(const q of ['MOSS','陆玹玙','Frustum','Luxvanyu'])assert.equal(queryLibrary({q}).length,446);
 assert.ok(queryLibrary({q:'MOSS 鱼眼'}).some(r=>r.trigger));
 assert.equal(byGroup.get('S').filter(r=>r.trigger).length,179);
 assert.equal(queryLibrary({q:'s69998c328fee'})[0].tag,'isometric');
 assert.equal(queryLibrary({q:'P0114'})[0].tag,'fisheye');
});
test('All 42 Frustum poses round trip through the public scene format',()=>{
 assert.equal(frustumPoses.length,42);assert.equal(new Set(frustumPoses.map(p=>p.id)).size,42);
 for(const p of frustumPoses){
  assert.equal(poseBy(p.id),p);const a=actorBase('A',p.id);
  assert.ok(Object.values(a.hands).every(h=>Object.hasOwn(handTypes,h)));
  assert.ok(Object.values(a.j).flat().every(Number.isFinite));
  const s=fresh();s.actors=[a];const b=cleanScene(s).actors[0];
  assert.equal(a.pose,b.pose);assert.deepEqual(a.j,b.j,p.id);
  mirrorPose(b);mirrorPose(b);assert.deepEqual(a.hands,b.hands);
 }
});
test('Upstream author and license remain visible through the offline application',()=>{
 const page=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
 assert.match(page,/感谢 B 站 UP 主陆玹玙给予本项目发布许可/);
 assert.match(page,/github.com\/Luxvanyu\/prompt-craft/);
 assert.match(readFileSync(new URL('../licenses/Frustum-LICENSE.txt',import.meta.url),'utf8'),/Copyright \(c\) 2026 Luxvanyu/);
});

test('Identical labels collapse by prompt destination, without collapsing weights or actions',()=>{
 const tags=cardRows(list);
 assert.equal(tags.length,5236);
 assert.equal(tags.filter(r=>r.term==='upper body'&&!r.trigger&&r.target==='camera').length,1);
 assert.ok(tags.some(r=>r.term==='fisheye'&&r.trigger));
 assert.ok(tags.some(r=>r.term==='fisheye'&&!r.trigger));
 assert.ok(tags.some(r=>r.term==='0.7::fisheye::'));
 assert.ok(tags.some(r=>r.term==='film grain'&&r.target==='uc'));
 assert.ok(tags.some(r=>r.term==='film grain'&&r.target==='base'));
 for(const r of list.filter(x=>x.cat==='character'))assert.equal(activeRoute(r,'auto','B'),'b');
 for(const r of list.filter(x=>x.cat==='copyright'))assert.equal(activeRoute(r,'auto','A'),'base');
 assert.equal(queryLibrary({src:'vocab'}).length,list.length-446);
});
test('The new code license and attribution are carried by the build',()=>{
 const license=readFileSync(new URL('../LICENSE',import.meta.url),'utf8');
 assert.match(license,/SPDX-License-Identifier: LicenseRef-MITNC-1.0/);
 assert.match(license,/Copyright \(c\) 2027 NAI Viewfinder contributors/);
 assert.match(license,/2\. NO CLAUDE EXCLUSION AND RESERVATION OF RIGHTS/);
 const index=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
 assert.match(index,/部分提示词手法来源于 [^\s]+ 的公开数据/);
 assert.ok(index.includes('<!--PROJECTLICENSE-->'));
});
