// Selections store stable IDs, never code, HTML or selector text from imports.
const noopList=Object.freeze([]);
const sourceQueries={moss:'moss',frustum:'moss',luxvanyu:'moss','陆玹玙':'moss'};
export const groups=['B','C','K','X','L','M','S','H','D','E','F','A','G','J','N','Q','R'];
export const destinations={camera:'视角',base:'通用',a:'人物 A',b:'人物 B',uc:'反向'};
export const originName={core:'通用词库',moss:'MOSS',ext:'通用词库'};
export const typeName={tag:'标签',original:'原文',phrase:'短语',written:'补写'};
export const sourceNames={index:'已核对标签名'};
export const slotNames={
 shot:'景别',az:'水平方向',el:'俯仰方向',roll:'倾斜',lens:'镜头',projection:'投影',focal:'焦距',height:'机位高低',
 distortion:'镜头畸变',perspective:'透视',format:'片幅',aspect:'画幅比例',matte:'取景框',dof:'景深',focusPlane:'对焦平面',
 aperture:'光圈',shutter:'快门',exposureStack:'叠加曝光',flashSync:'闪光同步',exposure:'曝光',palette:'主色',saturation:'饱和度',
 value:'明度',contrast:'对比',temperature:'色温',colorScheme:'配色',time:'时段',season:'季节',weather:'天气',skyColor:'天空色',
 moonPhase:'月相',weightY:'纵向重心',weightX:'横向重心',diagonalDivide:'对角分割',subjectX:'横向位置',subjectY:'纵向位置',
 subjectCorner:'角落位置',subjectScale:'主体占比',facing:'朝向',gaze:'视线方向',vanishingX:'消失点',convergence:'汇聚',
 horizon:'地平线',subjectDepth:'主体纵深',spaceSide:'侧面留白',spaceY:'上下留白',pairDepthX:'双人前后',layout:'版式',
 panelCount:'分格数',panelDirection:'分格方向',borderColor:'边框颜色',borderShape:'边框形状',imageText:'画内文字',alignment:'文字对齐',
 titlePosition:'标题位置',typeFamily:'字体',typeWidth:'字宽',typeWeight:'字重',letterCase:'大小写',textFlow:'行文方向',
 tracking:'字距',leading:'行距',readOrder:'阅读顺序',lightHardness:'光质',lightIntensity:'光强',lightDir:'主光方向',lightTemp:'灯光色温',
 medium:'媒介',era:'年代',renderStyle:'渲染效果',layoutLayer:'层次',lightElev:'光源高度',lightShape:'光源形状',detail:'细节密度',bgColor:'背景颜色'
};
export const byID=new Map();
export const subBy=new Map();
export const groupBy=new Map();
export const methodBy=new Map();
export const recipeNames=new Map();
export const list=[];
export const byGroup=new Map(),bySub=new Map(),byMethod=new Map(),byRecipe=new Map();
const add=(map,k,x)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(x)};
const get=(map,k)=>map.get(k)||noopList;
export const mainText=r=>r?.term||r?.original||r?.raw||'';
export const literal=r=>r?.original||'';
export const normalize=s=>(''+(s||'')).toLowerCase().replace(/[ _\-·（）()\u3000,，／/.:、\n\t]+/g,'');
const idMap=(target,all)=>{target.clear();for(const x of all)target.set(x.id,x)};
export function registerLibrary(data){
 for(const m of [byID,subBy,groupBy,methodBy,byGroup,bySub,byMethod,byRecipe,recipeNames])m.clear();
 list.length=0;
 idMap(groupBy,data.groups);idMap(subBy,data.subs);idMap(methodBy,data.methods);
 for(const r of data.rows){
  if(byID.has(r.id)||!r.name||!mainText(r))throw Error('无效词条 '+r.id);
  byID.set(r.id,r);list.push(r);
  const routes=new Set([r.sub,...(r.routes||[]),...(r.alsoSubs||[])]);
  const gs=new Set();
  for(const s of routes){
   if(!subBy.has(s))continue;
   add(bySub,s,r);gs.add(subBy.get(s).group);
  }
  for(const g of gs)add(byGroup,g,r);
  if(r.method)add(byMethod,r.method,r);r.recipes=[];

  const plain=[r.name,r.tag,r.plain,r.raw,r.term,r.aliases,r.original,r.id,r.searchTerm].filter(Boolean);
  r.search=plain.map(normalize).join(' ');
  r.lookup=(plain.concat([r.method,methodBy.get(r.method)?.name,subBy.get(r.sub)?.name,r.params,r.note]).filter(Boolean)).map(normalize).join(' ');
 }
 for(const pack of data.recipes){
  const rows=pack.items.map(id=>byID.get(id));
  if(rows.some(x=>!x))throw Error('Unknown entry in recipe '+pack.id);
  recipeNames.set(pack.id,pack.name);byRecipe.set(pack.id,rows);
  for(const r of rows)r.recipes.push(pack.id);
 }
}
export const emptyDeck=()=>({items:[],fx:true,strength:1,preferRaw:false,onlyTags:false});
export function cleanDeck(v){
 const d=emptyDeck();
 if(!v||typeof v!=='object')return d;
 if(typeof v.fx==='boolean')d.fx=v.fx;
 if(Number.isFinite(v.strength))d.strength=Math.min(2,Math.max(0,v.strength));
 d.preferRaw=v.preferRaw===true;d.onlyTags=v.onlyTags===true;
 const seen=new Set();
 if(Array.isArray(v.items))for(const p of v.items.slice(0,40000)){
  if(!Array.isArray(p))continue;
  let [id,to,raw,w]=p;
  if(typeof id!=='string'||!/^[PSZ][\da-f]{3,15}$/.test(id))continue;
  if(byID.size&&!byID.has(id))continue;
  if(!Object.hasOwn(destinations,to))continue;
  if(byID.get(id)?.group==='R')to='uc';
  const key=to+':'+id;
  if(seen.has(key))continue;
  seen.add(key);
  d.items.push([id,to,raw===1?1:raw===-1?-1:0,Number.isFinite(w)?Math.min(5,Math.max(-5,w)):null]);
 }
 return d;
}
export const activeRoute=(r,choice,active='A')=>{
 if(r.group==='R')return 'uc';
 if(choice&&choice!=='auto')return choice;
 if(r.cat==='copyright')return 'base';
 if(['D','E','F','G'].includes(r.group)||['A02'].includes(r.sub))return active.toLowerCase();
 return r.target||'base';
};
// Keep distinct actions, prompt roles and weighted forms, but render one tag
// when the same text is indexed more than once for the same use.
export function cardKey(r,raw=false){
 if(r.kind!=='tag'||r.trigger)return r.id;
 return activeRoute(r,'auto','A')+'|'+((raw&&literal(r))||mainText(r));
}
export function cardRows(rows,raw=false,selected=null){
 const representatives=new Map();
 for(const r of rows){
  const key=cardKey(r,raw),previous=representatives.get(key);
  if(!previous||selected?.has(r.id)&&!selected.has(previous.id))representatives.set(key,r);
 }
 return [...representatives.values()];
}
export const keyOf=p=>p[1]+':'+p[0];
export function addRows(deck,rows,choice,active){
 const keys=new Set(deck.items.map(keyOf));
 let added=0;
 for(const r of rows){
  if(!r)continue;
  const p=[r.id,activeRoute(r,choice,active),0,null],k=keyOf(p);
  if(!keys.has(k)){keys.add(k);deck.items.push(p);added++}
 }
 return added;
}
export function removeRows(deck,rows,choice='auto',active='A'){
 const keys=new Set(rows.map(r=>activeRoute(r,choice,active)+':'+r.id));
 deck.items=deck.items.filter(p=>!keys.has(keyOf(p)));
}
export function rowText(row,pick,deck){
 const raw=!!literal(row)&&(pick[2]===1||pick[2]===0&&deck.preferRaw);
 let word=(raw?literal(row):mainText(row)).trim();
 const form=raw&&row.kind==='tag'&&word!==mainText(row)?'original':row.kind;
 if(pick[3]!=null){
  if(row.weight)word=raw?row.plain||row.raw:row.tag||row.plain||word;
  if(pick[3]!==1)word=String(pick[3])+'::'+word+'::';
 }
 return {text:word,kind:form,raw};
}
function combine(parts){
 const out=[];let line=[];
 const flush=()=>{if(line.length)out.push(line.join(', ')+',');line=[]};
 for(const part of parts){
  const t=part.trim().replace(/[,，]\s*$/,'').trim();if(!t)continue;
  if(/[.!?。！？]$/.test(t)||t.includes('\n')){flush();out.push(t)}
  else line.push(t);
 }
 flush();return out.join('\n');
}
const localKey=s=>s.trim().replace(/[,，]\s*$/,'').trim();
function collect(parts){
 const words=new Map();
 for(const t of parts){
  const key=localKey(t);if(key&&!words.has(key))words.set(key,t);
 }
 return [...words.values()];
}
export function makeSelection(deck,{strict=false}={}){
 const items=[],routes={camera:[],base:[],a:[],b:[],uc:[]},warnings=[],slots=new Map(),enabled=new Set();
 let skipped=0;const positive=new Map(),negative=new Map(),fxRows=[];
 const seen=new Set();
 for(const p of deck.items){
  const r=byID.get(p[0]);if(!r)continue;
  const dest=r.group==='R'?'uc':p[1];if(!routes[dest])continue;
  const v=rowText(r,p,deck),off=!!(strict||deck.onlyTags)&&v.kind!=='tag';
  items.push({r,p,dest,...v,off});
  if(off){skipped++;continue}
  const t=v.text,k=localKey(t);
  if(seen.has(dest+'\n'+k))continue;
  seen.add(dest+'\n'+k);routes[dest].push(t);
  const label=normalize(r.tag||r.plain||t);
  if(dest==='uc'){negative.set(label,r.name);continue}
  if(!(r.weight&&Number(r.weight)<0)&&!(typeof p[3]==='number'&&p[3]<0)){
   positive.set(label,r.name);
   if(['B','K','X','L','M','H','S','C'].includes(r.group))fxRows.push({...r,term:t,sub:subBy.get(r.sub)?.name||''});
  }
  if(r.slot){
   const key=(dest==='a'||dest==='b'?dest+':':'')+r.slot;
   if(!slots.has(key))slots.set(key,new Set());
   slots.get(key).add(k);
   if(dest==='camera'&&['B','S'].includes(r.group))enabled.add(r.slot);
  }
 }
 for(const [k,s] of slots)if(s.size>1)warnings.push((slotNames[k.split(':').at(-1)]||k)+'有 '+s.size+' 项');
 for(const [key,name] of negative)if(positive.has(key))warnings.push('正反向都有「'+name+'」');
 const plus=collect(items.filter(t=>t.dest!=='uc'&&!t.off).map(t=>t.text));
 const mapped=Object.fromEntries(Object.entries(routes).map(([k,a])=>[k,combine(a)]));
 return {items,routes,skipped,warnings,enabled,fxRows,plus,positive:combine(plus),out:mapped,
  uc:mapped.uc,unique:plus.length+routes.uc.length,strict:!!(strict||deck.onlyTags)};
}
// Drop literal duplicate tags already in the auto-generated portion. Preserve
// whole sentences, paired weights and original case in all other fragments.
function joinAuto(auto,extras){
 if(!extras.length)return auto;
 const prior=new Set(auto.split(/[,\n]/g).map(localKey));
 const extra=combine(collect(extras).filter(v=>!prior.has(localKey(v))));
 return [auto,extra].filter(Boolean).join('\n');
}
export function mergeSelection(base,sel,info){
 const a=info.actors.find(v=>v.actor.id==='A')?.visible,b=info.actors.find(v=>v.actor.id==='B')?.visible;
 const r=sel.routes,global=[...r.camera,...r.base];
 const full=[...global,...(a?r.a:[]),...(b?r.b:[])];
 return {...base,camera:joinAuto(base.camera,r.camera),full:joinAuto(base.full,full),base:joinAuto(base.base,global),
   a:a?joinAuto(base.a,r.a):'',b:b?joinAuto(base.b,r.b):'',picks:sel.positive,uc:sel.uc};
}
export function autoScene(scene,sel){
 const skip=sel.enabled;
 if(!skip.size)return scene;
 const o={...scene.options};
 for(const [slot,flag] of [['shot','incShot'],['az','incAz'],['el','incEl'],['height','incEl'],['roll','incRoll'],['focal','incLens'],['lens','incLens'],['projection','incLens']]){
  if(skip.has(slot))o[flag]=false;
 }
 return {...scene,options:o};
}
export function selectionSummary(rows){
 const methods=new Set(),scored=rows.filter(t=>t.score);
 for(const row of rows)if(row.method)methods.add(row.method);
 return {methods:methods.size,measured:scored.length,score:scored.reduce((sum,r)=>sum+r.score,0)};
}
export function queryLibrary({group,sub,method,src='all',kind='all',q='',recipe,core=false,favorites=null,only=null,sort='score',primaryOnly=false}={}){
 let base=method?get(byMethod,method):sub?get(bySub,sub):group?get(byGroup,group):recipe?get(byRecipe,recipe):list;
 let search=q.trim(),idmatch=/^(?:[Pp][0-9]{4}|[SZsz][0-9a-fA-F]{12})$/.test(search);
 if(idmatch){const code=search[0].toUpperCase()+search.slice(1).toLowerCase();const r=byID.get(code);base=r&&(!group||r.group===group||base.includes(r))?[r]:[]}
 const tokens=search.split(/\s+/).map(normalize).filter(Boolean);
 const matches=base.filter(r=>{
  if(primaryOnly&&group&&group!=='X'&&(r.group!==group||sub&&r.sub!==sub))return false;
  if(src==='vocab'?r.origin==='moss':src!=='all'&&src!==r.origin)return false;
  if(kind!=='all'&&kind!==r.kind)return false;
  if(favorites&&!favorites.has(r.id)||only&&!only.has(r.id))return false;
  if(recipe&&!r.recipes?.includes(recipe))return false;
  if(core&&!['B','C','K','L','M','X'].includes(r.group)&&!r.routes?.length)return false;
  if(idmatch)return true;
  return tokens.every(t=>Object.hasOwn(sourceQueries,t)?r.origin===sourceQueries[t]:r.lookup?.includes(t));
 });
 const rank=r=>{
  if(!tokens.length)return 0;
  const query=normalize(search);
  if(normalize(r.name)===query||normalize(r.tag||r.plain||r.raw)===query)return 6;
  if(tokens.every(t=>normalize(r.name).includes(t)))return 5;
  if(tokens.every(t=>r.search?.includes(t)))return 3;
  return 1;
 };
 if(tokens.length||sort!=='source'){
  const scores=tokens.length?new Map(matches.map(r=>[r,rank(r)])):null;
  matches.sort((a,b)=>{
   if(scores&&scores.get(a)!==scores.get(b))return scores.get(b)-scores.get(a);
   if(group&&group!=='X'&&a.group!==b.group&&(a.group===group||b.group===group))return a.group===group?-1:1;
   if(!group&&a.group!==b.group&&(a.group==='R'||b.group==='R'))return a.group==='R'?1:-1;
   if(sort==='tag'&&a.kind!==b.kind&&(a.kind==='tag'||b.kind==='tag'))return a.kind==='tag'?-1:1;
   if(sort==='source')return 0;
   if(sort==='images'&&a.images!==b.images)return (b.images||0)-(a.images||0);
   return (b.score||0)-(a.score||0)||(b.images||0)-(a.images||0);
  });
 }
 return matches;
}
// Related terms are drawn solely from the example combinations in recipes.json.
export function companions(row,limit=6){
 if(!row?.recipes?.length||row.group==='R')return [];
 const current=new Set(row.recipes),count=new Map();
 for(const index of current){
  for(const other of byRecipe.get(index)||[]){
   if(other.id===row.id||other.method&&other.method===row.method||!['B','C','X','K','L','M'].includes(other.group)||row.slot&&other.slot===row.slot)continue;
   count.set(other,(count.get(other)||0)+1);
  }
 }
 const used=new Set(),hits=[],minimum=[...count.values()].some(n=>n>=2)?2:1;
 for(const [r,n] of [...count].sort((a,b)=>b[1]-a[1]||b[0].score-a[0].score)){
  if(used.has(r.method||r.sub)||n<minimum)continue;
  used.add(r.method||r.sub);hits.push({r,n});if(hits.length>=limit)break;
 }
 return hits;
}
