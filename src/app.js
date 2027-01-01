import * as T from 'three';
import {clamp,round,wrap,joints} from './rig.js';
import {fresh,cleanScene,clone,poseBy} from './state.js';
import {ratios,aspectOf,frameRect,fit,shotBtns,shots,pan} from './camera.js';
import {compose} from './prompt.js';
import {makeStudio,capture} from './studio.js';
import {interaction} from './interact.js';
import {library} from './library.js';
import {inspector} from './inspector.js';
import {$,el,icon,button,pressed,choose,val,setText,fill,toast,modal,showFirstUse,initControls,historyStore,download,copyText} from './controls.js';

import {registerLibrary,makeSelection,mergeSelection,autoScene,byID,list} from './deck.js';
import {createBook} from './book.js';
import {spaceStudio} from './space.js';
initControls();
registerLibrary(JSON.parse($('wordData').textContent));$('wordData').remove();
const ui={
 s:fresh(),active:'A',joint:'head',mode:'orbit',panel:'camera',show:'camera',
 thirds:false,grid:true,lockCamera:false,focus:false,focusActor:false,relative:true,
 space:false,frame:null,info:null,out:null
};
const actor=()=>ui.s.actors.find(a=>a.id===ui.active)||ui.s.actors[0];
const key='nai.viewfinder.public.scene.v2';
const prefKey='nai.viewfinder.public.settings.v2';
const canvas=$('scene');
let studio=makeStudio(canvas);
let loaded=false,sessionSaved=true,bootNotice='',raf=0,panels,lib,mouse,book,space;
try{
 const raw=localStorage.getItem(key);
 if(raw){ui.s=cleanScene(JSON.parse(raw));loaded=true}
 const settings=JSON.parse(localStorage.getItem(prefKey)||'{}');
 for(const k of ['grid','thirds','relative','focusActor','lockCamera'])if(typeof settings[k]==='boolean')ui[k]=settings[k];
}catch{bootNotice='未能读取上次场景，已用默认机位打开'}
function persist(){
 try{
  localStorage.setItem(key,JSON.stringify(ui.s));
  localStorage.setItem(prefKey,JSON.stringify(Object.fromEntries(['thirds','grid','relative','focusActor','lockCamera'].map(k=>[k,ui[k]]))));
  sessionSaved=true;
 }catch{sessionSaved=false}
 if(!sessionSaved){
  $('saved').classList.add('err');$('saved').innerHTML=icon('Info')+'<span>请手动保存</span>';
 }
}
function reframe(shot='full',focus=null){
 fit(ui.s.cam,studio.sync(ui.s.actors),shot,focus);
}
function restore(s){
 ui.s=s;ui.active=ui.s.actors.some(x=>x.id===ui.active)?ui.active:'A';
 if(ui.show==='b'&&ui.s.actors.length===1)ui.show='full';
 lib.restore();refresh();
}
const history=historyStore(()=>ui.s,restore,persist);
function apply(fn,group=''){
 history.change(fn,group);
 if(!ui.s.actors.some(a=>a.id===ui.active))ui.active='A';
 refresh();
}
function select(id,edit=true){
 if(!ui.s.actors.some(a=>a.id===id))return;
 ui.active=id;if(['a','b'].includes(ui.show))ui.show=id.toLowerCase();
 if(edit){if(ui.mode!=='move')ui.mode='pose';ui.panel='actor';if(ui.show==='camera')ui.show='full'}
 refresh();
}
function selectJoint(k){
 if(!Object.hasOwn(joints,k))return;
 ui.joint=k;ui.panel='actor';if(ui.show==='camera')ui.show='full';
 refresh();
}
function markChange(why){
 // Keep the pair's intended gesture. compose() checks actual contacts on each frame.
 if(ui.show==='camera')showPrompt('full');
}
function setPanel(k){ui.panel=k;refresh()}
function setMode(mode,switchPane=true){
 ui.mode=mode;
 if(switchPane)ui.panel=mode==='pose'||mode==='move'?'actor':'camera';
 if(['pose','move'].includes(mode)&&ui.show==='camera')showPrompt('full');
 refresh();
}
function showPrompt(k){
 ui.show=k;
 $('words').scrollTop=0;refresh();
}
const names={camera:'视角',full:'整图',base:'通用',a:'人物 A',b:'人物 B',picks:'已选正向',uc:'反向'};
const modeNames={smart:'智能混合',precise:'含参数',tags:'纯标签'};
const hints={
 camera:'只含镜头与附加词，右上角一键复制',full:'视角与动作合并，适合单个输入框',base:'贴入 Base Prompt，再分别填写人物栏',
 a:'贴入人物 A 的 Character Prompt',b:'贴入人物 B 的 Character Prompt',picks:'只含词库中的正向与人物词',uc:'仅粘贴到 Undesired Content 反向栏'
};
const basicHints={orbit:'左拖环绕   ·   右拖推拉   ·   Shift + 滚轮翻滚',pose:'拖动关节摆姿   ·   拖背景环绕   ·   Alt 调深度',move:'拖人物移位   ·   Shift 调高度   ·   Alt 调前后',pan:'拖动画面平移   ·   滚轮推拉   ·   F 适配'};
function emptyHint(k){
 if(k==='picks'||k==='uc')return '这里还没有可输出的词。请检查是否开启了纯标签模式。';
 if(k==='a'||k==='b')return '人物 '+k.toUpperCase()+' 在画外，未加入提示词。';
 if(!ui.info.inside.length)return '当前画框内没有人物。按 F 重新取景。';
 return '本栏没有提示词。可以在「出词」中开启所需项目。';
}
function updateOutput(){
 const two=ui.s.actors.length===2;
 document.body.classList.toggle('multiple',two&&ui.show==='full');
 if(!two&&ui.show==='b')ui.show='full';
 $('outModes').querySelector('[data-show="b"]').hidden=!two;
 const extraWords=ui.s.deck.items.length>0;
 const hasUc=ui.s.deck.items.some(p=>p[1]==='uc');
 $('outModes').querySelector('[data-show="picks"]').hidden=!extraWords;
 $('outModes').querySelector('[data-show="uc"]').hidden=!hasUc;
 if(ui.show==='picks'&&!extraWords||ui.show==='uc'&&!hasUc)ui.show='camera';
 choose('outModes','show',ui.show);
 const content=ui.out[ui.show]||'',show=ui.show;
 $('words').classList.toggle('empty',!content);
 setText($('words'),content||emptyHint(show));$('copyPrompt').disabled=!content;
 $('copyCamera').disabled=!ui.out.camera;
 setText($('outSettings').querySelector('span'),modeNames[ui.s.options.mode]);
 setText($('letters'),content.length+' 字符');
 val($('quickMode'),ui.s.options.mode);
 $('copyCamera').title='复制'+modeNames[ui.s.options.mode]+'视角词，不含人物  Ctrl + Shift + C';
 const extra=two&&ui.info.inside.length===1?'仅人物 '+ui.info.inside[0].actor.id+' 入框  ·  ':'';
 setText($('outHint'),extra+hints[ui.show]);
}
function render(){
 if(raf){cancelAnimationFrame(raf);raf=0}
 const w=$('stage').clientWidth,h=$('stage').clientHeight;
 if(w<20||h<20)return;
 const c=ui.s.cam;
 ui.frame=frameRect(w,h,aspectOf(c));
 ui.info=studio.render(ui.s,ui.frame,{grid:ui.grid,pixelRatio:Math.min(2,window.devicePixelRatio||1)});
 const sel=book.ensure();
 ui.out=mergeSelection(compose(autoScene(ui.s,sel),ui.info),sel,ui.info);
 book.renderFx();
 mouse.paint();
 setText($('stageLabel'),ui.out.label||shots[ui.info.shot]);
 $('stageLabel').classList.toggle('warn',!ui.info.inside.length);
 $('reframe').hidden=ui.info.inside.length!==0;
 setText($('stageSize'),ratios[c.aspect].join(' × '));
 setText($('stageMetrics'),round(c.lens,1)+' mm  ·  '+c.distance.toFixed(2)+' m');
 const tool=ui.space?'pan':ui.mode;
 if($('stageHint').dataset.last!==tool){
  $('stageHint').dataset.last=tool;$('stageHint').innerHTML=icon('Mouse');
  $('stageHint').append(document.createTextNode(basicHints[tool]));
 }
 $('stage').dataset.mode=tool;
 document.documentElement.style.setProperty('--chosen','var(--'+ui.active.toLowerCase()+')');
 choose('modes','mode',tool);
 if($('lockCamera').dataset.state!==String(ui.lockCamera)){
  const b=$('lockCamera');b.dataset.state=String(ui.lockCamera);b.innerHTML=icon(ui.lockCamera?'Lock':'LockOpen');
  b.title=ui.lockCamera?'已锁定，点此恢复换姿时自动取景':'换姿势时锁定机位，保留景别与构图';pressed(b,ui.lockCamera);
 }
 pressed($('grid'),ui.grid);pressed($('thirds'),ui.thirds);
 panels.sync();lib.sync();updateOutput();
 window.__NAI_STATUS__={renderer:studio.renderer?'WebGL 2':'Canvas',actors:ui.s.actors.length,active:ui.active,shot:ui.info.shot,cameraPrompt:ui.out.camera,version:'2.1.0',catalog:list.length,selected:ui.s.deck.items.length};
 window.__NAI_READY__=true;
}
function refresh(){if(!raf)raf=requestAnimationFrame(render)}
const links={ui,studio,history,persist,refresh,actor,select,selectJoint,setPanel,setMode,showPrompt,apply,reframe,markChange};
panels=inspector(links);lib=library(links);mouse=interaction(links);
space=spaceStudio({...links,openBook:g=>book.show(g),refreshLibrary:()=>lib.restore()});
book=createBook({...links,openMoss:r=>space.open(r)});
for(const b of $('modes').children)b.onclick=()=>setMode(b.dataset.mode);
for(const b of $('outModes').children)b.onclick=()=>showPrompt(b.dataset.show);
$('fit').onclick=$('reframe').onclick=()=>apply(()=>reframe());
$('reset').onclick=()=>apply(()=>{
 ui.s=fresh();ui.active='A';ui.joint='head';ui.focusActor=false;setMode('orbit');showPrompt('camera');reframe();lib.restore();toast('已重置场景，可撤销');
});
$('expand').onclick=()=>{
 ui.focus=!ui.focus;
 document.body.classList.toggle('focus',ui.focus);
 $('expand').innerHTML=icon(ui.focus?'Minimize':'Maximize');pressed($('expand'),ui.focus);
 refresh();
};
for(const k of ['grid','thirds'])$(k).onclick=()=>{ui[k]=!ui[k];refresh();persist()};
$('outSettings').onclick=()=>setPanel('options');
$('quickMode').onchange=e=>{apply(()=>{ui.s.options.mode=e.target.value});e.target.blur()};
$('lockCamera').onclick=()=>{ui.lockCamera=!ui.lockCamera;refresh();persist();toast(ui.lockCamera?'换姿势时保留机位，按 F 仍可适配':'换姿势时自动取景')};
async function copy(k,btn){
 if(raf)render();
 const ok=await copyText(ui.out[k],names[k]);
 if(!ok||!btn)return;
 if(!btn.dataset.initial)btn.dataset.initial=btn.innerHTML;
 const label=btn.id==='copyCamera'?'视角已复制':'已复制';
 btn.innerHTML=icon('Check')+'<span>'+label+'</span>';
 clearTimeout(btn.timer);btn.timer=setTimeout(()=>{btn.innerHTML=btn.dataset.initial},1300);
}
$('copyCamera').onclick=()=>copy('camera',$('copyCamera'));
$('copyPrompt').onclick=()=>copy(ui.show,$('copyPrompt'));
$('allPrompts').onclick=()=>{
 if(raf)render();
 const box=el('div');
 for(const [k,name] of Object.entries(names)){
  if(k==='b'&&ui.s.actors.length===1||['picks','uc'].includes(k)&&!ui.out[k])continue;
  const bar=el('div','sectitle'),b=button('复制','复制'+name,()=>copy(k,b),'Copy','mutedBtn');b.disabled=!ui.out[k];
  bar.append(el('h2',null,name+({base:'  /  Base Prompt',a:'  /  Character Prompt',b:'  /  Character Prompt'}[k]||'')),b);
  box.append(bar,el('pre','words',ui.out[k]||emptyHint(k)));
 }
 modal('全部提示词',box);
};

function datestamp(){
 const t=new Date(),p=n=>String(n).padStart(2,'0');
 return t.getFullYear()+p(t.getMonth()+1)+p(t.getDate())+'_'+p(t.getHours())+p(t.getMinutes())+p(t.getSeconds());
}
$('save').onclick=()=>{
 persist();download(JSON.stringify(ui.s,null,2),'NAI取景台_'+datestamp()+'.json');
};
$('open').onclick=()=>$('openFile').click();
async function loadFile(file){
 if(!file)return;
 try{
  if(file.size>4*1024*1024||!file.name.toLowerCase().endsWith('.json'))throw Error('请选择取景台保存的场景 JSON 文件');
  const s=cleanScene(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
  apply(()=>{ui.active='A';restore(s);setMode('orbit');showPrompt('full')});toast('已打开 '+file.name);
 }catch(e){toast(e instanceof SyntaxError?'文件不是有效 JSON，原场景已保留':e.message||'无法打开文件',true)}
}
$('openFile').onchange=async e=>{const item=e.target.files[0];e.target.value='';await loadFile(item)};
let dropLevel=0;
document.addEventListener('dragenter',e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();dropLevel++;$('drop').hidden=false});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
document.addEventListener('dragleave',()=>{dropLevel=Math.max(0,dropLevel-1);if(!dropLevel)$('drop').hidden=true});
document.addEventListener('drop',e=>{
 e.preventDefault();dropLevel=0;$('drop').hidden=true;
 if(!$('modal').open&&!book.open()&&!space.visible())loadFile(e.dataTransfer.files[0]);
});
$('export').onclick=()=>{
 const [x,y]=ratios[ui.s.cam.aspect];
 const form=el('form','form'),size=el('select'),bg=el('select'),fx=el('input');
 size.id='imageSize';bg.id='imageBg';
 fill(size,[1,2].map(f=>[f,x*f+' × '+y*f+' px  ·  '+(f===1?'原尺寸':'两倍尺寸')]));
 fill(bg,[['solid','保留背景，不含网格'],['grid','保留背景与网格'],['alpha','透明背景，只要人物']]);
 const field=(label,input)=>{const row=el('label',null,label);row.append(input);form.append(row)};
 field('图像尺寸',size);field('背景',bg);
 if(book.hasFx){fx.type='checkbox';fx.checked=true;fx.id='imageFx';field('含效果模拟',fx)}
 form.append(el('p',null,'只保存白框内的画面，不含关节标记、构图参考线和界面。'));
 const act=el('div','action'),cancel=button('取消','取消',()=>$('modal').close());
 cancel.type='button';const btn=button('导出 PNG','导出图片',null,'ImageDown','primary');
 btn.id='downloadImage';btn.type='submit';act.append(cancel,btn);form.append(act);
 form.onsubmit=e=>{
  e.preventDefault();btn.disabled=true;
  try{
   const m=Number(size.value),w=x*m,h=y*m;
   let data=capture(studio,ui.s,w,h,bg.value==='alpha',bg.value==='grid');
   if(fx.checked&&book.hasFx)data=book.exportFx(studio.canvas,frameRect(w,h,aspectOf(ui.s.cam),true));
   if(!data.startsWith('data:image/png;base64,'))throw Error('无法导出图像');
   const bytes=Uint8Array.from(atob(data.slice(data.indexOf(',')+1)),c=>c.charCodeAt(0));
   const blob=new Blob([bytes],{type:'image/png'});
   $('modal').close();download(blob,'NAI参考_'+datestamp()+'_'+w+'x'+h+'.png');
  }catch(e){modal('导出失败',el('p',null,'当前画幅未能写入图像，请尝试原尺寸。'))}
  finally{render()}
 };
 modal('导出 PNG 参考图',form);
};
function shortcuts(e){
 if($('modal').open||book.open()||e.isComposing)return;
 if(space.visible()){if(e.key==='Escape')space.close();return}
 const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 const input=e.target.closest('input:not([type=range]),textarea,select,[contenteditable=true]');
 const run=f=>{e.preventDefault();f()};
 if(mod){
  if(key==='s')return run(()=>$('save').click());
  if(key==='o')return run(()=>$('open').click());
  if(key==='c'&&e.shiftKey)return run(()=>$('copyCamera').click());
  if(key==='enter')return run(()=>$('copyPrompt').click());
  if(input||mouse.dragging)return;
  if(key==='z'&&!e.shiftKey)return run(history.undo);
  if(key==='y'||key==='z'&&e.shiftKey)return run(history.redo);
  return;
 }
 if(input||e.altKey||e.repeat||mouse.dragging)return;
 if(key===' '){run(()=>{ui.space=true;refresh()});return}
 if(['r','p','v','h'].includes(key))return run(()=>setMode({r:'orbit',p:'pose',v:'move',h:'pan'}[key]));
 if(key==='tab'&&!e.shiftKey&&(!e.target.matches('button:focus-visible')||ui.focus))return run(()=>$('expand').click());
 if(key==='escape'&&ui.focus)return run(()=>$('expand').click());
 if(key==='?'||key==='f1')return run(()=>$('help').click());
 if(key==='f')return run(()=>$('fit').click());
 if(key==='t')return run(()=>book.show('B'));
 if(key==='g')return run(()=>$('thirds').click());
 if(key==='1'||key==='2'&&ui.s.actors.length>1)return run(()=>select(key==='1'?'A':'B',false));
}
window.addEventListener('keydown',shortcuts);
const release=()=>{if(ui.space){ui.space=false;refresh()}};
window.addEventListener('keyup',e=>{if(e.key===' ')release()});
window.addEventListener('blur',()=>{release();history.finish();persist()});
window.addEventListener('pagehide',persist);
window.addEventListener('nai-viewfinder-save',()=>{history.finish();persist()});
window.addEventListener('resize',refresh);
new ResizeObserver(refresh).observe($('stage'));
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('显卡渲染暂时中断，正在等待恢复',true)});
canvas.addEventListener('webglcontextrestored',()=>{refresh();toast('三维预览已恢复')});
if(!loaded)reframe();
lib.restore();render();persist();
showFirstUse();
if(bootNotice)toast(bootNotice,true);
