// Run with node test/camera.mjs from NAI-Viewfinder. No browser or GPU required.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import {
  aspectOf,basis,cameraPresets,fit,frameRect,makeCamera,pan,projectInfo,
  ratios,shotBtns,updateCamera,viewIndex
} from '../src/camera.js';
import {createRig} from '../src/rig.js';
import {dressRig} from '../src/sculpt.js';
import {actorBase,pairActors,pairs} from '../src/state.js';
import {poses} from '../src/poses.js';

const camera=overrides=>({...makeCamera(),az:0,el:0,...overrides});
const rigFor=actor=>{
  const rig=createRig();
  rig.update(actor);
  return {actor,rig};
};
const solo=(pose='stand')=>[rigFor(actorBase('A',pose))];
const duo=pose=>pairActors(pose).map(rigFor);
const fitted=(c,entries,shot='full',focus=null)=>{
  fit(c,entries,shot,focus);
  return projectInfo(c,entries);
};
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

test('camera axes, roll, pan and inset preview match the exported frame',()=>{
  assert.deepEqual(ratios['9:16'],[864,1536]);
  assert.deepEqual(ratios['16:9'],[1536,864]);
  for(const [aspect,[w,h]] of Object.entries(ratios))near(w/h,aspectOf({aspect}));
  for(const [az,index,sign] of [[0,0,0],[90,2,1],[-90,6,-1],[180,4,0]]){
    assert.equal(viewIndex(az),index);
    near(basis(camera({az})).back.x,sign);
  }
  for(const el of [-90,-42,0,42,90]){
    const {back,up,right}=basis(camera({el,az:27,roll:31}));
    near(back.y,Math.sin(el*Math.PI/180));
    near(up.dot(right),0); near(right.clone().cross(up).dot(back),1);
  }
  const c=camera({roll:30,aspect:'9:16'}),entries=solo();
  const {ndc}=fitted(c,entries).actors[0];
  assert.ok(ndc.head.x>ndc.pelvis.x&&ndc.head.y<ndc.pelvis.y);
  const rect=frameRect(943,704,aspectOf(c)),cam=new T.PerspectiveCamera();
  const {actors}=projectInfo(c,entries,cam);
  updateCamera(cam,c,rect);
  const p=actors[0].points.chest.clone().project(cam);
  near((1+p.x)*rect.width/2,rect.x+actors[0].ndc.chest.x*rect.w);
  near((1-p.y)*rect.height/2,rect.y+actors[0].ndc.chest.y*rect.h);
  const oldTarget=new T.Vector3().fromArray(c.target);
  pan(c,20,-13,rect.h);
  oldTarget.project(updateCamera(cam,c));
  near(oldTarget.x*rect.w/2,20); near(-oldTarget.y*rect.h/2,-13);
});

test('the standing subject stays centered from a face crop through a distant shot',()=>{
  const entries=solo();
  for(const aspect of Object.keys(ratios)){
    const c=camera({aspect});
    let last=0;
    for(const shot of [...shotBtns,'vast']){
      const info=fitted(c,entries,shot);
      assert.equal(info.shot,shot,aspect+' '+shot);
      assert.ok(c.distance>last);
      last=c.distance;
      near(info.actors[0].xc,.5,.04); near(info.actors[0].yc,.5,.07);
    }
  }
  const v=fitted(camera(),solo('casual'),'detail').actors[0];
  near(v.xc,.5,.04); near(v.yc,.5,.04);
  const lower=projectInfo(camera({target:[0,.35,0],distance:1}),entries);
  assert.equal(lower.shot,'lower');
});

test('actor IDs stay stable when screen order reverses or one leaves the frame',()=>{
  const entries=duo('parallel');
  for(const [az,roll,order] of [[0,0,true],[180,0,false],[0,180,false]]){
    const [a,b]=fitted(camera({az,roll}),entries).actors;
    assert.equal(a.actor.id,'A'); assert.equal(b.actor.id,'B');
    assert.equal(a.xc<b.xc,order);
  }
  for(const az of [-90,90]){
    const [a,b]=fitted(camera({az}),entries).actors;
    assert.equal(a.depth<b.depth,az<0);
  }
  for(const [pose,az,el,aspect] of [['talk',-28,-32,'3:4'],['sit',45,-62,'16:9']]){
    const [a,b]=fitted(camera({az,el,aspect}),duo(pose),'detail').actors;
    assert.ok(a.ndc.face.x<b.ndc.face.x&&a.xc<b.xc);
  }
  for(const id of ['A','B']){
    const c=camera();
    const info=fitted(c,entries,'detail',id);
    assert.deepEqual(info.inside.map(v=>v.actor.id),[id]);
    assert.equal(info.shot,'detail');
    const mixed=fitted(c,entries,'upper',id);
    assert.equal(mixed.shot,projectInfo(c,[...entries].reverse()).shot);
  }
  for(const [distance,shot] of [[3.4,'full'],[6,'wide'],[16,'vast']]){
    const info=projectInfo(camera({distance}),entries);
    assert.equal(info.shot,shot);
    assert.ok(info.actors.every(v=>v.shot===shot));
  }
});

test('torso, head and root bearings are independent, with vertical fallback',()=>{
  const a=actorBase('A','stand');
  a.yaw=30;a.j.torso=[0,40,0];a.j.neck=[0,10,0];a.j.head=[0,15,0];
  const v=fitted(camera({az:80}),[rigFor(a)]).actors[0];
  near(v.rel,50);near(v.relBody,10);near(v.relFace,-15);
  assert.ok(v.localForward.x<0&&v.localFace.x>0);
  a.j={pelvis:[0,180,0]};
  near(fitted(camera(),[rigFor(a)]).actors[0].relBody,150);
  for(const angle of [-91,-90,-89,89,90,91]){
    a.j={pelvis:[angle,0,0]};
    const x=fitted(camera({az:85}),[rigFor(a)]).actors[0];
    near(x.relBody,55);near(x.relFace,55);
  }
});

test('back of head, overhead, intervening bodies and camera near-plane cases',()=>{
  for(const [pose,az,el,visible] of [
    ['stand',0,0,true],['stand',90,0,true],['stand',180,0,false],
    ['stand',0,90,false],['stand',0,-90,false],['lie',0,0,false]
  ]){
    const info=fitted(camera({az,el}),solo(pose),'detail');
    assert.equal(info.actors[0].faceVisible,visible);
  }
  const b=actorBase('B','stand');b.z=.45;
  const [rear,front]=fitted(camera(),[...solo(),rigFor(b)]).actors;
  assert.ok(rear.ndc.face.in&&!rear.faceVisible&&front.faceVisible);
  const entries=solo(),p=entries[0].rig.points().pelvis;
  for(const offset of [0,.005,.018,.05,-.1,-2]){
    const c=camera({target:[p.x,p.y,p.z+offset-.2],distance:.2});
    const v=projectInfo(c,entries).actors[0];
    assert.ok([...Object.values(v.box),...Object.values(v.visibleBox),v.xc,v.yc].every(Number.isFinite));
    if(offset===-2)assert.equal(v.shot,'outside');
  }
});

test('the rendered chin and toes stay inside the requested margin',()=>{
  const rig=createRig(),p=new T.Vector3();
  dressRig(rig,'A');
  for(const [pose,shot,aspect,lens,az,el,margin] of [
    ['run','full','9:16',14,180,0,.845],
    ['casual','full','9:16',14,-28,-32,.845],
    ['stand','detail','16:9',135,25,42,.91],
    ['side','detail','9:16',14,135,15,.91]
  ]){
    const actor=actorBase('A',pose);
    rig.update(actor);
    const {cam}=fitted(camera({aspect,lens,az,el}),[{actor,rig}],shot);
    let extent=0;
    rig.root.traverse(mesh=>{
      if(!mesh.isMesh||shot==='detail'&&mesh.userData.joint!=='head')return;
      const vertices=mesh.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        p.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).project(cam);
        assert.ok(p.z>=-1&&p.z<=1);
        extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y));
      }
    });
    assert.ok(extent>.7&&extent<=margin+1e-8);
  }
});

test('all presets, 12 camera angles, four aspects, three lenses and six crops',()=>{
  const subjects=[...poses.map(p=>solo(p.id)),...pairs.map(p=>duo(p.id))];
  const cam=new T.PerspectiveCamera();
  for(const entries of subjects)for(const [, ,az,el,roll] of cameraPresets){
    for(const aspect of ['3:4','9:16','16:9','21:9'])for(const lens of [14,50,135]){
      const c=camera({az,el,roll,aspect,lens});
      for(const shot of shotBtns){
        fit(c,entries,shot);
        const info=projectInfo(c,entries,cam);
        assert.equal(info.inside.length,entries.length);
        assert.ok(c.distance>=.2&&c.distance<=45);
        for(const [i,v] of info.actors.entries()){
          assert.ok(v.xc>=0&&v.xc<=1&&v.yc>=0&&v.yc<=1);
          if(shot==='full'||shot==='wide')assert.ok(v.all);
          for(const {center,r} of entries[i].rig.samples()){
            assert.ok(center.distanceToSquared(cam.position)>=(r+cam.near)**2-1e-10);
          }
        }
      }
    }
  }
});
