import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,addB,removeActor,mirrorPose,actorBase,usePair,pairs,cleanScene,poseHands,clone,usePose} from '../src/state.js';
import {createRig,limitFor} from '../src/rig.js';
import {poses} from '../src/poses.js';
import {fit,projectInfo} from '../src/camera.js';
import {compose} from '../src/prompt.js';
import {linkArms} from '../src/contact.js';
import {dressRig} from '../src/sculpt.js';
function project(s,shot='full'){
 const entries=s.actors.map(actor=>{const rig=createRig();rig.update(actor);return {actor,rig}});
 fit(s.cam,entries,shot);
 const info=projectInfo(s.cam,entries);const out=compose(s,info);
 return {out,info};
}
function both(){
 const s=fresh();addB(s);
 s.actors[0].tag='1.2::aria (sample)::';s.actors[1].tag='Beryl, blue coat';return s;
}
test('All pose records and pair presets roundtrip, including hand geometry',()=>{
 const s=fresh();
 for(const p of poses){
  usePose(s.actors[0],p.id);
  assert.deepEqual(cleanScene(s),s,p.id);
  const h=clone(s.actors[0].hands);mirrorPose(s.actors[0]);
  assert.equal(s.actors[0].hands.l,h.r);mirrorPose(s.actors[0]);
  assert.deepEqual(s.actors[0].hands,h);
 }
 for(const p of pairs){usePair(s,p.id);assert.deepEqual(cleanScene(s),s,p.id)}
});
test('Camera-aware addition offsets B from A in every cardinal direction and leaves a single original',()=>{
 for(const az of [0,90,-90,180,45,-25])for(const el of [0,90,60,-60])for(const roll of [0,30,-90]){
  const s=fresh();Object.assign(s.cam,{az,el,roll});s.actors[0].tag='Original';
  addB(s);assert.equal(s.actors[0].tag,'Original');assert.equal(s.actors.length,2);
  const {info}=project(s);
  const [a,b]=info.actors;assert.ok(Math.hypot(a.xc-b.xc,a.yc-b.yc)>.06,JSON.stringify([az,el,roll]));
  removeActor(s,1);assert.equal(s.actors.length,1);assert.equal(s.actors[0].tag,'Original');
 }
});
test('Adding B while locked leaves A in place and respects the scene limits',()=>{
 for(const az of [-180,-95,-44,0,55,90,177])for(const x of [-5,0,5])for(const z of [-5,0,5]){
  const s=fresh();s.cam.az=az;s.actors[0].x=x;s.actors[0].z=z;const old=clone(s.actors[0]);addB(s,true);
  assert.deepEqual(old,s.actors[0]);assert.deepEqual(cleanScene(s),s);
  assert.ok(Math.hypot(x-s.actors[1].x,z-s.actors[1].z)>.5);
 }
});
test('Manual interactions preserve positions, select anatomical sides, and assign the correct NAI roles',()=>{
 for(const type of ['hold','highfive','shoulder'])for(const src of ['A','B']){
  const s=both(),original=clone(s);const res=linkArms(s,type,src);assert.equal(res.ok,true);
  assert.deepEqual(cleanScene(s),s);assert.deepEqual(s.cam,original.cam);
  for(const [i,a] of s.actors.entries()){
   for(const key of ['x','y','z','yaw','scale','pose','tag','id','kind'])assert.equal(a[key],original.actors[i][key]);
   for(const [k,q] of Object.entries(a.j)){
    q.forEach((v,axis)=>{const [min,max]=limitFor(k,axis);assert.ok(v>=min&&v<=max)});
    if(!/Shoulder|Elbow|Wrist/.test(k))assert.deepEqual(q,original.actors[i].j[k]);
   }
  }
  const {out,info}=project(s);
  assert.doesNotMatch(out.camera,/Beryl|aria|holding hands|hand on another/);
  if(type==='shoulder'){
   assert.match(src==='A'?out.a:out.b,/source#hand on another's shoulder/);
   assert.match(src==='A'?out.b:out.a,/target#hand on another's shoulder/);
   assert.match(out.base,src==='A'?/aria rests the left hand on Beryl's right shoulder/:/Beryl rests the right hand on aria's left shoulder/);
  }else{
   assert.match(out.a,/mutual#/);assert.match(out.b,/mutual#/);
   assert.match(out.base,/aria's left hand (?:meets|holds) Beryl's right hand/);
   const [a,b]=info.actors;assert.ok(a.points.lHand.distanceTo(b.points.rHand)<.08);
  }
  s.actors[0].x-=2;assert.equal(project(s).out.link,'');
 }
 const s=both();s.actors[1].x=4;const original=clone(s);
 assert.equal(linkArms(s,'hold').ok,false);assert.deepEqual(s,original);
});
test('Hand selection changes actual geometry, keeps the same mesh, survives a mirror and respects the crop',()=>{
 const s=fresh();s.actors[0]=actorBase('A','stand');s.cam.az=0;s.cam.el=0;
 const a=s.actors[0],rig=createRig();const refresh=dressRig(rig,'A');
 rig.update(a);
 const wrist=rig.bones.lWrist.children.find(o=>o.isMesh),geo=new Set();
 for(const [shape,word] of Object.entries({relax:'standing',open:'open hand',fist:'clenched hand',point:'pointing',peace:'peace sign'})){
  a.hands.l=shape;refresh(a);
  assert.equal(wrist,rig.bones.lWrist.children.find(o=>o.isMesh));geo.add(wrist.geometry);
  assert.ok(project(s).out.a.includes(word));assert.ok(!project(s,'detail').out.a.includes(word));
  assert.equal(wrist.userData.actorId,'A');
 }
 assert.equal(geo.size,5);
 mirrorPose(a);assert.equal(a.hands.r,'peace');assert.match(project(s).out.a,/right hand forms a V sign/);
});
test('Preset hand gestures do not persist after changing hand shape, and non-names are excluded from shared prose',()=>{
 const s=both();s.actors[0].tag='blue eyes';s.actors[1].tag='red hair, white suit';
 const {out}=project(s);assert.match(out.base,/Character 1/);assert.doesNotMatch(out.base,/blue eyes|red hair/);
 usePair(s,'highfive');assert.equal(project(s).out.link,'high five');
 s.actors[0].hands.r='fist';assert.equal(project(s).out.link,'');
 usePose(s.actors[0],'wave');s.actors[0].hands.r='peace';assert.doesNotMatch(project(s).out.a,/waving/);
});
