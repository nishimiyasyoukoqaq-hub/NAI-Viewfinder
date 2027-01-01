import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actorBase,fresh,mirrorPose,usePair} from '../src/state.js';
import {createRig} from '../src/rig.js';
import {fit,projectInfo} from '../src/camera.js';
import {poses} from '../src/poses.js';
import {compose} from '../src/prompt.js';

function single(id='stand',cam={},options={}){
 const s=fresh();
 s.actors[0]=actorBase('A',id);
 Object.assign(s.cam,{az:0,el:0,roll:0},cam);
 Object.assign(s.options,options);
 return s;
}
function pair(id){
 const s=single();
 usePair(s,id);
 s.actors[0].tag='Aria (example)';
 s.actors[1].tag='Beryl (example)';
 s.actors[1].kind='boy';
 return s;
}
function project(s,kind='full',focus=null){
 const entries=s.actors.map(actor=>{
  const rig=createRig();
  rig.update(actor);
  return {actor,rig};
 });
 if(kind)fit(s.cam,entries,kind,focus);
 return projectInfo(s.cam,entries);
}
const output=(s,...args)=>compose(s,project(s,...args));
function edit(actor,changes){
 Object.assign(actor.j,changes);
 actor.edited=Object.keys(changes);
}

test('Camera azimuth follows torso except in a head close-up',()=>{
 const s=single();
 edit(s.actors[0],{torso:[0,90,0],neck:[0,-15,0],head:[0,-75,0]});
 const full=output(s);
 assert.match(full.camera,/from side/);
 assert.match(full.label,/右侧/);
 assert.match(full.camera,/subject's right/);
 assert.match(full.a,/body faces the right edge/);
 const detail=output(s,'detail');
 assert.match(detail.camera,/close-up, straight-on/);
 assert.match(detail.label,/正面/);
 assert.doesNotMatch(detail.camera,/from side|subject's right/);
 assert.doesNotMatch(detail.full,/twisted torso|standing/);
});

test('Anatomical sides stay fixed when the frame rolls',()=>{
 const s=single('stand',{az:90});
 const a=output(s);
 assert.match(a.camera,/subject's left/);
 assert.match(a.a,/body faces the left edge/);
 s.cam.roll=180;
 const b=output(s);
 assert.match(b.camera,/subject's left/);
 assert.match(b.a,/body faces the right edge/);
 s.cam.roll=90;
 assert.match(output(s,'detail').a,/head faces the top edge/);
 s.cam.az=-90;
 assert.match(output(s,'detail').a,/head faces the bottom edge/);
});

test('Exact zero, half turn, vertical views, signed pitch and roll',()=>{
 const s=single('stand',{}, {mode:'precise'});
 const zero=output(s);
 assert.match(zero.camera,/Front view at 0 degrees/);
 assert.match(zero.camera,/Level camera at 0 degrees/);
 assert.match(zero.camera,/Roll 0 degrees/);
 assert.doesNotMatch(zero.camera,/clockwise|subject's (?:left|right)/i);
 for(const sign of [-1,1]){
  s.cam.az=s.cam.roll=180*sign;
  const rear=output(s,'detail');
  assert.match(rear.camera,/Rear view at 180 degrees/);
  assert.match(rear.camera,/upside-down/);
  assert.match(rear.camera,/Roll 180 degrees/);
  assert.doesNotMatch(rear.camera,/subject's (?:left|right)|clockwise|face fills/i);
  Object.assign(s.cam,{az:22.5*sign,el:32.5*sign,roll:15.5*sign});
  const angled=output(s);
  assert.match(angled.camera,/22\.5 degrees/);
  assert.match(angled.camera,sign>0?/32\.5 degrees down/:/32\.5 degrees up/);
  assert.match(angled.camera,sign>0?/Clockwise roll of 15\.5 degrees/:/Counterclockwise roll of 15\.5 degrees/);
  s.cam.el=90*sign;
  const vertical=output(s);
  assert.match(vertical.camera,sign>0?/bird's eye view/:/worm's eye view/);
  assert.match(vertical.camera,sign>0?/camera looks straight down at 90 degrees/:/camera looks straight up at 90 degrees/);
  assert.doesNotMatch(vertical.camera,/subject's (?:left|right)|from side|straight-on|from behind/);
  s.cam.el=0;
 }
});

test('A visible head marker alone never implies a visible face',()=>{
 const s=single();
 const info=project(s,'detail');
 assert.equal(info.shot,'detail');
 assert.match(compose(s,info).camera,/face fills the frame/);
 info.actors[0].faceVisible=false;
 assert.doesNotMatch(compose(s,info).camera,/face fills/);
 s.cam.az=180;
 assert.doesNotMatch(output(s,'detail').camera,/face fills/);
 assert.doesNotMatch(output(single('shy'),'detail').camera,/face fills/);
 assert.doesNotMatch(output(single('shy',{az:180}),'detail').full,/\bface\b/);
});

test('One actor in shot keeps the original role slot and only that identity',()=>{
 const s=pair('hold');
 s.actors[0].x=-2;s.actors[1].x=2;
 for(const focus of ['A','B']){
  const onlyB=focus==='B',info=project(s,'full',focus),o=compose(s,info);
  assert.deepEqual(info.inside.map(t=>t.actor.id),[focus]);
  assert.equal(o[onlyB?'a':'b'],'');
  assert.match(o[onlyB?'b':'a'],onlyB?/boy, Beryl/:/girl, Aria/);
  assert.match(o.full,onlyB?/1boy, solo, Beryl/:/1girl, solo, Aria/);
  assert.doesNotMatch(o.full+' '+o.base,onlyB?/girl|Aria/:/boy|Beryl/);
  assert.doesNotMatch(o.full+' '+o.base,/holding hands|Character|closer|duo|2girls/);
  assert.equal(o.link,'');
 }
 s.cam.target[0]=20;
 const outside=output(s,null);
 assert.equal(outside.shot,'画外');
 assert.equal(outside.a+outside.b+outside.link,'');
 assert.equal(outside.full,outside.camera);
 assert.equal(outside.base,outside.camera);
});

test('Duo position and depth follow projected coordinates without relabeling A/B',()=>{
 const s=pair('hold');
 const front=output(s);
 assert.match(front.base,/Aria is on the left and Beryl is on the right/);
 assert.doesNotMatch(front.base,/\(example\)/);
 s.cam.az=180;
 const back=output(s);
 assert.match(back.base,/Beryl is on the left and Aria is on the right/);
 assert.match(back.a,/girl, Aria \(example\)/);
 assert.match(back.b,/boy, Beryl \(example\)/);
 s.cam.az=90;
 assert.match(output(s).base,/Beryl is closer/);
 s.cam.az=-90;
 assert.match(output(s).base,/Aria is closer/);
 s.cam.roll=90;s.cam.az=0;
 assert.match(output(s).base,/Aria is higher/);
 s.options.position=false;
 assert.doesNotMatch(output(s).base,/ is higher| is closer| is on the/);
});

test('Paired contact requires visible, nearby effectors at the current scale',()=>{
 for(const [id,tag] of Object.entries({
  hold:'holding hands',highfive:'high five',shoulder:"hand on another's shoulder",hug:'hug',mirror:'reaching towards another'
 })){
  const s=pair(id);
  const normal=output(s);
  assert.equal(normal.link,tag,id);
  assert.ok(normal.base.includes(tag),id);
  if(id==='shoulder'){
   assert.match(normal.a,/source#hand on another's shoulder/);
   assert.match(normal.b,/target#hand on another's shoulder/);
  }
  if(id==='hold')assert.match(normal.a,/mutual#holding hands/);
  const info=project(s);
  for(const v of info.inside)for(const k of ['lHand','rHand'])v.ndc[k].in=false;
  assert.equal(compose(s,info).link,'',id+' cropped');
  s.actors[1].x+=2;
  const far=output(s);
  assert.equal(far.link,'',id+' separated');
  assert.doesNotMatch([far.base,far.a,far.b,far.full].join(' '),/mutual#|source#|target#|holding hands|high five|another's shoulder|hug|embrace|reach toward each other/);
 }
 const s=pair('hold');
 edit(s.actors[0],{lShoulder:[-170,0,0],lElbow:[0,0,0]});
 assert.equal(output(s).link,'');
});

test('Noncontact presets describe compatible body positions',()=>{
 for(const [id,expected] of Object.entries({parallel:'side-by-side',face:'face-to-face',back:'back-to-back',walk:'side-by-side',sit:'side-by-side',chase:'chasing'})){
  const s=pair(id);
  assert.equal(output(s).link,expected,id);
 }
 const s=pair('talk');
 assert.match(output(s).base,/Aria sits beside Beryl/);
 s.actors[0]=actorBase('A','stand');
 assert.doesNotMatch(output(s).base,/sits beside/);
 const face=pair('face');
 face.cam.az=25;
 const view=output(face);
 assert.match(view.a,/right edge/);
 assert.match(view.b,/left edge/);
 assert.doesNotMatch(view.camera,/right edge|left edge|profile|Aria|Beryl/);
});

test('Every preset respects tight crops in both tags and notes',()=>{
 const stale=/standing|sitting|squatting|kneeling|\blegs?\b|\bknees?\b|feet|foot|hip\b|hips\b|lunging|walking|running|bowing|jumping|high kick|seiza|leaning|hand on ground|lower part/i;
 let covered=0;
 for(const preset of poses){
  for(const az of [0,90,180]){
   const s=single(preset.id,{az});
   for(const kind of ['detail','portrait']){
    const info=project(s,kind),o=compose(s,info);
    if(info.shot!=='detail'&&info.shot!=='portrait')continue;
    ++covered;
    assert.doesNotMatch(o.full+' '+o.a,stale,preset.id+' '+az+' '+kind);
    assert.doesNotMatch(o.camera,/girl|boy|standing|kneeling|hip\b|looking up|looking down|covering face/i);
    if(!info.actors[0].faceVisible)assert.doesNotMatch(o.full,/face fills|profile/);
   }
  }
 }
 assert.ok(covered>poses.length*3);
 for(const kind of ['detail','portrait','upper'])assert.doesNotMatch(output(single(),kind).full,/lower|standing/);
});

test('Leg, arm and trunk edits remove stale instructions, including close-up notes',()=>{
 for(const pose of ['squat','lunge','kick','walk','kneel','hug']){
  const s=single(pose);
  edit(s.actors[0],{lHip:[-35,3,8],lKnee:[75,0,0]});
  const full=output(s);
  assert.doesNotMatch(full.a,/squatting|lunging|high kick|walking|hugging own legs/);
  assert.match(full.a,/left knee bends/);
  assert.doesNotMatch(output(s,'detail').full,/standing|kneeling|knee|foot|legs?/);
 }
 for(const pose of ['casual','guard','fold','archer']){
  const s=single(pose);
  edit(s.actors[0],{lShoulder:[-160,0,7],lElbow:[-4,0,0],lWrist:[0,0,0]});
  const full=output(s);
  assert.match(full.a,/arm up/);
  assert.doesNotMatch(full.a,/hip|crossed arms|hands up|fighting stance|drawing bow/);
  assert.doesNotMatch(output(s,'detail').full,/arm up|hand is above|hip|knee/);
 }
 const bow=single('bow');
 edit(bow.actors[0],{torso:[-40,0,0]});
 assert.doesNotMatch(output(bow).full,/bowing|leaning forward/);
 assert.match(output(bow).full,/leaning back/);
 const mirror=single('casual');
 assert.match(output(mirror).a,/left hand rests/);
 mirrorPose(mirror.actors[0]);
 assert.match(output(mirror).a,/right hand rests/);
});

test('Neck and head rotations combine before reporting turns and tilt',()=>{
 const s=single('stand',{}, {mode:'precise'});
 const a=s.actors[0];
 edit(a,{neck:[0,20,0],head:[0,15,0]});
 const detail=output(s,'detail');
 assert.match(detail.a,/turns 35 degrees to the subject's left/);
 assert.match(detail.camera,/35 degrees from the front toward the subject's right/);
 edit(a,{neck:[20,0,0],head:[10,0,0]});
 assert.match(output(s).a,/head down,[\s\S]*30 degrees down/);
 edit(a,{neck:[0,0,-10],head:[0,0,-20]});
 assert.match(output(s).a,/tilts 30 degrees toward the left shoulder/);
 edit(a,{neck:[0,-35,0],head:[0,35,0]});
 assert.doesNotMatch(output(s).a,/turns|head tilt/);
});

test('Camera-only output, weighted tags, optional fields and stable schema',()=>{
 const s=pair('hold');
 Object.assign(s.options,{mode:'tags',strength:1.2,depth:'shallow depth of field',motion:'POV',custom:'1.1::sunlight::,'});
 const info=project(s),before=JSON.stringify(s),o=compose(s,info);
 assert.equal(JSON.stringify(s),before);
 assert.deepEqual(Object.keys(o).sort(),['a','b','base','camera','full','label','link','shot']);
 assert.equal(o.camera,'1.2::full body, straight-on::, depth of field, pov, 1.1::sunlight::,');
 assert.doesNotMatch(o.camera,/girl|boy|Aria|Beryl|standing|holding hands|source#|mutual#/);
 for(const text of [o.camera,o.base,o.a,o.b,o.full]){
  assert.doesNotMatch(text,/degrees|mm lens|The |Character | is |eye level|\. |undefined|NaN|, ,/);
  assert.equal((text.match(/::/g)||[]).length%2,0);
 }
 Object.assign(s.options,{incShot:false,incAz:false,incEl:false,incLens:false,incRoll:false,mode:'precise',custom:'',motion:'',depth:''});
 assert.equal(compose(s,info).camera,'');
 assert.doesNotMatch(compose(s,info).full,/degrees|mm lens|face fills|profile/);
});

test('Every preset produces finite, nonempty camera text in each default mode',()=>{
 for(const p of poses){
  const s=single(p.id,{az:37,el:-24,roll:-13,lens:24});
  const info=project(s);
  for(const mode of ['tags','smart','precise']){
   s.options.mode=mode;
   const o=compose(s,info);
   assert.ok(o.camera.length>0,p.id);
   assert.equal(o.b,'');
   assert.doesNotMatch(Object.values(o).join(' '),/undefined|null|NaN|Infinity/);
   if(mode==='tags')assert.doesNotMatch(o.full,/\.|degrees|Character|mm lens|eye level/);
  }
 }
});
