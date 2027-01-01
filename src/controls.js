import {clamp,round} from './rig.js';
export const $=id=>document.getElementById(id);
const icons=__ICONS__;
export const icon=n=>icons[n]||'';
export const el=(tag,cls,text)=>{
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;
};
export function button(name,title,action,ico,cls=''){
 const b=el('button',cls);if(ico)b.innerHTML=icon(ico);
 if(name)b.append(document.createTextNode(name));b.title=title||name||'';b.onclick=action;return b;
}
export function pressed(b,v){b.classList.toggle('on',!!v);b.setAttribute('aria-pressed',v?'true':'false')}
export function choose(box,key,value){
 for(const item of $(box).querySelectorAll('button'))pressed(item,item.dataset[key]===value);
}
export function val(e,v){if(document.activeElement!==e&&e.value!==String(v))e.value=v}
export function setText(e,t){if(e.textContent!==t)e.textContent=t}
export function fill(select,arr){const opts=arr.map(([value,name])=>new Option(name,value));select.replaceChildren(...opts)}
let timer;
export function toast(message,bad=false){
 const box=$('toast');box.classList.toggle('error',bad);box.innerHTML=icon(bad?'Info':'Check');
 box.append(document.createTextNode(message));box.classList.add('visible');
 clearTimeout(timer);timer=setTimeout(()=>box.classList.remove('visible'),bad?3500:2000);
}
export function modal(title,body){
 $('modalTitle').textContent=title;
 $('modalBody').replaceChildren(body);$('modalBody').scrollTop=0;
 if(!$('modal').open)$('modal').showModal();
}
export function showFirstUse(){
 const key='nai.viewfinder.public.poseCameraNotice';
 const stores=['localStorage','sessionStorage'];
 for(const store of stores){
  try{if(window[store].getItem(key)==='1')return}catch{}
 }
 const dialog=$('modal'),content=$('firstUse').content.cloneNode(true);
 content.querySelector('#noticeOK').onclick=()=>dialog.close();
 dialog.setAttribute('aria-describedby','noticeText');
 dialog.addEventListener('close',()=>dialog.removeAttribute('aria-describedby'),{once:true});
 modal('关于姿势与镜头',content);
 $('modalTitle').insertAdjacentHTML('afterbegin',icon('Camera'));
 // Count a successful display, including when the user closes the entire window.
 for(const store of stores){
  try{window[store].setItem(key,'1');break}catch{}
 }
}
export function initControls(){
 $('credits').onclick=()=>{
  const contents=$('creditPage').content.cloneNode(true);
  for(const key of ['.licenseText','.projectLicense'])contents.querySelector(key).textContent=$('guide').content.querySelector(key).textContent;
  for(const row of contents.querySelectorAll('.creditInfo')){
   const b=row.querySelector('button');b.onclick=async()=>{
    if(await copyText(row.querySelector('code').textContent,'链接')){b.textContent='已复制';setTimeout(()=>b.textContent='复制链接',1600)}
   };
  }
  modal('项目来源与致谢',contents);
 };
 document.querySelectorAll('[data-i]').forEach(n=>{n.outerHTML=icon(n.dataset.i)});
 $('close').onclick=()=>$('modal').close();
 $('modal').addEventListener('click',e=>{if(e.target===$('modal')){
   const r=e.target.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
 }});
 $('help').onclick=()=>modal('取景台使用说明',$('guide').content.cloneNode(true));
}
export function historyStore(read,apply,persist){
 const prev=[],next=[];let source=null,serial='',lastTime=0;
 const snapshot=()=>JSON.stringify(read());
 function nav(){$('undo').disabled=!prev.length;$('redo').disabled=!next.length}
 function begin(){if(source===null)source=snapshot()}
 function finish(group=''){
  if(source===null)return;
  const after=snapshot(),before=source;source=null;if(before===after)return;
  if(!(group&&group===serial&&Date.now()-lastTime<430)){
   prev.push(before);if(prev.length>120)prev.shift();
  }
  next.length=0;serial=group;lastTime=Date.now();nav();persist();
 }
 function change(fn,group=''){finish();begin();fn();finish(group)}
 function pop(list,out){
  finish();if(!list.length)return;
  serial='';out.push(snapshot());apply(JSON.parse(list.pop()));nav();persist();
 }
 $('undo').onclick=()=>pop(prev,next);$('redo').onclick=()=>pop(next,prev);
 return {begin,finish,change,undo:()=>pop(prev,next),redo:()=>pop(next,prev)};
}

// A one-gesture history transaction for each range, precise entry or drag on a label.
export function sliders(history,onUpdate){
 const items=[];
 function create(parent,d){
  const {id,name,color,unit='',step=.1,precision=1,log=false,get,set,limits,reset}=d;
  const row=el('div','axis'),label=el('label',null,name),range=el('input'),holder=el('div','val'),num=el('input');
  range.type='range';num.type='number';label.htmlFor=num.id='n-'+id;range.id='r-'+id;
  range.setAttribute('aria-label',name);num.setAttribute('aria-label',name+'数值');
  if(color){row.style.setProperty('--axis',color);label.dataset.color='1'}
  const unitEl=el('span',null,unit);holder.append(num,unitEl);row.append(label,range,holder);$(parent).append(row);
  let lastLimit='',low,high,editing=false;
  const pct=v=>log?100*Math.log(v/low)/Math.log(high/low):100*(v-low)/(high-low);
  function sync(){
   [low,high]=typeof limits==='function'?limits():limits;
   const limitKey=low+':'+high;
   if(lastLimit!==limitKey){
    num.min=low;num.max=high;num.step=step;
    range.min=log?0:low;range.max=log?1000:high;range.step=log?1:step;
    lastLimit=limitKey;
    label.title=(d.help?d.help+' · ':'')+low+' ～ '+high+' '+unit+'，横拖微调，双击还原';
   }
   const x=get(),v=clamp(x,low,high);
   const a=pct(clamp(0,low,high)),b=pct(v),txt=String(round(x,precision));
   if(!editing&&num.value!==txt)num.value=txt;
   range.value=log?b*10:v;
   range.style.setProperty('--lo',Math.min(a,b)+'%');range.style.setProperty('--hi',Math.max(a,b)+'%');
   range.setAttribute('aria-valuetext',txt+unit);
  }
  const update=x=>{set(round(clamp(x,low,high),precision));onUpdate(id)};
  range.addEventListener('input',()=>{
   history.begin();const v=range.valueAsNumber;
   update(log?low*(high/low)**(v*.001):v);
  });
  const end=()=>history.finish('slider-'+id);
  range.addEventListener('change',end);
  range.addEventListener('blur',end);
  range.addEventListener('pointercancel',end);
  range.addEventListener('pointerup',()=>history.finish());
  num.addEventListener('focus',()=>{editing=true;num.select()});
  num.addEventListener('input',()=>{
   const v=num.valueAsNumber;if(!Number.isFinite(v)||v<low||v>high)return;
   history.begin();update(v);
  });
  num.addEventListener('blur',()=>{
   if(editing&&Number.isFinite(num.valueAsNumber)){
    const v=round(clamp(num.valueAsNumber,low,high),precision);
    if(Math.abs(round(get(),precision)-v)>1e-8){history.begin();update(v)}
   }
   editing=false;history.finish();sync();
  });
  num.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();num.blur()}});
  holder.addEventListener('click',e=>{if(e.target!==num)num.focus()});
  let grab=null;
  label.style.cursor='ew-resize';
  label.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   grab={p:e.clientX,x:get()};label.setPointerCapture(e.pointerId);e.preventDefault();
  });
  label.addEventListener('pointermove',e=>{
   if(!grab||Math.abs(e.clientX-grab.p)<1)return;
   const diff=(e.clientX-grab.p)*(e.shiftKey?.12:1);
   history.begin();update(log?grab.x*Math.exp(diff*.009):grab.x+diff*Math.max(step,(high-low)/560));
  });
  label.addEventListener('lostpointercapture',()=>{if(grab){grab=null;history.finish()}});
  const resetAxis=e=>{e.preventDefault();history.change(()=>update(typeof reset==='function'?reset():reset??0))};
  label.ondblclick=range.ondblclick=resetAxis;
  items.push(sync);
  return {row,sync};
 }
 return {create,sync:()=>items.forEach(f=>f())};
}
export function download(content,filename,mime='application/json'){
 const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type:mime}));
 const a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export async function copyText(str,title){
 if(!str)return toast('当前栏为空，先调整取景或出词设置',true);
 let ok=false;
 try{
  if(typeof window.naiHost?.copyText==='function'){await window.naiHost.copyText(str);ok=true}
  else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(str);ok=true}
 }catch{}
 if(!ok){
  const a=el('textarea');a.value=str;a.style.cssText='position:fixed;left:-10000px;top:0;opacity:0';
  ($('modal').open?$('modal'):$('book')?.open?$('book'):document.body).append(a);a.focus();a.select();
  try{ok=document.execCommand('copy')}catch{}a.remove();
 }
 if(!ok){
  if($('book')?.open)return false;
  const b=el('textarea');b.id='manualCopy';b.value=str;b.readOnly=true;
  modal('系统剪贴板不可用，请按 Ctrl + C 复制',b);b.focus();b.select();return false;
 }
 if(!$('modal').open)toast('已复制'+title+'提示词');
 return true;
}
