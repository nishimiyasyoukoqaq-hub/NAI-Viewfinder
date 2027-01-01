import * as T from 'three';
import {createRig,solveTarget,limitFor,rad,round,mark,clamp} from './rig.js';
import {clone} from './state.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const which=s=>s==='l'?'左':'右';
const world=b=>b.getWorldQuaternion(new T.Quaternion());
const offset=(a,b)=>b.clone().sub(a);
const down=V(0,-1,0);
const rotateAround=(v,k,t)=>v.clone().applyAxisAngle(k,t);
function basisAt(actor){
 const rig=createRig();rig.update(actor);
 const p=rig.points(),fw=V(0,0,1).applyQuaternion(world(rig.bones.torso));
 return {actor,rig,p,fw};
}
// Compute wrist twist around a fixed finger axis. Prefer a palm facing the
// other participant while staying inside all three local wrist limits.
function place(person,side,goal,direction,normal,pole,shape){
 const {actor,rig}=person,k=side+'Wrist';
 const dir=direction.clone().normalize();
 const wrist=goal.clone().addScaledVector(dir,-.084*actor.scale);
 const shoulder=person.p[side+'Shoulder'];
 if(wrist.distanceTo(shoulder)>.545*actor.scale||wrist.distanceTo(shoulder)<.124*actor.scale)return false;
 solveTarget(actor,rig,k,wrist,pole,true);
 const inv=world(rig.bones[side+'Elbow']).invert(),vec=dir.applyQuaternion(inv);
 const aim=normal.clone().normalize().applyQuaternion(inv);
 const base=new T.Quaternion().setFromUnitVectors(down,vec);
 let best=null;
 for(let t=-180;t<180;t+=5){
  const q=new T.Quaternion().setFromAxisAngle(vec,t*rad).multiply(base);
  const e=new T.Euler().setFromQuaternion(q,'XYZ'),angles=[e.x,e.y,e.z].map(x=>x/rad);
  if(angles.some((v,i)=>{const [lo,hi]=limitFor(k,i);return v<lo||v>hi}))continue;
  const n=V(side==='l'?-1:1,0,0).applyQuaternion(q);
  const score=n.dot(aim)-.045*(e.x*e.x+e.z*e.z)-.009*e.y*e.y;
  if(!best||score>best.score)best={score,angles};
 }
 if(!best)return false;
 actor.j[k]=best.angles.map(x=>round(x,2));actor.hands[side]=shape;mark(actor,k);rig.update(actor);
 const pt=rig.points()[side+'Hand'];
 return pt.distanceTo(goal)<.043*actor.scale;
}
function lateral(v){
 const p=v.clone();p.y=0;
 return p.length()<1e-5?V(1,0,0):p.normalize();
}
function insideTorso(person,side){
 const p=person.rig.points(),elbow=p[side+'Elbow'],wrist=p[side+'Wrist'];
 const chest=p.chest,spine=new T.Line3(p.pelvis,chest);
 for(const v of [elbow,wrist,elbow.clone().lerp(wrist,.5)])
  if(spine.closestPointToPoint(v,true,V()).distanceTo(v)<.108*person.actor.scale)return true;
 return false;
}
function meet(a,b,i,j,type,cost){
 const u=a.p[i+'Shoulder'],v=b.p[j+'Shoulder'],line=lateral(offset(u,v));
 const mean=(a.actor.scale+b.actor.scale)/2;
 const front=a.fw.clone().add(b.fw);front.y=0;front.addScaledVector(line,-front.dot(line));
 if(front.length()<.1)front.copy(V(-line.z,0,line.x));
 front.normalize();
 const high=type==='highfive';
 const waist=u.clone().lerp(v,a.actor.scale/(a.actor.scale+b.actor.scale));
 for(const step of [0,1,2,3,4]){
  const center=waist.clone().addScaledVector(front,(high?.17:.115)*mean);
  center.y+=(high?.27-.035*step:-.515+.071*step)*mean;
  if(high&&center.y<Math.max(a.p.chest.y,b.p.chest.y)+.06*mean)continue;
  if(!high&&center.y<.06*mean)continue;
  function direct(person,side,sign){
   const {p,actor:q}=person,sc=q.scale,s=p[side+'Shoulder'];
   const goal=center.clone().addScaledVector(line,-sign*.018*sc);
   const dir=line.clone().multiplyScalar((high?.05:.35)*sign).add(V(0,high?1:-1,0));
   const pole=s.clone().addScaledVector(line,-.06*sign*sc).addScaledVector(front,high?.21*sc:-.16*sc);
   pole.y-=.39*sc;
   return place(person,side,goal,dir,line.clone().multiplyScalar(sign),pole,high?'open':'relax');
  }
  if(!direct(a,i,1)||!direct(b,j,-1))continue;
  if(insideTorso(a,i)||insideTorso(b,j))continue;
  return {cost:cost+.13*step,actors:[a.actor,b.actor]};
 }
}
function lean(a,b,i,j,cost){
 const u=a.p[i+'Shoulder'],v=b.p[j+'Shoulder'],line=lateral(offset(u,v));
 const front=lateral(a.fw);
 const normal=V(0,-1,0);
 const sc=a.actor.scale;
 const goal=v.clone().addScaledVector(line,-.032*sc).addScaledVector(front,-.01*sc);
 goal.y+=.067*b.actor.scale;
 for(const degree of [0,25,-25,50,-50]){
  const dir=rotateAround(line,V(0,1,0),degree*rad);dir.y=-.065;
  const pole=u.clone().addScaledVector(front,-.23*sc).addScaledVector(line,.18*sc);
  pole.y-=.27*sc;
  if(place(a,i,goal,dir,normal,pole,'relax')&&!insideTorso(a,i))
    return {actors:[a.actor,b.actor],cost:cost+Math.abs(degree)*.002};
 }
}
// Change only the participating arm chains. Unreachable requests leave both
// actors, their positions, and the existing camera untouched.
export function linkArms(scene,type,source='A'){
 if(!['hold','highfive','shoulder'].includes(type)||scene.actors.length!==2)return {ok:false,message:'请先添加第二个人物'};
 const reverse=type==='shoulder'&&source==='B',orig=reverse?[...scene.actors].reverse():scene.actors;
 let best=null;
 for(const i of ['l','r'])for(const j of ['l','r']){
  const [a,b]=clone(orig).map(basisAt);
  const u=a.p[i+'Shoulder'],v=b.p[j+'Shoulder'];
  const span=offset(u,v),mean=.5*(a.actor.scale+b.actor.scale);
  // Penalise reaching through one's own body or behind the back.
  const front=span.clone().normalize();
  if(front.dot(a.fw)<-.64||type!=='shoulder'&&front.dot(b.fw)>.64)continue;
  const across=(s,p,dir)=>Math.max(0,-offset(p.chest,p[s+'Shoulder']).dot(dir));
  const cost=span.length()/mean+across(i,a.p,front)+across(j,b.p,front.clone().negate());
  if(best&&best.cost<=cost)continue;
  const out=type==='shoulder'?lean(a,b,i,j,cost):meet(a,b,i,j,type,cost);
  if(out&&(!best||out.cost<best.cost))best={...out,i,j};
 }
 if(!best)return {ok:false,message:'当前距离或朝向够不到，请先将人物靠近或转身'};
 const {i,j,actors}=best;
 scene.actors=reverse?actors.reverse():actors;
 scene.pair='';
 scene.contact={type,source:reverse?'B':'A',a:reverse?j:i,b:reverse?i:j};
 const left=reverse?'B':'A',right=reverse?'A':'B';
 return {ok:true,side:source==='B'?scene.contact.b:scene.contact.a,
   message:left+' 的'+which(i)+'手'+(type==='shoulder'?'搭在':'与')+right+' 的'+which(j)+(type==='shoulder'?'肩上':type==='hold'?'手相牵':'手击掌')};
}
