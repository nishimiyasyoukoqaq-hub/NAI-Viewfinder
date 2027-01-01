import {$,el,button,choose,pressed,setText,icon,copyText,fill,toast,download} from './controls.js';
import {byID,byGroup,cardKey,subBy,methodBy,groupBy,addRows,removeRows,activeRoute,cleanDeck,keyOf,rowText,mainText,literal,companions,makeSelection,originName,typeName,destinations,sourceNames} from './deck.js';
import {picker,groupLooks,badge} from './picker.js';
import {resolveFx,paintFx} from './fx-preview.js';
import {ranking} from './ranks.js';

const newStars='nai.viewfinder.public.stars.v2',newMixes='nai.viewfinder.public.mixes.v2';
const readLocal=(k,d=[])=>{try{const x=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(x)?x:d}catch{return d}};
const writeLocal=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const clip=t=>t.length>38?t.slice(0,36)+'…':t;
const textLine=(name,text,cls='')=>{
 const f=el('div','detailRow '+cls);f.append(el('span','quiet',name),el('div','detailValue',text));return f;
};
export function createBook({ui,apply,history,refresh,persist,showPrompt,studio,openMoss}){
 const dialog=$('book'),panel=$('cardPanel'),body=$('cardContent'),bag=$('bagList'),close=$('bookClose');
 let starSet=new Set(readLocal(newStars).filter(i=>byID.has(i))),tab='all',sel,fx,signature='',refreshList=true,bookMsgTimer,nav,ready=false,limit=65,needSync=true;
 const selected=()=>ui.s.deck;
 const choice=()=> $('destination').value||'auto';
 const route=r=>activeRoute(r,choice(),ui.active);
 const methods={tag:'词库',written:'补写',original:'原文',phrase:'短语'};
 const triggerLink=r=>{hide();openMoss(r)};
 const open=()=>dialog.open;
 function notify(str,error=false){
  if(!open())return toast(str,error);
  const n=$('bookMsg');clearTimeout(bookMsgTimer);n.textContent=str;n.className='visible'+(error?' err':'');
  bookMsgTimer=setTimeout(()=>n.className='',2400);
 }
 function ensure(){
  const d=selected(),sig=(ui.s.options.mode==='tags'?'T':'N')+JSON.stringify(d);
  if(!sel||signature!==sig){
   signature=sig;sel=makeSelection(d,{strict:ui.s.options.mode==='tags'});fx=resolveFx(sel.fxRows);
   needSync=true;
  }
  return sel;
 }
 function update(){
  ensure();nav?.updateCards();tray(true);needSync=true;refresh();
 }
 function change(fn,label=''){
  apply(()=>fn(selected()),label);update();
 }
 function toggleStar(id){
  if(starSet.has(id))starSet.delete(id);else starSet.add(id);
  if(!writeLocal(newStars,[...starSet]))notify('无法写入本地收藏',true);
  else notify(starSet.has(id)?'已收藏词条':'已取消收藏');
 }
 function toggle(r){
  const dst=route(r),has=selected().items.some(p=>p[0]===r.id&&p[1]===dst);
  change(d=>has?removeRows(d,[r],choice(),ui.active):addRows(d,[r],choice(),ui.active));
  if(!has&&sel.strict&&r.kind!=='tag')notify('已加入清单。纯标签模式会略过非标签，请切换为智能混合以复制。');
  if(!has)bag.scrollTop=0;
 }
 function addHits(hits){
  let n=0;
  change(d=>{n=addRows(d,hits,choice(),ui.active)});
  bag.scrollTop=0;
  notify(n?'已添加 '+n+' 条'+(hits.length>maxPerPage?'，包括全部分页':'')+'，可撤销':'当前结果已全部选中');
 }
 const maxPerPage=48;
 function removeHits(hits){
  const before=selected().items.length;
  const ids=new Set(hits.map(r=>r.id));change(d=>{d.items=d.items.filter(p=>!ids.has(p[0]))});notify('已从对应栏移除 '+(before-selected().items.length)+' 条');
 }
 function clearDeck(){
  if(!selected().items.length)return;
  change(d=>d.items=[]);notify('已清空全部选词，可撤销');
  if(['picks','uc'].includes(ui.show))showPrompt('camera');
 }
 function hideCard(){panel.hidden=true;body.replaceChildren()}
 function cardFrame(title){
  panel.hidden=false;body.replaceChildren();
  const head=el('div','detailHead');head.append(el('h2',null,title),button('','关闭详情',hideCard,'X','detailClose'));
  body.append(head);const content=el('div','detailBody');body.append(content);body.scrollTop=0;return content;
 }
 function previewStamp(){
  if(!open()||$('fxMini').hidden||!ui.frame)return;
  const f=ui.frame,src=selected().fx&&fx.names.length?$('effects'):$('scene'),dest=$('fxStamp'),ctx=dest.getContext('2d');
  if(!src.width||!src.height||!dest.clientWidth)return;
  const w=Math.round(dest.clientWidth*1.6),h=Math.round(dest.clientHeight*1.6);
  if(dest.width!==w)dest.width=w;if(dest.height!==h)dest.height=h;
  ctx.clearRect(0,0,w,h);
  const sx=src.width/f.width,sy=src.height/f.height,m=Math.min(w/f.w,h/f.h);
  ctx.drawImage(src,f.x*sx,f.y*sy,f.w*sx,f.h*sy,(w-m*f.w)*.5,(h-m*f.h)*.5,m*f.w,m*f.h);
 }
 function updateFxUI(){
  const d=selected(),visible=!!fx.names.length,on=visible&&d.fx;
  $('fxMini').hidden=!visible;$('fxButton').hidden=!visible;pressed($('fxButton'),on);pressed($('fxInside'),on);
  const names=fx.names.join('、');
  setText($('fxButton').querySelector('span'),(on?'模拟 ':'预览关 · ')+fx.names.length+' 项');
  $('fxButton').title=names+'。只作视觉参考，点击开关';
  setText($('fxHint'),names);$('fxHint').title=names;
  $('fxPower').value=d.strength;$('fxPower').disabled=!on;
  $('fxPower').style.setProperty('--hi',(d.strength-.1)/1.9*100+'%');
  $('fxPower').title='模拟强度 '+Math.round(d.strength*100)+'%，不改变 NAI 权重';
  setText($('fxInside').querySelector('span'),on?'本地模拟 '+Math.round(d.strength*100)+'%':'预览已关闭');
 }
 function tray(keep=false){
  if(!open())return;
  const top=keep?bag.scrollTop:0;
  const all=sel.items,rows=all.filter(item=>tab==='all'||item.dest===tab);
  const actual=tab==='all'?sel.positive:sel.out[tab];
  const hasUc=sel.uc!=='';
  $('bookUndo').disabled=$('undo').disabled;$('bookRedo').disabled=$('redo').disabled;
  $('clearAll').disabled=!all.length; $('copyBag').disabled=!actual&&!(tab==='all'&&hasUc);
  $('saveMix').disabled=!all.length;
  setText($('copyBag').querySelector('span'),tab==='all'?(!sel.positive&&hasUc?'复制反向':'复制正向'):'复制'+destinations[tab]);
  $('copyBag').title=tab==='all'?'只复制词库选入的正向和人物词。反向栏可单独复制。':'只复制选词中的'+destinations[tab]+'栏';
  $('wordPolicy').value=sel.strict?'only':selected().preferRaw?'source':'prefer';
  setText($('selN'),''+all.length);
  choose('basketTabs','bag',tab);
  for(const b of $('basketTabs').children){
   const route=b.dataset.bag;
   const n=route==='all'?all.length:all.filter(e=>e.dest===route).length;
   b.title=(destinations[route]||'全部')+' · '+n+' 条';b.classList.toggle('nonempty',n>0);
  }
  bag.replaceChildren();
  if(!rows.length){
   const msg=el('div','basketEmpty');
   msg.innerHTML=icon('BookmarkPlus');
   msg.append(el('strong',null,tab==='all'?'从左侧选词':'本栏还没有词'),el('p',null,'点击词卡加入，再点一次移除。用右下角的详情按钮查看用法、来源与权重。'));
   bag.append(msg);
  }
  const frag=document.createDocumentFragment();
  for(const item of rows.slice().reverse().slice(0,limit)){
   const {r,p,dest,text,off}=item,box=el('div','bagItem'+(off?' skipped':''));
   const b=button('',text+'\n点击调权、改栏或切换原文',()=>openCard(r,p),null,'bagText');
   const name=el('span','bagName');
   name.append(el('b','dest dest-'+dest,destinations[dest].replace('人物 ','')),el('strong',null,r.name));
   if(p[3]!=null||r.weight)name.append(el('span','pillWt',String(p[3]??r.weight)));
   b.append(name,el('small',null,(off?'未输出 · ':'')+text));
   const del=button('','移除「'+r.name+'」',()=>change(d=>d.items=d.items.filter(x=>keyOf(x)!==keyOf(p))),'X','removeOne');
   box.append(b,del);frag.append(box);
  }
  bag.append(frag);
  if(rows.length>limit)bag.append(button('再看 '+Math.min(100,rows.length-limit)+' 条','继续查看已选',()=>{limit+=100;tray(true)},'ChevronDown','loadMore'));
  bag.scrollTop=top;
  const msgs=[];
  if(sel.skipped)msgs.push('只用标签，略过 '+sel.skipped+' 条原文、短语或补写。');
  if(!sel.positive&&hasUc&&tab==='all')msgs.push('当前只选了反向词。');
  if(sel.positive&&hasUc&&tab==='all')msgs.push('反向单列，请切到反向页复制。');
  if(ui.s.actors.length<2&&sel.out.b)msgs.push('B 栏已保留，添加人物 B 后写入整图。');
  if(sel.warnings.length)msgs.push('检查搭配 · '+sel.warnings.slice(0,3).join('，')+(sel.warnings.length>3?' 等 '+sel.warnings.length+' 处':''));
  const repeated=all.length-sel.skipped-sel.unique;
  if(repeated>0)msgs.push('输出合并 '+repeated+' 项完全相同的文本，分栏保留各自选择。');
  if(actual.length>2600)msgs.push('选词较长，建议分组复制。');
  const m=$('basketNotes');m.hidden=!msgs.length;m.textContent=msgs.join(' ');m.title=sel.warnings.join('\n');
  updateFxUI();
 }
 function closeOverlay(){
  if(!open())return;
  hideCard();dialog.close();
 }
 function hide(){
  closeOverlay();
  if(sel?.items.length){
   if(sel.uc&&!sel.positive)showPrompt('uc');
   else if(tab==='uc'&&sel.uc)showPrompt('uc');
   else if(['a','b'].includes(tab)&&ui.out?.[tab])showPrompt(tab);
   else showPrompt('full');
  }
  refresh();
 }
 function show(g='B'){
  ensure();if(!open())dialog.showModal();
  $('destination').value='auto';$('destination').querySelector('[value=b]').disabled=ui.s.actors.length<2;
  if(g==='R')tab='uc';else tab='all';
  hideCard();nav.open(g);tray();previewStamp();
  $('bookQ').blur();dialog.focus();
 }
 async function doCopy(t,name){
  if(!t)return notify('本栏没有可以复制的内容',true);
  if(await copyText(t,name)){notify('已复制'+name+' · '+t.length+' 字符');return true}
  const c=cardFrame('剪贴板受限，请按 Ctrl + C');
  const a=el('textarea','manualWords');a.value=t;a.readOnly=true;c.append(a);a.focus();a.select();
 }
 function copyWord(r){
  const all=ensure().items,dst=route(r);let matches=all.filter(item=>item.r.id===r.id);
  if(!matches.length&&r.kind==='tag'&&!r.trigger){const key=cardKey(r,selected().preferRaw);matches=all.filter(item=>cardKey(item.r,selected().preferRaw)===key)}
  const pick=matches.length===1?matches[0]:matches.find(item=>item.dest===dst);
  return doCopy(pick?.text??mainText(r),'此词');
 }
 function saveMix(){
  const c=cardFrame('保存选词组合'),d=selected();
  const f=el('form','mixForm'),name=el('input');
  name.type='text';name.id='mixName';name.maxLength=42;name.value=clip(sel.items.slice(0,2).map(t=>t.r.name).join(' + '))||'我的组合';
  const b=button('保存组合','写入当前应用的本地存储',null,'BookmarkPlus','primary');
  b.id='saveMixConfirm';b.type='submit';
  f.append(name,el('p',null,'包括 '+d.items.length+' 项选择、分栏、权重和预览设置。切换组合不会移动机位或重置人物。'),b);
  f.onsubmit=e=>{
   e.preventDefault();
   if(!name.value.trim())return;
   const all=readLocal(newMixes);all.unshift({name:name.value.trim(),deck:d,stamp:Date.now()});
   if(!writeLocal(newMixes,all))return notify('本机存储空间不足，可使用保存场景另存为 JSON。',true);
   hideCard();notify('组合已保存');
  };
  c.append(f);name.focus();name.select();
 }
 function showMixes(){
  const c=cardFrame('我的组合'),all=readLocal(newMixes).filter(m=>typeof m?.name==='string');
  if(!all.length)c.append(el('p',null,'当前还没有组合。选好一组词后点「存为组合」。'));
  for(const [i,item] of all.entries()){
   const d=cleanDeck(item.deck),row=el('div','savedMix'),tools=el('div','cluster');
   row.append(el('strong',null,item.name),el('small','quiet',d.items.length+' 条'));
   tools.append(button('追加','已选组合叠加，重复词只留一次',()=>{change(s=>{
    const keys=new Set(s.items.map(keyOf));for(const p of d.items)if(!keys.has(keyOf(p)))s.items.push(p);
   });hideCard();notify('已追加组合')},'Plus','mutedBtn'));
   tools.append(button('载入','替换当前选择，可撤销',()=>{change(()=>{ui.s.deck=d});hideCard();notify('已载入组合')},null,'accent'));
   const del=button('','移除此组合',()=>{
    if(del.dataset.confirm!=='yes'){del.textContent='确认移除';del.dataset.confirm='yes';return}
    all.splice(i,1);if(writeLocal(newMixes,all))showMixes();
   },'Trash2','deleteMix');tools.append(del);
   row.append(tools);c.append(row);
  }
 }

 function openCard(r,old=null){
  if(!r)return;
  const c=cardFrame('词条详情 · '+r.id),method=methodBy.get(r.method);
  const k=route(r);
  if(!old)old=selected().items.find(p=>p[0]===r.id&&p[1]===k);
  const p=old?[...old]:[r.id,k,0,null];
  const origin=originName[r.origin]||'通用词库',n=el('div','originLine');
  n.append(el('span',null,origin),el('span',null,groupBy.get(r.group)?.name),el('span',null,subBy.get(r.sub)?.name||'原权重组'));
  const h=el('h3','detailName',r.name);
  const fav=button('','收藏或取消',()=>{toggleStar(r.id);pressed(fav,starSet.has(r.id));nav.updateCards()},'Star','pinWord');
  pressed(fav,starSet.has(r.id));h.append(fav);
  const current=el('pre','detailCurrent'),types=el('div','detailKind');
  c.append(n,h,types,current);
  const tools=el('div','wordEdit'),routeMenu=el('select');routeMenu.id='editTo';
  fill(routeMenu,Object.entries(destinations).filter(([id])=>id!=='b'||ui.s.actors.length>1||p[1]==='b'));routeMenu.value=p[1];
  routeMenu.disabled=r.group==='R';routeMenu.onchange=()=>p[1]=routeMenu.value;
  const addLabel=(title,node)=>{const l=el('label',null,title);l.append(node);tools.append(l)};
  addLabel('写入栏',routeMenu);
  const form=el('select');form.id='editForm';fill(form,[['0','跟随全局'],['-1','标签优先'],['1','保留原文']]);
  form.value=String(p[2]);form.disabled=!literal(r)||literal(r)===mainText(r);
  form.onchange=()=>{p[2]=Number(form.value);refreshPreview()};
  addLabel('词条写法',form);
  const weight=el('input');weight.type='number';weight.id='editWeight';weight.step='0.05';weight.min='-5';weight.max='5';
  weight.placeholder=r.weight||'原权重';
  weight.value=p[3]??'';weight.oninput=()=>{
   p[3]=Number.isFinite(weight.valueAsNumber)?Math.max(-5,Math.min(5,weight.valueAsNumber)):null;
   refreshPreview();
  };
  weight.onblur=()=>weight.value=p[3]??'';
  addLabel('权重 -5 至 5',weight);
  function refreshPreview(){
   const v=rowText(r,p,selected());setText(current,v.text);types.replaceChildren(badge(v.kind));
   const proof=v.kind==='tag'?sourceNames[r.proof]||'已核对的标签名':v.kind==='original'?'上游公开资料中的表达':v.kind==='phrase'?'常用描述短语，未标为正式标签':'取景台补写的表达';
   types.append(el('span','quiet',proof));
  }
  refreshPreview();c.append(tools);
  const acts=el('div','detailActions'),set=button(old?'更新已选':'加入已选','保存分栏、写法与权重',()=>{
   change(d=>{
    const idx=old?d.items.findIndex(x=>keyOf(x)===keyOf(old)):-1;
    if(idx>=0&&keyOf(p)!==keyOf(old))d.items.splice(idx,1);
    const next=d.items.findIndex(x=>keyOf(x)===keyOf(p));
    if(next>=0)d.items[next]=p;else d.items.push(p);
   });hideCard();notify('已写入'+destinations[p[1]]+'栏');
  },'Check','primary');
  set.id='applyWord';
  acts.append(set,button('复制此词','仅复制本词，不含来源标识',()=>doCopy(current.textContent,'此词'),'Copy','mutedBtn'));
  if(r.trigger)acts.append(button('空间台预览','在原控制台执行此预设，可撤销',()=>triggerLink(r),'Box','spaceDemo'));
  c.append(acts);
  const original=literal(r);
  if(original&&mainText(r)!==original)c.append(textLine('原始写法',original,'literal'));
  if(r.searchTerm&&mainText(r)!==r.searchTerm)c.append(textLine('检索词',r.searchTerm,'literal'));
  if(r.origin==='moss'&&r.raw&&r.raw!==r.original&&r.raw!==mainText(r))c.append(textLine('MOSS 参考资料',r.raw,'literal'));
  if(r.note)c.append(textLine('使用提示',r.note));
  if(r.params)c.append(textLine('预设参数',typeof r.params==='string'?r.params:JSON.stringify(r.params)));
  if(r.score)c.append(textLine('词条频次',r.score+' 分，覆盖 '+r.images+' 张样本。'));
  if(method){
   c.append(textLine(method.id,method.name+' · '+method.score+' 分 / '+method.images+' 张样本\n'+method.guide));
   if(!r.score)c.append(textLine('统计口径','上面的数字统计整种手法，当前示例没有独立计分。'));
   const similar=el('div','smallRelated');
   for(const id of method.examples.filter(id=>id!==r.id).slice(0,3)){const t=byID.get(id);if(t)similar.append(button(clip(t.name),mainText(t),()=>openCard(t)))}
   if(similar.children.length)c.append(similar);
  }
  const co=companions(r);
  if(co.length){
   c.append(textLine('组合示例','以下词项也出现在同一套取景台示例配方中。'));
   const nearby=el('div','smallRelated');
   for(const t of co)nearby.append(button(t.r.name+' · '+t.n+' 组',mainText(t.r),()=>openCard(t.r)));
   c.append(nearby);
  }
 }
 function showRanking(group,hits){
  ranking(cardFrame('按分看写法 · '+groupBy.get(group).name),group,hits,{openCard,addHits,openMethod:m=>{hideCard();nav.focusMethod(m)}});
 }
 nav=picker({ui,openCard,copyWord,change,notify,choice,toggle,showRanking,star:()=>starSet,toggleStar,openMoss:triggerLink,addHits,removeHits});
 const actions=$('shortcuts');
 for(const g of ['B','C','K','X','L','M','S']){
  const [ico,short,col]=groupLooks[g];
  const b=button(short,groupBy.get(g).name,()=>show(g),ico,'quickTopic');
  b.style.setProperty('--feature',col);b.dataset.openGroup=g;actions.append(b);
 }
 const undo=()=>{history.undo();update()},redo=()=>{history.redo();update()};
 $('bookButton').onclick=()=>show('B');$('selectedButton').onclick=()=>show('selected');
 $('bookUndo').onclick=undo;$('bookRedo').onclick=redo;
 close.onclick=hide;$('bookDone').onclick=hide;
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!panel.hidden)hideCard();else hide()});
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();if(!panel.hidden)return;
  if((e.ctrlKey||e.metaKey)&&!e.target.closest('input,select,textarea')){
   if(e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
   if(e.key.toLowerCase()==='y'){e.preventDefault();redo()}
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('bookQ').focus();$('bookQ').select()}
 });
 dialog.addEventListener('click',e=>{if(e.target===dialog){
  const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)hide()
 }});
 panel.addEventListener('click',e=>{if(e.target===panel)hideCard()});
 $('bookClose').onclick=hide;
 $('clearAll').onclick=clearDeck;$('clearDeck').onclick=clearDeck;
 $('saveMix').onclick=saveMix;$('viewMix').onclick=showMixes;
 $('destination').onchange=()=>{nav.updateCards();const d=choice();tab=d==='auto'?'all':d;tray()};
 $('wordPolicy').onchange=e=>{
  change(d=>{d.preferRaw=e.target.value==='source';d.onlyTags=e.target.value==='only';
   if(!d.onlyTags&&ui.s.options.mode==='tags')ui.s.options.mode='smart'});
 };
 for(const b of $('basketTabs').children)b.onclick=()=>{tab=b.dataset.bag;limit=65;tray()};
 $('copyBag').onclick=()=>doCopy(tab==='all'?sel.positive||sel.uc:sel.out[tab],tab==='all'?'所选词条':destinations[tab]);
 $('fxButton').onclick=$('fxInside').onclick=()=>change(d=>d.fx=!d.fx);
 $('fxPower').oninput=e=>change(d=>d.strength=Number(e.target.value),'effect-strength');
 function renderFx(){
  const c=$('effects'),d=selected(),any=fx.names.length>0;
  c.hidden=!(any&&d.fx);if(!c.hidden)paintFx(c,studio.canvas,ui.frame,fx,d.strength);
  if(needSync||!ready){
   const n=sel.items.length;
   $('deckCounter').hidden=!n;setText($('deckCounter'),String(n));
   setText($('selectedButton').querySelector('span'),'已选 '+n);
   $('clearDeck').disabled=!n;pressed($('selectedButton'),!!n);
   const gs=new Set(sel.items.map(x=>x.r.group));
   for(const b of actions.children)b.classList.toggle('activePick',gs.has(b.dataset.openGroup));
   updateFxUI();
   needSync=false;ready=true;
  }
  previewStamp();
 }
 function exportFx(source,rect){
  ensure();const dest=el('canvas');paintFx(dest,source,rect,fx,selected().strength);return dest.toDataURL('image/png');
 }
 return {show,hide,ensure,renderFx,exportFx,open,refresh:update,addHits,get hasFx(){return !!fx?.names.length&&selected().fx}};
}
