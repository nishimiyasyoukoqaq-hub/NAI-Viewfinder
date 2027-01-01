import {$,el,button,pressed,modal,toast,icon,setText} from './controls.js';
import {poses} from './poses.js';
import {frustumPoses} from './frustum-poses.js';
import {poseBy,actorBase,clone,addB,removeActor,usePair,pairActors,pairs,mirrorPose,usePose,cleanScene} from './state.js';
import {makeStudio,previews} from './studio.js';
const key='nai.viewfinder.public.poses.v1';
const getName=(a,s)=>s.pair?(pairs.find(p=>p.id===s.pair)?.name+(a.edited.length?' · 改':'')):poseBy(a.pose).name+(a.edited.length?' · 改':a.mirror?' · 镜像':'');
const groups=['站姿','坐卧','动态','手势','双人','陆玹玙'];
export function library({ui,actor,select,apply,reframe,refresh,setPanel,showPrompt}){
 let group=poseBy(actor().pose).group,prior=group,list=[],thumbStudio=null,cache=new Map();
 let lastCast='',lastGroup='',generation=0,forceGroup=false;
 try{
  const old=JSON.parse(localStorage.getItem(key)||'[]');
  for(const it of old){
   if(typeof it.name==='string'&&typeof it.id==='string')list.push({...it,scene:cleanScene(it.scene)});
  }
 }catch{}
 const cats=$('categories'),cards=$('cards');
 const filter=$('mossPoseFilter');filter.append(new Option('全部陆玹玙姿势  ·  42',''));
 for(const name of new Set(frustumPoses.map(v=>v.family)))filter.append(new Option(name+'  ·  '+frustumPoses.filter(v=>v.family===name).length,name));
 filter.onchange=()=>setGroup('陆玹玙');
 function setGroup(g){
  if(g!=='收藏')prior=g;
  group=g;forceGroup=true;drawCatalog();
 }
 for(const g of groups){
  const b=button(g==='陆玹玙'?'MOSS':g,g==='陆玹玙'?'陆玹玙 Frustum · 42 种可调姿势':g==='双人'?'套用双人姿势，自动添加第二人':g,()=>setGroup(g));
  b.dataset.group=g;cats.append(b);
 }
 $('showFav').onclick=()=>setGroup(group==='收藏'?prior:'收藏');
 $('favorite').onclick=()=>{
  const form=el('form','form'),label=el('label',null,'收藏名称'),name=el('input');
  name.type='text';name.maxLength=24;name.required=true;name.id='favName';
  name.value=getName(actor(),ui.s)+(ui.s.actors.length===2&&!ui.s.pair?' · 双人':'');
  label.append(name);
  const action=el('div','action'),submit=button('收藏姿势','收藏',null,'BookmarkPlus','primary');
  submit.type='submit';submit.id='confirmFav';
  const cancel=button('取消','取消',()=>$('modal').close());cancel.type='button';
  action.append(cancel,submit);
  form.append(label,el('p',null,'保留当前人物的姿势、相对位置和比例。下次套用时保留场景中已有的角色名和人物类型。'),action);
  form.onsubmit=e=>{
   e.preventDefault();
   if(!name.value.trim()){name.focus();return}
   const item={id:'fav-'+Date.now(),name:name.value.trim(),scene:clone(ui.s)};
   list.unshift(item);
   try{localStorage.setItem(key,JSON.stringify(list))}catch{list.shift();alertMessage('本地存储不足，请将场景另存为文件');return}
   $('modal').close();setGroup('收藏');toast('已收藏「'+item.name+'」');
  };
  modal('收藏当前姿势',form);name.focus();name.select();
 };
 function alertMessage(message){
  const p=el('p',null,message);modal('无法保存收藏',p);
 }
 function forget(id){
  const entry=list.find(p=>p.id===id);if(!entry)return;
  const f=el('div','form'),actions=el('div','action');
  f.append(el('p',null,'要删除「'+entry.name+'」吗？删除收藏不会改变当前场景。'),actions);
  actions.append(button('取消','取消',()=>$('modal').close()),button('删除收藏','删除',()=>{
   try{
    const next=list.filter(p=>p.id!==id);localStorage.setItem(key,JSON.stringify(next));
    list=next;cache.delete(id);setGroup('收藏');$('modal').close();
   }catch{alertMessage('本地存储不可用')}
  },'Trash2','primary'));
  modal('移除收藏',f);
 }
 $('add').onclick=()=>apply(()=>{
  addB(ui.s,ui.lockCamera);ui.active='B';ui.focusActor=false;
  if(group==='双人'||group==='收藏')setGroup('站姿');showPrompt('full');if(!ui.lockCamera)reframe();
 });
 $('remove').onclick=()=>apply(()=>{
  removeActor(ui.s,ui.active==='A'?0:1,ui.lockCamera);ui.active='A';
  if(group==='双人'||group==='收藏')setGroup(poseBy(actor().pose).group);
  showPrompt('full');if(!ui.lockCamera)reframe();
 });
 function changed(fn){apply(()=>{fn();ui.s.pair='';ui.s.contact=null;showPrompt('full');if(!ui.lockCamera)reframe()})}
 $('mirror').onclick=()=>changed(()=>mirrorPose(actor()));
 $('restPose').onclick=()=>changed(()=>{usePose(actor(),'stand');setGroup('站姿')});
 $('restorePose').onclick=()=>changed(()=>usePose(actor(),actor().pose));
 function use(p){
  apply(()=>{
   if(group==='双人'||group==='收藏'){
    if(group==='收藏'){
     const identity=ui.s.actors.map(a=>({tag:a.tag,kind:a.kind}));
     ui.s.actors=clone(p.scene.actors);ui.s.pair=p.scene.pair;ui.s.contact=clone(p.scene.contact||null);
     ui.s.actors.forEach((a,i)=>{if(identity[i])Object.assign(a,identity[i])});
    }else usePair(ui.s,p.id);
    ui.active='A';ui.focusActor=false;
    if(!ui.lockCamera)Object.assign(ui.s.cam,{az:0,el:7,roll:0});
   }else{
    usePose(actor(),p.id);ui.s.pair='';ui.s.contact=null;
   }
   showPrompt('full');if(!ui.lockCamera)reframe();
  });
 }
 function makeThumb(data,g){
  if(!thumbStudio)thumbStudio=makeStudio(document.createElement('canvas'),true);
  const actors=g==='收藏'?data.scene.actors:g==='双人'?pairActors(data.id):[actorBase('A',data.id)];
  const az=g==='双人'?0:g==='收藏'?15:({sit:31,ledge:34,legcross:24,kneel:39,seiza:40,lie:26,prone:26,side:4,run:50,walk:40,kick:48,bow:45,archer:30,fold:10,stand:7,lookback:2,casual:24,leap:34,lunge:30,punch:46,dodge:9,behind:35,open:0,armsup:10}[data.id]??21);
  const elevation=/^(lie|side|prone)$/.test(data.id)?43:g==='坐卧'?16:7;
  return previews(thumbStudio,actors,az,elevation,actors.length===2?.98:.83);
 }
 function drawCatalog(){
  if(group===lastGroup&&!forceGroup)return;
  lastGroup=group;forceGroup=false;
  for(const b of cats.children)pressed(b,b.dataset.group===group);
  pressed($('showFav'),group==='收藏');
  const moss=group==='陆玹玙';
  const options=group==='收藏'?list:group==='双人'?pairs:moss?frustumPoses:poses.filter(p=>p.group===group);
  cards.classList.toggle('mossPoseList',moss);
  $('mossPoseFilter').hidden=!moss;
  const chosen=$('mossPoseFilter').value;
  cards.replaceChildren();cards.scrollTop=0;
  const pending=[],ticket=++generation;
  if(!options.length){
   const empty=el('div','empty');empty.innerHTML=icon('BookmarkPlus');empty.append(el('span',null,'还没有收藏。摆好姿势后，点击上方的书签按钮保存。'));cards.append(empty);
  }
  for(const p of options){
   if(moss&&chosen&&p.family!==chosen)continue;
   const tile=el('div','tile'),b=button('',p.name,()=>use(p),null,'pose');
   if(moss)b.title=p.name+' · '+p.family+' · '+p.tagline;
   const img=el('img');img.alt='';img.draggable=false;
   const k=group==='收藏'?p.id:group+'/'+p.id;
   if(cache.has(k))img.src=cache.get(k);else pending.push({p,img,k});
   b.dataset.pose=p.id;b.append(img,el('span',null,p.name));tile.append(b);
   if(group==='收藏')tile.append(button('','移除收藏',()=>forget(p.id),'X','forget'));
   cards.append(tile);
  }
  const renderQueue=()=>{
   if(ticket!==generation)return;
   const now=performance.now();while(pending.length){
    const {p,img,k}=pending.shift();
    const data=makeThumb(p,group);cache.set(k,data);img.src=data;
    if(performance.now()-now>14)break;
   }
   if(pending.length)requestAnimationFrame(renderQueue);
  };
  if(pending.length)requestAnimationFrame(renderQueue);
  highlight();
 }
 function highlight(){
  const pose=group==='双人'?ui.s.pair:group==='收藏'||ui.s.pair?'':actor().pose;
  for(const b of cards.querySelectorAll('.pose'))pressed(b,b.dataset.pose===pose);
 }
 function sync(){
  const cast=$('cast'),s=ui.s;
  const sig=JSON.stringify([ui.active,s.pair,s.actors.map(a=>[a.tag,a.kind,a.pose,a.edited.length>0,a.mirror])]);
  if(sig===lastCast&&lastGroup===group)return;
  lastCast=sig;
  const two=s.actors.length===2;
  setText($('castCount'),s.actors.length+' / 2');$('add').hidden=two;$('remove').hidden=!two;
  cast.classList.toggle('double',two);
  cast.replaceChildren();
  for(const a of s.actors){
   const name=a.tag.trim().split(',')[0]||'人物 '+a.id;
   const b=button('','编辑人物 '+a.id+' · '+name,()=>{select(a.id,true);setPanel('actor')});b.dataset.actor=a.id;
   b.style.setProperty('--who','var(--'+a.id.toLowerCase()+')');
   b.append(el('span','avatar',a.id),el('strong',null,name),el('small',null,getName(a,s)));
   b.insertAdjacentHTML('beforeend',icon('ChevronRight'));pressed(b,a.id===ui.active);cast.append(b);
  }
  drawCatalog();highlight();
 }
 function restore(){
  if(ui.s.pair)group='双人';else group=poseBy(actor().pose).group;
  lastCast='';sync();
 }
 return {sync,restore};
}
