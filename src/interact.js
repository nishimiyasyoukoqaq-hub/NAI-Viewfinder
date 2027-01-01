import * as T from 'three';
import {joints,limitFor,solveTarget,pointJoint,mark,rad,clamp,round,wrap} from './rig.js';
import {basis,tanHalf,pan} from './camera.js';
import {orbitPick} from './orbit.js';
import {$,setText} from './controls.js';

const pt=(e,obj)=>{const r=obj.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
const boneLines=[['head','neck','torso','pelvis'],...['l','r'].flatMap(s=>[
 ['torso',s+'Shoulder',s+'Elbow',s+'Wrist'],
 ['pelvis',s+'Hip',s+'Knee',s+'Ankle',s+'Toe']
])];
const actorCol=id=>id==='A'?'#5be8d1':'#ff9c61';
const richHandle=k=>/Wrist|Ankle/.test(k);
const finite=p=>p.ok&&Number.isFinite(p.x)&&Number.isFinite(p.y);
export function interaction({ui,studio,history,draw,refresh,select,selectJoint,markChange}) {
 const overlay=$('overlay'),canvas=$('scene'),globe=$('orbit');
 const line=overlay.getContext('2d');
 let handles=[],badges=[],drag=null,hover=null;
 const findRig=id=>studio.live.find(e=>e.id===id)?.rig;
 const actor=()=>ui.s.actors.find(p=>p.id===ui.active);
 function handlePoints(){
  handles=[];
  if(ui.mode!=='pose')return;
  const {frame}=ui;
  for(const v of ui.info.actors){
   const body=findRig(v.actor.id),p={...v.points};
   p.torso=p.chest;
   p.head=new T.Vector3(0,.12,.02).applyMatrix4(body.bones.head.matrixWorld);
   for(const key of Object.keys(joints)){
    const x=studio.screen(p[key],frame);
    if(!finite(x)||x.x<0||x.y<0||x.x>frame.width||x.y>frame.height)continue;
    handles.push({...x,name:key,id:v.actor.id,world:p[key],depth:p[key].distanceTo(studio.camera.position)});
   }
  }
 }
 function pickHandle(x,y,touch=false){
  if(ui.mode!=='pose')return null;
  let best=null,d0=100;
  for(const p of handles){
   const d=Math.hypot(x-p.x,y-p.y);
   if(d>(touch?20:richHandle(p.name)?15:11))continue;
   const score=d+(p.id===ui.active?0:5)+(richHandle(p.name)?-1.8:0)+.03*p.depth;
   if(score<d0){d0=score;best=p}
  }
  return best;
 }
 function paint(){
  const {frame:f}=ui;
  if(!f||!ui.info)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  const {x,y,w,h,width,height}=f;
  const dw=Math.round(width*ratio),dh=Math.round(height*ratio);
  if(overlay.width!==dw||overlay.height!==dh){overlay.width=dw;overlay.height=dh}
  const ctx=line;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  ctx.fillStyle='rgba(8,14,22,.54)';ctx.beginPath();ctx.rect(0,0,width,height);ctx.rect(x,y,w,h);ctx.fill('evenodd');
  ctx.strokeStyle='#bfd5e660';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);
  if(ui.thirds){
   ctx.strokeStyle='#e7f4ff75';ctx.lineWidth=.8;ctx.setLineDash([5,4]);ctx.beginPath();
   for(const t of [1/3,2/3]){
    ctx.moveTo(x+w*t,y);ctx.lineTo(x+w*t,y+h);
    ctx.moveTo(x,y+h*t);ctx.lineTo(x+w,y+h*t);
   }ctx.stroke();ctx.setLineDash([]);
   ctx.beginPath();ctx.moveTo(width/2-6,height/2);ctx.lineTo(width/2+6,height/2);
   ctx.moveTo(width/2,height/2-6);ctx.lineTo(width/2,height/2+6);ctx.stroke();
  }
  ctx.strokeStyle='#f0f9ffdd';ctx.lineWidth=1.8;ctx.beginPath();
  for(const i of [-1,1])for(const j of [-1,1]){
   const fx=(width+i*w)/2,fy=(height+j*h)/2,len=clamp(Math.min(w,h)*.05,8,18);
   ctx.moveTo(fx-i*len,fy);ctx.lineTo(fx,fy);ctx.lineTo(fx,fy-j*len);
  }ctx.stroke();
  handlePoints();
  if(ui.mode==='pose'){
   const col=actorCol(ui.active);
   const byName=Object.fromEntries(handles.filter(p=>p.id===ui.active).map(p=>[p.name,p]));
   for(const path of boneLines){
    ctx.beginPath();let prev=false;
    for(const name of path){
     const p=byName[name];if(!p){prev=false;continue}
     if(!prev)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);prev=true;
    }
    ctx.lineWidth=2.5;ctx.strokeStyle='#0b203880';ctx.stroke();
    ctx.lineWidth=1;ctx.strokeStyle=col+'cb';ctx.stroke();
   }
   for(const p of handles.slice().sort((a,b)=>b.depth-a.depth)){
    const on=p.id===ui.active,sel=on&&p.name===ui.joint,over=hover?.name===p.name&&hover.id===p.id;
    const r=(sel||over?6:richHandle(p.name)?5.2:3.85)*(on||over?1:.67),col=actorCol(p.id);
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
    ctx.fillStyle=sel||over?'#fffbdb':on?richHandle(p.name)?col:'#e5f2ff':'#24303de3';ctx.fill();
    ctx.lineWidth=1.55;ctx.strokeStyle=sel?'#371d0c':on?'#1b3641':col;ctx.stroke();
    if(sel||over||on&&richHandle(p.name)){
     ctx.beginPath();ctx.arc(p.x,p.y,r+(sel||over?3:2),0,Math.PI*2);
     ctx.lineWidth=sel||over?2:1.1;ctx.strokeStyle=sel?'#ffae69':col;ctx.stroke();
    }
   }
  }
  badges=[];
  if(ui.s.actors.length===2||ui.mode==='move'){
   for(const v of ui.info.actors){
    if(!v.visible)continue;
    const b=v.visibleBox,id=v.actor.id;const color=actorCol(id);
    const wx=x+(v.ndc.head.in?v.ndc.head.x:(b.x0+b.x1)*.5)*w,wy=y+b.y0*h;
    let px=clamp(wx,16,width-16),py=clamp(wy-20,16,height-16);
    if(ui.mode==='pose'&&b.y0<.1)px=clamp(x+b.x0*w-15,16,width-16);
    if(badges.some(p=>Math.abs(p.x-px)<25&&Math.abs(p.y-py)<25))px=clamp(px+(px>width-43?-28:28),16,width-16);
    badges.push({x:px,y:py,id});
    ctx.beginPath();ctx.roundRect(px-10,py-10,20,20,6);ctx.fillStyle=id===ui.active?color:'#14202adc';ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();ctx.fillStyle=id===ui.active?'#14212a':color;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px Segoe UI, sans-serif';ctx.fillText(id,px,py+.5);
   }
  }
  const tip=$('jointTip'),target=drag?.type==='pose'?byHandle(drag.id,drag.name):hover?byHandle(hover.id,hover.name):null;
  tip.hidden=!target||ui.mode!=='pose';
  if(!tip.hidden){
   tip.style.left=clamp(target.x+14,5,width-100)+'px';tip.style.top=clamp(target.y-32,5,height-39)+'px';
   setText(tip,target.id+' · '+joints[target.name][0]);
  }
 }
 const byHandle=(id,key)=>handles.find(p=>p.id===id&&p.name===key);
 function begin(e){
  if(drag||!ui.info||e.button>2)return;
  const obj=e.currentTarget,q=pt(e,obj),dial=obj===globe;
  e.preventDefault();document.activeElement?.blur?.();
  if(!dial&&e.button===0&&!ui.space){
   const badge=badges.find(t=>Math.abs(t.x-q.x)<13&&Math.abs(t.y-q.y)<13);
   if(badge){select(badge.id,false);refresh();return}
  }
  obj.setPointerCapture(e.pointerId);
  let type=e.button===2||e.button===1?'zoom':ui.space||!dial&&ui.mode==='pan'?'pan':dial&&!ui.relative?'dial':'orbit';
  const d={type,obj,dial,pid:e.pointerId,q,alt:e.altKey,shift:e.shiftKey,cam:structuredClone(ui.s.cam),moved:false};
  if(type==='orbit'&&!dial){
   const handle=pickHandle(q.x,q.y,e.pointerType==='touch');
   const hit=handle?{id:handle.id,joint:handle.name}:studio.hit(q.x,q.y,ui.frame);
   if(hit?.id&&findRig(hit.id)){
    if(hit.id!==ui.active)select(hit.id,false);
    const who=actor(),rig=findRig(hit.id);
    let key=hit.joint||'pelvis';if(/Hand|Tip/.test(key))key=key[0]+'Wrist';
    if(!Object.hasOwn(joints,key))key='torso';
    if(ui.mode==='pose'){
     d.type='pose';d.id=hit.id;d.name=key;selectJoint(key);
     d.old=structuredClone(who.j);d.oldEdited=[...who.edited];
     const pts=rig.points();d.start=pts[key].clone();
     d.pole=pts[key[0]+(/Wrist/.test(key)?'Elbow':'Knee')]?.clone();
     d.startQ=studio.camera.clone();
     d.origin=studio.pointerPlane(q.x,q.y,ui.frame,d.start,false,d.startQ);
    }else if(ui.mode==='move'){
     d.type='move';d.id=hit.id;d.xyz=[who.x,who.y,who.z];
     d.start=new T.Vector3(who.x,who.y,who.z);
     d.startQ=studio.camera.clone();
     d.origin=studio.pointerPlane(q.x,q.y,ui.frame,d.start,true,d.startQ);
    }
   }else if(e.shiftKey) d.type='pan';
  }
  drag=d;hover=null;history.begin();
  if(d.type==='dial')move(e);
  else paint();
 }
 function move(e){
  const q=pt(e,e.currentTarget);
  if(!drag){
   if(e.currentTarget===canvas)canvas.style.cursor=badges.some(t=>Math.abs(t.x-q.x)<13&&Math.abs(t.y-q.y)<13)?'pointer':'';
   if(ui.mode==='pose'&&e.currentTarget===canvas){
    const h=pickHandle(q.x,q.y,e.pointerType==='touch');
    if(h?.id!==hover?.id||h?.name!==hover?.name){hover=h;paint()}
   }
   return;
  }
  const d=drag;if(d.pid!==e.pointerId||d.obj!==e.currentTarget)return;
  const dx=q.x-d.q.x,dy=q.y-d.q.y;
  if(Math.hypot(dx,dy)>1.4)d.moved=true;
  if(!d.moved&&d.type!=='dial')return;
  const c0=d.cam,c=ui.s.cam,unit=2*tanHalf(c0)*c0.distance/ui.frame.h;
  if(d.type==='zoom'){
   c.distance=clamp(c0.distance*Math.exp((dx+.24*dy)*.008),.2,45);
  }else if(d.type==='pan')pan(c,dx,dy,ui.frame.h,c0.target);
  else if(d.type==='dial')Object.assign(c,orbitPick(globe,q.x,q.y,c));
  else if(d.type==='orbit'){
   const m=d.dial?.86:.44;
   if(d.alt)c.roll=wrap(c0.roll+dx*m);
   else {c.az=wrap(c0.az+dx*m);c.el=clamp(c0.el-dy*m,-90,90)}
  }else if(d.type==='move'){
   const a=actor(),az=c0.az*rad;let [x,y,z]=d.xyz;
   if(d.shift)y-=dy*unit;
   else if(d.alt){x+=Math.sin(az)*dy*unit;z+=Math.cos(az)*dy*unit}
   else {
    const goal=Math.abs(c0.el)>18&&d.origin?studio.pointerPlane(q.x,q.y,ui.frame,d.start,true,d.startQ):null;
    if(goal){x+=goal.x-d.origin.x;z+=goal.z-d.origin.z}
    else{
     const roll=c0.roll*rad,px=dx*Math.cos(roll)+dy*Math.sin(roll);
     const py=dy*Math.cos(roll)-dx*Math.sin(roll);
     x+=(Math.cos(az)*px+Math.sin(az)*py)*unit;
     z+=(-Math.sin(az)*px+Math.cos(az)*py)*unit;
    }
   }
   a.x=round(clamp(x,-5,5),3);a.y=round(clamp(y,-1.8,4),3);a.z=round(clamp(z,-5,5),3);markChange('move');
  }else if(d.type==='pose'){
   const a=actor(),rig=findRig(d.id),name=d.name;if(!a||!rig||a.id!==d.id)return;
   a.j={...d.old};a.edited=[...d.oldEdited];rig.update(a);
   if(/Wrist|Ankle|Elbow|Knee/.test(name)){
    const ref=studio.pointerPlane(q.x,q.y,ui.frame,d.start,false,d.startQ);
    const delta=d.alt?basis(c0).back.multiplyScalar(dy*unit):ref&&d.origin?ref.sub(d.origin):new T.Vector3();
    const goal=d.start.clone().add(delta);
    if(/Wrist|Ankle/.test(name)){
     solveTarget(a,rig,name,goal,d.pole,true);
    }else{
     pointJoint(a,rig,name[0]+(/Elbow/.test(name)?'Shoulder':'Hip'),name,goal);
    }
   }else{
    const orig=d.old[name]||[0,0,0],limb=/Hip|Shoulder/.test(name);
    const del=d.alt?[0,0,-dx*.66]:limb?[dy*.62,0,dx*.62]:[dy*.64,dx*.68,0];
    a.j[name]=orig.map((v,i)=>round(clamp(v+del[i],...limitFor(name,i)),2));mark(a,name);
   }
   markChange(name);
  }
  refresh();
 }
 function finish(e){
  if(!drag||drag.pid!==e.pointerId)return;
  const d=drag;drag=null;hover=null;
  if(d.dial&&d.type==='orbit'&&!d.moved){
   const c=ui.s.cam,aim=orbitPick(globe,d.q.x,d.q.y,c);
   if(Math.abs(aim.az%90)<1e-4&&aim.el===0||Math.abs(aim.el)===90||!ui.relative)Object.assign(c,aim);
  }
  history.finish();if(d.obj.hasPointerCapture(e.pointerId))d.obj.releasePointerCapture(e.pointerId);
  refresh();
 }
 function wheel(e){
  e.preventDefault();if(drag)return;
  const delta=clamp(e.deltaY*(e.deltaMode===1?20:e.deltaMode===2?200:1),-260,260);
  const c=ui.s.cam,k=e.shiftKey?'roll':e.altKey?'lens':'distance';
  history.change(()=>{
   if(k==='roll')c.roll=wrap(c.roll+delta*.0416667);
   else if(k==='lens')c.lens=clamp(Math.round(c.lens-delta*.04),14,135);
   else c.distance=clamp(c.distance*Math.exp(delta*.001),.2,45);
  },'wheel-'+k);
  refresh();
 }
 for(const obj of [canvas,globe]){
  obj.addEventListener('pointerdown',begin);obj.addEventListener('pointermove',move);
  obj.addEventListener('pointerup',finish);obj.addEventListener('pointercancel',finish);obj.addEventListener('lostpointercapture',finish);
  obj.addEventListener('pointerleave',()=>{if(!drag&&hover){hover=null;paint()}});
  obj.addEventListener('contextmenu',e=>e.preventDefault());obj.addEventListener('wheel',wheel,{passive:false});
 }
 return {paint,get dragging(){return !!drag},get handles(){return handles}};
}
