import {$,el,button,icon,choose,pressed,setText,fill} from './controls.js';
import {list,groups,cardRows,cardKey,byID,byGroup,groupBy,byMethod,byRecipe,recipeNames,subBy,bySub,methodBy,queryLibrary,typeName,originName,selectionSummary,activeRoute,mainText,literal} from './deck.js';

export const groupLooks={
 B:['Camera','镜头','#81bdff'],C:['Scan','构图','#acacff'],K:['Lightbulb','光影','#ffbc79'],
 X:['Aperture','特效','#f9a3ca'],L:['CircleDot','色彩','#b7a0ff'],M:['Grid3x3','画风','#6edfc7'],
 S:['Box','空间台','#9dbbff'],H:['Orbit','场景','#9fd88d'],D:['PersonStanding','姿势','#67dfc8'],E:['Eye','神态','#7bc9f7'],
 F:['UsersRound','互动','#9da2eb'],A:['UserRound','身份','#82c6ff'],G:['Bookmark','服饰','#e6a1b3'],J:['Move3d','物件','#9eb4cb'],
 N:['Ratio','文字','#c3cde2'],Q:['SlidersHorizontal','质量','#98c8ac'],R:['EyeOff','反向','#fc9189']
};
const kindStyle={tag:'kindTag',original:'kindOrig',phrase:'kindPhrase',written:'kindNew'};
export function badge(kind){return el('b','tagBadge '+kindStyle[kind],typeName[kind])}
const titled=(name,description,action,cls)=>{const b=button('',description,action,undefined,cls);b.setAttribute('aria-label',name);return b};
const picName=n=>'配方'+String(n).padStart(2,'0');
function joinTags(e,...strings){for(const s of strings)if(s)e.append(el('span',null,s))}
const count=(v)=>v.toLocaleString('en-US');
export function picker(api){
 const {ui,openCard,change,notify,choice,toggle,star,openMoss,stateFor,showTray}=api;
 let group='B',sub='',method='',tree='sub',q='',recipe=0,view='',viewCore=true;
 let hits=[],rawHits=[],page=0,cross=false,lastRaw=false;
 const max=48,rows=$('results'),branches=$('branchList'),chapters=$('chapters');
 const activeKeys=()=>new Set(ui.s.deck.items.map(p=>p[1]+':'+p[0]));
 const chosenIDs=()=>new Set(ui.s.deck.items.map(p=>p[0]));
 const route=r=>activeRoute(r,choice(),ui.active);
 const inGroup=g=>byGroup.get(g)||[];
 const flatten=a=>cardRows(a,ui.s.deck.preferRaw);
 const groupCounts=()=>new Map([...byGroup].map(([k,v])=>[k,flatten(cross||k==='X'?v:v.filter(r=>r.group===k)).length]));
 const allCount=flatten(list).length;
 function reset(all=false){
  sub='';method='';recipe=0;page=0;q='';$('bookQ').value='';view='';
  if(all){$('sourceFilter').value='all';$('wordFilter').value='all';$('sortFilter').value='score';tree='sub'}
 }
 function chapter(g){
  const [ico,short,col]=groupLooks[g]||['Grid3x3','全部','#6ddbc6'];
  const label=groupBy.get(g)?.name||'全部词条';
  const b=titled(label,label,()=>switchGroup(g),'chapter');
  b.dataset.groupid=g;b.innerHTML=icon(ico);b.style.setProperty('--chapter',col);
  b.append(el('span',null,label),el('small',null,''+(g?groupCounts().get(g):allCount)));return b;
 }
 function switchGroup(g,keep=false){
  if(keep){
   sub='';method='';tree='sub';recipe=0;view='';page=0;
  }else reset(true);
  group=g;redraw(true);branches.scrollTop=0;
 }
 const groupKeys=['',...groups];
 for(const g of groupKeys)chapters.append(chapter(g));
 $('bookTotal').textContent=count(list.length)+' 条 · '+groups.length+' 大类';
 function chapterMark(){
  const active=g=>g===group&&!view;
  const totals=groupCounts();
  for(const b of chapters.children){pressed(b,active(b.dataset.groupid));setText(b.querySelector('small'),String(b.dataset.groupid?totals.get(b.dataset.groupid):flatten(list).length))}
  $('includeCross').hidden=!group||['X','R','S'].includes(group)||tree==='method';
  pressed($('includeCross'),cross);
  pressed($('bookArt'),view==='art');pressed($('bookStars'),view==='stars');
  $('book').style.setProperty('--feature',groupLooks[group]?.[2]||'#76dec7');
  $('eraseSearch').style.visibility=$('bookQ').value?'visible':'hidden';
 }
 const filterSrc=()=> $('sourceFilter').value,filterKind=()=> $('wordFilter').value;
 function branch(name,n,id,collect,selected,desc){
  const b=titled(name,desc||name,collect,'branch');
  b.dataset.branch=id;
  b.append(el('span',null,name),el('small',null,n));
  pressed(b,selected);branches.append(b);return b;
 }
 function showGroupTree(){
  const saved=branches.scrollTop;
  branches.replaceChildren();
  let methods=[...methodBy.values()].filter(m=>m.group===group).sort((a,b)=>b.score-a.score||b.images-a.images);
  const byPic=view==='art';
  if(!byPic&&tree==='method'&&!methods.length)tree='sub';
  $('treeView').children[0].textContent=byPic?'画面技法':'小类';
  $('treeView').children[1].textContent=byPic?'完整配方':'手法';
  $('treeView').children[1].disabled=!byPic&&!methods.length;
  choose('treeView','tree',byPic?(viewCore?'sub':'method'):tree);
  if(byPic){
   for(const n of recipeNames.keys()){
    const a=byRecipe.get(n)||[];
    const total=viewCore?a.filter(r=>['B','C','K','L','M','X'].includes(r.group)||r.routes?.length).length:a.length;
    branch(picName(n)+'  '+(recipeNames.get(n)||''),total,''+n,()=>{recipe=n;page=0;redraw(true)},n===recipe);
   }
   branches.scrollTop=saved;return;
  }
  const base=queryLibrary({group,src:filterSrc(),kind:filterKind(),q,sort:'source',primaryOnly:!cross,favorites:view==='stars'?star():null,only:view==='selected'?chosenIDs():null});
  const fid=new Set(base.map(r=>r.id));
  if(!group){
   branch('全部分类',flatten(base).length,'',()=>switchGroup(''),true);
   for(const g of groups){
    const n=flatten(inGroup(g).filter(r=>fid.has(r.id))).length;if(!n)continue;
    branch(groupBy.get(g).name,n,g,()=>switchGroup(g,true),false);
   }
  }else if(tree==='method'){
   branch('全部手法',methods.length,'',()=>{method='';page=0;redraw(true)},!method);
   for(const m of methods){
    const subrows=byMethod.get(m.id)||[];if(!subrows.some(r=>fid.has(r.id)))continue;
    branch(m.name,m.score+'分',m.id,()=>{method=m.id;page=0;redraw(true)},method===m.id,m.id+'  '+m.name+' · '+m.score+' 分 / '+m.images+' 图');
   }
  }else{
   branch('全部小类',flatten(base).length,'',()=>{sub='';page=0;redraw(true)},!sub);
   const allSub=[...subBy.values()].filter(x=>x.group===group);
   for(const s of allSub){
    const n=flatten((bySub.get(s.id)||[]).filter(r=>fid.has(r.id)&&(cross||s.group==='X'||r.sub===s.id))).length;
    if(!n&&s.id!==sub)continue;
    branch(s.name,n,s.id,()=>{sub=s.id;page=0;redraw(true)},s.id===sub,(s.origin?'':s.id+'  ')+s.name);
   }
  }
  if(!branches.children.length)branches.append(el('div','subEmpty','没有匹配的小类'));
  branches.scrollTop=saved;
 }
 function updateTop(){
  const summary=methodBy.get(method)||subBy.get(sub)||groupBy.get(group);
  let heading=summary?.name||'全部词条',desc=summary?.guide||groupBy.get(group)?.guide||'按大类浏览，或在顶部搜索词语、词条编号和配方名。';
  if(method)heading=method+'  '+heading;
  if(view==='stars'){heading='收藏词条';desc='点词卡上的星标收藏，记录保存在当前应用中。'}
  if(view==='selected'){heading='全部已选';desc='选词来自各个大类。可以在右侧移除、调权或改到其他栏。'}
  if(view==='art'){
   heading=picName(recipe)+' · '+(recipeNames.get(recipe)||'')+(viewCore?' · 画面技法':' · 完整配方');
   desc=viewCore?'显示镜头、构图、光影、色彩、媒介与特效。切到「完整配方」可一起查看动作与环境。':'公开版编辑示例。按当前组合选择，不自动执行机位。可逐项添加或点「全部添加」。';
  }
  if(q&&!group&&!view){heading='搜索结果';desc='可按用途、类别或写法筛选。点击词卡上的复制按钮可直接取完整英文。'}
  setText($('topic'),heading);setText($('topicDesc'),desc.replaceAll('；','。'));$('topicDesc').title=desc;
  const stat=selectionSummary(rawHits);
  const msg=count(hits.length)+' 项'+(stat.methods?'  ·  '+stat.methods+' 种手法':'');
  setText($('hitCount'),msg);$('hitCount').title='同一用途的重复标签合并显示。不同权重、反向词和可操作的预设分别保留。';
  $('clearMatches').textContent='清空当前结果';$('addMatches').disabled=!hits.length;
  $('addMatches').title='添加全部 '+hits.length+' 条匹配结果，包含其余分页。只加词，不触发机位或场景切换。';
  $('openRanks').hidden=!stat.methods||!group;
  $('mossFromBook').hidden=group!=='S';
 }
 function card(r,keys){
  const wrap=el('article','wordCard'),label=mainText(r);
  const id=r.id,where=route(r),already=keys.has(where+':'+r.id);
  wrap.dataset.row=id;wrap.classList.toggle('chosen',already);
  const primary=titled(r.name,r.name+'\n'+label+(r.note?'\n'+r.note:''),()=>toggle(r),'wordMain');
  primary.dataset.word=id;pressed(primary,already);
  const check=el('i','tinyCheck');check.innerHTML=icon('Check');
  const top=el('span','wordName');top.append(check,el('strong',null,r.name),badge(r.kind));
  const word=el('span','english',label);
  primary.append(top,word);
  const foot=el('div','wordMeta');
  let copiedTimer;
  const copy=button('','复制完整提示词 · 已选时保留写法和权重',async()=>{
   if(!await api.copyWord(r))return;
   clearTimeout(copiedTimer);copy.innerHTML=icon('Check');copy.classList.add('copied');
   copiedTimer=setTimeout(()=>{copy.innerHTML=icon('Copy');copy.classList.remove('copied')},1300);
  },'Copy','copyWord');
  copy.setAttribute('aria-label','复制「'+r.name+'」');
  const mark=button('',star().has(id)?'取消收藏':'收藏词条',()=>{api.toggleStar(id);if(view==='stars')redraw(true);else pressed(mark,star().has(id))},'Star','pinWord');
  pressed(mark,star().has(id));
  const detail=button('','详情、原文和权重',()=>openCard(r),'Info','inspectWord');
  if(r.group==='R')foot.append(el('span','negativeSign','反向'));
  if(r.trigger){
   const demo=button('预览','空间台预览 · '+r.name,()=>openMoss(r),'Box','wordDemo');
   demo.dataset.trigger=id;foot.append(demo);
  }else{
   const caption=r.score?r.score+' 分 / '+r.images+' 图':r.note||subBy.get(r.sub)?.name||'';
   const n=el('span','cardNote'+(r.score?' freqNote':''),caption);
   n.title=r.score?r.name+' · '+caption:caption;foot.append(n);
  }
  foot.append(copy,mark,detail);
  wrap.append(primary,foot);return wrap;
 }
 function displayCards(){
  const pages=Math.max(1,Math.ceil(hits.length/max));page=Math.min(Math.max(page,0),pages-1);
  const keys=activeKeys(),frag=document.createDocumentFragment();
  for(const r of hits.slice(page*max,page*max+max))frag.append(card(r,keys));
  if(!hits.length){
   const empty=el('div','wordEmpty');
   empty.innerHTML=icon(view==='stars'?'Star':'ScanEye');
   empty.append(el('h3',null,view==='stars'?'暂无收藏':view==='selected'?'还没选词':'未找到匹配的词条'));
   empty.append(el('p',null,view==='stars'?'点击词卡下方的星标，可以在这里找回。':'试试其它关键词，或清除当前筛选。'));
   empty.append(button('查看所有词条','清除检索与筛选',()=>switchGroup(''),null,'mutedBtn'));frag.append(empty);
  }
  rows.replaceChildren(frag);rows.scrollTop=0;
  $('pageN').textContent=(page+1)+' / '+pages;$('prevPage').disabled=page<=0;$('nextPage').disabled=page+1>=pages;
  const selected=chosenIDs();$('clearMatches').disabled=!rawHits.some(r=>selected.has(r.id));
 }
 function redraw(rebuild=false){
  chapterMark();
  if(rebuild)showGroupTree();
  rawHits=queryLibrary({group,sub,method,src:filterSrc(),kind:filterKind(),q,recipe,core:recipe&&viewCore,
   favorites:view==='stars'?star():null,only:view==='selected'?chosenIDs():null,primaryOnly:!cross,sort:$('sortFilter').value});
  if(tree==='method'&&!method)rawHits=rawHits.filter(t=>t.method&&t.group===group);
  lastRaw=ui.s.deck.preferRaw;
  hits=view==='selected'||view==='stars'||view==='art'?rawHits:cardRows(rawHits,lastRaw,chosenIDs());
  updateTop();displayCards();
 }
 function updateCards(){
  if(view==='selected'||lastRaw!==ui.s.deck.preferRaw){const t=rows.scrollTop;redraw(true);rows.scrollTop=t;return}
  const keys=activeKeys();
  for(const card of rows.querySelectorAll('article')){
   const r=byID.get(card.dataset.row),has=keys.has(route(r)+':'+r.id);
   card.classList.toggle('chosen',has);pressed(card.querySelector('.wordMain'),has);
   pressed(card.querySelector('.pinWord'),star().has(r.id));
  }
  const selected=chosenIDs();$('clearMatches').disabled=!rawHits.some(r=>selected.has(r.id));
 }
 function search(){
  const val=$('bookQ').value.trim();page=0;
  if(!val){if(view==='art'){view='';recipe=0}q='';redraw(true);return}
  let n=val.match(/^(?:配方|例|#)\s*0*(\d{1,3})$/i);
  if(!n&&val.length>=2){
   const exact=[...recipeNames].find(([id,name])=>name===val);
   if(exact)n=['',String(exact[0])];
  }
  if(n&&Number(n[1])>0&&recipeNames.has(Number(n[1]))){
   reset(true);view='art';recipe=Number(n[1]);group='';viewCore=false;
   $('bookQ').value=val;$('sortFilter').value='source';redraw(true);branches.querySelector('.on')?.scrollIntoView({block:'center'});return;
  }
  if(sub||method||!q){
   group='';view='';recipe=0;sub=method='';tree='sub';
   if(!q){$('sourceFilter').value='all';$('wordFilter').value='all'}
  }
  q=val;redraw(true);
 }
 function go(id){
  reset(true);group='';$('bookQ').value=id;search();
 }
 $('bookQ').oninput=e=>{if(!e.isComposing)search()};
 $('bookQ').oncompositionend=search;
 $('eraseSearch').onclick=()=>{reset(true);redraw(true);$('bookQ').focus()};
 $('prevPage').onclick=()=>{page--;displayCards()};$('nextPage').onclick=()=>{page++;displayCards()};
 $('openRanks').onclick=()=>api.showRanking(group,rawHits);
 $('mossFromBook').onclick=()=>openMoss(null);
 $('bookArt').onclick=()=>{if(view==='art')return switchGroup('B');reset(true);group='';view='art';recipe=1;viewCore=false;$('sortFilter').value='source';redraw(true);branches.scrollTop=0};
 $('bookStars').onclick=()=>{if(view==='stars')return switchGroup('B');reset(true);group='';view='stars';redraw(true)};
 for(const b of $('treeView').children)b.onclick=()=>{
  if(view==='art'){viewCore=b.dataset.tree==='sub'}
  else {tree=b.dataset.tree;sub='';method='';$('sourceFilter').value='all';$('wordFilter').value='all'}
  page=0;redraw(true);if(!recipe)branches.scrollTop=0;
 };
 for(const e of ['sourceFilter','wordFilter','sortFilter'])$(e).onchange=()=>{
  page=0;if(e==='sourceFilter'&&filterSrc()!=='all'){sub='';method='';tree='sub'}
  redraw(true);
 };
 $('clearFilter').onclick=()=>{reset(true);cross=false;redraw(true)};
 $('includeCross').onclick=()=>{cross=!cross;page=0;sub='';redraw(true)};
 $('clearMatches').onclick=()=>api.removeHits(rawHits);
 $('addMatches').onclick=()=>api.addHits(hits);
 return {updateCards,redraw,go,route,
  open(g='B'){
   if(g==='selected'){reset(true);view='selected';group='';redraw(true)}
   else if(g==='resume')redraw(true);
   else switchGroup(g);
  },
  focusMethod(m){
   reset(true);group=m.group;tree='method';method=m.id;redraw(true);
   branches.querySelector('.on')?.scrollIntoView({block:'center'});
  },
  get results(){return hits}
 };
}
