import * as T from 'three';

const V=(...a)=>new T.Vector3(...a);
export const rad=Math.PI/180;
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const wrap=d=>d>=-180&&d<=180?d:((d+180)%360+360)%360-180;
export const round=(n,p=1)=>Number(n.toFixed(p));
export const sidelist=['l','r'];
export const chain={
  pelvis:['root',0,.93,0], torso:['pelvis',0,.115,0], neck:['torso',0,.415,0], head:['neck',0,.090,0]
};
export const joints={
  head:['头部',75,95,60],neck:['颈部',40,45,36],torso:['躯干',100,100,90],pelvis:['骨盆',180,180,180],
};
for(const s of sidelist){
  const sign=s==='l'?1:-1,side=sign>0?'左':'右';
  for(const [name,parent,x,y,z,cn,ax=180,ay=180,az=180] of [
    ['Shoulder','torso',.193*sign,.330,0,'肩'],
    ['Elbow',s+'Shoulder',0,-.293,0,'肘',[-157,10],115,60],
    ['Wrist',s+'Elbow',0,-.250,0,'腕',110,180,90],
    ['Hand',s+'Wrist',0,-.084,0],
    ['Hip','pelvis',.094*sign,-.045,0,'髋'],
    ['Knee',s+'Hip',0,-.425,0,'膝',[-6,162],36,40],
    ['Ankle',s+'Knee',0,-.399,0,'踝',120,100,76],
    ['Toe',s+'Ankle',0,-.045,.112,'脚尖',75,45,45],
  ]){
    chain[s+name]=[parent,x,y,z];
    if(cn)joints[s+name]=[side+cn,ax,ay,az];
  }
}
export function limitFor(n,axis){
 const r=joints[n]?.[axis+1]??180;
 return Array.isArray(r)?r:[-r,r];
}
export function flipped(joints){
 const v={};for(const [k,q] of Object.entries(joints)){
  const key=/^[lr][A-Z]/.test(k)?(k[0]==='l'?'r':'l')+k.slice(1):k;
  v[key]=[q[0],-q[1],-q[2]];
 }
 return v;
}
const bounds={
 pelvis:[[0,0,0,.117],[.085,-.015,0,.10],[-.085,-.015,0,.10]],
 torso:[[0,.06,0,.112],[.073,.245,0,.118],[-.073,.245,0,.118],[0,.338,0,.085]],
 head:[[0,.094,.019,.095],[0,.146,0,.089]],
 neck:[[0,.054,0,.06]]
};
for(const s of sidelist) {
 bounds[s+'Hip']=[[0,-.065,0,.093],[0,-.205,.01,.078]];
 bounds[s+'Knee']=[[0,0,0,.062],[0,-.157,-.013,.059]];
 bounds[s+'Shoulder']=[[0,0,0,.069],[0,-.16,0,.052]];
 bounds[s+'Elbow']=[[0,0,0,.043],[0,-.09,0,.045]];
 bounds[s+'Wrist']=[[0,0,0,.031],[0,-.075,0,.044],[0,-.139,0,.024]];
 bounds[s+'Ankle']=[[0,-.015,-.002,.046],[0,-.022,.055,.039],[0,-.031,-.025,.030]];
 bounds[s+'Toe']=[[0,.003,.029,.019],[-.016*(s==='l'?1:-1),.005,.066,.016],[.024,.004,.031,.019],[-.024,.004,.031,.019],[0,.003,.064,.015],[-.015*(s==='l'?1:-1),.005,.075,.010]];
}
export function createRig(){
 const root=new T.Group(),bones={};
 for(const [key,[parent,...offset]] of Object.entries(chain)) {
  const o=bones[key]=new T.Group();o.position.set(...offset);o.name=key;
  (parent==='root'?root:bones[parent]).add(o);
 }
 let spans=[];
 function update(a){
  const sc=a.scale||1;
  root.position.set(a.x||0,0,a.z||0);root.rotation.set(0,(a.yaw||0)*rad,0);root.scale.setScalar(sc);
  for(const [k,b] of Object.entries(bones)){
   const [x,y,z]=a.j?.[k]||[0,0,0];b.rotation.set((x||0)*rad,(y||0)*rad,(z||0)*rad,'XYZ');
  }
  root.updateMatrixWorld(true);let floor=Infinity;spans=[];
  for(const [key,arr] of Object.entries(bounds)){
   for(const [x,y,z,r] of arr){
    const center=V(x,y,z).applyMatrix4(bones[key].matrixWorld);
    floor=Math.min(floor,center.y-r*sc);spans.push({key,center,r:r*sc});
   }
  }
  root.position.y=(a.y||0)-floor;
  for(const p of spans)p.center.y+=root.position.y;
  root.updateMatrixWorld(true);
  return root;
 }
 function points(){
  const ps=Object.fromEntries(Object.entries(bones).map(([k,b])=>[k,V().setFromMatrixPosition(b.matrixWorld)]));
  ps.face=V(0,.125,.090).applyMatrix4(bones.head.matrixWorld);ps.crown=V(0,.235,0).applyMatrix4(bones.head.matrixWorld);
  ps.hipCenter=ps.pelvis.clone();ps.chest=V(0,.28,.05).applyMatrix4(bones.torso.matrixWorld);
  for(const s of sidelist)ps[s+'Tip']=V(0,-.16,0).applyMatrix4(bones[s+'Wrist'].matrixWorld);
  return ps;
 }
 return {root,bones,update,points,samples:()=>spans};
}

const worldQ=b=>b.getWorldQuaternion(new T.Quaternion());
function asXYZ(q){
 const e=new T.Euler().setFromQuaternion(q,'XYZ');return [e.x,e.y,e.z].map(v=>round(wrap(v/rad),2));
}
export function mark(a,...ns){a.edited=[...new Set([...(a.edited||[]),...ns])];}
// Two-link IK. Preserve the old elbow/knee pole unless the caller supplies a new one.
export function solveTarget(a,rig,end,goal,pole=null,register=true,allowStraight=false){
 const s=end[0],arm=/Wrist|Hand|Tip/.test(end),base=s+(arm?'Shoulder':'Hip'),mid=s+(arm?'Elbow':'Knee'),tip=s+(arm?'Wrist':'Ankle');
 const b=rig.bones,pts=rig.points(),start=pts[base],sign=arm?1:-1;
 const L1=pts[mid].distanceTo(start),L2=pts[mid].distanceTo(pts[tip]);
 const direction=goal.clone().sub(start);
 if(direction.length()<.00001)return;
 const minbend=(arm?155:160)*rad;
 const d=clamp(direction.length(),Math.sqrt(L1*L1+L2*L2+2*L1*L2*Math.cos(minbend)),L1+L2-(allowStraight?1e-8:.00015));
 direction.normalize();
 let normal=(pole||pts[mid]).clone().sub(start);normal.addScaledVector(direction,-normal.dot(direction));
 if(normal.length()<.023){
   normal=V(s==='l'?.15:-.15,arm?-.55:0,arm?-1:1).applyQuaternion(worldQ(b[base].parent));
   normal.addScaledVector(direction,-normal.dot(direction));
 }
 if(normal.length()<.001)normal=(Math.abs(direction.x)<.95?V(1,0,0):V(0,0,1)).cross(direction);
 normal.normalize();
 const p=(L1*L1-L2*L2+d*d)/(2*d),q=Math.sqrt(Math.max(0,L1*L1-p*p));
 const u=direction.clone().multiplyScalar(p).addScaledVector(normal,q).normalize();
 const v=direction.clone().multiplyScalar(d).addScaledVector(u,-L1).normalize();
 const y=u.clone().negate(),z=v.clone().addScaledVector(u,-v.dot(u)).normalize().multiplyScalar(sign);
 const x=y.clone().cross(z).normalize();
 const upper=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
 a.j[base]=asXYZ(worldQ(b[base].parent).invert().multiply(upper));
 a.j[mid]=[round(-sign*Math.acos(clamp(u.dot(v),-1,1))/rad,2),0,0];
 if(register)mark(a,base,mid);
 rig.update(a);
}
export function pointJoint(a,rig,base,end,goal){
 const p=rig.points(),b=rig.bones[base],start=p[base];
 const dir=goal.clone().sub(start).normalize();if(dir.length()<.5)return;
 const delta=new T.Quaternion().setFromUnitVectors(p[end].clone().sub(start).normalize(),dir);
 const q=worldQ(b.parent).invert().multiply(delta).multiply(worldQ(b));
 a.j[base]=asXYZ(q);mark(a,base);rig.update(a);
}
