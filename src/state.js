import * as T from 'three';
import {createRig,joints,solveTarget,rad,flipped,limitFor,clamp,round,wrap} from './rig.js';
import {poses} from './poses.js';
import {frustumPoses} from './frustum-poses.js';
import {emptyDeck,cleanDeck} from './deck.js';
const allPoses=poses.concat(frustumPoses);
import {makeCamera,ratios,basis} from './camera.js';
export const clone=s=>JSON.parse(JSON.stringify(s));
export const poseBy=id=>allPoses.find(p=>p.id===id)||poses[0];
export const handTypes={relax:'放松',open:'张掌',fist:'握拳',point:'指向',peace:'V 字'};
export function poseHands(name){
 if(name.startsWith("moss_")&&poseBy(name).hands)return {...poseBy(name).hands};
 if(['punch','guard','archer','run'].includes(name))return {l:'fist',r:'fist'};
 if(['open','armsup','spin'].includes(name))return {l:'open',r:'open'};
 if(['wave','reach'].includes(name))return {l:'relax',r:'open'};
 return {l:'relax',r:'relax'};
}
export const actorBase=(id='A',pose='casual')=>{
 const p=poseBy(pose);
 return {id,kind:'girl',tag:'',x:0,y:p.y||0,z:0,scale:1,yaw:0,pose:p.id,hands:poseHands(p.id),j:clone(p.j),edited:[],mirror:false};
};
export const defaultOpts=()=>({
 mode:'smart',strength:1,incShot:true,incAz:true,incEl:true,incRoll:true,incLens:true,
 position:true,depth:'',composition:'',motion:'',style:'',custom:'',format:'clean'
});
export const fresh=()=>({version:1,actors:[actorBase()],cam:makeCamera(),options:defaultOpts(),pair:'',contact:null,deck:emptyDeck()});
export function usePose(a,id){
 const p=poseBy(id);a.pose=p.id;a.hands=poseHands(p.id);a.j=clone(p.j);a.y=p.y||0;a.edited=[];a.mirror=false;
}
export function mirrorPose(a){
 a.j=flipped(a.j);a.mirror=!a.mirror;
 if(a.hands)a.hands={l:a.hands.r,r:a.hands.l};
 a.edited=a.edited.map(k=>/^[lr][A-Z]/.test(k)?(k[0]==='l'?'r':'l')+k.slice(1):k);
}
export function addB(s,keepPosition=false){
 if(s.actors.length>=2)return;
 const a=s.actors[0],b=actorBase('B','stand');
 const {right,up}=basis(s.cam);
 // Spread across the image, even after orbiting to a side or overhead view.
 let axis=right.clone();axis.y=0;
 if(axis.length()<.33){axis=up.clone();axis.y=0}
 axis.normalize();
 const natural=new T.Vector3(Math.cos(a.yaw*rad),0,-Math.sin(a.yaw*rad));
 if(Math.abs(natural.dot(axis))>.76)axis.copy(natural.multiplyScalar(Math.sign(natural.dot(axis))));
 const space=.405*(1+a.scale);
 const margin=(sign)=>Math.min(...['x','z'].map(k=>Math.abs(axis[k])<.00001?Infinity:(5-Math.sign(axis[k]*sign)*a[k])/Math.abs(axis[k])));
 if(keepPosition){
  if(margin(1)<space&&margin(-1)>margin(1))axis.negate();
  for(const k of ['x','z'])b[k]=clamp(a[k]+axis[k]*space,-5,5);
  if(Math.hypot(b.x-a.x,b.z-a.z)<.55){b.x=a.x-Math.sign(a.x||1)*space;b.z=a.z}
 }else for(const k of ['x','z']){
  const delta=axis[k]*space*.5,mid=clamp(a[k],-5+Math.abs(delta),5-Math.abs(delta));
  a[k]=mid-delta;b[k]=mid+delta;
 }
 b.yaw=a.yaw;
 s.actors.push(b);s.pair='';s.contact=null;
}
export function removeActor(s,n,keepPosition=false){
 if(s.actors.length!==2)return;
 s.actors.splice(n,1);
 if(s.deck){s.deck.items=s.deck.items.filter(p=>p[1]!==['a','b'][n]).map(p=>p[1]==='b'?[p[0],'a',p[2],p[3]]:p)}
 const a=s.actors[0];a.id='A';if(!keepPosition){a.x=0;a.z=0}
 s.pair='';s.contact=null;
}
export const pairs=[
 ['parallel','并肩站立','side-by-side','casual','stand'],
 ['face','面对面','face-to-face','stand','stand'],
 ['back','背靠背','back-to-back','fold','stand'],
 ['hold','牵手','holding hands','stand','stand'],
 ['highfive','击掌','high five','stand','stand'],
 ['shoulder','手搭肩','hand on another\'s shoulder','stand','stand'],
 ['hug','拥抱','hug','stand','stand'],
 ['walk','同行','walking together','walk','walk'],
 ['sit','并排坐','sitting side by side','sit','sit'],
 ['talk','一坐一立','', 'sit','stand'],
 ['chase','追逐','chasing','run','run'],
 ['mirror','对向伸手','reaching towards another','reach','reach'],
].map(([id,name,tag,p1,p2])=>({id,name,tag,p1,p2,group:'双人'}));
export function pairActors(id){
 const p=pairs.find(q=>q.id===id)||pairs[0];
 const a=actorBase('A',p.p1),b=actorBase('B',p.p2);
 function put(x,ya=0,yb=0,z=0){
  a.x=-x;b.x=x;a.yaw=ya;b.yaw=yb;a.z=z;b.z=-z;
 }
 const temp=createRig();
 function palm(actor,s,at,dir,pole) {
  const wrist=s+'Wrist',dv=new T.Vector3(...dir).normalize();
  const target=new T.Vector3(...at).addScaledVector(dv,-.084);
  temp.update(actor);
  solveTarget(actor,temp,wrist,target,new T.Vector3(...pole),false);
  const old=temp.bones[s+'Elbow'].getWorldQuaternion(new T.Quaternion());
  const dq=dv.applyQuaternion(old.invert());
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),dq);
  const e=new T.Euler().setFromQuaternion(q,'XYZ');
  actor.j[wrist]=[e.x,e.y,e.z].map(v=>round(v/rad,2));
 }
 put(.37,7,-7);
 if(id==='face'){put(.41,88,-88);a.j.head=[5,0,3];b.j.head=[-4,0,0];}
 if(id==='back'){put(.118,-90,90);a.j.head=[-5,-23,0];b.j.head=[9,14,-5];}
 if(id==='hold'){
  put(.382,3,-3);a.j.head=[0,18,0];b.j.head=[0,-19,6];
  palm(a,'l',[-.019,.812,.112],[.5,-1,.1],[-.12,1.06,-.18]);
  palm(b,'r',[.019,.812,.112],[-.5,-1,.1],[.12,1.06,-.18]);
 }
 if(id==='highfive'){
  put(.443,73,-73);a.hands.r=b.hands.l='open';
  a.j.head=[-6,-8,0];b.j.head=[-6,8,0];
  palm(a,'r',[-.019,1.654,.204],[.12,1,0],[-.22,1.16,.42]);
  palm(b,'l',[.019,1.654,.204],[-.12,1,0],[.22,1.16,.42]);
 }
 if(id==='shoulder'){
  put(.326,22,-8);a.j.head=[1,6,-3];b.j.head=[2,-24,2];
  palm(a,'l',[.18,1.435,.012],[.75,-.12,.28],[0,1.21,-.30]);
 }
 if(id==='hug'){
  put(.135,90,-90,.058);a.j.head=[4,-18,-6];b.j.head=[0,-9,-4];
  for(const [q,d] of [[a,1],[b,-1]]){
   palm(q,'l',[.237*d,1.30,-.076*d],[.23,-.16,1].map((v,i)=>i===1?v:v*d),[.105*d,1.27,-.45*d]);
   palm(q,'r',[.222*d,1.105,.070*d],[.32,-.12,-1].map((v,i)=>i===1?v:v*d),[.1*d,1.03,.49*d]);
  }
 }
 if(id==='walk'){put(.326,0,0,.07);mirrorPose(b);a.j.head=[0,28,0];b.j.head=[1,-25,0];}
 if(id==='sit'){put(.276,3,-4);a.j.head=[1,22,0];b.j.head=[0,-33,6];}
 if(id==='talk'){put(.38,38,-63,.15);a.j.head=[-24,23,-4];b.j.head=[27,-9,0];}
 if(id==='chase'){put(.53,67,67,-.35);mirrorPose(b);}
 if(id==='mirror'){put(.707,68,-68);mirrorPose(b);}
 return [a,b];
}
export function usePair(s,id){
 const actors=pairActors(id);
 actors.forEach((a,n)=>{if(s.actors[n]){a.tag=s.actors[n].tag;a.kind=s.actors[n].kind;}});
 s.actors=actors;s.pair=id;s.contact=null;
}
const text=(s,n=300)=>typeof s==='string'?s.replace(/[\u0000-\u001F]/g,' ').trim().slice(0,n):'';
const safe=(n,lo,hi,fallback=0)=>Number.isFinite(n)?clamp(n,lo,hi):fallback;
const choice=(n,list,f)=>list.includes(n)?n:f;
export function cleanActor(o,id){
 if(!o||typeof o!=='object'||!o.j||typeof o.j!=='object')throw Error('人偶骨架信息无效');
 const a=actorBase(id,poseBy(o.pose).id);
 a.tag=text(o.tag,180);a.kind=choice(o.kind,['girl','boy','person'],'girl');a.x=safe(o.x,-5,5);a.y=safe(o.y,-1.8,4);a.z=safe(o.z,-5,5);a.scale=safe(o.scale,.55,1.45,1);a.yaw=safe(o.yaw,-180,180);
 a.mirror=o.mirror===true;
 for(const k of ['l','r'])a.hands[k]=choice(o.hands?.[k],Object.keys(handTypes),a.hands[k]);
 a.edited=Array.isArray(o.edited)?Array.from(new Set(o.edited.filter(k=>Object.hasOwn(joints,k)))):[];
 a.j={};
 for(const k in joints)if(Array.isArray(o.j[k]))a.j[k]=[0,1,2].map(i=>safe(o.j[k][i],...limitFor(k,i)));
 return a;
}
export const extraProof={
 'shallow depth of field':'短语','rule of thirds':'补写','dynamic angle':'短语','cinematic lighting':'短语',
 'rim lighting':'短语','volumetric lighting':'短语'
};
export const extraOpts={
 depth:[['','不添加'],['depth of field','景深'],['shallow depth of field','浅景深'],['blurry background','背景虚化'],['blurry foreground','前景虚化'],['bokeh','散景光斑'],['soft focus','柔焦']],
 composition:[['','自动 / 无附加'],['foreshortening','透视缩短'],['perspective','透视感'],['forced perspective','强制透视'],['negative space','留白'],['symmetry','对称构图'],['vanishing point','消失点'],['rule of thirds','三分构图']],
 motion:[['','不添加'],['motion blur','动态模糊'],['speed lines','速度线'],['dynamic angle','动态视角'],['POV','第一人称']],
 style:[['','不添加'],['cinematic lighting','电影布光'],['rim lighting','轮廓光'],['backlighting','逆光'],['volumetric lighting','体积光'],['film grain','胶片颗粒'],['painterly','绘画感']]
};
export function cleanScene(o){
 if(!o||o.version!==1||!o.cam||!Array.isArray(o.actors)||![1,2].includes(o.actors.length))throw Error('请选择由 NAI 取景台保存的场景 JSON');
 const s=fresh(),c=o.cam;
 s.deck=cleanDeck(o.deck);
 s.actors=o.actors.map((a,i)=>cleanActor(a,i===0?'A':'B'));
 s.cam.az=safe(c.az,-180,180);s.cam.el=safe(c.el,-90,90);s.cam.roll=safe(c.roll,-180,180);
 s.cam.lens=safe(c.lens,14,135,50);s.cam.distance=safe(c.distance,.20,45,3.3);
 s.cam.aspect=choice(c.aspect,Object.keys(ratios),'3:4');
 if(Array.isArray(c.target))s.cam.target=s.cam.target.map((v,i)=>safe(c.target[i],-50,50,v));
 s.pair=s.actors.length===2?choice(o.pair,pairs.map(p=>p.id),''):'';
 if(s.actors.length===2&&!s.pair&&o.contact&&['hold','highfive','shoulder'].includes(o.contact.type)&&['A','B'].includes(o.contact.source)&&['l','r'].includes(o.contact.a)&&['l','r'].includes(o.contact.b)){
  const {type,source,a,b}=o.contact;s.contact={type,source,a,b};
 }
 if(o.options){
  const x=o.options;
  s.options.mode=choice(x.mode,['smart','tags','precise'],'smart');
  for(const k in s.options)if(typeof s.options[k]==='boolean')s.options[k]=typeof x[k]==='boolean'?x[k]:s.options[k];
  s.options.strength=safe(x.strength,.5,2,1);
  for(const k in extraOpts)s.options[k]=choice(x[k],extraOpts[k].map(p=>p[0]),'');
  s.options.custom=text(x.custom,500);
 }
 return s;
}
