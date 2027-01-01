import * as T from 'three';
import {rad,wrap,clamp,round} from './rig.js';
export const ratios={'3:4':[960,1280],'2:3':[768,1152],'9:16':[864,1536],'13:19':[832,1216],'1:1':[1024,1024],'4:3':[1280,960],'3:2':[1152,768],'16:9':[1536,864],'19:13':[1216,832],'21:9':[1344,576]};
export function aspectOf(c){const [w,h]=c.aspect.split(':').map(Number);return w/h}
export const shots={detail:'特写',portrait:'胸像',upper:'半身',cowboy:'膝上',full:'全身',wide:'远景',vast:'大远景',lower:'下半身',partial:'局部',outside:'画外'};
export const shotBtns=['detail','portrait','upper','cowboy','full','wide'];
export const viewpointNames=['正面','左前','左侧','左后','背面','右后','右侧','右前'];
export function viewIndex(az){
 const a=Math.abs(wrap(az));let p=a<16?0:a<69?1:a<110?2:a<160?3:4;
 return (wrap(az)<0?8-p:p)%8;
}
export function heightName(el){
 return Math.abs(el)>=81?(el>0?'垂直俯视':'垂直仰视'):Math.abs(el)>=55?(el>0?'鸟瞰':'极低仰拍'):el>=7?'俯拍':el<=-7?'仰拍':'平视';
}
export const makeCamera=()=>({az:26,el:8,roll:0,lens:50,distance:3.3,target:[0,.885,0],aspect:'3:4'});
export const cameraPresets=[
 ['front','正面',0,0,0], ['left','左侧',90,0,0], ['right','右侧',-90,0,0], ['rear','背面',180,0,0],
 ['over','俯拍',25,42,0],['under','仰拍',-28,-32,0], ['top','顶视',0,90,0], ['roll','倾斜',28,9,16],
 ['corner','斜侧',42,0,0],['low','贴地',45,-62,0],['bottom','底视',0,-90,0],['reverse','斜后',135,15,0]
];
export const artShots=[
 {id:'bskA',name:'Anima A-01',desc:'远景仰拍',az:-63.32,el:-35.85,roll:0,shot:'wide',lens:35},
 {id:'bskB',name:'Anima B-01',desc:'仰拍特写',az:-19.84,el:-13.37,roll:0,shot:'detail',lens:70},
 {id:'rise',name:'广角动势',desc:'低机位 · 透视缩短',az:32,el:-32,roll:14,shot:'full',lens:24},
 {id:'roof',name:'顶视构图',desc:'垂直俯拍 · 35 mm',az:0,el:90,roll:0,shot:'full',lens:35},
 {id:'side',name:'侧颜肖像',desc:'侧面 · 长焦胸像',az:84,el:4,roll:0,shot:'portrait',lens:85},
 {id:'look',name:'越肩回看',desc:'背面斜拍 · 上半身',az:137,el:11,roll:-6,shot:'upper',lens:50},
 {id:'far',name:'环境远景',desc:'俯拍 · 大面积留白',az:-33,el:23,roll:0,shot:'wide',lens:50}
];
// 35-mm equivalent using the diagonal, independent of output aspect.
export function tanHalf(c){return 21.6333/(Math.sqrt(1+aspectOf(c)**2)*c.lens)}
export function basis(c){
 const a=c.az*rad,e=c.el*rad,t=c.roll*rad;
 const back=new T.Vector3(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e));
 const right=new T.Vector3(Math.cos(a),0,-Math.sin(a)).applyAxisAngle(back,t);
 const up=new T.Vector3().crossVectors(back,right);
 return {back,right,up};
}
const near=.018;
export function updateCamera(cam,c,viewport=null){
 const {back,right,up}=basis(c);
 cam.clearViewOffset();
 cam.fov=2*Math.atan(tanHalf(c))/rad;
 cam.aspect=aspectOf(c);
 cam.near=near;cam.far=300;
 cam.position.fromArray(c.target).addScaledVector(back,c.distance);
 cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,back));
 if(viewport) {
  const {w,h,x,y,width,height}=viewport;
  cam.setViewOffset(w,h,-x,-y,width,height);
 }
 cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
 return cam;
}
export function pan(c,dx,dy,frameH,base=c.target){
 const b=basis(c),unit=2*tanHalf(c)*c.distance/frameH;
 c.target=new T.Vector3().fromArray(base).addScaledVector(b.right,-dx*unit).addScaledVector(b.up,dy*unit).toArray();
}
// A tight crop may put the camera inside an excluded limb, or inside the
// torso on a bottom view. Move only along the viewing axis until clear.
function clearDistance(target,back,distance,entries){
 const blocked=[],offset=new T.Vector3();
 for(const {rig} of entries)for(const {center,r} of rig.samples()){
  offset.subVectors(center,target);
  const d=offset.dot(back),h2=(r+near)**2-offset.lengthSq()+d*d;
  if(h2<=0)continue;
  const h=Math.sqrt(h2);
  if(d+h>distance)blocked.push([d-h,d+h]);
 }
 for(const [start,end] of blocked.sort((a,b)=>a[0]-b[0])){
  if(start>distance)break;
  distance=Math.max(distance,end);
 }
 return distance;
}
// The chin and tips of the toes can extend beyond the rig's sample spheres.
// Check the actual preview geometry once per fit. Each vertex supplies a
// minimum camera distance for the chosen horizontal and vertical margins.
function meshDistance(list,shot,target,right,up,back,tx,ty,distance){
 const view=new T.Matrix4().makeBasis(right,up,back).setPosition(target).invert();
 const modelView=new T.Matrix4();
 for(const {rig} of list)for(const [key,bone] of Object.entries(rig.bones)){
  if(shot==='detail'&&key!=='head')continue;
  if(shot==='portrait'&&key!=='head'&&key!=='neck')continue;
  if(shot==='upper'&&!/head|neck|torso|pelvis|Shoulder/.test(key))continue;
  if(shot==='cowboy'&&/Elbow|Wrist|Knee|Ankle|Toe/.test(key))continue;
  for(const mesh of bone.children){
   if(!mesh.isMesh||!mesh.visible||mesh.userData.joint!==key)continue;
   const e=modelView.multiplyMatrices(view,mesh.matrixWorld).elements;
   const coords=mesh.geometry.attributes.position.array;
   for(let i=0;i<coords.length;i+=3){
    const x=coords[i],y=coords[i+1],z=coords[i+2];
    const u=e[0]*x+e[4]*y+e[8]*z+e[12],v=e[1]*x+e[5]*y+e[9]*z+e[13];
    const depth=e[2]*x+e[6]*y+e[10]*z+e[14];
    distance=Math.max(distance,depth+Math.max(Math.abs(u)/tx,Math.abs(v)/ty,near));
   }
  }
 }
 return distance;
}
export function fit(c,entries,shot='full',focus=null,margin=null) {
 const list=focus?entries.filter(e=>e.actor.id===focus):entries;
 if(!list.length)return;
 const {back,right,up}=basis(c);
 const ty=tanHalf(c),tx=ty*aspectOf(c);
 const frac=margin??({detail:.91,portrait:.87,upper:.87,cowboy:.86,full:.845,wide:.37,vast:.155}[shot]||.845);
 const data=[];
 for(const {rig} of list){
  const pts=rig.points();
  const samples=rig.samples();
  for(const {key:k,center:v,r} of samples){
   let include=true;
   if(shot==='detail')include=k==='head';
   if(shot==='portrait')include=k==='head'||k==='neck'||(k==='torso'&&v.distanceTo(pts.chest)<.20*rig.root.scale.x);
   if(shot==='upper')include=['head','neck','torso','pelvis'].includes(k)||k.includes('Shoulder');
   if(shot==='cowboy')include=!/Elbow|Wrist|Knee|Ankle|Toe/.test(k);
   if(!include)continue;
   data.push({x:v.dot(right),y:v.dot(up),z:v.dot(back),r});
  }
  if(shot==='cowboy')for(const k of ['lKnee','rKnee']){const v=pts[k];data.push({x:v.dot(right),y:v.dot(up),z:v.dot(back),r:.005});}
 }
 const range=k=>[Math.min(...data.map(p=>p[k]-p.r)),Math.max(...data.map(p=>p[k]+p.r))];
 const mid=k=>{const [a,b]=range(k);return (a+b)/2;};
 const z=mid('z');
 // Tangent planes for each bounding sphere. The intersection gives the minimum dolly
 // distance and a screen centre that keep both actors inside the uniform margin.
 function axis(k,tan){
  const a=tan*frac, q=Math.sqrt(1+a*a);
  const l=Math.min(...data.map(p=>p[k]-q*p.r-a*(p.z-z)));
  const r=Math.max(...data.map(p=>p[k]+q*p.r+a*(p.z-z)));
  return [(l+r)*.5,(r-l)/(2*a)];
 }
 const [x,dx]=axis('x',tx),[y,dy]=axis('y',ty);
 const target=back.clone().multiplyScalar(z).addScaledVector(right,x).addScaledVector(up,y);
 const distance=meshDistance(list,shot,target,right,up,back,tx*frac,ty*frac,Math.max(dx,dy,.20));
 c.distance=Math.min(45,clearDistance(target,back,distance,entries));
 c.target=target.toArray();
}
// Project sphere tangents, including the circular cap when the near plane
// intersects a joint. Return slopes from the camera to the two extremes.
function slopeBounds(u,z,r){
 const hh=z*z-r*r;
 if(z-r>near){
  const d=r*Math.sqrt(u*u+hh);
  return [(u*z-d)/hh,(u*z+d)/hh];
 }
 const cap=Math.sqrt(Math.max(0,r*r-(near-z)**2));
 let lo=(u-cap)/near,hi=(u+cap)/near;
 const d2=u*u+z*z;
 if(d2>r*r){
  const k=1-r*r/d2,t=r*Math.sqrt(d2-r*r)/d2;
  for(const sign of [-1,1]){
   const depth=k*z+sign*t*u;
   if(depth<near)continue;
   const slope=(k*u-sign*t*z)/depth;
   lo=Math.min(lo,slope);hi=Math.max(hi,slope);
  }
 }
 return [lo,hi];
}
const emptyBox=()=>({x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity});
function expand(b,x0,y0,x1,y1){
 b.x0=Math.min(x0,b.x0);b.y0=Math.min(y0,b.y0);
 b.x1=Math.max(x1,b.x1);b.y1=Math.max(y1,b.y1);
}
function finishBox(b){
 if(b.x0>b.x1)b.x0=b.y0=b.x1=b.y1=0;
 b.w=b.x1-b.x0;b.h=b.y1-b.y0;
}
const midX=b=>(b.x0+b.x1)/2,midY=b=>(b.y0+b.y1)/2;
const wholeShot=size=>size<.205?'vast':size<.465?'wide':'full';
function combinedShot(inside){
 if(!inside.length)return 'outside';
 if(inside.every(v=>v.shot===inside[0].shot))return inside[0].shot;
 if(inside.every(v=>v.all))return wholeShot(Math.max(...inside.map(v=>v.area)));
 // Choose the wider of two upper-body crops, regardless of A/B order.
 const crops=['detail','portrait','upper','cowboy'];
 const indices=inside.map(v=>crops.indexOf(v.shot));
 return indices.includes(-1)?'partial':crops[Math.max(...indices)];
}
// The eye marker being on screen does not guarantee that we see a face.
// Use the rig's body volumes as an inexpensive line-of-sight approximation.
function seesFace(cam,rig,point,faceDir,entries){
 const ray=point.clone().sub(cam.position),length=ray.length();
 if(!length)return false;
 ray.divideScalar(length);
 const head=rig.bones.head.matrixWorld;
 const headCenter=new T.Vector3(0,.125,0).applyMatrix4(head);
 const view=cam.position.clone().sub(headCenter).normalize();
 const headUp=new T.Vector3(0,1,0).transformDirection(head);
 if(view.dot(faceDir)<-.08||Math.abs(view.dot(headUp))>.965)return false;
 const delta=new T.Vector3();
 for(const {rig:other} of entries)for(const {key,center,r} of other.samples()){
  if(other===rig&&key==='head')continue;
  delta.subVectors(center,cam.position);
  const t=clamp(delta.dot(ray),near,length);
  if(delta.addScaledVector(ray,-t).lengthSq()<r*r)return false;
 }
 return true;
}
export function projectInfo(c,entries,camera){
 const cam=updateCamera(camera||new T.PerspectiveCamera(),c);
 const ty=tanHalf(c),tx=ty*aspectOf(c);
 const pos=new T.Vector3(),inv=cam.matrixWorldInverse;
 const project=v=>{
  pos.copy(v).applyMatrix4(inv);
  const z=-pos.z,d=Math.abs(z)>1e-9?z:1e-9;
  const x=.5+pos.x/(2*tx*d),y=.5-pos.y/(2*ty*d);
  return {x,y,z,in:z>near&&z<cam.far&&x>=-.005&&x<=1.005&&y>=-.005&&y<=1.005};
 };
 const actors=entries.map(({actor,rig})=>{
  const points=rig.points(),samples=rig.samples();
  const box=emptyBox(),visibleBox=emptyBox(),core=emptyBox(),headBox=emptyBox();
  let clear=true;
  for(const {center,r,key} of samples){
   pos.copy(center).applyMatrix4(inv);
   const z=-pos.z;
   if(z-r<near||z+r>cam.far)clear=false;
   if(z+r<=near||z-r>=cam.far)continue;
   const [u0,u1]=slopeBounds(pos.x,z,r),[v0,v1]=slopeBounds(-pos.y,z,r);
   const x0=.5+u0/(tx*2),x1=.5+u1/(tx*2),y0=.5+v0/(ty*2),y1=.5+v1/(ty*2);
   expand(box,x0,y0,x1,y1);
   if(x1<0||x0>1||y1<0||y0>1)continue;
   const left=Math.max(0,x0),right=Math.min(1,x1),top=Math.max(0,y0),bottom=Math.min(1,y1);
   expand(visibleBox,left,top,right,bottom);
   if(key==='head')expand(headBox,left,top,right,bottom);
   if(key==='head'||key==='neck'||key==='torso'||key==='pelvis')expand(core,left,top,right,bottom);
  }
  for(const b of [box,visibleBox,core,headBox])finishBox(b);
  const ndc=Object.fromEntries(Object.entries(points).map(([k,v])=>[k,project(v)]));
  const visible=visibleBox.w>0&&visibleBox.h>0;
  const all=visible&&clear&&box.x0>=-.007&&box.y0>=-.007&&box.x1<=1.007&&box.y1<=1.007;
  const area=Math.max(box.w,box.h),headH=headBox.h,headW=headBox.w;
  const hip=ndc.pelvis.in,head=ndc.head.in||ndc.face.in||ndc.crown.in||(headH>.25&&headW>.25);
  const knee=ndc.lKnee.in||ndc.rKnee.in,foot=ndc.lAnkle.in||ndc.rAnkle.in;
  const topDown=Math.abs(c.el)>70;
  let shot;
  if(!visible)shot='outside';
  else if(all)shot=wholeShot(area);
  else if(head&&(headH>=.60||headW>=.66))shot='detail';
  else if(!head)shot=hip||knee||foot?'lower':'partial';
  else if((knee||foot)&&hip&&!topDown)shot=foot?'partial':'cowboy';
  else if(hip&&!topDown)shot='upper';
  else if(headH>=.285||headW>=.38)shot='portrait';
  else if(ndc.chest.in)shot='upper';
  else shot='partial';

  // Outside limbs can project many frame widths away in a close-up. Keep
  // the unclipped box for scale, but place subjects by what is in frame.
  const detail=shot==='detail'&&headW>0;
  const anchor=detail?headBox:!all&&core.w>0?core:visibleBox;
  let xc=midX(anchor),yc=midY(detail?headBox:visibleBox);
  if(!all&&!detail&&headW>0&&ndc.chest.in)xc=clamp((midX(headBox)+ndc.chest.x)/2,0,1);
  if(!visible)xc=yc=.5;

  const rel=wrap(c.az-actor.yaw);
  const fw=new T.Vector3(0,0,1).transformDirection(rig.bones.torso.matrixWorld);
  const faceDir=new T.Vector3(0,0,1).transformDirection(rig.bones.head.matrixWorld);
  const localFace=faceDir.clone().transformDirection(inv);
  const localForward=fw.clone().transformDirection(inv);
  // Near vertical, horizontal azimuth is ill-conditioned. Inherit the
  // parent's bearing instead of amplifying a tiny tilt into a 180° flip.
  const relative=(dir,fallback)=>Math.hypot(dir.x,dir.z)<.20?fallback:wrap(c.az-Math.atan2(dir.x,dir.z)/rad);
  const relBody=relative(fw,rel),relFace=relative(faceDir,relBody);
  const faceVisible=ndc.face.in&&seesFace(cam,rig,points.face,faceDir,entries);
  return {actor,points,ndc,box,visibleBox,xc,yc,visible,all,shot,headH,area,rel,relBody,relFace,localForward,localFace,faceVisible,depth:ndc.chest.z};
 });
 const inside=actors.filter(t=>t.visible);
 return {actors,inside,shot:combinedShot(inside),cam};
}
export function frameRect(width,height,aspect,cover=false){
 const dh=cover?0:Math.min(32,Math.max(17,height*.052)),dw=cover?0:Math.min(38,Math.max(20,width*.046));
 const h=Math.min((width-2*dw)/aspect,height-2*dh),w=h*aspect;
 return {x:(width-w)/2,y:(height-h)/2,w,h,width,height};
}
export function formatAxes(c){
 return [c.az,c.el,c.distance,c.roll,c.lens].map((x,i)=>round(x,i===2?2:1));
}
